package dev.suatone.daily

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Only opt-in widget content and reminder times are cached here. */
object DailyPlan {
    const val OPEN_WEEK = "dev.suatone.daily.WEEK"
    const val OPEN_AGENDA = "dev.suatone.daily.AGENDA"
    const val NOTIFY = "dev.suatone.daily.REMINDER"
    const val WIDGET = "dev.suatone.daily.UPDATE"
    private const val channelId = "daily.schedule"
    private const val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    fun prefs(c:Context)=c.getSharedPreferences("daily-plan",Context.MODE_PRIVATE)

    fun save(c:Context, notify:Boolean, widget:Boolean, reminders:List<*>, items:List<*>) {
        val times = if(!notify) emptyList() else reminders.mapNotNull {
            ((it as? Map<*,*>)?.get("at") as? Number)?.toLong()
        }.sorted().distinct().take(60)
        val events = JSONArray()
        if(widget)for(entry in items.take(70)){
            val v=entry as? Map<*,*> ?: continue
            val start=(v["start"] as? Number)?.toLong() ?: continue
            val end=(v["end"] as? Number)?.toLong() ?: continue
            if(end<=start) continue
            events.put(JSONObject().put("start",start).put("end",end)
                .put("kind",v["kind"].toString().take(3))
                .put("title",v["title"].toString().take(180))
                .put("location",v["location"].toString().take(120)))
        }
        prefs(c).edit().putBoolean("notify",notify).putBoolean("widget",widget)
            .putString("times",JSONArray(times).toString()).putString("events",events.toString()).apply()
        if(!notify)c.getSystemService(NotificationManager::class.java).cancel(220)
        refresh(c,false)
    }

    fun launcher(c:Context,action:String):PendingIntent = PendingIntent.getActivity(c,0,
        Intent(c,MainActivity::class.java).setAction(action).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),flags)

    fun exact(c:Context)=Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    private fun alarm(c:Context,action:String,at:Long?) {
        val manager=c.getSystemService(AlarmManager::class.java)
        val request=PendingIntent.getBroadcast(c,0,Intent(c,DailyReceiver::class.java).setAction(action),flags)
        manager.cancel(request)
        if(at==null)return
        if(action==NOTIFY){
            if(exact(c))try{
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,request)
                return
            }catch(_:SecurityException){ /* permission may have changed since the check */ }
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,request)
        }else manager.set(AlarmManager.RTC,at,request)
    }

    fun refresh(c:Context,delivering:Boolean) {
        val p=prefs(c)
        val now=System.currentTimeMillis()
        val times=JSONArray(p.getString("times","[]") ?: "[]")
        val remaining=JSONArray()
        var alert=false
        if(p.getBoolean("notify",false))for(i in 0 until times.length()){
            val t=times.optLong(i)
            if(t>now)remaining.put(t)
            else if(delivering&&now-t<15*60*1000L)alert=true
        }
        if(alert)post(c)
        if(remaining.length()!=times.length())p.edit().putString("times",remaining.toString()).apply()
        alarm(c,NOTIFY,if(remaining.length()>0)remaining.getLong(0) else null)
        updateWidget(c)
    }

    @SuppressLint("MissingPermission")
    private fun post(c:Context) {
        if(Build.VERSION.SDK_INT>=33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return
        val nm=c.getSystemService(NotificationManager::class.java)
        if(!nm.areNotificationsEnabled())return
        val builder=if(Build.VERSION.SDK_INT>=26){
            nm.createNotificationChannel(NotificationChannel(channelId,"日程提醒",NotificationManager.IMPORTANCE_DEFAULT))
            Notification.Builder(c,channelId)
        }else @Suppress("DEPRECATION") Notification.Builder(c)
        nm.notify(220,builder.setSmallIcon(R.drawable.ic_reminder)
            .setContentTitle("深理日常").setContentText("有一项日程需要查看")
            .setContentIntent(launcher(c,OPEN_AGENDA)).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).build())
    }

    fun updateWidget(c:Context) {
        val manager=AppWidgetManager.getInstance(c)
        val ids=manager.getAppWidgetIds(ComponentName(c,ScheduleWidget::class.java))
        if(ids.isEmpty()){alarm(c,WIDGET,null);return}
        val view=RemoteViews(c.packageName,R.layout.schedule_widget)
        val now=System.currentTimeMillis()
        val enabled=prefs(c).getBoolean("widget",false)
        val entries=JSONArray(prefs(c).getString("events","[]") ?: "[]")
        val upcoming=if(enabled)(0 until entries.length()).mapNotNull{entries.optJSONObject(it)}
            .filter{it.optLong("end")>now} else emptyList()
        val next=upcoming.firstOrNull()
        val date=SimpleDateFormat("M月d日 E",Locale.CHINA).apply{timeZone=TimeZone.getTimeZone("Asia/Shanghai")}
        val time=SimpleDateFormat("HH:mm",Locale.CHINA).apply{timeZone=TimeZone.getTimeZone("Asia/Shanghai")}
        var change:Long?=null
        if(next!=null){
            val start=next.optLong("start")
            val end=next.optLong("end")
            val caption=(if(start<=now)"进行中" else next.optString("kind"))+"  ·  "+date.format(Date(start))
            val detail=time.format(Date(start))+"–"+time.format(Date(end))+"   "+next.optString("location")
            view.setTextViewText(R.id.widget_caption,caption)
            view.setTextViewText(R.id.widget_title,next.optString("title"))
            view.setTextViewText(R.id.widget_detail,detail)
            change=if(start>now)start else end
        }else{
            view.setTextViewText(R.id.widget_caption,"深理日常")
            view.setTextViewText(R.id.widget_title,if(enabled)"暂无后续课表" else "下一节课")
            view.setTextViewText(R.id.widget_detail,if(enabled)"打开应用更新课表" else "在「我的」中开启小组件")
        }
        view.setOnClickPendingIntent(R.id.widget_root,launcher(c,OPEN_WEEK))
        val following=upcoming.getOrNull(1)
        for(id in ids){
            val opts=manager.getAppWidgetOptions(id)
            val portrait=c.resources.configuration.orientation==android.content.res.Configuration.ORIENTATION_PORTRAIT
            val h=opts.getInt(if(portrait) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
            @Suppress("DEPRECATION")
            val item=if(Build.VERSION.SDK_INT>=28)RemoteViews(view) else view.clone()
            if(following!=null&&h>=156*c.resources.configuration.fontScale.coerceAtLeast(1f)){
                val nextTime=Date(following.optLong("start"))
                val line=(if(nextTime.time<(next?.optLong("end")?:0L))"重叠  ·  " else "之后  ·  ")+date.format(nextTime)+"  "+time.format(nextTime)+"\n"+following.optString("title")
                item.setTextViewText(R.id.widget_after,line)
                item.setViewVisibility(R.id.widget_after, View.VISIBLE)
            }else item.setViewVisibility(R.id.widget_after,View.GONE)
            manager.updateAppWidget(id,item)
        }
        alarm(c,WIDGET,change)
    }
}
class DailyReceiver: BroadcastReceiver() {
    override fun onReceive(c:Context,intent:Intent) {
        if(intent.action==DailyPlan.WIDGET)DailyPlan.updateWidget(c)
        else DailyPlan.refresh(c,intent.action==DailyPlan.NOTIFY)
    }
}
class ScheduleWidget: AppWidgetProvider() {
    override fun onUpdate(c:Context,manager:AppWidgetManager,ids:IntArray)=DailyPlan.updateWidget(c)
    override fun onAppWidgetOptionsChanged(c:Context,manager:AppWidgetManager,id:Int,options:Bundle)=DailyPlan.updateWidget(c)
    override fun onDisabled(c:Context)=DailyPlan.updateWidget(c)
}
