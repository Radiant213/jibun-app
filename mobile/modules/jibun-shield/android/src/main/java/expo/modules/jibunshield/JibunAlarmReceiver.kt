package expo.modules.jibunshield

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import java.util.Calendar

class JibunAlarmReceiver : BroadcastReceiver() {
  companion object {
    const val EXTRA_ALARM_ID = "alarm_id"
    private const val ACTION_PREFIX = "expo.modules.jibunshield.BRUTAL_ALARM_"

    private fun buildAlarmPendingIntent(context: Context, alarmId: String): PendingIntent {
      val intent = Intent(context, JibunAlarmReceiver::class.java).apply {
        action = ACTION_PREFIX + alarmId
        putExtra(EXTRA_ALARM_ID, alarmId)
      }
      return PendingIntent.getBroadcast(
        context,
        alarmId.hashCode(),
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    private fun buildShowPendingIntent(context: Context, alarmId: String): PendingIntent {
      val ringUri = Uri.parse("jibun://alarm-ring?id=${Uri.encode(alarmId)}")
      val viewIntent = Intent(Intent.ACTION_VIEW, ringUri).apply {
        `package` = context.packageName
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      val resolved = if (context.packageManager.resolveActivity(viewIntent, 0) != null) {
        viewIntent
      } else {
        context.packageManager.getLaunchIntentForPackage(context.packageName) ?: viewIntent
      }
      return PendingIntent.getActivity(
        context,
        (alarmId.hashCode() xor 0x5A5A),
        resolved,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    fun computeNextTriggerMillis(
      config: BrutalAlarmConfig,
      minTimestampMs: Long = System.currentTimeMillis() + 1_000L
    ): Long? {
      if (!config.enabled) return null

      if (config.triggerAtMillis != null && config.triggerAtMillis > 0L) {
        return config.triggerAtMillis.coerceAtLeast(System.currentTimeMillis() + 500L)
      }

      if (config.days.isEmpty()) return null

      val cal = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, config.hour)
        set(Calendar.MINUTE, config.minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }

      for (offset in 0..8) {
        val candidate = (cal.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, offset) }
        val dayOfWeek = candidate.get(Calendar.DAY_OF_WEEK)
        if (dayOfWeek in config.days && candidate.timeInMillis >= minTimestampMs) {
          return candidate.timeInMillis
        }
      }
      return null
    }

    fun tomorrowMidnightMillis(): Long {
      return Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }.timeInMillis
    }

    fun canScheduleExact(context: Context): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
      val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
      return try {
        am.canScheduleExactAlarms()
      } catch (_: Exception) {
        false
      }
    }

    fun scheduleConfig(context: Context, config: BrutalAlarmConfig, forceNextDay: Boolean = false): Long? {
      val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return null
      val pending = buildAlarmPendingIntent(context, config.id)

      if (!config.enabled) {
        am.cancel(pending)
        return null
      }

      val skipToday = forceNextDay || (
        !config.isTest &&
          !config.isFollowUp &&
          !config.isSnooze &&
          config.triggerAtMillis == null &&
          ShieldStore.isAlarmCompletedToday(context, config.id, config.linkedTaskKey)
        )

      val minTs = if (skipToday) tomorrowMidnightMillis() else System.currentTimeMillis() + 1_000L
      val triggerAt = computeNextTriggerMillis(config, minTs) ?: run {
        am.cancel(pending)
        return null
      }

      val showPending = buildShowPendingIntent(context, config.id)
      val info = AlarmManager.AlarmClockInfo(triggerAt, showPending)

      return try {
        am.setAlarmClock(info, pending)
        triggerAt
      } catch (_: SecurityException) {
        null
      } catch (_: Exception) {
        null
      }
    }

    fun cancelAlarm(context: Context, alarmId: String) {
      val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      am.cancel(buildAlarmPendingIntent(context, alarmId))
    }
  }

  override fun onReceive(context: Context, intent: Intent?) {
    val alarmId = intent?.getStringExtra(EXTRA_ALARM_ID)?.trim()
    if (alarmId.isNullOrEmpty()) return

    val config = ShieldStore.getAlarmConfig(context, alarmId) ?: return
    if (!config.enabled) return

    // Skip otomatis jika misi hari ini sudah tuntas sebelum jadwal alarm.
    if (!config.isTest &&
      !config.isFollowUp &&
      !config.isSnooze &&
      ShieldStore.isAlarmCompletedToday(context, config.id, config.linkedTaskKey)
    ) {
      if (config.days.isNotEmpty() && config.triggerAtMillis == null) {
        scheduleConfig(context, config, forceNextDay = true)
      }
      return
    }

    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val wakeLock = try {
      pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jibun:alarm_receiver")?.apply {
        setReferenceCounted(false)
        acquire(10_000L)
      }
    } catch (_: Exception) {
      null
    }

    try {
      ShieldStore.setActiveAlarm(context, config, System.currentTimeMillis())

      if (config.triggerAtMillis != null || config.days.isEmpty()) {
        // Jadwal sekali jalan (tes / susulan / snooze) dibersihkan dari antrean setelah aktif.
        ShieldStore.removeAlarmConfig(context, config.id)
      } else {
        // Jadwal berulang langsung antrekan kemunculan berikutnya (+61 detik ke depan).
        val nextMin = System.currentTimeMillis() + 61_000L
        computeNextTriggerMillis(config, nextMin)?.let { nextMs ->
          val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
          val showIntent = buildShowPendingIntent(context, config.id)
          val opIntent = buildAlarmPendingIntent(context, config.id)
          try {
            am?.setAlarmClock(AlarmManager.AlarmClockInfo(nextMs, showIntent), opIntent)
          } catch (_: Exception) {
            // Abaikan jika ROM membatasi exact alarm
          }
        }
      }

      val serviceIntent = Intent(context, JibunAlarmService::class.java).apply {
        action = JibunAlarmService.ACTION_START
        putExtra(EXTRA_ALARM_ID, config.id)
        putExtra(JibunAlarmService.EXTRA_ALARM_TITLE, config.title)
      }
      context.startForegroundService(serviceIntent)
    } finally {
      try {
        if (wakeLock?.isHeld == true) wakeLock.release()
      } catch (_: Exception) {
        // Abaikan error release wakelock
      }
    }
  }
}
