package com.forge.home;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.json.JSONObject;

/** Shows the Forge screens from inside the APK and gives them the phone features. */
public class MainActivity extends Activity {
    private static final String HOST = "forge.app";
    private static final int PICK_SONG = 7, ASK_CAMERA = 8, ASK_NOTIFY = 9;
    private WebView web;
    private PermissionRequest pendingCamera;
    private TextToSpeech tts;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Alarms.channels(this);
        tts = new TextToSpeech(this, status -> { });
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(15, 16, 18));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "ForgeNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return asset(r.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost()); // the app never leaves its own pages
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!HOST.equals(request.getOrigin().getHost())) { request.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    } else {
                        pendingCamera = request;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA);
                    }
                });
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Serves packaged files over https so the camera is allowed and everything works offline. */
    private WebResourceResponse asset(Uri url) {
        if (!HOST.equals(url.getHost())) return null;
        String path = url.getPath() == null ? "" : url.getPath().replaceFirst("^/", "");
        if (path.isEmpty()) path = "index.html";
        String type = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
                : path.endsWith(".js") ? "application/javascript" : path.endsWith(".wasm") ? "application/wasm"
                : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2"
                : "application/octet-stream";
        try {
            return new WebResourceResponse(type, null, getAssets().open(path));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }

    class Bridge {
        @JavascriptInterface public boolean startSleep(double wakeAt) {
            if (!Alarms.setWake(MainActivity.this, (long) wakeAt)) return false;
            Alarms.silence(MainActivity.this);
            return true;
        }
        @JavascriptInterface public void stopSleep() { Alarms.finish(MainActivity.this); }
        @JavascriptInterface public double wakeAt() { return Alarms.prefs(MainActivity.this).getLong("wake", 0); }
        @JavascriptInterface public String takeSleep() {
            String v = Alarms.prefs(MainActivity.this).getString("slept", "");
            Alarms.prefs(MainActivity.this).edit().remove("slept").apply();
            return v;
        }
        @JavascriptInterface public boolean canSilence() {
            return getSystemService(NotificationManager.class).isNotificationPolicyAccessGranted();
        }
        @JavascriptInterface public void allowSilence() {
            startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS));
        }
        @JavascriptInterface public boolean canShowAlarm() {
            return Build.VERSION.SDK_INT < 34 || getSystemService(NotificationManager.class).canUseFullScreenIntent();
        }
        @JavascriptInterface public void allowAlarmScreen() {
            if (Build.VERSION.SDK_INT >= 34)
                startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
        }
        @JavascriptInterface public void askNotifications() {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFY);
        }
        @JavascriptInterface public void reminders(String config) { Alarms.reminders(MainActivity.this, config); }
        @JavascriptInterface public void pickSong() {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
            startActivityForResult(i, PICK_SONG);
        }
        @JavascriptInterface public void defaultSound() { Alarms.prefs(MainActivity.this).edit().remove("song").apply(); }
        @JavascriptInterface public void speak(String text) { tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "cue"); }
        @JavascriptInterface public void hush() { tts.stop(); }
        @JavascriptInterface public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
        @JavascriptInterface public void share(String text) {
            startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Share summary"));
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_SONG || result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        String name = "Your song";
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) name = c.getString(0);
        }
        Alarms.prefs(this).edit().putString("song", uri.toString()).apply();
        js("window.onSong && onSong(" + JSONObject.quote(name) + ")");
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request != ASK_CAMERA || pendingCamera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            pendingCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pendingCamera.deny();
        pendingCamera = null;
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); js("window.onResumeApp && onResumeApp()");
        if (AlarmService.ringing) startActivity(new Intent(this, AlarmActivity.class)); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onDestroy() { tts.shutdown(); web.destroy(); super.onDestroy(); }
}
