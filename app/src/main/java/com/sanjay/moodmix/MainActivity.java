package com.sanjay.moodmix;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.widget.Toast;
import android.content.Intent;
import android.content.ClipData;
import android.provider.MediaStore;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Color;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.HapticFeedbackConstants;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.net.Uri;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;

public final class MainActivity extends Activity {
    private WebView web;
    private FrameLayout root;
    private static final int PHOTO_REQUEST=1702;
    private Uri cameraUri;
    private boolean pickingPhoto=false;
    private boolean ready=false;
    private String queuedPhoto=null;
    private String queuedWidget=null;
    private static final String ORIGIN = "https://moodmix.local";
    private static final String PRIVACY_POLICY_URL = "https://portfolio-psi-six-95.vercel.app/moodmix/privacy.html";
    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        if(bundle!=null){String u=bundle.getString("captureUri");if(u!=null)cameraUri=Uri.parse(u);pickingPhoto=bundle.getBoolean("pickingPhoto");}
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                root.setPadding(i.left, i.top, i.right, i.bottom);
                return insets;
            }});
            root.requestApplyInsets();
        }
        setBars(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setBlockNetworkLoads(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view,String url){
                if((ORIGIN+"/index.html").equals(url)){ready=true;if(queuedPhoto!=null){web.evaluateJavascript(queuedPhoto,null);queuedPhoto=null;}if(queuedWidget!=null){web.evaluateJavascript(queuedWidget,null);queuedWidget=null;}}
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().equals(ORIGIN + "/index.html");
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !url.equals(ORIGIN + "/index.html");
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return localResponse(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return localResponse(Uri.parse(url));
            }
        });
        handleWidgetIntent(getIntent());
        web.loadUrl(ORIGIN + "/index.html");
    }

    private WebResourceResponse localResponse(Uri uri) {
        if ("https".equals(uri.getScheme()) && "moodmix.local".equals(uri.getHost())
                && uri.getPort() == -1 && uri.getQuery() == null) {
            String path = uri.getPath();
            String type = null;
            if ("/index.html".equals(path)) type = "text/html";
            if ("/style.css".equals(path)) type = "text/css";
            if ("/app.js".equals(path) || "/activities.js".equals(path) || "/remedies.js".equals(path) || "/memories.js".equals(path) || "/widgets.js".equals(path) || "/privacy.js".equals(path)) type = "application/javascript";
            if (type != null) {
                try {
                    InputStream stream = getAssets().open(path.substring(1));
                    HashMap<String,String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-store");
                    headers.put("Content-Security-Policy","default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; font-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'");
                    return new WebResourceResponse(type,"UTF-8",200,"OK",headers,stream);
                } catch (Exception ignored) {}
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }
    private void setBars(boolean dark) {
        int bg = Color.parseColor(dark ? "#17171F" : "#F7F5EF");
        int nav = Color.parseColor(dark ? "#22222C" : "#FFFCF6");
        root.setBackgroundColor(bg);
        web.setBackgroundColor(bg);
        getWindow().setStatusBarColor(Build.VERSION.SDK_INT >= 35 ? Color.TRANSPARENT : bg);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 35 ? Color.TRANSPARENT : nav);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if(c != null) c.setSystemBarsAppearance(dark ? 0 : WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (!dark && Build.VERSION.SDK_INT>=26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }
    private void launchPhoto(boolean camera){
        if(pickingPhoto)return;
        try{
            Intent intent;
            if(camera){
                cameraUri=CaptureProvider.create(this);
                intent=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                intent.putExtra(MediaStore.EXTRA_OUTPUT,cameraUri);
                intent.setClipData(ClipData.newRawUri("MoodMix photo",cameraUri));
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            }else{
                cameraUri=null;intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("image/*");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            pickingPhoto=true;startActivityForResult(intent,PHOTO_REQUEST);
        }catch(Exception e){pickingPhoto=false;cleanupCamera(cameraUri);cameraUri=null;sendPhoto(null,camera?"Camera unavailable. Try choosing a photo instead.":"Photo picker unavailable.");}
    }
    @Override protected void onSaveInstanceState(Bundle out){
        if(cameraUri!=null)out.putString("captureUri",cameraUri.toString());
        out.putBoolean("pickingPhoto",pickingPhoto);super.onSaveInstanceState(out);
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=PHOTO_REQUEST)return;
        pickingPhoto=false;
        final Uri captured=cameraUri;cameraUri=null;
        if(code!=RESULT_OK){cleanupCamera(captured);sendPhoto(null,"");return;}
        final Uri selected=captured!=null?captured:(data!=null?data.getData():null);
        final Bitmap thumbnail=captured!=null&&data!=null&&data.getExtras()!=null&&data.getExtras().get("data") instanceof Bitmap?(Bitmap)data.getExtras().get("data"):null;
        new Thread(new Runnable(){public void run(){
            try {
                String photo=encodePhoto(selected,thumbnail);
                sendPhoto(photo,null);
            }catch(Exception e){sendPhoto(null,"Couldn't read this photo. Choose a different image.");}
            catch(OutOfMemoryError e){sendPhoto(null,"This photo is too large. Try a smaller image.");}
            finally{cleanupCamera(captured);}
        }}).start();
    }
    private String encodePhoto(Uri uri,Bitmap fallback)throws Exception{
        Bitmap image=null;
        if(uri!=null){
            try{
                BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
                try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,opts);}
                if(opts.outWidth<=0||opts.outHeight<=0)throw new java.io.IOException("Unreadable photo");
                int sample=1;while(Math.max(opts.outWidth,opts.outHeight)/sample>2800)sample*=2;
                opts.inJustDecodeBounds=false;opts.inSampleSize=sample;
                try(InputStream in=getContentResolver().openInputStream(uri)){image=BitmapFactory.decodeStream(in,null,opts);}
                if(image!=null&&Build.VERSION.SDK_INT>=24){
                    try(InputStream in=getContentResolver().openInputStream(uri)){
                        int orient=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,ExifInterface.ORIENTATION_NORMAL);
                        Matrix matrix=new Matrix();
                        switch(orient){
                            case 2:matrix.setScale(-1,1);break;case 3:matrix.setRotate(180);break;
                            case 4:matrix.setScale(1,-1);break;case 5:matrix.setRotate(90);matrix.postScale(-1,1);break;
                            case 6:matrix.setRotate(90);break;case 7:matrix.setRotate(-90);matrix.postScale(-1,1);break;
                            case 8:matrix.setRotate(-90);break;default:break;
                        }
                        if(!matrix.isIdentity()){Bitmap fixed=Bitmap.createBitmap(image,0,0,image.getWidth(),image.getHeight(),matrix,true);if(fixed!=image){image.recycle();image=fixed;}}
                    }catch(Exception ignored){}
                }
            }catch(Exception e){if(fallback==null)throw e;}
        }
        if(image==null)image=fallback;if(image==null)throw new java.io.IOException("No photo");
        int max=Math.max(image.getWidth(),image.getHeight());
        if(max>1200){float factor=1200f/max;Bitmap scaled=Bitmap.createScaledBitmap(image,Math.max(1,Math.round(image.getWidth()*factor)),Math.max(1,Math.round(image.getHeight()*factor)),true);if(scaled!=image){image.recycle();image=scaled;}}
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        int quality=82;
        while(true){
            out.reset();if(!image.compress(Bitmap.CompressFormat.JPEG,quality,out))throw new java.io.IOException("Image encoding failure");
            if(out.size()<=350000)break;
            if(quality>52){quality-=10;}else{
                Bitmap scaled=Bitmap.createScaledBitmap(image,Math.max(1,(int)(image.getWidth()*.78f)),Math.max(1,(int)(image.getHeight()*.78f)),true);
                if(scaled==image)break;image.recycle();image=scaled;
            }
        }
        image.recycle();return "data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
    }
    private void cleanupCamera(Uri captured){
        if(captured==null)return;
        try{revokeUriPermission(captured,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);CaptureProvider.resolve(this,captured).delete();}catch(Exception ignored){}
    }
    private void sendPhoto(final String data,final String error){
        runOnUiThread(new Runnable(){public void run(){
            String js="window.receiveNativePhoto && window.receiveNativePhoto("+ (data==null?"null":org.json.JSONObject.quote(data))+","+(error==null?"null":org.json.JSONObject.quote(error))+")";
            if(ready&&!isFinishing())web.evaluateJavascript(js,null);else queuedPhoto=js;
        }});
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);handleWidgetIntent(intent);
    }
    private void handleWidgetIntent(Intent intent){
        if(intent==null||!WidgetData.ACTION_OPEN.equals(intent.getAction()))return;
        String kind=intent.getStringExtra(WidgetData.KIND),idea=intent.getStringExtra(WidgetData.IDEA);
        if(!WidgetData.MIX.equals(kind)&&!WidgetData.REMEDY.equals(kind))return;
        if(idea==null||!idea.matches("[ac][a-zA-Z0-9_]+"))idea="";
        String js="window.openWidgetDestination && window.openWidgetDestination("+org.json.JSONObject.quote(kind)+","+org.json.JSONObject.quote(idea)+")";
        if(ready)web.evaluateJavascript(js,null);else queuedWidget=js;
    }
    private void pinWidget(boolean remedy){
        try{
            if(Build.VERSION.SDK_INT>=26){
                AppWidgetManager manager=AppWidgetManager.getInstance(this);
                if(manager.isRequestPinAppWidgetSupported()){
                    ComponentName component=new ComponentName(this,remedy?RemedyWidgetProvider.class:MixWidgetProvider.class);
                    if(manager.requestPinAppWidget(component,null,null))return;
                }
            }
        }catch(Exception ignored){}
        Toast.makeText(this,"Long-press your home screen, choose Widgets, then MoodMix.",Toast.LENGTH_LONG).show();
    }
    private void openPrivacyPolicy() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY_POLICY_URL)));
        } catch (Exception e) {
            Toast.makeText(this, "No browser available. The full policy is available here offline.", Toast.LENGTH_LONG).show();
        }
    }
    private final class Bridge {
        @JavascriptInterface public void openPrivacyPolicy(){runOnUiThread(new Runnable(){public void run(){MainActivity.this.openPrivacyPolicy();}});}
        @JavascriptInterface public void syncWidget(String json){WidgetData.sync(getApplicationContext(),json);}
        @JavascriptInterface public void pinWidget(final boolean remedy){runOnUiThread(new Runnable(){public void run(){MainActivity.this.pinWidget(remedy);}});}

        @JavascriptInterface public void pickPhoto(final boolean camera){runOnUiThread(new Runnable(){public void run(){launchPhoto(camera);}});}

        @JavascriptInterface public void haptic() {runOnUiThread(new Runnable() {public void run(){web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);}});}
        @JavascriptInterface public void theme(final boolean dark) {runOnUiThread(new Runnable(){public void run(){setBars(dark);}}); }
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.nativeBack && window.nativeBack()", new android.webkit.ValueCallback<String>(){public void onReceiveValue(String value){if (!"true".equals(value)) finish();}});
    }
    @Override protected void onDestroy() {
        root.removeView(web); web.removeJavascriptInterface("Android"); web.destroy(); super.onDestroy();
    }
}
