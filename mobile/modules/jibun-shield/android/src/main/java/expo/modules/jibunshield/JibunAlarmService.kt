package expo.modules.jibunshield

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

class JibunAlarmService : Service() {
  companion object {
    const val ACTION_START = "expo.modules.jibunshield.ACTION_START_ALARM"
    const val ACTION_STOP = "expo.modules.jibunshield.ACTION_STOP_ALARM"
    const val EXTRA_ALARM_TITLE = "alarm_title"

    private const val CHANNEL_ID = "jibun_brutal_alarm_v1"
    private const val NOTIFICATION_ID = 9401
  }

  private var mediaPlayer: MediaPlayer? = null
  private var vibrator: Vibrator? = null
  private var audioFocusRequest: AudioFocusRequest? = null
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopAlarmPlayback()
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }

    val active = ShieldStore.getActiveAlarmMap(this)
    val alarmId = intent?.getStringExtra(JibunAlarmReceiver.EXTRA_ALARM_ID)
      ?: (active?.get("id") as? String)
      ?: "default"
    val alarmTitle = intent?.getStringExtra(EXTRA_ALARM_TITLE)
      ?: (active?.get("title") as? String)
      ?: "Alarm Jibun Aktif"

    ensureNotificationChannel()

    val ringUri = Uri.parse("jibun://alarm-ring?id=${Uri.encode(alarmId)}")
    val launchIntent = Intent(Intent.ACTION_VIEW, ringUri).apply {
      `package` = packageName
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_NO_USER_ACTION
      )
    }
    val resolvedIntent = if (packageManager.resolveActivity(launchIntent, 0) != null) {
      launchIntent
    } else {
      packageManager.getLaunchIntentForPackage(packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      } ?: launchIntent
    }

    val fullScreenPendingIntent = PendingIntent.getActivity(
      this,
      9402,
      resolvedIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val notification = Notification.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(alarmTitle)
      .setContentText("Ketuk untuk menyelesaikan misi dan mematikan alarm.")
      .setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setContentIntent(fullScreenPendingIntent)
      .setFullScreenIntent(fullScreenPendingIntent, true)
      .build()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    acquireCpuWakeLock()
    startAlarmPlayback()

    return START_STICKY
  }

  override fun onDestroy() {
    stopAlarmPlayback()
    releaseCpuWakeLock()
    super.onDestroy()
  }

  private fun ensureNotificationChannel() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return

    val channel = NotificationChannel(
      CHANNEL_ID,
      "Alarm Brutal Jibun",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Alarm layar penuh dengan misi wajib untuk membangun disiplin."
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
      // Suara & getar diputar langsung lewat MediaPlayer USAGE_ALARM + Vibrator nonstop.
      setSound(null, null)
      enableVibration(false)
    }
    nm.createNotificationChannel(channel)
  }

  private fun startAlarmPlayback() {
    stopAlarmPlayback()
    startAlarmAudio()
    startNonstopVibration()
  }

  private fun startAlarmAudio() {
    val attrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    try {
      val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attrs)
        .build()
      audioManager?.requestAudioFocus(req)
      audioFocusRequest = req
    } catch (_: Exception) {
      // Tetap lanjutkan playback meski request audio focus ditolak sistem.
    }

    val candidates = listOfNotNull(
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    )

    for (uri in candidates) {
      val player = MediaPlayer()
      try {
        player.setAudioAttributes(attrs)
        player.setDataSource(this, uri)
        player.isLooping = true
        player.prepare()
        player.start()
        mediaPlayer = player
        return
      } catch (_: Exception) {
        try {
          player.release()
        } catch (_: Exception) {
          // Abaikan cleanup gagal
        }
      }
    }
  }

  private fun startNonstopVibration() {
    val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    } ?: return

    if (!vib.hasVibrator()) return
    vibrator = vib

    val effect = VibrationEffect.createWaveform(longArrayOf(0L, 800L, 350L, 800L, 350L), 0)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val vibAttrs = VibrationAttributes.Builder()
          .setUsage(VibrationAttributes.USAGE_ALARM)
          .build()
        vib.vibrate(effect, vibAttrs)
      } else {
        @Suppress("DEPRECATION")
        val audioAttrs = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        @Suppress("DEPRECATION")
        vib.vibrate(effect, audioAttrs)
      }
    } catch (_: Exception) {
      try {
        vib.vibrate(effect)
      } catch (_: Exception) {
        // Abaikan jika getar gagal
      }
    }
  }

  private fun stopAlarmPlayback() {
    mediaPlayer?.let { player ->
      try {
        if (player.isPlaying) player.stop()
      } catch (_: Exception) {}
      try {
        player.reset()
      } catch (_: Exception) {}
      try {
        player.release()
      } catch (_: Exception) {}
    }
    mediaPlayer = null

    audioFocusRequest?.let { req ->
      try {
        (getSystemService(Context.AUDIO_SERVICE) as? AudioManager)?.abandonAudioFocusRequest(req)
      } catch (_: Exception) {}
    }
    audioFocusRequest = null

    vibrator?.let { vib ->
      try {
        vib.cancel()
      } catch (_: Exception) {}
    }
    vibrator = null
  }

  private fun acquireCpuWakeLock() {
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      if (wakeLock?.isHeld == true) return
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jibun:alarm_service").apply {
        setReferenceCounted(false)
        // Batas keamanan maksimal 15 menit bila pengguna sama sekali tidak merespons.
        acquire(15 * 60_000L)
      }
    } catch (_: Exception) {
      wakeLock = null
    }
  }

  private fun releaseCpuWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {}
    wakeLock = null
  }
}
