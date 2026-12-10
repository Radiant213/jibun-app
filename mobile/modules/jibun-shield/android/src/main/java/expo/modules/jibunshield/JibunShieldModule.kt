package expo.modules.jibunshield

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class JibunShieldModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("JibunShield")

    AsyncFunction("getSettings") {
      ShieldStore.toMap(ShieldStore.loadConfig(context))
    }

    AsyncFunction("updateSettings") { config: Map<String, Any?> ->
      val updated = ShieldStore.updateConfig(context, config)
      ShieldStore.toMap(updated)
    }

    AsyncFunction("getTodayYoutubeMinutes") {
      ShieldStore.getTodayYoutubeMinutes(context)
    }

    AsyncFunction("isAccessibilityEnabled") {
      ShieldStore.isAccessibilityEnabled(context)
    }

    AsyncFunction("openAccessibilitySettings") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("isUsageAccessGranted") {
      ShieldStore.isUsageAccessGranted(context)
    }

    AsyncFunction("openUsageAccessSettings") {
      val targeted = Intent(
        Settings.ACTION_USAGE_ACCESS_SETTINGS,
        Uri.parse("package:${context.packageName}")
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(targeted)
        true
      } catch (_: Exception) {
        val fallback = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
          context.startActivity(fallback)
          true
        } catch (_: Exception) {
          false
        }
      }
    }

    AsyncFunction("activateEmergencyUnlock") { minutes: Int ->
      ShieldStore.activateEmergencyUnlock(context, minutes).toDouble()
    }
  }
}
