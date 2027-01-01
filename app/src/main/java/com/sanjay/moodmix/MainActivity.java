package com.sanjay.moodmix;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.biometrics.BiometricManager;
import android.os.CancellationSignal;
import android.view.WindowManager;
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
    private LockScreenView lockCover;
    private boolean appDark=false;
    private volatile boolean covered=false, resumed=false;
    private boolean unlockPending=false;
    private BackupFiles backupFiles;
    private String queuedBackupEvent=null;
    boolean backupAccessible(){return resumed&&!covered&&!isFinishing();}
    void backupEvent(final String kind,final String message){runOnUiThread(new Runnable(){public void run(){if(isFinishing()||isDestroyed())return;queuedBackupEvent="window.receiveBackupEvent && window.receiveBackupEvent("+org.json.JSONObject.quote(kind)+","+org.json.JSONObject.quote(message)+")";flushBackupEvent();}});}
    private void flushBackupEvent(){if(ready&&backupAccessible()&&queuedBackupEvent!=null){String event=queuedBackupEvent;queuedBackupEvent=null;web.evaluateJavascript(event,null);}}
    private int authAction=0; // 1 unlock, 2 enable, 3 disable
    private static final int AUTH_REQUEST=1703;
    private CancellationSignal authCancellation;
    private boolean lockEnabled(){return getSharedPreferences("moodmix_security",MODE_PRIVATE).getBoolean("lock",false);}
    private boolean deviceSecure(){KeyguardManager manager=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);return manager!=null&&manager.isDeviceSecure();}
    private boolean strongBiometricsAvailable(){
        if(Build.VERSION.SDK_INT<30)return false;
        try{
            BiometricManager manager=(BiometricManager)getSystemService(BIOMETRIC_SERVICE);
            return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
        }catch(Exception e){return false;}
    }
    private void showLocked(){
        if(!lockEnabled())return;
        covered=true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web.setVisibility(View.INVISIBLE);
        lockCover.setBiometricAvailable(strongBiometricsAvailable());
        lockCover.setVisibility(View.VISIBLE);
        lockCover.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        setBars(appDark);
    }
    private void showUnlocked(){
        covered=false;lockCover.setVisibility(View.GONE);
        setBars(appDark);
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        web.setVisibility(View.VISIBLE);
        if(!lockEnabled())getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(ready)web.evaluateJavascript("window.securityChanged && window.securityChanged()",null);flushBackupEvent();
    }
    private void finishAuth(boolean success){
        int action=authAction;authAction=0;authCancellation=null;
        if(success){
            if(action==2||action==3){
                boolean saved=getSharedPreferences("moodmix_security",MODE_PRIVATE).edit().putBoolean("lock",action==2).commit();
                if(!saved){Toast.makeText(this,"Could not change app lock.",Toast.LENGTH_LONG).show();return;}
                if(action==2)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
            if(resumed)showUnlocked();else unlockPending=true;
        }else if(lockEnabled())showLocked();
    }
    private void authenticate(final int action,final boolean biometric){
        if(authAction!=0)return;
        if(!deviceSecure()){
            Toast.makeText(this,"Set a secure screen lock in Android Settings first. If you removed it while locked, reset MoodMix from Android app settings to regain access.",Toast.LENGTH_LONG).show();return;
        }
        if(biometric&&!strongBiometricsAvailable()){
            if(covered)lockCover.setBiometricAvailable(false);
            Toast.makeText(this,"Biometrics unavailable. Use your device PIN, pattern or password.",Toast.LENGTH_LONG).show();return;
        }
        authAction=action;
        try{
            if(Build.VERSION.SDK_INT>=30){
                final CancellationSignal session=new CancellationSignal();
                authCancellation=session;
                BiometricPrompt.Builder builder=new BiometricPrompt.Builder(this)
                    .setTitle(action==1?"Unlock MoodMix":action==2?"Enable MoodMix lock":"Disable MoodMix lock");
                if(biometric){
                    builder.setSubtitle("Confirm with your device biometrics")
                        .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                        .setNegativeButton("Cancel",getMainExecutor(),
                            new android.content.DialogInterface.OnClickListener(){
                                public void onClick(android.content.DialogInterface dialog,int which){
                                    if(authCancellation!=session||authAction!=action)return;
                                    finishAuth(false);
                                }
                            });
                }else{
                    builder.setSubtitle("Confirm your device PIN, pattern or password")
                        .setAllowedAuthenticators(BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                }
                builder.build().authenticate(session,getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
                        if(authCancellation==session&&authAction==action)finishAuth(true);
                    }
                    @Override public void onAuthenticationError(int code,CharSequence message){
                        if(authCancellation==session&&authAction==action)finishAuth(false);
                    }
                });
            }else{
                KeyguardManager manager=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);
                Intent confirm=manager.createConfirmDeviceCredentialIntent("MoodMix","Confirm your device screen lock");
                if(confirm==null){finishAuth(false);return;}startActivityForResult(confirm,AUTH_REQUEST);
            }
        }catch(Exception e){finishAuth(false);Toast.makeText(this,"Device authentication unavailable.",Toast.LENGTH_LONG).show();}
    }
    private void requestErase(){
        if(covered)return;
        new AlertDialog.Builder(this).setTitle("Delete all MoodMix data?")
            .setMessage("This permanently removes all MoodMix memories, photos, mood history, favorites, settings and app lock from this installation. Original gallery photos are not deleted. The app will close.")
            .setNegativeButton("Cancel",null).setPositiveButton("Delete all",new android.content.DialogInterface.OnClickListener(){public void onClick(android.content.DialogInterface dialog,int which){
                if(covered)return;
                ActivityManager manager=(ActivityManager)getSystemService(ACTIVITY_SERVICE);
                if(manager==null||!manager.clearApplicationUserData())Toast.makeText(MainActivity.this,"Unable to clear data. Use Android app storage settings.",Toast.LENGTH_LONG).show();
            }}).show();
    }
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
        backupFiles=new BackupFiles(this);
        if(bundle!=null){String u=bundle.getString("captureUri");if(u!=null)cameraUri=Uri.parse(u);pickingPhoto=bundle.getBoolean("pickingPhoto");}
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        lockCover=new LockScreenView(this,new View.OnClickListener(){
            @Override public void onClick(View view){authenticate(1,true);}
        },new View.OnClickListener(){
            @Override public void onClick(View view){authenticate(1,false);}
        });
        root.addView(lockCover,new FrameLayout.LayoutParams(-1,-1));lockCover.setVisibility(View.GONE);
        if(lockEnabled())showLocked();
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
        s.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view,String url){
                if((ORIGIN+"/index.html").equals(url)){ready=true;if(queuedPhoto!=null){web.evaluateJavascript(queuedPhoto,null);queuedPhoto=null;}if(queuedWidget!=null){web.evaluateJavascript(queuedWidget,null);queuedWidget=null;}flushBackupEvent();}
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
        WidgetData.getPool(getApplicationContext());WidgetData.refresh(getApplicationContext());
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
            if ("/app.js".equals(path) || "/activities.js".equals(path) || "/remedies.js".equals(path) || "/memories.js".equals(path) || "/widgets.js".equals(path) || "/privacy.js".equals(path) || "/security.js".equals(path) || "/backup.js".equals(path)) type = "application/javascript";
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
        appDark=dark;
        int webBg=Color.parseColor(dark ? "#17171F" : "#F7F5EF");
        int bg=covered?LockScreenView.BACKGROUND:webBg;
        int nav=covered?LockScreenView.BACKGROUND:Color.parseColor(dark ? "#22222C" : "#FFFCF6");
        boolean darkBars=covered||dark;
        root.setBackgroundColor(bg);
        web.setBackgroundColor(webBg);
        getWindow().setStatusBarColor(Build.VERSION.SDK_INT >= 35 ? Color.TRANSPARENT : bg);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 35 ? Color.TRANSPARENT : nav);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if(c != null) c.setSystemBarsAppearance(darkBars ? 0 : WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            int flags = darkBars ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (!darkBars && Build.VERSION.SDK_INT>=26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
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
        if(backupFiles.result(request,code,data))return;
        if(request==AUTH_REQUEST){if(authAction!=0&&authCancellation==null)finishAuth(code==RESULT_OK);return;}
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
    @Override protected void onPause(){super.onPause();resumed=false;unlockPending=false;if(lockEnabled())showLocked();}
    @Override protected void onResume(){super.onResume();resumed=true;if(unlockPending){unlockPending=false;showUnlocked();}else if(covered)lockCover.setBiometricAvailable(strongBiometricsAvailable());flushBackupEvent();}
    private final class Bridge {
        @JavascriptInterface public boolean beginBackupWrite(){return backupFiles.begin();}
        @JavascriptInterface public boolean appendBackupChunk(String part){return backupFiles.append(part);}
        @JavascriptInterface public void chooseBackupDestination(){runOnUiThread(new Runnable(){public void run(){backupFiles.choose(true);}});}
        @JavascriptInterface public void chooseBackupFile(){runOnUiThread(new Runnable(){public void run(){backupFiles.choose(false);}});}
        @JavascriptInterface public int backupReadLength(){return backupFiles.readLength();}
        @JavascriptInterface public String readBackupChunk(int offset){return backupFiles.readChunk(offset);}
        @JavascriptInterface public void clearBackupTransfer(){backupFiles.clear();}

        @JavascriptInterface public String secureSeal(String value,String purpose){return SecureStore.seal(value,purpose);}
        @JavascriptInterface public String secureOpen(String value,String purpose){return SecureStore.open(value,purpose);}
        @JavascriptInterface public boolean lockEnabled(){return MainActivity.this.lockEnabled();}
        @JavascriptInterface public void changeLock(final boolean enable){runOnUiThread(new Runnable(){public void run(){if(!covered&&enable!=lockEnabled())authenticate(enable?2:3,false);}});}
        @JavascriptInterface public void eraseAll(){runOnUiThread(new Runnable(){public void run(){requestErase();}});}

        @JavascriptInterface public void openPrivacyPolicy(){runOnUiThread(new Runnable(){public void run(){MainActivity.this.openPrivacyPolicy();}});}
        @JavascriptInterface public void syncWidget(String json){WidgetData.sync(getApplicationContext(),json);}
        @JavascriptInterface public void pinWidget(final boolean remedy){runOnUiThread(new Runnable(){public void run(){MainActivity.this.pinWidget(remedy);}});}

        @JavascriptInterface public void pickPhoto(final boolean camera){runOnUiThread(new Runnable(){public void run(){launchPhoto(camera);}});}

        @JavascriptInterface public void haptic() {runOnUiThread(new Runnable() {public void run(){web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);}});}
        @JavascriptInterface public void theme(final boolean dark) {runOnUiThread(new Runnable(){public void run(){setBars(dark);}}); }
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if(covered){finish();return;}
        web.evaluateJavascript("window.nativeBack && window.nativeBack()", new android.webkit.ValueCallback<String>(){public void onReceiveValue(String value){if (!"true".equals(value)) finish();}});
    }
    @Override protected void onDestroy() {
        backupFiles.dispose();queuedBackupEvent=null;authAction=0;if(authCancellation!=null)authCancellation.cancel();
        root.removeView(web); web.removeJavascriptInterface("Android"); web.destroy(); super.onDestroy();
    }
}
