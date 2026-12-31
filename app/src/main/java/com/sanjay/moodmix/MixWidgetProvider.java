package com.sanjay.moodmix;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

public final class MixWidgetProvider extends AppWidgetProvider {
    static void render(Context c,AppWidgetManager manager,int widgetId,boolean shuffle){
        if(widgetId==AppWidgetManager.INVALID_APPWIDGET_ID)return;
        WidgetData.Idea a=WidgetData.select(c,widgetId,shuffle);
        RemoteViews views=new RemoteViews(c.getPackageName(),R.layout.widget_mix);
        views.setTextViewText(R.id.mix_title,a==null?"No ideas match your filters.":a.title);
        views.setTextViewText(R.id.mix_meta,a==null?"Open MoodMix to change filters.":a.category+" · "+a.minutes+" min");
        views.setOnClickPendingIntent(R.id.mix_shuffle,WidgetData.shuffle(c,widgetId));
        views.setOnClickPendingIntent(R.id.mix_open,WidgetData.open(c,WidgetData.MIX,widgetId,a==null?null:a.id));
        views.setOnClickPendingIntent(R.id.mix_root,WidgetData.open(c,WidgetData.MIX,widgetId,a==null?null:a.id));
        manager.updateAppWidget(widgetId,views);
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){for(int id:ids)render(c,manager,id,false);}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager manager,int id,Bundle options){render(c,manager,id,false);}
    @Override public void onDeleted(Context c,int[] ids){for(int id:ids)WidgetData.remove(c,id);}
    @Override public void onReceive(Context c,Intent i){
        if(WidgetData.ACTION_SHUFFLE.equals(i.getAction())){
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            int id=i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID);
            AppWidgetProviderInfo info=manager.getAppWidgetInfo(id);
            if(info!=null&&new ComponentName(c,MixWidgetProvider.class).equals(info.provider))render(c,manager,id,true);
        }else if(Intent.ACTION_DATE_CHANGED.equals(i.getAction())||Intent.ACTION_TIMEZONE_CHANGED.equals(i.getAction())||Intent.ACTION_TIME_CHANGED.equals(i.getAction())){
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            onUpdate(c,manager,manager.getAppWidgetIds(new ComponentName(c,MixWidgetProvider.class)));
        }else super.onReceive(c,i);
    }
}
