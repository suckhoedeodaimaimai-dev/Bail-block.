package __BELL_PACKAGE__

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.net.Uri
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.Calendar

private const val PREFS = "bell_clock_settings"
private const val KEY_ENABLED = "enabled"
private const val KEY_BELL = "bell_id"
private const val KEY_AUDIO_CHANNEL = "audio_channel"
private const val KEY_SPEECH_LANGUAGE = "speech_language"
private const val KEY_START_HOUR = "start_hour"
private const val KEY_END_HOUR = "end_hour"
private const val ALARM_ACTION = "space.manus.bellclock.ACTION_HOURLY_CHIME"
private const val CHANNEL_ID = "hourly_bell_clock"

class BellClockPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(BellClockModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

class BellClockModule(private val appContext: ReactApplicationContext) : ReactContextBaseJavaModule(appContext) {
  override fun getName() = "BellClock"

  private fun hasAccess(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    val manager = appContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return manager.canScheduleExactAlarms()
  }

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) {
    promise.resolve(hasAccess())
  }

  @ReactMethod
  fun getSettings(promise: Promise) {
    val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val map = Arguments.createMap()
    map.putBoolean("enabled", prefs.getBoolean(KEY_ENABLED, false))
    map.putString("bellId", prefs.getString(KEY_BELL, "grandfather"))
    map.putString("audioChannel", prefs.getString(KEY_AUDIO_CHANNEL, "alarm"))
    map.putString("speechLanguage", prefs.getString(KEY_SPEECH_LANGUAGE, "en"))
    map.putInt("startHour", prefs.getInt(KEY_START_HOUR, 0).coerceIn(0, 23))
    map.putInt("endHour", prefs.getInt(KEY_END_HOUR, 23).coerceIn(0, 23))
    map.putBoolean("exactAlarmAllowed", hasAccess())
    promise.resolve(map)
  }

  @ReactMethod
  fun openExactAlarmSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
          data = Uri.parse("package:${appContext.packageName}")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        appContext.startActivity(intent)
      }
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("EXACT_ALARM_SETTINGS", "Không mở được cài đặt báo thức chính xác.", error)
    }
  }

  @ReactMethod
  fun setEnabled(enabled: Boolean, promise: Promise) {
    val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!enabled) {
      prefs.edit().putBoolean(KEY_ENABLED, false).apply()
      BellClockScheduler.cancel(appContext)
      val result = Arguments.createMap()
      result.putBoolean("enabled", false)
      result.putBoolean("exactAlarmAllowed", hasAccess())
      promise.resolve(result)
      return
    }
    val allowed = hasAccess()
    val result = Arguments.createMap()
    result.putBoolean("enabled", allowed)
    result.putBoolean("exactAlarmAllowed", allowed)
    if (allowed) {
      prefs.edit().putBoolean(KEY_ENABLED, true).apply()
      BellClockScheduler.scheduleNextHour(appContext)
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun setBellId(bellId: String, promise: Promise) {
    val safeId = if (bellId in setOf("grandfather", "brass", "wood", "soft", "big_ben")) bellId else "grandfather"
    appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_BELL, safeId).apply()
    promise.resolve(null)
  }

  @ReactMethod
  fun setAudioChannel(channel: String, promise: Promise) {
    val safeChannel = if (channel in setOf("media", "ringtone", "alarm")) channel else "alarm"
    appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit().putString(KEY_AUDIO_CHANNEL, safeChannel).apply()
    promise.resolve(null)
  }

  @ReactMethod
  fun setSpeechLanguage(language: String, promise: Promise) {
    val safeLanguage = if (language in setOf("en", "vi")) language else "en"
    appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit().putString(KEY_SPEECH_LANGUAGE, safeLanguage).apply()
    promise.resolve(null)
  }

  @ReactMethod
  fun setScheduleWindow(startHour: Int, endHour: Int, promise: Promise) {
    if (startHour !in 0..23 || endHour !in 0..23) {
      promise.reject("INVALID_SCHEDULE_WINDOW", "Giờ bắt đầu và kết thúc phải nằm trong khoảng 0 đến 23.")
      return
    }
    val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.edit().putInt(KEY_START_HOUR, startHour).putInt(KEY_END_HOUR, endHour).apply()
    if (prefs.getBoolean(KEY_ENABLED, false)) BellClockScheduler.scheduleNextHour(appContext)
    promise.resolve(null)
  }
}

object BellClockScheduler {
  fun scheduleNextHour(context: Context) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return
    val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) return

    val now = System.currentTimeMillis()
    val next = Calendar.getInstance().apply {
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      if (timeInMillis <= now) add(Calendar.HOUR_OF_DAY, 1)
    }
    val startHour = prefs.getInt(KEY_START_HOUR, 0).coerceIn(0, 23)
    val endHour = prefs.getInt(KEY_END_HOUR, 23).coerceIn(0, 23)
    var eligible = false
    for (ignored in 0 until 48) {
      val hour = next.get(Calendar.HOUR_OF_DAY)
      val isWithinWindow = if (startHour <= endHour) {
        hour in startHour..endHour
      } else {
        hour >= startHour || hour <= endHour
      }
      if (isWithinWindow) {
        eligible = true
        break
      }
      next.add(Calendar.HOUR_OF_DAY, 1)
    }
    if (!eligible) return
    val alarmIntent = Intent(context, BellClockReceiver::class.java).setAction(ALARM_ACTION)
    val pending = PendingIntent.getBroadcast(
      context,
      1200,
      alarmIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val showIntent = launchIntent?.let {
      PendingIntent.getActivity(context, 1201, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    manager.setAlarmClock(AlarmManager.AlarmClockInfo(next.timeInMillis, showIntent), pending)
  }

  fun cancel(context: Context) {
    val intent = Intent(context, BellClockReceiver::class.java).setAction(ALARM_ACTION)
    val pending = PendingIntent.getBroadcast(
      context,
      1200,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pending)
  }
}

class BellClockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return
    when (intent?.action) {
      ALARM_ACTION -> {
        val serviceIntent = Intent(context, BellRingService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(serviceIntent)
        else context.startService(serviceIntent)
        BellClockScheduler.scheduleNextHour(context)
      }
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      Intent.ACTION_MY_PACKAGE_REPLACED -> BellClockScheduler.scheduleNextHour(context)
    }
  }
}

class BellRingService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var strikeCount = 0
  private var strikesPlayed = 0
  private var finishing = false
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (finishing || strikeCount > 0) return START_NOT_STICKY
    createNotificationChannel()
    val notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle("Bell Clock — báo giờ")
        .setContentText("Đang gõ chuông và sẽ đọc giờ sau khi kết thúc.")
        .setCategory(Notification.CATEGORY_ALARM)
        .setOngoing(true)
        .build()
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle("Bell Clock — báo giờ")
        .setContentText("Đang gõ chuông và sẽ đọc giờ sau khi kết thúc.")
        .setOngoing(true)
        .build()
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(1202, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(1202, notification)
    }
    val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:hourly-bell")
      .apply { acquire(90_000L) }

    val hour24 = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    strikeCount = hour24 % 12
    if (strikeCount == 0) strikeCount = 12
    strikesPlayed = 0
    playNextStrike()
    return START_NOT_STICKY
  }

  private fun playNextStrike() {
    if (strikesPlayed >= strikeCount) {
      speakHour(Calendar.getInstance().get(Calendar.HOUR_OF_DAY))
      return
    }
    val bellId = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_BELL, "grandfather") ?: "grandfather"
    val resourceId = resources.getIdentifier(bellId, "raw", packageName)
    strikesPlayed += 1
    if (resourceId == 0) {
      handler.postDelayed({ playNextStrike() }, 500)
      return
    }
    try {
      player?.release()
      val current = MediaPlayer()
      player = current
      current.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(selectedAudioUsage())
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      )
      current.setOnCompletionListener { finished ->
        finished.release()
        if (player === finished) player = null
        handler.postDelayed({ playNextStrike() }, 650)
      }
      current.setOnErrorListener { failed, _, _ ->
        failed.release()
        if (player === failed) player = null
        handler.postDelayed({ playNextStrike() }, 650)
        true
      }
      current.setOnPreparedListener { prepared -> prepared.start() }
      resources.openRawResourceFd(resourceId).use { descriptor ->
        current.setDataSource(descriptor.fileDescriptor, descriptor.startOffset, descriptor.length)
      }
      current.prepareAsync()
    } catch (_: Exception) {
      player?.release()
      player = null
      handler.postDelayed({ playNextStrike() }, 650)
    }
  }

  private fun speakHour(hour24: Int) {
    val hour12 = if (hour24 % 12 == 0) 12 else hour24 % 12
    val speechLanguage = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getString(KEY_SPEECH_LANGUAGE, "en")
    if (speechLanguage == "vi") {
      playVoiceClip(listOf("hour_vi_$hour24"), 0)
      return
    }
    val clips = mutableListOf<String>()
    when (hour24) {
      6 -> clips.add("greeting_morning")
      13 -> clips.add("greeting_afternoon")
      0 -> clips.add("greeting_night")
    }
    clips.add("hour_$hour12")
    clips.add(if (hour24 < 12) "am" else "pm")
    playVoiceClip(clips, 0)
  }

  private fun playVoiceClip(clips: List<String>, index: Int) {
    if (index >= clips.size) {
      finishRing()
      return
    }
    val resourceId = resources.getIdentifier(clips[index], "raw", packageName)
    if (resourceId == 0) {
      handler.post { playVoiceClip(clips, index + 1) }
      return
    }
    try {
      player?.release()
      val current = MediaPlayer()
      player = current
      current.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(selectedAudioUsage())
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      current.setOnCompletionListener { finished ->
        finished.release()
        if (player === finished) player = null
        handler.post { playVoiceClip(clips, index + 1) }
      }
      current.setOnErrorListener { failed, _, _ ->
        failed.release()
        if (player === failed) player = null
        handler.post { playVoiceClip(clips, index + 1) }
        true
      }
      current.setOnPreparedListener { prepared -> prepared.start() }
      resources.openRawResourceFd(resourceId).use { descriptor ->
        current.setDataSource(descriptor.fileDescriptor, descriptor.startOffset, descriptor.length)
      }
      current.prepareAsync()
    } catch (_: Exception) {
      player?.release()
      player = null
      handler.post { playVoiceClip(clips, index + 1) }
    }
  }

  private fun finishRing() {
    if (finishing) return
    finishing = true
    player?.release()
    player = null
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE) else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  private fun selectedAudioUsage(): Int {
    return when (getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_AUDIO_CHANNEL, "alarm")) {
      "media" -> AudioAttributes.USAGE_MEDIA
      "ringtone" -> AudioAttributes.USAGE_NOTIFICATION_RINGTONE
      else -> AudioAttributes.USAGE_ALARM
    }
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val channel = NotificationChannel(CHANNEL_ID, "Chuông báo giờ", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Hiển thị khi chuỗi chuông và lời đọc giờ đang phát."
        setSound(null, null)
      }
      manager.createNotificationChannel(channel)
    }
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    player?.release()
    player = null
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
    super.onDestroy()
  }
}
