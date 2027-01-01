package com.sanjay.moodmix;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.UUID;

/** Non-exported, per-capture URI grant to the system camera app. */
public final class CaptureProvider extends ContentProvider {
    private static String authority(Context context) { return context.getPackageName() + ".capture"; }
    static Uri create(Context context) throws Exception {
        File dir = new File(context.getCacheDir(), "moodmix-capture");
        if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("Cannot create temporary directory");
        // Delete abandoned temporary captures. Photos saved by the user live in IndexedDB.
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) if (System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
        File file = new File(dir, UUID.randomUUID().toString() + ".jpg");
        if (!file.createNewFile()) throw new java.io.IOException("Cannot create temporary capture");
        return Uri.parse("content://" + authority(context) + "/photo/" + file.getName());
    }
    static File resolve(Context context, Uri uri) throws FileNotFoundException {
        if (uri == null || !authority(context).equals(uri.getAuthority()) || uri.getPathSegments().size()!=2
                || !"photo".equals(uri.getPathSegments().get(0))) throw new FileNotFoundException();
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches("[a-f0-9-]{36}\\.jpg"))throw new FileNotFoundException();
        File file = new File(new File(context.getCacheDir(),"moodmix-capture"),name);
        if (!file.isFile()) throw new FileNotFoundException();
        return file;
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return "image/jpeg";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        return ParcelFileDescriptor.open(resolve(getContext(),uri),ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] columns,String selection,String[] args,String sort){
        try{
            File f=resolve(getContext(),uri);
            String[] projection=columns!=null?columns:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
            MatrixCursor cursor=new MatrixCursor(projection);Object[] row=new Object[projection.length];
            for(int i=0;i<projection.length;i++)row[i]=OpenableColumns.DISPLAY_NAME.equals(projection[i])?f.getName():OpenableColumns.SIZE.equals(projection[i])?f.length():null;
            cursor.addRow(row);return cursor;
        }catch(FileNotFoundException e){return null;}
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues values,String selection,String[] args){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String selection,String[] args){throw new UnsupportedOperationException();}
}
