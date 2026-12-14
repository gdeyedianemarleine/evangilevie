package app.evangileconnect.mobile;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private ValueCallback<Uri[]> upload;

    private PermissionRequest microphone;
    private long lastCheck;
    private boolean foreground;
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 42 && microphone != null) {
            if (results.length > 0 && results[0] == 0 && local(microphone.getOrigin()))
                microphone.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else microphone.deny();
            microphone = null;
        }
    }

    private static final String REPO = "gdeyedianemarleine/evangilevie";
    private final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable check = new Runnable() {
        public void run() {
            handler.postDelayed(this, 3600000L);
            long now = System.currentTimeMillis();
            if (now - lastCheck < 300000L) return;
            lastCheck = now;
            new Thread(() -> {
                try {
                    String installed = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                    java.net.HttpURLConnection conn = (java.net.HttpURLConnection)
                        new java.net.URL("https://api.github.com/repos/" + REPO + "/releases/latest").openConnection();
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(8000);
                    conn.setRequestProperty("User-Agent", "EvangileConnect/" + installed);
                    StringBuilder json = new StringBuilder();
                    try (BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                        String line;
                        while ((line = in.readLine()) != null) json.append(line);
                    } finally { conn.disconnect(); }
                    org.json.JSONObject release = new org.json.JSONObject(json.toString());
                    String tag = release.getString("tag_name");
                    if (!tag.matches("v[0-9]+[.][0-9]+[.][0-9]+")) return;
                    String version = tag.substring(1);
                    String[] latest = version.split("[.]"), current = installed.split("[.]");
                    int cmp = 0;
                    for (int i=0; i<3 && cmp==0; i++)
                        cmp = Integer.compare(Integer.parseInt(latest[i]), Integer.parseInt(current[i]));
                    if (cmp <= 0) return;
                    String url = "https://github.com/" + REPO + "/releases/download/" + tag + "/Evangile-Connect-" + version + ".apk";
                    org.json.JSONArray files = release.getJSONArray("assets");
                    for (int i=0; i<files.length(); i++) {
                        if (!url.equals(files.getJSONObject(i).getString("browser_download_url"))) continue;
                        runOnUiThread(() -> {
                            android.content.SharedPreferences prefs = getPreferences(MODE_PRIVATE);
                            if (!foreground || isFinishing() || isDestroyed() || now - prefs.getLong(tag, 0) < 86400000L) return;
                            new android.app.AlertDialog.Builder(MainActivity.this)
                                .setTitle("Mise à jour disponible")
                                .setMessage("Évangile Connect " + version + " est disponible sur GitHub.")
                                .setNegativeButton("Plus tard", null)
                                .setPositiveButton("Télécharger", (d, which) -> {
                                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                                    catch (RuntimeException e) { Toast.makeText(MainActivity.this, "Navigateur indisponible", Toast.LENGTH_SHORT).show(); }
                                }).show();
                            prefs.edit().putLong(tag, now).apply();
                        });
                        return;
                    }
                } catch (Exception ignored) { /* Le démarrage fonctionne aussi hors connexion. */ }
            }).start();
        }
    };
    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        handler.post(check);
    }
    @Override protected void onPause() {
        foreground = false;
        handler.removeCallbacks(check);
        super.onPause();
    }

    private boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                if (!local(url)) return null;
                String path = url.getPath();
                if (path == null || path.contains("..") || path.contains("\\")) return new WebResourceResponse("text/plain","UTF-8",null);
                String name = req.isForMainFrame() ? "index.html" : path.substring(1);
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(url.toString()));
                if (name.equals("index.html")) type = "text/html";
                else if (name.endsWith(".js")) type = "application/javascript";
                else if (name.endsWith(".ttf")) type = "font/ttf";
                else if (name.endsWith(".svg")) type = "image/svg+xml";
                if (type == null) type = "application/octet-stream";
                try {
                    return new WebResourceResponse(type, type.startsWith("text/") || name.endsWith(".js") ? "UTF-8" : null,
                        getAssets().open("www/" + name));
                } catch (IOException ex) {
                    return new WebResourceResponse("text/plain", "UTF-8", null);
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (local(uri) || !req.isForMainFrame()) return false;
                String scheme = uri.getScheme();
                if ("https".equals(scheme) || "http".equals(scheme) || "tel".equals(scheme) ||
                    "mailto".equals(scheme) || "sms".equals(scheme) || "geo".equals(scheme)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (RuntimeException e) { Toast.makeText(MainActivity.this, "Aucune application disponible pour ce lien.", Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest req) {
                if (!local(req.getOrigin()) || microphone != null ||
                    !java.util.Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                    req.deny();
                    return;
                }
                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == 0)
                    req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                else {
                    microphone = req;
                    requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 42);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req) {
                if (microphone == req) microphone = null;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (upload != null) upload.onReceiveValue(null);
                upload = result;
                try { startActivityForResult(params.createIntent(), 41); }
                catch (RuntimeException e) { upload = null; result.onReceiveValue(null); }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/");
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 41 && upload != null) {
            upload.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            upload = null;
        }
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
