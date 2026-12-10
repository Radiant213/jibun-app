package expo.modules.jibunshield

import android.accessibilityservice.AccessibilityService
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import java.util.ArrayDeque
import java.util.Locale

class JibunShieldAccessibilityService : AccessibilityService() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val sensitiveSettingsKeywords = listOf(
    "aksesibilitas",
    "accessibility",
    "paksa berhenti",
    "force stop",
    "hapus instalan",
    "uninstall",
    "gunakan jibun",
    "use jibun",
    "nonaktifkan",
    "disable"
  )

  // HANYA ID player layar penuh Shorts (bukan rak carousel reel_shelf / reel_item di Beranda).
  private val fullscreenShortsViewIds = listOf(
    "com.google.android.youtube:id/reel_watch_player",
    "com.google.android.youtube:id/reel_player_page_container",
    "com.google.android.youtube:id/shorts_player_view_pager"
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
      val config = ShieldStore.loadConfig(this)
      val now = System.currentTimeMillis()

      // Anti-tamper Pengaturan Android saat Strict Lock aktif,
      // namun izinkan penuh bila Mode M-Banking (bankModeUntil) masih berjalan.
      if (eventPkg == ShieldStore.SETTINGS_PACKAGE || rootPkg == ShieldStore.SETTINGS_PACKAGE) {
        if (now < config.strictLockUntil && now >= config.bankModeUntil && isTamperingJibunSettings(root)) {
          val endFormatted = ShieldStore.formatStrictLockEndTime(config.strictLockUntil)
          ShieldStore.recordBlockEvent(this, "Strict Lock: Pengaturan Jibun dikunci")
          kickWithLockScreen(
            badge = "STRICT LOCK AKTIF",
            title = "Pengaturan Jibun Dikunci",
            message = "Mode Kunci Ketat aktif sampai $endFormatted. Pengaturan Jibun dikunci.",
            now = now
          )
        }
        return
      }

      if (rootPkg != ShieldStore.YOUTUBE_PACKAGE) {
        return
      }

      // Lewati pemblokiran YouTube jika Pintu Darurat 10 menit sedang aktif.
      if (now < config.emergencyUnlockUntil) {
        return
      }

      // 1. Cek Mode Jam Tidur (prioritas tertinggi).
      if (config.bedtimeEnabled && ShieldStore.isWithinBedtime(config.bedtimeStart, config.bedtimeEnd)) {
        ShieldStore.recordBlockEvent(this, "Mode Jam Tidur (${config.bedtimeStart}–${config.bedtimeEnd})")
        kickWithLockScreen(
          badge = "MODE JAM TIDUR",
          title = "Waktunya Tidur",
          message = "Waktunya Tidur — Terkunci sampai ${config.bedtimeEnd}.",
          now = now
        )
        return
      }

      // 2. Cek Kuota Harian Penuh YouTube + tembak notifikasi 75% & 90% langsung dari Kotlin.
      if (config.blockFullYoutube && ShieldStore.isUsageAccessGranted(this)) {
        val shouldRefresh = (lastUsageCheckAt == 0L) || (now - lastUsageCheckAt >= 15_000L)
        if (shouldRefresh) {
          cachedYoutubeMinutes = ShieldStore.getTodayYoutubeMinutes(this)
          lastUsageCheckAt = now
          maybeNotifyQuotaThreshold(cachedYoutubeMinutes, config.dailyQuotaMinutes)
        }

        if (cachedYoutubeMinutes >= config.dailyQuotaMinutes) {
          ShieldStore.recordBlockEvent(
            this,
            "Kuota YouTube Habis ($cachedYoutubeMinutes/${config.dailyQuotaMinutes} mnt)"
          )
          kickWithLockScreen(
            badge = "KUOTA HARIAN HABIS",
            title = "Kuota YouTube Habis",
            message = "Pemakaian YouTube hari ini sudah mencapai batas ${config.dailyQuotaMinutes} menit.",
            now = now
          )
          return
        }
      }

      // 3. Cek Blokir YouTube Shorts Permanen — hanya saat player fullscreen benar-benar tampil >= 55% layar.
      if (config.blockShorts && isViewingFullscreenShorts(root)) {
        if (now - lastBackAt >= 1_350L) {
          lastBackAt = now
          ShieldStore.recordBlockEvent(this, "Shorts Player Diblokir")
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

  private fun maybeNotifyQuotaThreshold(usedMinutes: Int, quotaMinutes: Int) {
    if (quotaMinutes <= 0 || usedMinutes <= 0) return
    val pct = (usedMinutes * 100) / quotaMinutes
    if (pct >= 100 || pct < 75) return

    val level = if (pct >= 90) 90 else 75
    if (!ShieldStore.shouldSendYoutubeQuotaAlert(this, level)) return

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channelId = "jibun_quota_alerts"
      val channel = NotificationChannel(
        channelId,
        "Peringatan Kuota YouTube",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Peringatan saat penggunaan YouTube mendekati batas kuota harian."
      }
      nm.createNotificationChannel(channel)

      val title = if (level == 90) {
        "Kuota YouTube Hampir Habis (90%)"
      } else {
        "Pengingat Kuota YouTube (75%)"
      }
      val body = "Terpakai $usedMinutes dari $quotaMinutes menit hari ini. Siap-siap berhenti!"

      val notification = Notification.Builder(this, channelId)
        .setSmallIcon(android.R.drawable.ic_dialog_alert)
        .setContentTitle(title)
        .setContentText(body)
        .setAutoCancel(true)
        .build()

      nm.notify(if (level == 90) 4190 else 4175, notification)
      ShieldStore.markYoutubeQuotaAlertSent(this, level)
    } catch (_: Exception) {
      // Abaikan kegagalan notifikasi latar belakang agar accessibility service tetap stabil.
    }
  }

  private fun kickWithLockScreen(badge: String, title: String, message: String, now: Long) {
    if (now - lastHomeKickAt >= 1_000L) {
      lastHomeKickAt = now
      performGlobalAction(GLOBAL_ACTION_HOME)

      try {
        val lockIntent = Intent(this, JibunBlockActivity::class.java).apply {
          addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
              Intent.FLAG_ACTIVITY_CLEAR_TOP or
              Intent.FLAG_ACTIVITY_SINGLE_TOP
          )
          putExtra(JibunBlockActivity.EXTRA_BADGE, badge)
          putExtra(JibunBlockActivity.EXTRA_TITLE, title)
          putExtra(JibunBlockActivity.EXTRA_MESSAGE, message)
        }
        startActivity(lockIntent)
      } catch (_: Exception) {
        // Fallback ke Toast di bawah jika ROM membatasi launch activity.
      }
    }

    if (now - lastToastAt >= 2_500L) {
      lastToastAt = now
      mainHandler.post {
        try {
          Toast.makeText(applicationContext, message, Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
          // Abaikan jika ROM memblokir toast latar belakang
        }
      }
    }
  }

  private fun getScreenDimensions(): Pair<Int, Int> {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager
      val bounds = wm?.currentWindowMetrics?.bounds
      if (bounds != null && bounds.width() > 0 && bounds.height() > 0) {
        return bounds.width() to bounds.height()
      }
    }
    val dm = resources.displayMetrics
    return dm.widthPixels.coerceAtLeast(1) to dm.heightPixels.coerceAtLeast(1)
  }

  private fun isViewingFullscreenShorts(root: AccessibilityNodeInfo): Boolean {
    val (screenWidth, screenHeight) = getScreenDimensions()
    val minPlayerHeight = (screenHeight * 0.55f).toInt()
    val minVisibleWidth = (screenWidth * 0.40f).toInt()
    val rect = Rect()

    for (viewId in fullscreenShortsViewIds) {
      val matches = root.findAccessibilityNodeInfosByViewId(viewId)
      for (node in matches) {
        if (!node.isVisibleToUser) continue
        node.getBoundsInScreen(rect)

        val visibleLeft = rect.left.coerceAtLeast(0)
        val visibleTop = rect.top.coerceAtLeast(0)
        val visibleRight = rect.right.coerceAtMost(screenWidth)
        val visibleBottom = rect.bottom.coerceAtMost(screenHeight)

        val visibleWidth = (visibleRight - visibleLeft).coerceAtLeast(0)
        val visibleHeight = (visibleBottom - visibleTop).coerceAtLeast(0)

        if (rect.height() >= minPlayerHeight &&
          visibleHeight >= minPlayerHeight &&
          visibleWidth >= minVisibleWidth
        ) {
          return true
        }
      }
    }
    return false
  }

  private fun isTamperingJibunSettings(root: AccessibilityNodeInfo): Boolean {
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.addLast(root)
    var inspected = 0
    var hasJibun = false
    var hasSensitive = false

    while (queue.isNotEmpty() && inspected < 350) {
      val node = queue.removeFirst()
      inspected++

      val text = node.text?.toString()?.lowercase(Locale.ROOT)
      val desc = node.contentDescription?.toString()?.lowercase(Locale.ROOT)

      if (text != null) {
        if (!hasJibun && text.contains("jibun")) hasJibun = true
        if (!hasSensitive && sensitiveSettingsKeywords.any { text.contains(it) }) hasSensitive = true
      }
      if (desc != null) {
        if (!hasJibun && desc.contains("jibun")) hasJibun = true
        if (!hasSensitive && sensitiveSettingsKeywords.any { desc.contains(it) }) hasSensitive = true
      }

      if (hasJibun && hasSensitive) {
        return true
      }

      for (i in 0 until node.childCount) {
        val child = node.getChild(i) ?: continue
        queue.addLast(child)
      }
    }
    return false
  }
}
