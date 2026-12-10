package expo.modules.jibunshield

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import java.util.ArrayDeque

class JibunShieldAccessibilityService : AccessibilityService() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val shortsViewIds = listOf(
    "com.google.android.youtube:id/reel_recycler",
    "com.google.android.youtube:id/reel_watch_player",
    "com.google.android.youtube:id/reel_player_page_container"
  )

  private var lastHomeKickAt = 0L
  private var lastBackAt = 0L
  private var lastToastAt = 0L
  private var cachedYoutubeMinutes = 0
  private var lastUsageCheckAt = 0L

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    try {
      val root = rootInActiveWindow ?: return
      val eventPkg = event?.packageName?.toString()
      val rootPkg = root.packageName?.toString()
      if (eventPkg != ShieldStore.YOUTUBE_PACKAGE && rootPkg != ShieldStore.YOUTUBE_PACKAGE) {
        return
      }

      val config = ShieldStore.loadConfig(this)
      val now = System.currentTimeMillis()

      // Lewati semua pemblokiran jika mode darurat sedang aktif.
      if (now < config.emergencyUnlockUntil) {
        return
      }

      // 1. Cek Mode Jam Tidur (prioritas tertinggi).
      if (config.bedtimeEnabled && ShieldStore.isWithinBedtime(config.bedtimeStart, config.bedtimeEnd)) {
        kickToHome("Waktunya tidur! YouTube dikunci sampai ${config.bedtimeEnd}.", now)
        return
      }

      // 2. Cek Kuota Harian Penuh YouTube.
      if (config.blockFullYoutube && ShieldStore.isUsageAccessGranted(this)) {
        val shouldRefresh = (now - lastUsageCheckAt >= 5_000L) ||
          (cachedYoutubeMinutes >= config.dailyQuotaMinutes - 1)
        if (shouldRefresh) {
          cachedYoutubeMinutes = ShieldStore.getTodayYoutubeMinutes(this)
          lastUsageCheckAt = now
        }
        if (cachedYoutubeMinutes >= config.dailyQuotaMinutes) {
          kickToHome("Kuota YouTube hari ini habis.", now)
          return
        }
      }

      // 3. Cek Blokir YouTube Shorts Permanen.
      if (config.blockShorts && isViewingShorts(root)) {
        if (now - lastBackAt >= 700L) {
          lastBackAt = now
          performGlobalAction(GLOBAL_ACTION_BACK)
        }
      }
    } catch (_: Exception) {
      // Hindari crash jika window YouTube keburu tertutup saat transisi UI Android 15.
    }
  }

  override fun onInterrupt() {
    // Tidak ada state khusus yang perlu dibersihkan saat service diinterupsi sistem.
  }

  private fun kickToHome(toastMessage: String, now: Long) {
    if (now - lastHomeKickAt >= 1_000L) {
      lastHomeKickAt = now
      performGlobalAction(GLOBAL_ACTION_HOME)
    }
    if (now - lastToastAt >= 2_500L) {
      lastToastAt = now
      mainHandler.post {
        try {
          Toast.makeText(applicationContext, toastMessage, Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
          // Abaikan jika ROM memblokir toast latar belakang
        }
      }
    }
  }

  private fun isViewingShorts(root: AccessibilityNodeInfo): Boolean {
    for (viewId in shortsViewIds) {
      val matches = root.findAccessibilityNodeInfosByViewId(viewId)
      if (matches.any { it.isVisibleToUser }) {
        return true
      }
    }

    // Cek juga tab bawah "Shorts" yang sedang aktif/terpilih.
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.addLast(root)
    var inspected = 0

    while (queue.isNotEmpty() && inspected < 250) {
      val node = queue.removeFirst()
      inspected++

      if (node.isVisibleToUser && node.isSelected && hasShortsTabLabel(node)) {
        return true
      }

      for (i in 0 until node.childCount) {
        val child = node.getChild(i) ?: continue
        queue.addLast(child)
      }
    }
    return false
  }

  private fun hasShortsTabLabel(node: AccessibilityNodeInfo): Boolean {
    if (matchesShortsTabText(node.contentDescription) || matchesShortsTabText(node.text)) {
      return true
    }
    for (i in 0 until node.childCount) {
      val child = node.getChild(i) ?: continue
      if (matchesShortsTabText(child.contentDescription) || matchesShortsTabText(child.text)) {
        return true
      }
    }
    return false
  }

  private fun matchesShortsTabText(raw: CharSequence?): Boolean {
    val label = raw?.toString()?.trim() ?: return false
    return label.equals("Shorts", ignoreCase = true) ||
      label.startsWith("Shorts,", ignoreCase = true) ||
      label.equals("Tab Shorts", ignoreCase = true)
  }
}
