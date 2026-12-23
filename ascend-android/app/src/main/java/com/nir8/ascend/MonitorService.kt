package com.nir8.ascend

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MonitorService : Service() {
    private val executor = Executors.newSingleThreadScheduledExecutor()
    private var lastQuery = System.currentTimeMillis() - 10_000
    private val browsers = setOf("com.opera.browser", "com.microsoft.emmx", "com.microsoft.edge")

    override fun onCreate() {
        super.onCreate()
        val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel("ascend_monitor", "ASCEND protection", NotificationManager.IMPORTANCE_LOW))
        }
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(this, "ascend_monitor")
            .setContentTitle("NIR8 ASCEND is protecting your focus")
            .setContentText("Browser use is monitored on this device.")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentIntent(open)
            .setOngoing(true)
            .build()
        startForeground(701, notification)
        executor.scheduleWithFixedDelay({ inspectUsage() }, 0, 2, TimeUnit.SECONDS)
    }

    private fun inspectUsage() {
        try {
            val prefs = getSharedPreferences("ascend", MODE_PRIVATE)
            if (prefs.getBoolean("strict", false)) return
            val usm = getSystemService(USAGE_STATS_SERVICE) as UsageStatsManager
            val now = System.currentTimeMillis()
            val events = usm.queryEvents(lastQuery, now)
            lastQuery = now
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND && event.packageName in browsers) {
                    prefs.edit().putBoolean("strict", true).apply()
                    val lock = Intent(this, MainActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        putExtra("LOCK_NOW", true)
                    }
                    startActivity(lock)
                    break
                }
            }
        } catch (_: Exception) { }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onDestroy() { executor.shutdownNow(); super.onDestroy() }
}
