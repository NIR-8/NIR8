package com.nir8.ascend

import android.Manifest
import android.app.Activity
import android.app.AppOpsManager
import android.app.AlertDialog
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.app.usage.UsageStatsManager
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.util.Locale
import kotlin.math.*

class MainActivity : Activity(), LocationListener {
    private lateinit var root: LinearLayout
    private lateinit var status: TextView
    private lateinit var distanceText: TextView
    private lateinit var dpm: DevicePolicyManager
    private lateinit var admin: ComponentName
    private lateinit var prefs: android.content.SharedPreferences
    private lateinit var locationManager: LocationManager
    private var distanceMeters = 0.0
    private var lastFix: Location? = null
    private var tracking = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        dpm = getSystemService(DEVICE_POLICY_SERVICE) as DevicePolicyManager
        admin = ComponentName(this, AscendAdminReceiver::class.java)
        prefs = getSharedPreferences("ascend", MODE_PRIVATE)
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        buildUi()
        handleIntent(intent)
        if (dpm.isDeviceOwnerApp(packageName) && prefs.getString("upi_package", null) != null && hasUsageAccess()) {
            startMonitoring()
            if (prefs.getBoolean("strict", false)) activateStrictMode()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(i: Intent?) {
        if (i?.getBooleanExtra("LOCK_NOW", false) == true) {
            activateStrictMode()
            i.removeExtra("LOCK_NOW")
        }
    }

    private fun buildUi() {
        val scroll = ScrollView(this)
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 28, 24, 28)
            setBackgroundColor(0xFF0B1016.toInt())
        }
        scroll.addView(root)
        setContentView(scroll)

        val title = TextView(this).apply {
            text = "NIR8  ASCEND"
            textSize = 27f
            setTextColor(0xFFF2F4F7.toInt())
            typeface = Typeface.DEFAULT_BOLD
        }
        root.addView(title)
        root.addView(TextView(this).apply {
            text = "DISCIPLINE IS FREEDOM"
            textSize = 11f
            letterSpacing = 0.18f
            setTextColor(0xFF9AA8B6.toInt())
            setPadding(0, 4, 0, 22)
        })
        status = addText("Checking device protection…", 16f, true)
        distanceText = addText("Run distance: 0 / 1,000 m", 15f, false)

        addButton("Open installed apps (normal mode)") { openNormalApps() }
        addButton("1. Choose your UPI app") { chooseUpiApp() }
        addButton("2. Grant app-usage access") {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        }
        addButton("3. Set ASCEND as the home screen") { setAsHome() }
        addButton("Start protection monitoring") { startMonitoring() }
        addButton("Enter strict mode now") { activateStrictMode() }
        addButton("Open allowed UPI app") { openSelectedUpi() }
        addButton("Open phone / emergency dialler") { openDialer() }
        addButton("Start 1 km GPS run to unlock") { beginRun() }
        addButton("Emergency recovery — release lock") { emergencyRelease() }

        root.addView(TextView(this).apply {
            text = "Strict mode allows only ASCEND, your selected UPI app and phone/emergency calling. If you are injured, ill, or GPS is unreliable, use Emergency recovery instead of running."
            textSize = 13f
            setTextColor(0xFFB8C4CF.toInt())
            setPadding(0, 22, 0, 8)
        })
        refreshStatus()
    }

    private fun addText(value: String, size: Float, bold: Boolean): TextView {
        return TextView(this).also {
            it.text = value
            it.textSize = size
            it.setTextColor(0xFFE4EAF0.toInt())
            if (bold) it.typeface = Typeface.DEFAULT_BOLD
            it.setPadding(0, 8, 0, 10)
            root.addView(it)
        }
    }

    private fun addButton(label: String, action: () -> Unit) {
        val b = Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 14f
            setOnClickListener { action() }
        }
        root.addView(b, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = 7 })
    }

    private fun refreshStatus() {
        val owner = dpm.isDeviceOwnerApp(packageName)
        val locked = prefs.getBoolean("strict", false)
        val upi = prefs.getString("upi_package", null)
        status.text = when {
            !owner -> "SETUP REQUIRED · Device Owner is not active"
            locked -> "STRICT MODE ACTIVE · Only calls, selected UPI and ASCEND"
            upi == null -> "READY · Select one UPI app to finish setup"
            else -> "PROTECTION READY · UPI: ${appLabel(upi)}"
        }
        distanceText.text = "Run distance: ${distanceMeters.roundToInt()} / 1,000 m"
    }


    private fun openNormalApps() {
        if (prefs.getBoolean("strict", false)) {
            Toast.makeText(this, "Other apps return after the 1 km unlock or emergency recovery.", Toast.LENGTH_LONG).show()
            return
        }
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(intent, PackageManager.MATCH_ALL)
            .filter { it.activityInfo.packageName != packageName }
            .distinctBy { it.activityInfo.packageName }
            .sortedBy { it.loadLabel(packageManager).toString().lowercase(Locale.getDefault()) }
        if (apps.isEmpty()) return
        val labels = apps.map { it.loadLabel(packageManager).toString() }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Installed apps")
            .setItems(labels) { _, which ->
                val pkg = apps[which].activityInfo.packageName
                packageManager.getLaunchIntentForPackage(pkg)?.let { startActivity(it) }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun chooseUpiApp() {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(intent, PackageManager.MATCH_ALL)
            .filter { it.activityInfo.packageName != packageName }
            .distinctBy { it.activityInfo.packageName }
            .sortedBy { it.loadLabel(packageManager).toString().lowercase(Locale.getDefault()) }
        if (apps.isEmpty()) return
        val labels = apps.map { "${it.loadLabel(packageManager)}  (${it.activityInfo.packageName})" }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Choose the one UPI app to allow")
            .setItems(labels) { _, which ->
                val pkg = apps[which].activityInfo.packageName
                prefs.edit().putString("upi_package", pkg).apply()
                refreshStatus()
                Toast.makeText(this, "${appLabel(pkg)} selected", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun setAsHome() {
        if (!requireOwner()) return
        val filter = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addCategory(Intent.CATEGORY_DEFAULT)
        }
        dpm.addPersistentPreferredActivity(admin, filter, ComponentName(this, MainActivity::class.java))
        Toast.makeText(this, "ASCEND is now the persistent home screen", Toast.LENGTH_LONG).show()
        refreshStatus()
    }

    private fun startMonitoring() {
        if (!requireOwner()) return
        if (!hasUsageAccess()) {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            Toast.makeText(this, "Enable usage access for NIR8 ASCEND, then return here.", Toast.LENGTH_LONG).show()
            return
        }
        if (prefs.getString("upi_package", null) == null) {
            chooseUpiApp()
            return
        }
        try {
            startForegroundService(Intent(this, MonitorService::class.java))
            Toast.makeText(this, "Protection monitoring started", Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Could not start monitoring: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = getSystemService(APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun requireOwner(): Boolean {
        if (!dpm.isDeviceOwnerApp(packageName)) {
            AlertDialog.Builder(this)
                .setTitle("Device Owner setup required")
                .setMessage("After a factory reset, install ASCEND and run this command from a computer with USB debugging enabled:\n\nadb shell dpm set-device-owner com.nir8.ascend/.AscendAdminReceiver\n\nDo not reset your phone until you have backed up your data.")
                .setPositiveButton("OK", null).show()
            return false
        }
        return true
    }

    private fun allowedPackages(): Array<String> {
        val allowed = linkedSetOf(packageName)
        prefs.getString("upi_package", null)?.let { allowed.add(it) }
        val dial = packageManager.resolveActivity(Intent(Intent.ACTION_DIAL), PackageManager.MATCH_DEFAULT_ONLY)
            ?.activityInfo?.packageName
        if (dial != null) allowed.add(dial)
        listOf("com.android.phone", "com.android.server.telecom", "com.android.systemui", "com.android.incallui", "com.google.android.dialer", "com.android.dialer").forEach {
            try { packageManager.getPackageInfo(it, 0); allowed.add(it) } catch (_: Exception) {}
        }
        return allowed.toTypedArray()
    }

    private fun activateStrictMode() {
        if (!requireOwner()) return
        if (prefs.getString("upi_package", null) == null) {
            Toast.makeText(this, "Choose your UPI app first.", Toast.LENGTH_LONG).show()
            chooseUpiApp()
            return
        }
        try {
            dpm.setLockTaskPackages(admin, allowedPackages())
            dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS)
            prefs.edit().putBoolean("strict", true).apply()
            dpm.setStatusBarDisabled(admin, true)
            if (!isInLockTaskMode()) startLockTask()
            refreshStatus()
        } catch (e: Exception) {
            prefs.edit().putBoolean("strict", false).apply()
            Toast.makeText(this, "Strict mode could not start: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun isInLockTaskMode(): Boolean =
        (getSystemService(ACTIVITY_SERVICE) as android.app.ActivityManager).lockTaskModeState != android.app.ActivityManager.LOCK_TASK_MODE_NONE

    private fun openSelectedUpi() {
        val pkg = prefs.getString("upi_package", null)
        if (pkg == null) { chooseUpiApp(); return }
        val launch = packageManager.getLaunchIntentForPackage(pkg)
        if (launch == null) Toast.makeText(this, "Selected app is not installed.", Toast.LENGTH_LONG).show()
        else startActivity(launch)
    }

    private fun openDialer() {
        try { startActivity(Intent(Intent.ACTION_DIAL)) }
        catch (_: Exception) { Toast.makeText(this, "Phone dialler unavailable.", Toast.LENGTH_LONG).show() }
    }

    private fun beginRun() {
        if (!prefs.getBoolean("strict", false)) {
            Toast.makeText(this, "Strict mode is not active.", Toast.LENGTH_SHORT).show()
            return
        }
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), 81)
            return
        }
        distanceMeters = 0.0
        lastFix = null
        tracking = true
        distanceText.text = "Run distance: 0 / 1,000 m"
        try {
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 1f, this, Looper.getMainLooper())
            Toast.makeText(this, "GPS run started. Move safely; stop if unwell.", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            tracking = false
            Toast.makeText(this, "GPS unavailable. Use emergency recovery if needed.", Toast.LENGTH_LONG).show()
        }
    }

    override fun onLocationChanged(location: Location) {
        if (!tracking || location.accuracy > 25f) return
        val previous = lastFix
        if (previous != null) {
            val seconds = (location.time - previous.time) / 1000.0
            val segment = previous.distanceTo(location).toDouble()
            val speed = if (seconds > 0) segment / seconds else 99.0
            if (seconds in 0.5..5.0 && segment in 1.0..25.0 && speed in 0.7..5.0) {
                distanceMeters += segment
            }
        }
        lastFix = location
        distanceText.text = "Run distance: ${distanceMeters.roundToInt()} / 1,000 m"
        if (distanceMeters >= 1000.0) {
            tracking = false
            locationManager.removeUpdates(this)
            releaseStrictMode()
            Toast.makeText(this, "1 km completed. Normal access restored.", Toast.LENGTH_LONG).show()
        }
    }

    private fun releaseStrictMode() {
        tracking = false
        try { locationManager.removeUpdates(this) } catch (_: Exception) {}
        prefs.edit().putBoolean("strict", false).apply()
        if (dpm.isDeviceOwnerApp(packageName)) {
            try {
                dpm.setStatusBarDisabled(admin, false)
                dpm.setLockTaskPackages(admin, arrayOf(packageName))
            } catch (_: Exception) {}
        }
        try { stopLockTask() } catch (_: Exception) {}
        refreshStatus()
    }

    private fun emergencyRelease() {
        AlertDialog.Builder(this)
            .setTitle("Emergency recovery")
            .setMessage("This immediately restores normal phone access without requiring a run. Use it for injury, illness, GPS failure or a genuine emergency.")
            .setNegativeButton("Keep strict mode", null)
            .setPositiveButton("Release now") { _, _ ->
                releaseStrictMode()
                Toast.makeText(this, "Emergency recovery complete.", Toast.LENGTH_LONG).show()
            }.show()
    }

    private fun appLabel(pkg: String): String = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) { pkg }

    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}

    override fun onPause() { super.onPause() }
    override fun onDestroy() {
        if (tracking) try { locationManager.removeUpdates(this) } catch (_: Exception) {}
        super.onDestroy()
    }
}
