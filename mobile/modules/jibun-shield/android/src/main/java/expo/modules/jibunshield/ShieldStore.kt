package expo.modules.jibunshield

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.accessibilityservice.AccessibilityServiceInfo
import java.util.Calendar
import java.util.Locale

data class ShieldConfig(
  val blockShorts: Boolean,
  val blockFullYoutube: Boolean,
  val dailyQuotaMinutes: Int,
  val bedtimeEnabled: Boolean,
  val bedtimeStart: String,
  val bedtimeEnd: String,
  val emergencyUnlockUntil: Long
)

internal object ShieldStore {
  const val YOUTUBE_PACKAGE = "com.google.android.youtube"
  private const val PREFS_NAME = "jibun_shield_prefs"

  private const val KEY_BLOCK_SHORTS = "blockShorts"
  private const val KEY_BLOCK_FULL_YT = "blockFullYoutube"
  private const val KEY_DAILY_QUOTA = "dailyQuotaMinutes"
  private const val KEY_BEDTIME_ENABLED = "bedtimeEnabled"
  private const val KEY_BEDTIME_START = "bedtimeStart"
  private const val KEY_BEDTIME_END = "bedtimeEnd"
  private const val KEY_EMERGENCY_UNTIL = "emergencyUnlockUntil"

  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun loadConfig(context: Context): ShieldConfig {
    val p = prefs(context)
    return ShieldConfig(
      blockShorts = p.getBoolean(KEY_BLOCK_SHORTS, true),
      blockFullYoutube = p.getBoolean(KEY_BLOCK_FULL_YT, false),
      dailyQuotaMinutes = p.getInt(KEY_DAILY_QUOTA, 60).coerceAtLeast(1),
      bedtimeEnabled = p.getBoolean(KEY_BEDTIME_ENABLED, true),
      bedtimeStart = sanitizeTime(p.getString(KEY_BEDTIME_START, "22:30"), "22:30"),
      bedtimeEnd = sanitizeTime(p.getString(KEY_BEDTIME_END, "06:00"), "06:00"),
      emergencyUnlockUntil = p.getLong(KEY_EMERGENCY_UNTIL, 0L)
    )
  }

  fun toMap(config: ShieldConfig): Map<String, Any> = mapOf(
    KEY_BLOCK_SHORTS to config.blockShorts,
    KEY_BLOCK_FULL_YT to config.blockFullYoutube,
    KEY_DAILY_QUOTA to config.dailyQuotaMinutes,
    KEY_BEDTIME_ENABLED to config.bedtimeEnabled,
    KEY_BEDTIME_START to config.bedtimeStart,
    KEY_BEDTIME_END to config.bedtimeEnd,
    KEY_EMERGENCY_UNTIL to config.emergencyUnlockUntil.toDouble()
  )

  fun updateConfig(context: Context, input: Map<String, Any?>): ShieldConfig {
    val editor = prefs(context).edit()

    (input[KEY_BLOCK_SHORTS] as? Boolean)?.let { editor.putBoolean(KEY_BLOCK_SHORTS, it) }
    (input[KEY_BLOCK_FULL_YT] as? Boolean)?.let { editor.putBoolean(KEY_BLOCK_FULL_YT, it) }
    (input[KEY_DAILY_QUOTA] as? Number)?.let {
      editor.putInt(KEY_DAILY_QUOTA, it.toInt().coerceIn(1, 1440))
    }
    (input[KEY_BEDTIME_ENABLED] as? Boolean)?.let { editor.putBoolean(KEY_BEDTIME_ENABLED, it) }
    (input[KEY_BEDTIME_START] as? String)?.let {
      editor.putString(KEY_BEDTIME_START, sanitizeTime(it, "22:30"))
    }
    (input[KEY_BEDTIME_END] as? String)?.let {
      editor.putString(KEY_BEDTIME_END, sanitizeTime(it, "06:00"))
    }
    (input[KEY_EMERGENCY_UNTIL] as? Number)?.let {
      editor.putLong(KEY_EMERGENCY_UNTIL, it.toLong().coerceAtLeast(0L))
    }

    editor.apply()
    return loadConfig(context)
  }

  fun activateEmergencyUnlock(context: Context, minutes: Int): Long {
    val safeMinutes = minutes.coerceIn(1, 60)
    val until = System.currentTimeMillis() + safeMinutes * 60_000L
    prefs(context).edit().putLong(KEY_EMERGENCY_UNTIL, until).apply()
    return until
  }

  fun isWithinBedtime(startStr: String, endStr: String): Boolean {
    val startMin = parseMinutesOfDay(startStr) ?: return false
    val endMin = parseMinutesOfDay(endStr) ?: return false
    if (startMin == endMin) return false

    val cal = Calendar.getInstance()
    val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)

    return if (startMin < endMin) {
      nowMin in startMin until endMin
    } else {
      // Rentang lewat tengah malam (mis. 22:30 - 06:00)
      nowMin >= startMin || nowMin < endMin
    }
  }

  fun isUsageAccessGranted(context: Context): Boolean {
    return try {
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS,
          Process.myUid(),
          context.packageName
        )
      } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(
          AppOpsManager.OPSTR_GET_USAGE_STATS,
          Process.myUid(),
          context.packageName
        )
      }

      if (mode == AppOpsManager.MODE_ALLOWED) return true
      if (mode == AppOpsManager.MODE_DEFAULT) {
        return context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
          PackageManager.PERMISSION_GRANTED
      }
      false
    } catch (_: Exception) {
      false
    }
  }

  fun isAccessibilityEnabled(context: Context): Boolean {
    val expectedComponent = ComponentName(context, JibunShieldAccessibilityService::class.java)
    val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
    val enabledServices = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
    if (enabledServices != null) {
      for (info in enabledServices) {
        val serviceInfo = info.resolveInfo?.serviceInfo ?: continue
        if (serviceInfo.packageName == context.packageName &&
          serviceInfo.name == JibunShieldAccessibilityService::class.java.name
        ) {
          return true
        }
      }
    }

    val rawSetting = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
    ) ?: return false

    val full = expectedComponent.flattenToString()
    val short = expectedComponent.flattenToShortString()
    return rawSetting.split(':').any { it.equals(full, ignoreCase = true) || it.equals(short, ignoreCase = true) }
  }

  fun getTodayYoutubeMinutes(context: Context): Int {
    if (!isUsageAccessGranted(context)) return 0
    return try {
      val usageManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ?: return 0

      val cal = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      val startOfDay = cal.timeInMillis
      val now = System.currentTimeMillis()
      if (now <= startOfDay) return 0

      // Menghitung sesi foreground YouTube hari ini via UsageEvents agar akurat secara real-time.
      val events = usageManager.queryEvents(startOfDay, now) ?: return 0
      val event = UsageEvents.Event()
      val activeClasses = HashSet<String>()
      var sessionStart = -1L
      var totalForegroundMs = 0L

      val resumedType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        UsageEvents.Event.ACTIVITY_RESUMED
      } else {
        @Suppress("DEPRECATION")
        UsageEvents.Event.MOVE_TO_FOREGROUND
      }
      val pausedType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        UsageEvents.Event.ACTIVITY_PAUSED
      } else {
        @Suppress("DEPRECATION")
        UsageEvents.Event.MOVE_TO_BACKGROUND
      }

      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        if (event.packageName != YOUTUBE_PACKAGE) continue

        val className = event.className ?: YOUTUBE_PACKAGE
        when (event.eventType) {
          resumedType -> {
            if (activeClasses.isEmpty()) {
              sessionStart = event.timeStamp
            }
            activeClasses.add(className)
          }
          pausedType -> {
            activeClasses.remove(className)
            if (activeClasses.isEmpty() && sessionStart > 0L) {
              totalForegroundMs += (event.timeStamp - sessionStart).coerceAtLeast(0L)
              sessionStart = -1L
            }
          }
        }
      }

      if (activeClasses.isNotEmpty() && sessionStart > 0L) {
        totalForegroundMs += (now - sessionStart).coerceAtLeast(0L)
      }

      (totalForegroundMs / 60_000L).toInt().coerceAtLeast(0)
    } catch (_: Exception) {
      0
    }
  }

  private fun sanitizeTime(raw: String?, fallback: String): String {
    val mins = parseMinutesOfDay(raw) ?: return fallback
    val h = mins / 60
    val m = mins % 60
    return String.format(Locale.US, "%02d:%02d", h, m)
  }

  private fun parseMinutesOfDay(raw: String?): Int? {
    val parts = raw?.trim()?.split(":") ?: return null
    if (parts.size != 2) return null
    val h = parts[0].toIntOrNull() ?: return null
    val m = parts[1].toIntOrNull() ?: return null
    if (h !in 0..23 || m !in 0..59) return null
    return h * 60 + m
  }
}
