package expo.modules.jibunshield

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class JibunShieldModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("JibunShield")

    AsyncFunction("getSettings") {
      ShieldStore.toMap(context, ShieldStore.loadConfig(context))
    }

    AsyncFunction("updateSettings") { config: Map<String, Any?> ->
      val updated = ShieldStore.updateConfig(context, config)
      ShieldStore.toMap(context, updated)
    }

    AsyncFunction("getTodayYoutubeMinutes") {
      ShieldStore.getTodayYoutubeMinutes(context)
    }

    AsyncFunction("isAccessibilityEnabled") {
      ShieldStore.isAccessibilityEnabled(context)
    }

    AsyncFunction("openAccessibilitySettings") {
      openSettingsIntent(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }

    AsyncFunction("isUsageAccessGranted") {
      ShieldStore.isUsageAccessGranted(context)
    }

    AsyncFunction("openUsageAccessSettings") {
      val targeted = Intent(
        Settings.ACTION_USAGE_ACCESS_SETTINGS,
        Uri.parse("package:${context.packageName}")
      )
      openSettingsIntent(targeted, Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    AsyncFunction("activateEmergencyUnlock") { minutes: Int ->
      ShieldStore.activateEmergencyUnlock(context, minutes).toDouble()
    }

    AsyncFunction("activateStrictLock") { durationMinutes: Int ->
      ShieldStore.activateStrictLock(context, durationMinutes).toDouble()
    }

    AsyncFunction("activateBankMode") { minutes: Int ->
      ShieldStore.activateBankMode(context, minutes).toDouble()
    }

    // --- Auto-Keuangan Notification Listener ---

    AsyncFunction("isNotificationListenerEnabled") {
      ShieldStore.isNotificationListenerEnabled(context)
    }

    AsyncFunction("openNotificationListenerSettings") {
      val generalIntent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val component = ComponentName(context, JibunFinanceNotificationService::class.java)
        val detailIntent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).apply {
          putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component.flattenToString())
        }
        openSettingsIntent(detailIntent, generalIntent)
      } else {
        openSettingsIntent(generalIntent)
      }
    }

    AsyncFunction("getPendingTransactions") {
      ShieldStore.getPendingTransactions(context)
    }

    AsyncFunction("removePendingTransaction") { id: String ->
      ShieldStore.removePendingTransaction(context, id)
    }

    AsyncFunction("clearPendingTransactions") {
      ShieldStore.clearPendingTransactions(context)
    }

    // --- Brutal Alarm Engine ---

    AsyncFunction("scheduleBrutalAlarm") { configJson: String ->
      val parsed = BrutalAlarmConfig.fromJson(JSONObject(configJson))
        ?: throw IllegalArgumentException("Konfigurasi alarm tidak valid.")
      ShieldStore.upsertAlarmConfig(context, parsed)
      val scheduledAt = JibunAlarmReceiver.scheduleConfig(context, parsed)
      mapOf(
        "ok" to (!parsed.enabled || scheduledAt != null),
        "id" to parsed.id,
        "scheduledAt" to scheduledAt?.toDouble(),
        "canScheduleExactAlarms" to JibunAlarmReceiver.canScheduleExact(context)
      )
    }

    AsyncFunction("cancelBrutalAlarm") { alarmId: String ->
      val cleanId = alarmId.trim()
      if (cleanId.isNotEmpty()) {
        JibunAlarmReceiver.cancelAlarm(context, cleanId)
        ShieldStore.removeAlarmConfig(context, cleanId)
      }
      true
    }

    AsyncFunction("stopActiveAlarm") {
      ShieldStore.clearActiveAlarm(context)
      val stopIntent = Intent(context, JibunAlarmService::class.java).apply {
        action = JibunAlarmService.ACTION_STOP
      }
      try {
        context.stopService(stopIntent)
      } catch (_: Exception) {}

      appContext.currentActivity?.let { activity ->
        activity.runOnUiThread {
          if (activity.intent?.data?.toString()?.startsWith("jibun://alarm-ring") == true) {
            activity.intent = Intent(activity.intent).apply { data = null }
          }
          JibunAlarmActivityListener.applyAlarmScreenFlags(activity)
        }
      }
      true
    }

    AsyncFunction("getActiveAlarm") {
      ShieldStore.getActiveAlarmMap(context)
    }

    AsyncFunction("markAlarmCompletedToday") { alarmId: String ->
      val cleanId = alarmId.trim()
      if (cleanId.isNotEmpty()) {
        ShieldStore.markAlarmCompletedToday(context, cleanId)
        // Perbarui jadwal alarm hari ini atau alarm lain yang terhubung ke key ini agar langsung lompat ke besok.
        ShieldStore.loadAlarmConfigs(context)
          .filter { it.enabled && (it.id == cleanId || it.linkedTaskKey == cleanId) }
          .forEach { JibunAlarmReceiver.scheduleConfig(context, it, forceNextDay = true) }
      }
      true
    }

    AsyncFunction("canScheduleExactAlarms") {
      JibunAlarmReceiver.canScheduleExact(context)
    }

    AsyncFunction("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val targeted = Intent(
          Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
          Uri.parse("package:${context.packageName}")
        )
        openSettingsIntent(
          targeted,
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
          }
        )
      } else {
        true
      }
    }

    AsyncFunction("canUseFullScreenIntent") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        try {
          nm?.canUseFullScreenIntent() ?: true
        } catch (_: Exception) {
          true
        }
      } else {
        true
      }
    }

    AsyncFunction("openFullScreenIntentSettings") {
      val fallbackNotif = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        val targeted = Intent(
          Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
          Uri.parse("package:${context.packageName}")
        )
        openSettingsIntent(targeted, fallbackNotif)
      } else {
        openSettingsIntent(fallbackNotif)
      }
    }
  }

  private fun openSettingsIntent(primary: Intent, fallback: Intent? = null): Boolean {
    return try {
      primary.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(primary)
      true
    } catch (_: Exception) {
      if (fallback == null) return false
      try {
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(fallback)
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}
