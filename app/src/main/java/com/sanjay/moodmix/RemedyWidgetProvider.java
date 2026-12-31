package com.sanjay.moodmix;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

public final class RemedyWidgetProvider extends AppWidgetProvider {
    static void render(Context c,AppWidgetManager manager,int id){
        String[] r=WidgetData.dailyRemedy(c);
        RemoteViews views=new RemoteViews(c.getPackageName(),R.layout.widget_remedy);
        views.setTextViewText(R.id.remedy_feeling,r[0]);views.setTextViewText(R.id.remedy_text,r[1]);
        views.setOnClickPendingIntent(R.id.remedy_root,WidgetData.open(c,WidgetData.REMEDY,id,null));
        manager.updateAppWidget(id,views);
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){for(int id:ids)render(c,manager,id);}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager manager,int id,Bundle options){render(c,manager,id);}
    @Override public void onReceive(Context c,Intent intent){
        String a=intent.getAction();
        if(Intent.ACTION_DATE_CHANGED.equals(a)||Intent.ACTION_TIMEZONE_CHANGED.equals(a)||Intent.ACTION_TIME_CHANGED.equals(a)){
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            onUpdate(c,manager,manager.getAppWidgetIds(new ComponentName(c,RemedyWidgetProvider.class)));
        }else super.onReceive(c,intent);
    }
}
