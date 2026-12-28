package dev.suatone.daily

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.CalendarContract
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class MainActivity : FlutterActivity() {
    private val fileOpen = 510
    private val fileSave = 511
    private val notifyRequest = 512
    private var pendingFile: MethodChannel.Result? = null
    private var pendingPermission: MethodChannel.Result? = null
    private var outgoing: ByteArray? = null
    private var channel: MethodChannel? = null
    private var pendingLaunch: String? = null
    private var institute: InstituteReader? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        pendingLaunch = destination(intent)
        super.onCreate(savedInstanceState)
    }

    private fun destination(intent: Intent?) = when (intent?.action) {
        DailyPlan.OPEN_AGENDA -> "agenda"
        DailyPlan.OPEN_WEEK -> "schedule"
        else -> null
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val action = destination(intent) ?: return
        if (channel == null) pendingLaunch = action else channel?.invokeMethod("launch",action)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "dev.suatone.daily/device")
        channel!!.setMethodCallHandler { call, result ->
            try {
                when (call.method) {
                    "institute" -> {
                        val reader = institute ?: InstituteReader(assets).also { institute = it }
                        reader.load(call.arguments as? String ?: "", result)
                    }
                    "cancelInstitute" -> {
                        institute?.cancel()
                        result.success(null)
                    }
                    "state" -> {
                        val prefs = DailyPlan.prefs(this)
                        result.success(mapOf("launch" to pendingLaunch,
                            "exact" to DailyPlan.exact(this),
                            "notify" to (prefs.getBoolean("notify",false) && canNotify()),
                            "widget" to prefs.getBoolean("widget",false)))
                        pendingLaunch = null
                    }
                    "exact" -> {
                        if(Build.VERSION.SDK_INT<31)result.success(true)
                        else result.success(startSafely(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:$packageName"))))
                    }
                    "permission" -> {
                        if (Build.VERSION.SDK_INT >= 33 &&
                            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            if (pendingPermission != null) result.success(false) else {
                                pendingPermission = result
                                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),notifyRequest)
                            }
                        } else result.success(canNotify())
                    }
                    "open" -> {
                        val url = Uri.parse(call.arguments as String)
                        if (url.scheme !in listOf("http","https") || url.host.isNullOrBlank() || url.userInfo != null) {
                            result.success(false)
                        } else result.success(startSafely(Intent(Intent.ACTION_VIEW,url).addCategory(Intent.CATEGORY_BROWSABLE)))
                    }
                    "file","export" -> document(call,result)
                    "calendar" -> result.success(calendar(call))
                    "schedule" -> {
                        DailyPlan.save(this, call.argument<Boolean>("notify") == true && canNotify(),
                            call.argument<Boolean>("widget") == true, call.argument<List<*>>("reminders") ?: emptyList<Any>(),
                            call.argument<List<*>>("items") ?: emptyList<Any>())
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            } catch (_: Exception) {
                result.error("device","操作失败，请检查设备权限或稍后重试。",null)
            }
        }
    }
    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        institute?.close()
        institute = null
        channel?.setMethodCallHandler(null)
        channel = null
        super.cleanUpFlutterEngine(flutterEngine)
    }

    private fun canNotify(): Boolean =
        getSystemService(NotificationManager::class.java).areNotificationsEnabled()

    private fun startSafely(intent: Intent) = try {
        startActivity(intent)
        true
    } catch (_: Exception) { false }

    private fun calendar(call: MethodCall): Boolean {
        val allDay = call.argument<Boolean>("allDay") == true
        val day = SimpleDateFormat("yyyy-MM-dd",Locale.US).apply { timeZone=TimeZone.getTimeZone("UTC") }
        val start = if (allDay) day.parse(call.argument<String>("date")!!)?.time else call.argument<Number>("start")?.toLong()
        val end = if (allDay) day.parse(call.argument<String>("endDate")!!)?.time?.plus(86400000L) else call.argument<Number>("end")?.toLong()
        if(start == null || end == null || end<=start)return false
        return startSafely(Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(CalendarContract.Events.TITLE,call.argument<String>("title"))
            .putExtra(CalendarContract.Events.EVENT_LOCATION,call.argument<String>("location"))
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,start)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME,end)
            .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY,allDay)
            .putExtra(CalendarContract.Events.EVENT_TIMEZONE,if(allDay)"UTC" else "Asia/Shanghai"))
    }

    @Suppress("DEPRECATION")
    private fun document(call: MethodCall,result: MethodChannel.Result) {
        if (pendingFile != null) { result.error("busy","请先完成当前文件操作。",null);return }
        val importing = call.method == "file"
        val intent = Intent(if(importing)Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
        if (importing) {
            intent.type = "*/*"
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,call.argument<Boolean>("multiple")==true)
        } else {
            val name = (call.argument<String>("name") ?: "导出文件").substringAfterLast('/').substringAfterLast('\\').take(170)
            intent.type = when(name.substringAfterLast('.').lowercase()) {
              "ics" -> "text/calendar"
              "json" -> "application/json"
              "pdf" -> "application/pdf"
              "csv" -> "text/csv"
              "txt" -> "text/plain"
              else -> "application/octet-stream"
            }
            intent.putExtra(Intent.EXTRA_TITLE,name)
            outgoing = call.argument<ByteArray>("bytes")
            if (outgoing == null || outgoing!!.size > 33554432) {
                outgoing = null
                result.error("file","文件为空或过大。",null)
                return
            }
        }
        pendingFile = result
        try {
            startActivityForResult(intent,if(importing)fileOpen else fileSave)
        } catch (_: Exception) {
            pendingFile = null
            outgoing = null
            result.error("unavailable","本机没有可用的文档选择器。",null)
        }
    }

    @Deprecated("Flutter's embedding forwards activity results through this callback.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if(requestCode !in listOf(fileOpen,fileSave)){
            super.onActivityResult(requestCode,resultCode,data)
            return
        }
        val result = pendingFile ?: return
        val bytes = outgoing
        pendingFile = null
        outgoing = null
        if (requestCode == fileOpen) {
            val files = mutableListOf<String>()
            if(resultCode == Activity.RESULT_OK) {
                fun append(uri: Uri?) { if (uri?.scheme == "content")files.add(uri.toString()) }
                append(data?.data)
                data?.clipData?.let { clip -> for(i in 0 until clip.itemCount)append(clip.getItemAt(i).uri) }
            }
            result.success(files.distinct().take(120))
            return
        }
        val uri=data?.data
        if(resultCode != Activity.RESULT_OK || uri?.scheme != "content" || bytes == null) { result.success(false);return }
        Thread {
            val saved = runCatching {
                requireNotNull(contentResolver.openOutputStream(uri,"wt")).use { it.write(bytes) }
            }.isSuccess
            runOnUiThread {
                if(saved)result.success(true) else result.error("write","未能写入文件。",null)
            }
        }.start()
    }

    override fun onRequestPermissionsResult(requestCode:Int,permissions:Array<out String>,grantResults:IntArray) {
        if(requestCode!=notifyRequest) {
            super.onRequestPermissionsResult(requestCode,permissions,grantResults)
            return
        }
        pendingPermission?.success(grantResults.firstOrNull()==PackageManager.PERMISSION_GRANTED && canNotify())
        pendingPermission=null
    }
}
