package expo.modules.jibunshield

import android.app.Activity
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

class JibunShieldPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> {
    return listOf(JibunAlarmActivityListener())
  }
}

class JibunAlarmActivityListener : ReactActivityLifecycleListener {
  override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
    applyAlarmScreenFlags(activity)
  }

  override fun onResume(activity: Activity?) {
    applyAlarmScreenFlags(activity)
  }

  companion object {
    fun applyAlarmScreenFlags(activity: Activity?) {
      if (activity == null) return
      val isAlarmIntent = activity.intent?.data?.toString()?.startsWith("jibun://alarm-ring") == true
      val isAlarmActive = ShieldStore.hasActiveAlarm(activity) || isAlarmIntent

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        activity.setShowWhenLocked(isAlarmActive)
        activity.setTurnScreenOn(isAlarmActive)
      }

      val window = activity.window ?: return
      if (isAlarmActive) {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) {
          @Suppress("DEPRECATION")
          window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
              WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
          )
        }
      } else {
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) {
          @Suppress("DEPRECATION")
          window.clearFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
              WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
          )
        }
      }
    }
  }
}
