package com.sanjay.moodmix;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetData {
    static final String MIX="mix", REMEDY="remedy";
    static final String ACTION_OPEN="com.sanjay.moodmix.OPEN_WIDGET";
    static final String KIND="widgetKind", IDEA="widgetIdea";
    static final String ACTION_SHUFFLE="com.sanjay.moodmix.SHUFFLE_WIDGET";
    private static final String PREFS="moodmix_widgets";
    private static final String POOL="pool";
    private static final Random RANDOM=new Random();
    static final class Idea{
        final String id,title,category;final int minutes;
        Idea(String id,String title,String cat,int minutes){this.id=id;this.title=title;this.category=cat;this.minutes=minutes;}
    }
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);}
    private static String categoryName(String id){
        switch(id){case "Move":return "Movement";case "Creative":return "Creativity";case "Reset":return "Relaxation";
            case "Explore":return "Adventure";case "Organize":return "Productivity";case "Play":return "Fun";case "Build":return "Side projects";default:return id;}
    }
    private static ArrayList<Idea> parsePool(String json)throws Exception{
        JSONArray a=new JSONArray(json);ArrayList<Idea> out=new ArrayList<>();
        for(int i=0;i<a.length();i++){
            JSONObject o=a.getJSONObject(i);String id=o.getString("id"),title=o.getString("title"),cat=o.getString("category");int m=o.getInt("m");
            if(!id.matches("a[a-zA-Z0-9_]+")||title.isEmpty()||title.length()>160||cat.length()>40||m<1||m>180)continue;
            out.add(new Idea(id,title,cat,m));
        }return out;
    }
    static ArrayList<Idea> getPool(Context c){
        SharedPreferences p=prefs(c);
        if(p.contains(POOL)){
            try{
                String value=p.getString(POOL,"[]");
                if(value.startsWith(SecureStore.PREFIX)){String plain=SecureStore.open(value,"widget-pool");return plain==null?new ArrayList<>():parsePool(plain);}
                // Convert old cached suggestions; discard custom titles rather than expose them on the launcher.
                ArrayList<Idea> ideas=parsePool(value);String encrypted=SecureStore.seal(serializePool(ideas),"widget-pool");
                if(encrypted!=null)p.edit().putString(POOL,encrypted).commit();
                return ideas;
            }catch(Exception ignored){return new ArrayList<>();}
        }
        ArrayList<Idea> out=new ArrayList<>();String cat="";int index=0;
        try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getAssets().open("activities.txt"),"UTF-8"))){
            String line;while((line=reader.readLine())!=null){line=line.trim();if(line.isEmpty()||line.startsWith("#"))continue;
                String[] tokens=line.split("\\|",4);if(tokens.length==1){cat=tokens[0];continue;}if(tokens.length==4){index++;out.add(new Idea("a"+index,tokens[3],categoryName(cat),Integer.parseInt(tokens[0])));}}
        }catch(Exception ignored){}
        return out;
    }
    private static String serializePool(ArrayList<Idea> pool)throws Exception{
        JSONArray array=new JSONArray();for(Idea idea:pool){JSONObject item=new JSONObject();item.put("id",idea.id);item.put("title",idea.title);item.put("category",idea.category);item.put("m",idea.minutes);array.put(item);}return array.toString();
    }
    static synchronized void sync(Context c,String json){
        if(json==null||json.length()>600000)return;
        try{
            String clean=serializePool(parsePool(json));
            SharedPreferences p=prefs(c);
            String old=p.getString(POOL,"");
            if(old.startsWith(SecureStore.PREFIX)&&clean.equals(SecureStore.open(old,"widget-pool")))return;
            String encrypted=SecureStore.seal(clean,"widget-pool");
            if(encrypted==null||!p.edit().putString(POOL,encrypted).commit())return;
            refresh(c);
        }catch(Exception ignored){}
    }
    static void refresh(Context c){
        AppWidgetManager manager=AppWidgetManager.getInstance(c);
        int[] ids=manager.getAppWidgetIds(new ComponentName(c,MixWidgetProvider.class));
        for(int id:ids)MixWidgetProvider.render(c,manager,id,false);
    }
    static Idea select(Context c,int widgetId,boolean shuffle){
        ArrayList<Idea> pool=getPool(c);SharedPreferences p=prefs(c);String key="pick_"+widgetId,dayKey="day_"+widgetId,current=p.getString(key,"");
        Calendar now=Calendar.getInstance();int today=now.get(Calendar.YEAR)*366+now.get(Calendar.DAY_OF_YEAR);
        if(pool.isEmpty()){p.edit().remove(key).remove(dayKey).apply();return null;}
        Idea selected=null;for(Idea idea:pool)if(idea.id.equals(current)){selected=idea;break;}
        if(!shuffle&&selected!=null&&p.getInt(dayKey,-1)==today)return selected;
        if(selected!=null&&pool.size()>1)pool.remove(selected);
        Idea choice=pool.get(RANDOM.nextInt(pool.size()));p.edit().putString(key,choice.id).putInt(dayKey,today).apply();return choice;
    }
    static void remove(Context c,int widgetId){prefs(c).edit().remove("pick_"+widgetId).remove("day_"+widgetId).apply();}
    static String[] dailyRemedy(Context c){
        Calendar now=Calendar.getInstance();
        try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getAssets().open("remedies.json"),"UTF-8"))){
            StringBuilder json=new StringBuilder();String line;
            while((line=reader.readLine())!=null)json.append(line);
            JSONArray all=new JSONArray(json.toString());
            int index=(now.get(Calendar.YEAR)*366+now.get(Calendar.DAY_OF_YEAR))%all.length();
            JSONArray r=all.getJSONArray(index);
            String prompt=r.length()>5?r.getString(5):"If you’re "+r.getString(1).toLowerCase(java.util.Locale.ROOT);
            return new String[]{prompt,r.getString(2)};
        }catch(Exception ignored){return new String[]{"If you’re confused","Write down your thoughts."};}
    }
    static PendingIntent open(Context c,String kind,int widgetId,String idea){
        Intent i=new Intent(c,MainActivity.class).setAction(ACTION_OPEN)
            .setData(Uri.parse("moodmix://widget/"+kind+"/"+widgetId))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(KIND,kind).putExtra(IDEA,idea==null?"":idea);
        return PendingIntent.getActivity(c,widgetId,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent shuffle(Context c,int widgetId){
        Intent i=new Intent(c,MixWidgetProvider.class).setAction(ACTION_SHUFFLE)
            .setData(Uri.parse("moodmix://shuffle/"+widgetId)).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,widgetId);
        return PendingIntent.getBroadcast(c,widgetId,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
}
