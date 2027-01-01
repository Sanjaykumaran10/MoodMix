package com.sanjay.moodmix;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Only encrypted ASCII backup envelopes cross the file bridge. No storage permission. */
final class BackupFiles {
    private static final int SAVE=1711, OPEN=1712, MAX=17*1024*1024, CHUNK=65536;
    private final MainActivity host;
    private StringBuilder write;
    private String read;
    private boolean picker=false, working=false, disposed=false;
    BackupFiles(MainActivity host){this.host=host;}
    synchronized boolean begin(){
        if(disposed||picker||working||!host.backupAccessible())return false;
        write=new StringBuilder();read=null;return true;
    }
    synchronized boolean append(String part){
        if(disposed||picker||working||!host.backupAccessible()||write==null||part==null||part.length()>CHUNK||write.length()+part.length()>MAX)return false;
        // The portable JSON envelope contains only ASCII.
        for(int i=0;i<part.length();i++)if(part.charAt(i)>127)return false;
        write.append(part);return true;
    }
    synchronized int readLength(){return !disposed&&host.backupAccessible()&&read!=null?read.length():0;}
    synchronized String readChunk(int offset){
        if(disposed||!host.backupAccessible()||read==null||offset<0||offset>=read.length())return null;
        return read.substring(offset,Math.min(offset+CHUNK,read.length()));
    }
    synchronized void clear(){if(!picker&&!working){write=null;read=null;}}
    synchronized void dispose(){disposed=true;write=null;read=null;}
    void choose(boolean save){
        synchronized(this){
            if(disposed||picker||working||!host.backupAccessible()||(save&&(write==null||write.length()==0))){
                host.backupEvent("error","Backup file operation unavailable.");return;
            }
            if(!save){write=null;read=null;}
            picker=true;
        }
        try{
            Intent intent=new Intent(save?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(save?"application/octet-stream":"*/*");
            intent.addFlags(save?Intent.FLAG_GRANT_WRITE_URI_PERMISSION:Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if(save)intent.putExtra(Intent.EXTRA_TITLE,"MoodMix-"+new SimpleDateFormat("yyyy-MM-dd-HHmmss",Locale.US).format(new Date())+".moodmix");
            host.startActivityForResult(intent,save?SAVE:OPEN);
        }catch(Exception e){synchronized(this){picker=false;write=null;read=null;}host.backupEvent("error","File picker unavailable.");}
    }
    boolean result(int request,int code,Intent data){
        if(request!=SAVE&&request!=OPEN)return false;
        final Uri uri=data==null?null:data.getData();
        final boolean saving=request==SAVE;
        final String payload;
        synchronized(this){
            picker=false;
            if(disposed)return true;
            if(code!=Activity.RESULT_OK||uri==null){write=null;read=null;host.backupEvent("cancel","Backup operation cancelled.");return true;}
            if(saving&&write==null){host.backupEvent("error","Export was interrupted. Create a new backup.");return true;}
            if(!"content".equals(uri.getScheme())){write=null;read=null;host.backupEvent("error","Unsupported file location.");return true;}
            payload=saving?write.toString():null;write=null;read=null;working=true;
        }
        new Thread(new Runnable(){public void run(){
            String event="error",message="Could not "+(saving?"save":"read")+" the backup file.";
            try{
                if(saving){
                    try(OutputStream out=host.getContentResolver().openOutputStream(uri,"w")){
                        if(out==null)throw new java.io.IOException("No output");
                        byte[] bytes=payload.getBytes(StandardCharsets.US_ASCII);
                        out.write(bytes);out.flush();
                    }
                    event="saved";message="Encrypted backup saved.";
                }else{
                    ByteArrayOutputStream buffer=new ByteArrayOutputStream();
                    try(InputStream in=host.getContentResolver().openInputStream(uri)){
                        if(in==null)throw new java.io.IOException("No input");
                        byte[] chunk=new byte[CHUNK];int n;
                        while((n=in.read(chunk))!=-1){
                            if(n==0)continue;
                            if(buffer.size()+n>MAX)throw new java.io.IOException("Backup too large");
                            for(int i=0;i<n;i++)if((chunk[i]&0x80)!=0)throw new java.io.IOException("Invalid envelope");
                            buffer.write(chunk,0,n);
                        }
                    }
                    if(buffer.size()==0)throw new java.io.IOException("Empty file");
                    synchronized(BackupFiles.this){if(!disposed)read=new String(buffer.toByteArray(),StandardCharsets.US_ASCII);}
                    event="read";message="";
                }
            }catch(Exception e){
                if(saving)try{DocumentsContract.deleteDocument(host.getContentResolver(),uri);}catch(Exception ignored){}
            }catch(OutOfMemoryError e){message="Backup too large for this device.";}
            synchronized(BackupFiles.this){working=false;if(disposed)return;}
            host.backupEvent(event,message);
        }},"MoodMix-backup").start();
        return true;
    }
}
