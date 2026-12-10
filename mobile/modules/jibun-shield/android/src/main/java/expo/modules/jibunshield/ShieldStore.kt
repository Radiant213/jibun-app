package expo.modules.jibunshield

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.AppOpsManager
import android.app.KeyguardManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class ShieldConfig(
  val blockShorts: Boolean,
  val blockFullYoutube: Boolean,
  val dailyQuotaMinutes: Int,
  val bedtimeEnabled: Boolean,
  val bedtimeStart: String,
  val bedtimeEnd: String,
  val emergencyUnlockUntil: Long,
  val strictLockUntil: Long,
  val bankModeUntil: Long
)

data class BrutalAlarmConfig(
  val id: String,
  val title: String,
  val enabled: Boolean,
  val hour: Int,
  val minute: Int,
  val days: List<Int>,
  val missionType: String,
  val barcodeValue: String?,
  val barcodeLabel: String?,
  val requireFollowUpPhoto: Boolean,
  val linkedTaskKey: String?,
  val triggerAtMillis: Long?,
  val isFollowUp: Boolean,
  val isTest: Boolean,
  val isSnooze: Boolean
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("title", title)
    put("enabled", enabled)
    put("hour", hour)
    put("minute", minute)
    put("days", JSONArray(days))
    put("missionType", missionType)
    if (barcodeValue != null) put("barcodeValue", barcodeValue)
    if (barcodeLabel != null) put("barcodeLabel", barcodeLabel)
    put("requireFollowUpPhoto", requireFollowUpPhoto)
    if (linkedTaskKey != null) put("linkedTaskKey", linkedTaskKey)
    if (triggerAtMillis != null) put("triggerAtMillis", triggerAtMillis)
    put("isFollowUp", isFollowUp)
    put("isTest", isTest)
    put("isSnooze", isSnooze)
  }

  fun toMap(): Map<String, Any?> = mapOf(
    "id" to id,
    "title" to title,
    "enabled" to enabled,
    "hour" to hour,
    "minute" to minute,
    "days" to days,
    "missionType" to missionType,
    "barcodeValue" to barcodeValue,
    "barcodeLabel" to barcodeLabel,
    "requireFollowUpPhoto" to requireFollowUpPhoto,
    "linkedTaskKey" to linkedTaskKey,
    "triggerAtMillis" to triggerAtMillis?.toDouble(),
    "isFollowUp" to isFollowUp,
    "isTest" to isTest,
    "isSnooze" to isSnooze
  )

  companion object {
    fun fromJson(obj: JSONObject): BrutalAlarmConfig? {
      val id = obj.optString("id", "").trim()
      if (id.isEmpty()) return null

      val daysJson = obj.optJSONArray("days")
      val daysList = mutableListOf<Int>()
      if (daysJson != null) {
        for (i in 0 until daysJson.length()) {
          val day = daysJson.optInt(i, -1)
          if (day in Calendar.SUNDAY..Calendar.SATURDAY) {
            daysList.add(day)
          }
        }
      }

      val triggerObj = if (obj.has("triggerAtMillis") && !obj.isNull("triggerAtMillis")) {
        obj.optLong("triggerAtMillis", 0L).takeIf { it > 0L }
      } else null

      return BrutalAlarmConfig(
        id = id,
        title = obj.optString("title", "Alarm Jibun").ifBlank { "Alarm Jibun" },
        enabled = obj.optBoolean("enabled", true),
        hour = obj.optInt("hour", 20).coerceIn(0, 23),
        minute = obj.optInt("minute", 30).coerceIn(0, 59),
        days = daysList.distinct(),
        missionType = obj.optString("missionType", "photo").ifBlank { "photo" },
        barcodeValue = obj.optString("barcodeValue", "").trim().takeIf { it.isNotEmpty() },
        barcodeLabel = obj.optString("barcodeLabel", "").trim().takeIf { it.isNotEmpty() },
        requireFollowUpPhoto = obj.optBoolean("requireFollowUpPhoto", false),
        linkedTaskKey = obj.optString("linkedTaskKey", "").trim().takeIf { it.isNotEmpty() },
        triggerAtMillis = triggerObj,
        isFollowUp = obj.optBoolean("isFollowUp", false),
        isTest = obj.optBoolean("isTest", false),
        isSnooze = obj.optBoolean("isSnooze", false)
      )
    }
  }
}

internal object ShieldStore {
  const val YOUTUBE_PACKAGE = "com.google.android.youtube"
  const val SETTINGS_PACKAGE = "com.android.settings"
  private const val PREFS_NAME = "jibun_shield_prefs"

  private const val KEY_BLOCK_SHORTS = "blockShorts"
  private const val KEY_BLOCK_FULL_YT = "blockFullYoutube"
  private const val KEY_DAILY_QUOTA = "dailyQuotaMinutes"
  private const val KEY_BEDTIME_ENABLED = "bedtimeEnabled"
  private const val KEY_BEDTIME_START = "bedtimeStart"
  private const val KEY_BEDTIME_END = "bedtimeEnd"
  private const val KEY_EMERGENCY_UNTIL = "emergencyUnlockUntil"
  private const val KEY_STRICT_LOCK_UNTIL = "strictLockUntil"
  private const val KEY_BANK_MODE_UNTIL = "bankModeUntil"
  private const val KEY_LAST_BLOCK_REASON = "lastBlockReason"
  private const val KEY_LAST_BLOCK_TIME = "lastBlockTime"

  private const val KEY_YT_ALERT_75_DATE = "ytAlert75Date"
  private const val KEY_YT_ALERT_90_DATE = "ytAlert90Date"

  private const val KEY_BRUTAL_ALARMS_JSON = "brutalAlarmsJson"
  private const val KEY_ACTIVE_ALARM_JSON = "activeAlarmJson"
  private const val KEY_ACTIVE_ALARM_FIRED_AT = "activeAlarmFiredAt"
  private const val KEY_ALARM_COMPLETED_PREFIX = "alarmCompletedDate_"

  private const val KEY_PENDING_FINANCE_TX = "pending_finance_tx"
  private const val KEY_RECENT_FINANCE_FP = "recent_finance_fingerprints"

  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun todayDateString(): String {
    val cal = Calendar.getInstance()
    return String.format(
      Locale.US,
      "%04d-%02d-%02d",
      cal.get(Calendar.YEAR),
      cal.get(Calendar.MONTH) + 1,
      cal.get(Calendar.DAY_OF_MONTH)
    )
  }

  fun loadConfig(context: Context): ShieldConfig {
    val p = prefs(context)
    return ShieldConfig(
      blockShorts = p.getBoolean(KEY_BLOCK_SHORTS, true),
      blockFullYoutube = p.getBoolean(KEY_BLOCK_FULL_YT, false),
      dailyQuotaMinutes = p.getInt(KEY_DAILY_QUOTA, 60).coerceAtLeast(1),
      bedtimeEnabled = p.getBoolean(KEY_BEDTIME_ENABLED, true),
      bedtimeStart = sanitizeTime(p.getString(KEY_BEDTIME_START, "22:30"), "22:30"),
      bedtimeEnd = sanitizeTime(p.getString(KEY_BEDTIME_END, "06:00"), "06:00"),
      emergencyUnlockUntil = p.getLong(KEY_EMERGENCY_UNTIL, 0L),
      strictLockUntil = p.getLong(KEY_STRICT_LOCK_UNTIL, 0L),
      bankModeUntil = p.getLong(KEY_BANK_MODE_UNTIL, 0L)
    )
  }

  fun toMap(context: Context, config: ShieldConfig): Map<String, Any> {
    val p = prefs(context)
    return mapOf(
      KEY_BLOCK_SHORTS to config.blockShorts,
      KEY_BLOCK_FULL_YT to config.blockFullYoutube,
      KEY_DAILY_QUOTA to config.dailyQuotaMinutes,
      KEY_BEDTIME_ENABLED to config.bedtimeEnabled,
      KEY_BEDTIME_START to config.bedtimeStart,
      KEY_BEDTIME_END to config.bedtimeEnd,
      KEY_EMERGENCY_UNTIL to config.emergencyUnlockUntil.toDouble(),
      KEY_STRICT_LOCK_UNTIL to config.strictLockUntil.toDouble(),
      KEY_BANK_MODE_UNTIL to config.bankModeUntil.toDouble(),
      KEY_LAST_BLOCK_REASON to (p.getString(KEY_LAST_BLOCK_REASON, "") ?: ""),
      KEY_LAST_BLOCK_TIME to p.getLong(KEY_LAST_BLOCK_TIME, 0L).toDouble()
    )
  }

  fun recordBlockEvent(context: Context, reason: String) {
    val clean = reason.trim()
    if (clean.isEmpty()) return
    prefs(context).edit()
      .putString(KEY_LAST_BLOCK_REASON, clean)
      .putLong(KEY_LAST_BLOCK_TIME, System.currentTimeMillis())
      .apply()
  }

  fun updateConfig(context: Context, input: Map<String, Any?>): ShieldConfig {
    val existing = loadConfig(context)
    val strictActive = System.currentTimeMillis() < existing.strictLockUntil
    val editor = prefs(context).edit()

    (input[KEY_BLOCK_SHORTS] as? Boolean)?.let { next ->
      if (!strictActive || !existing.blockShorts || next) {
        editor.putBoolean(KEY_BLOCK_SHORTS, next)
      }
    }
    (input[KEY_BLOCK_FULL_YT] as? Boolean)?.let { next ->
      if (!strictActive || !existing.blockFullYoutube || next) {
        editor.putBoolean(KEY_BLOCK_FULL_YT, next)
      }
    }
    (input[KEY_DAILY_QUOTA] as? Number)?.let { num ->
      val nextQuota = num.toInt().coerceIn(1, 1440)
      if (!strictActive || nextQuota <= existing.dailyQuotaMinutes) {
        editor.putInt(KEY_DAILY_QUOTA, nextQuota)
      }
    }
    (input[KEY_BEDTIME_ENABLED] as? Boolean)?.let { next ->
      if (!strictActive || !existing.bedtimeEnabled || next) {
        editor.putBoolean(KEY_BEDTIME_ENABLED, next)
      }
    }

    val rawStart = input[KEY_BEDTIME_START] as? String
    val rawEnd = input[KEY_BEDTIME_END] as? String
    if (rawStart != null || rawEnd != null) {
      val nextStart = sanitizeTime(rawStart, existing.bedtimeStart)
      val nextEnd = sanitizeTime(rawEnd, existing.bedtimeEnd)
      val canUpdateBedtime = if (!strictActive || !existing.bedtimeEnabled) {
        true
      } else {
        val oldDur = bedtimeDurationMinutes(existing.bedtimeStart, existing.bedtimeEnd)
        val newDur = bedtimeDurationMinutes(nextStart, nextEnd)
        val currentlyInBedtime = isWithinBedtime(existing.bedtimeStart, existing.bedtimeEnd)
        newDur >= oldDur && (!currentlyInBedtime || isWithinBedtime(nextStart, nextEnd))
      }
      if (canUpdateBedtime) {
        editor.putString(KEY_BEDTIME_START, nextStart)
        editor.putString(KEY_BEDTIME_END, nextEnd)
      }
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

  fun activateStrictLock(context: Context, durationMinutes: Int): Long {
    val safeMinutes = durationMinutes.coerceIn(1, 2880)
    val now = System.currentTimeMillis()
    val currentUntil = prefs(context).getLong(KEY_STRICT_LOCK_UNTIL, 0L)
    val requestedUntil = now + safeMinutes * 60_000L
    // Jika sudah dalam kondisi terkunci, hanya boleh memperpanjang, tidak boleh memperpendek.
    val finalUntil = if (currentUntil > now) maxOf(currentUntil, requestedUntil) else requestedUntil
    prefs(context).edit().putLong(KEY_STRICT_LOCK_UNTIL, finalUntil).apply()
    return finalUntil
  }

  fun activateBankMode(context: Context, minutes: Int = 3): Long {
    val safeMinutes = minutes.coerceIn(1, 15)
    val until = System.currentTimeMillis() + safeMinutes * 60_000L
    prefs(context).edit().putLong(KEY_BANK_MODE_UNTIL, until).apply()
    return until
  }

  fun formatStrictLockEndTime(untilMs: Long): String {
    val endCal = Calendar.getInstance().apply { timeInMillis = untilMs }
    val todayCal = Calendar.getInstance()
    val sameDay = endCal.get(Calendar.YEAR) == todayCal.get(Calendar.YEAR) &&
      endCal.get(Calendar.DAY_OF_YEAR) == todayCal.get(Calendar.DAY_OF_YEAR)
    val pattern = if (sameDay) "HH:mm" else "HH:mm (dd/MM)"
    return SimpleDateFormat(pattern, Locale.US).format(Date(untilMs))
  }

  private fun bedtimeDurationMinutes(startStr: String, endStr: String): Int {
    val startMin = parseMinutesOfDay(startStr) ?: return 0
    val endMin = parseMinutesOfDay(endStr) ?: return 0
    if (startMin == endMin) return 0
    return if (endMin > startMin) endMin - startMin else (1440 - startMin) + endMin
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

  fun shouldSendYoutubeQuotaAlert(context: Context, level: Int): Boolean {
    val today = todayDateString()
    val p = prefs(context)
    val key = if (level >= 90) KEY_YT_ALERT_90_DATE else KEY_YT_ALERT_75_DATE
    return p.getString(key, null) != today
  }

  fun markYoutubeQuotaAlertSent(context: Context, level: Int) {
    val today = todayDateString()
    val editor = prefs(context).edit()
    if (level >= 90) {
      editor.putString(KEY_YT_ALERT_90_DATE, today)
      editor.putString(KEY_YT_ALERT_75_DATE, today)
    } else {
      editor.putString(KEY_YT_ALERT_75_DATE, today)
    }
    editor.apply()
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

  fun isNotificationListenerEnabled(context: Context): Boolean {
    val expected = ComponentName(context, JibunFinanceNotificationService::class.java)
    val raw = Settings.Secure.getString(
      context.contentResolver,
      "enabled_notification_listeners"
    ) ?: return false

    val full = expected.flattenToString()
    val short = expected.flattenToShortString()
    return raw.split(':').any { it.equals(full, ignoreCase = true) || it.equals(short, ignoreCase = true) }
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

      // Hitung sesi foreground YouTube murni dari UsageEvents jam 00:00:00 waktu lokal hingga sekarang,
      // serta tutup sesi orphan ketika layar mati, terkunci, atau aplikasi lain masuk foreground.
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
      val stoppedType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        UsageEvents.Event.ACTIVITY_STOPPED
      } else {
        23
      }
      val screenNonInteractiveType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        UsageEvents.Event.SCREEN_NON_INTERACTIVE
      } else {
        16
      }
      val keyguardShownType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        UsageEvents.Event.KEYGUARD_SHOWN
      } else {
        17
      }
      val deviceShutdownType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        UsageEvents.Event.DEVICE_SHUTDOWN
      } else {
        26
      }

      fun closeOpenSession(endTimestamp: Long) {
        if (activeClasses.isNotEmpty() && sessionStart > 0L) {
          totalForegroundMs += (endTimestamp - sessionStart).coerceAtLeast(0L)
        }
        activeClasses.clear()
        sessionStart = -1L
      }

      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        val type = event.eventType

        if (type == screenNonInteractiveType ||
          type == keyguardShownType ||
          type == deviceShutdownType
        ) {
          closeOpenSession(event.timeStamp)
          continue
        }

        if (event.packageName != YOUTUBE_PACKAGE) {
          if (type == resumedType) {
            closeOpenSession(event.timeStamp)
          }
          continue
        }

        val className = event.className ?: YOUTUBE_PACKAGE
        when (type) {
          resumedType -> {
            if (activeClasses.isEmpty()) {
              sessionStart = event.timeStamp
            }
            activeClasses.add(className)
          }
          pausedType, stoppedType -> {
            if (activeClasses.remove(className) && activeClasses.isEmpty() && sessionStart > 0L) {
              totalForegroundMs += (event.timeStamp - sessionStart).coerceAtLeast(0L)
              sessionStart = -1L
            }
          }
        }
      }

      if (activeClasses.isNotEmpty() && sessionStart > 0L) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val isInteractive = pm?.isInteractive ?: true
        val isLocked = km?.isKeyguardLocked ?: false
        if (isInteractive && !isLocked) {
          totalForegroundMs += (now - sessionStart).coerceAtLeast(0L)
        }
      }

      (totalForegroundMs / 60_000L).toInt().coerceAtLeast(0)
    } catch (_: Exception) {
      0
    }
  }

  // --- Antrean Transaksi Keuangan Otomatis (Pending Queue + Deduplikasi 60 detik) ---

  @Synchronized
  fun isDuplicateFinanceNotification(
    context: Context,
    fingerprint: String,
    windowMs: Long = 60_000L
  ): Boolean {
    val now = System.currentTimeMillis()
    val raw = prefs(context).getString(KEY_RECENT_FINANCE_FP, null)
    val kept = JSONArray()
    var found = false

    if (raw != null) {
      try {
        val arr = JSONArray(raw)
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val at = obj.optLong("at", 0L)
          if (now - at < windowMs) {
            kept.put(obj)
            if (obj.optString("fp") == fingerprint) {
              found = true
            }
          }
        }
      } catch (_: Exception) {
        // Abaikan jika JSON lama rusak
      }
    }

    if (!found) {
      kept.put(
        JSONObject().apply {
          put("fp", fingerprint)
          put("at", now)
        }
      )
    }

    prefs(context).edit().putString(KEY_RECENT_FINANCE_FP, kept.toString()).apply()
    return found
  }

  @Synchronized
  fun enqueuePendingTransaction(context: Context, item: JSONObject) {
    val raw = prefs(context).getString(KEY_PENDING_FINANCE_TX, null)
    val next = JSONArray()
    next.put(item)

    if (raw != null) {
      try {
        val arr = JSONArray(raw)
        for (i in 0 until arr.length()) {
          if (next.length() >= 50) break
          val obj = arr.optJSONObject(i) ?: continue
          next.put(obj)
        }
      } catch (_: Exception) {
        // Mulai ulang array jika rusak
      }
    }

    prefs(context).edit().putString(KEY_PENDING_FINANCE_TX, next.toString()).apply()
  }

  fun getPendingTransactions(context: Context): List<Map<String, Any?>> {
    val raw = prefs(context).getString(KEY_PENDING_FINANCE_TX, null) ?: return emptyList()
    return try {
      val arr = JSONArray(raw)
      val out = mutableListOf<Map<String, Any?>>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val id = obj.optString("id", "").trim()
        if (id.isEmpty()) continue
        out.add(
          mapOf(
            "id" to id,
            "sourceApp" to obj.optString("sourceApp", ""),
            "packageName" to obj.optString("packageName", ""),
            "txType" to obj.optString("txType", "expense"),
            "amount" to obj.optDouble("amount", 0.0),
            "suggestedCategory" to obj.optString("suggestedCategory", "Lainnya"),
            "note" to obj.optString("note", ""),
            "title" to obj.optString("title", ""),
            "detectedAt" to obj.optDouble("detectedAt", 0.0)
          )
        )
      }
      out
    } catch (_: Exception) {
      emptyList()
    }
  }

  @Synchronized
  fun removePendingTransaction(context: Context, id: String): Boolean {
    val cleanId = id.trim()
    if (cleanId.isEmpty()) return false
    val raw = prefs(context).getString(KEY_PENDING_FINANCE_TX, null) ?: return true
    return try {
      val arr = JSONArray(raw)
      val next = JSONArray()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        if (obj.optString("id") != cleanId) {
          next.put(obj)
        }
      }
      prefs(context).edit().putString(KEY_PENDING_FINANCE_TX, next.toString()).apply()
      true
    } catch (_: Exception) {
      false
    }
  }

  @Synchronized
  fun clearPendingTransactions(context: Context): Boolean {
    prefs(context).edit().remove(KEY_PENDING_FINANCE_TX).apply()
    return true
  }

  // --- Penyimpanan Brutal Alarm ---

  fun loadAlarmConfigs(context: Context): List<BrutalAlarmConfig> {
    val raw = prefs(context).getString(KEY_BRUTAL_ALARMS_JSON, null) ?: return emptyList()
    return try {
      val arr = JSONArray(raw)
      val out = mutableListOf<BrutalAlarmConfig>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        BrutalAlarmConfig.fromJson(obj)?.let { out.add(it) }
      }
      out
    } catch (_: Exception) {
      emptyList()
    }
  }

  private fun saveAlarmConfigs(context: Context, list: List<BrutalAlarmConfig>) {
    val arr = JSONArray()
    list.forEach { arr.put(it.toJson()) }
    prefs(context).edit().putString(KEY_BRUTAL_ALARMS_JSON, arr.toString()).apply()
  }

  fun upsertAlarmConfig(context: Context, config: BrutalAlarmConfig) {
    val current = loadAlarmConfigs(context).filterNot { it.id == config.id }.toMutableList()
    current.add(config)
    saveAlarmConfigs(context, current)
  }

  fun removeAlarmConfig(context: Context, alarmId: String) {
    val next = loadAlarmConfigs(context).filterNot { it.id == alarmId }
    saveAlarmConfigs(context, next)
  }

  fun getAlarmConfig(context: Context, alarmId: String): BrutalAlarmConfig? {
    return loadAlarmConfigs(context).firstOrNull { it.id == alarmId }
  }

  fun setActiveAlarm(context: Context, config: BrutalAlarmConfig, firedAt: Long) {
    prefs(context).edit()
      .putString(KEY_ACTIVE_ALARM_JSON, config.toJson().toString())
      .putLong(KEY_ACTIVE_ALARM_FIRED_AT, firedAt)
      .apply()
  }

  fun getActiveAlarmMap(context: Context): Map<String, Any?>? {
    val raw = prefs(context).getString(KEY_ACTIVE_ALARM_JSON, null) ?: return null
    return try {
      val parsed = BrutalAlarmConfig.fromJson(JSONObject(raw)) ?: return null
      val firedAt = prefs(context).getLong(KEY_ACTIVE_ALARM_FIRED_AT, 0L)
      parsed.toMap() + ("firedAt" to firedAt.toDouble())
    } catch (_: Exception) {
      null
    }
  }

  fun hasActiveAlarm(context: Context): Boolean {
    return !prefs(context).getString(KEY_ACTIVE_ALARM_JSON, null).isNullOrBlank()
  }

  fun clearActiveAlarm(context: Context) {
    prefs(context).edit()
      .remove(KEY_ACTIVE_ALARM_JSON)
      .remove(KEY_ACTIVE_ALARM_FIRED_AT)
      .apply()
  }

  fun markAlarmCompletedToday(context: Context, alarmId: String) {
    val cleanId = alarmId.trim()
    if (cleanId.isEmpty()) return
    prefs(context).edit()
      .putString(KEY_ALARM_COMPLETED_PREFIX + cleanId, todayDateString())
      .apply()
  }

  fun isAlarmCompletedToday(context: Context, alarmId: String, linkedTaskKey: String? = null): Boolean {
    val today = todayDateString()
    val p = prefs(context)
    if (p.getString(KEY_ALARM_COMPLETED_PREFIX + alarmId, null) == today) {
      return true
    }
    if (!linkedTaskKey.isNullOrBlank() &&
      p.getString(KEY_ALARM_COMPLETED_PREFIX + linkedTaskKey, null) == today
    ) {
      return true
    }
    return false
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
