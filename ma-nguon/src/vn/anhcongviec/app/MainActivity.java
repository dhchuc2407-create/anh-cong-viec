package vn.anhcongviec.app;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.*;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity implements LocationListener {
    static final String HOST = "appassets.androidplatform.net";
    static final int REQ_PERM = 1, REQ_CAM = 2;

    private WebView web;
    private Store store;
    private boolean storageOk;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String permCall;
    private boolean wantLocation, listening, cameraOpen;
    private Location best;

    static File photoRoot(Context c) {
        return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "AnhCongViec");
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        File ext = getExternalFilesDir(null);
        store = new Store(photoRoot(this), getFilesDir(), new File(ext != null ? ext : getFilesDir(), "goc"));
        File share = new File(getCacheDir(), "share");
        share.mkdirs();
        if (b == null) { File[] old = share.listFiles(); if (old != null) for (File f : old) if (!f.getName().equals("may-anh.jpg")) f.delete(); }

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest r) {
                boolean cam = Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
                if (HOST.equals(r.getOrigin().getHost()) && cam && has(Manifest.permission.CAMERA))
                    r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                else r.deny();
            }
        });
        web.loadUrl("https://" + HOST + "/app/index.html");
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    private class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            List<String> p = u.getPathSegments();
            try {
                String kind = p.get(0);
                if (kind.equals("app")) {
                    String path = u.getPath().substring(5);
                    return reply(getAssets().open("web/" + path), mime(path));
                }
                File f = kind.equals("photo") ? store.photo(p.get(1), p.get(2))
                        : kind.equals("thumb") ? store.thumb(p.get(1))
                        : kind.equals("orig") ? store.original(p.get(1))
                        : kind.equals("captured") ? captured() : null;
                if (f != null && f.isFile()) return reply(new FileInputStream(f), "image/jpeg");
            } catch (Exception e) { /* trả 404 */ }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
        private WebResourceResponse reply(InputStream in, String mime) {
            return new WebResourceResponse(mime, mime.startsWith("text") ? "utf-8" : null, in);
        }
        private String mime(String p) {
            return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript"
                    : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
        }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy(); web = null;
            recreate();
            return true;
        }
    }

    private File captured() { return new File(getCacheDir(), "share/may-anh.jpg"); }

    // ---------- cầu nối với giao diện ----------
    private void js(final String code) {
        ui.post(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }
    private void done(String call, Object result) {
        js("__done(" + JSONObject.quote(call) + ",null," + (result == null ? "null" : result instanceof String ? JSONObject.quote((String) result) : result.toString()) + ")");
    }
    private void fail(String call, String msg) { js("__done(" + JSONObject.quote(call) + "," + JSONObject.quote(msg == null ? "Lỗi không rõ" : msg) + ")"); }
    private void emit(String ev, Object data) { js("__event(" + JSONObject.quote(ev) + "," + data + ")"); }

    private class Bridge {
        @JavascriptInterface public void call(final String id, final String m, final String args) {
            Runnable job = new Runnable() { public void run() {
                try { handle(id, m, new JSONObject(args)); }
                catch (OutOfMemoryError e) { fail(id, "Máy thiếu bộ nhớ, giảm cỡ ảnh trong Cài đặt"); }
                catch (Exception e) { fail(id, e.getMessage()); }
            } };
            if (UI.contains(m)) ui.post(job); else (m.equals("geocode") ? net : io).execute(job);
        }
    }
    private static final Set<String> UI = new HashSet<>(Arrays.asList(
            "perm", "location", "camera", "openCamera", "openMap", "openSettings", "vibrate", "bars", "share"));

    private static byte[] bytes(JSONObject a, String k) throws JSONException {
        return a.isNull(k) ? null : Base64.decode(a.getString(k), Base64.DEFAULT);
    }
    private static String str(JSONObject a, String k) throws JSONException { return a.isNull(k) ? null : a.getString(k); }

    private void handle(String id, String m, JSONObject a) throws Exception {
        switch (m) {
            case "init": {
                boolean need = Build.VERSION.SDK_INT <= 29 && !has(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                storageOk = !need && store.prepare();
                done(id, new JSONObject().put("index", store.loadIndex()).put("needStorage", need)
                        .put("storageOk", storageOk).put("hidden", store.hiddenFromGallery())
                        .put("root", "Documents/AnhCongViec")
                        .put("captured", getPreferences(0).getBoolean("captured", false) && captured().length() > 0));
                return;
            }
            case "saveIndex": store.saveIndex(a.getString("json")); done(id, null); return;
            case "createFolder": done(id, store.createFolder(a.getString("name"))); return;
            case "renameFolder": done(id, store.renameFolder(a.getString("from"), a.getString("to"))); return;
            case "deleteFolder": done(id, store.deleteFolder(a.getString("name"))); return;
            case "savePhoto":
                done(id, store.savePhoto(a.getString("id"), a.getString("folder"), a.getString("base"), bytes(a, "jpg"),
                        bytes(a, "orig"), bytes(a, "thumb"), str(a, "oldFolder"), str(a, "oldFile")));
                return;
            case "movePhoto": done(id, store.movePhoto(a.getString("from"), a.getString("file"), a.getString("to"))); return;
            case "deletePhoto": store.deletePhoto(a.getString("id"), a.getString("folder"), a.getString("file")); done(id, null); return;
            case "gallery": {
                String uri = toGallery(a.getString("folder"), a.getString("file"));
                dropGallery(str(a, "old")); // chỉ bỏ bản cũ khi bản mới đã ghi xong
                done(id, uri); return;
            }
            case "ungallery": dropGallery(str(a, "uri")); done(id, null); return;
            case "missing": {
                JSONArray in = a.getJSONArray("files"), out = new JSONArray();
                for (int i = 0; i < in.length(); i++) {
                    JSONArray f = in.getJSONArray(i);
                    if (!store.photo(f.getString(1), f.getString(2)).exists()) out.put(f.getString(0));
                }
                done(id, out); return;
            }
            case "zip": {
                JSONArray n = a.getJSONArray("files");
                String[] files = new String[n.length()];
                for (int i = 0; i < files.length; i++) files[i] = n.getString(i);
                String name = Store.safe(a.getString("folder")) + ".zip";
                store.zip(new File(getCacheDir(), "share/" + name), a.getString("folder"), a.getString("folder"), files, a.getString("csv"));
                final ArrayList<Uri> u = new ArrayList<>(); u.add(FilesProvider.cache(name));
                ui.post(new Runnable() { public void run() { send(u, "application/zip"); } });
                done(id, null); return;
            }
            case "share": {
                JSONArray n = a.getJSONArray("files");
                ArrayList<Uri> u = new ArrayList<>();
                for (int i = 0; i < n.length(); i++) u.add(FilesProvider.photo(n.getJSONArray(i).getString(0), n.getJSONArray(i).getString(1)));
                send(u, "image/jpeg"); done(id, null); return;
            }
            case "geocode": done(id, geocode(a.getDouble("lat"), a.getDouble("lon"))); return;
            case "location": wantLocation = a.getBoolean("on"); listen(); done(id, null); return;
            case "camera": cameraOpen = a.getBoolean("on"); done(id, null); return;
            case "perm": {
                List<String> p = new ArrayList<>();
                if (a.optBoolean("camera")) p.add(Manifest.permission.CAMERA);
                if (a.optBoolean("location")) { p.add(Manifest.permission.ACCESS_FINE_LOCATION); p.add(Manifest.permission.ACCESS_COARSE_LOCATION); }
                if (a.optBoolean("storage") && Build.VERSION.SDK_INT <= 29) p.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                boolean all = true;
                for (String x : p) all &= has(x);
                if (all) { done(id, perms()); return; }
                if (permCall != null) done(permCall, perms());
                permCall = id;
                requestPermissions(p.toArray(new String[0]), REQ_PERM);
                return;
            }
            case "openCamera": {
                File f = captured(); f.delete(); f.createNewFile();
                getPreferences(0).edit().putBoolean("captured", false).commit();
                Uri u = FilesProvider.cache(f.getName());
                Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u);
                i.setClipData(ClipData.newRawUri("", u));
                i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(i, REQ_CAM); done(id, null); }
                catch (ActivityNotFoundException e) { fail(id, "Không mở được máy ảnh của điện thoại"); }
                return;
            }
            case "capturedDone": getPreferences(0).edit().putBoolean("captured", false).commit(); captured().delete(); done(id, null); return;
            case "openMap": {
                String ll = a.getDouble("lat") + "," + a.getDouble("lon");
                Uri u = Uri.parse("geo:" + ll + "?q=" + ll + "(" + Uri.encode(a.optString("label", "Ảnh")) + ")");
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
                catch (ActivityNotFoundException e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/search/?api=1&query=" + ll))); }
                done(id, null); return;
            }
            case "openSettings":
                startActivity(a.optBoolean("location") ? new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                        : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
                done(id, null); return;
            case "vibrate": {
                Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE));
                done(id, null); return;
            }
            case "bars": {
                boolean light = a.getBoolean("light");
                int c = Color.parseColor(a.getString("color"));
                getWindow().setStatusBarColor(c); getWindow().setNavigationBarColor(c);
                getWindow().getDecorView().setSystemUiVisibility(light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
                done(id, null); return;
            }
            default: fail(id, "Không có lệnh " + m);
        }
    }

    private void send(ArrayList<Uri> u, String type) {
        Intent i = new Intent(u.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType(type);
        if (u.size() == 1) i.putExtra(Intent.EXTRA_STREAM, u.get(0)); else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, u);
        ClipData c = ClipData.newRawUri("", u.get(0));
        for (int k = 1; k < u.size(); k++) c.addItem(new ClipData.Item(u.get(k)));
        i.setClipData(c);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(i, "Gửi ảnh"));
    }

    // ---------- thư viện ảnh: Pictures/AnhCongViec/<dự án> ----------
    private String toGallery(String folder, String file) throws IOException {
        File src = store.photo(folder, file);
        if (Build.VERSION.SDK_INT < 29) {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "AnhCongViec/" + Store.safe(folder));
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Không ghi được vào thư viện ảnh");
            File out = Store.free(dir, file.replaceAll("\\.jpg$", ""), ".jpg");
            InputStream in = new FileInputStream(src);
            try { OutputStream o = new FileOutputStream(out); try { Store.copy(in, o); } finally { o.close(); } } finally { in.close(); }
            android.media.MediaScannerConnection.scanFile(this, new String[]{out.getPath()}, new String[]{"image/jpeg"}, null);
            return out.getPath();
        }
        ContentResolver cr = getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, file);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/AnhCongViec/" + Store.safe(folder));
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("Không ghi được vào thư viện ảnh");
        try {
            InputStream in = new FileInputStream(src);
            try { OutputStream o = cr.openOutputStream(u); try { Store.copy(in, o); } finally { o.close(); } } finally { in.close(); }
            v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(u, v, null, null);
        } catch (IOException e) { cr.delete(u, null, null); throw e; }
        return u.toString();
    }
    /** Chỉ xóa bản do chính app này chép vào. */
    private void dropGallery(String u) {
        if (u == null || u.isEmpty()) return;
        try {
            if (u.startsWith("content:")) getContentResolver().delete(Uri.parse(u), null, null);
            else if (new File(u).delete()) android.media.MediaScannerConnection.scanFile(this, new String[]{u}, null, null);
        } catch (RuntimeException e) { /* người dùng đã xóa trong thư viện */ }
    }

    private JSONObject perms() throws JSONException {
        return new JSONObject().put("camera", has(Manifest.permission.CAMERA))
                .put("location", has(Manifest.permission.ACCESS_COARSE_LOCATION))
                .put("precise", has(Manifest.permission.ACCESS_FINE_LOCATION))
                .put("storage", Build.VERSION.SDK_INT > 29 || has(Manifest.permission.WRITE_EXTERNAL_STORAGE));
    }
    @Override public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        if (req != REQ_PERM || permCall == null) return;
        String c = permCall; permCall = null;
        try { done(c, perms()); } catch (JSONException e) { fail(c, e.getMessage()); }
        listen();
    }
    @Override protected void onActivityResult(int req, int res, Intent d) {
        if (req != REQ_CAM) return;
        if (res == RESULT_OK && captured().length() > 0) {
            getPreferences(0).edit().putBoolean("captured", true).commit();
            emit("captured", "null");
        } else emit("captureCancelled", "null");
    }

    // ---------- vị trí ----------
    private void listen() {
        LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (listening) { lm.removeUpdates(this); listening = false; }
        if (!wantLocation) return;
        if (!has(Manifest.permission.ACCESS_COARSE_LOCATION)) { emit("gps", "{\"state\":\"denied\"}"); return; }
        boolean fine = has(Manifest.permission.ACCESS_FINE_LOCATION), any = false;
        List<String> all = lm.getAllProviders();
        List<String> use = new ArrayList<>(Arrays.asList(LocationManager.NETWORK_PROVIDER));
        if (fine) use.add(LocationManager.GPS_PROVIDER);
        if (Build.VERSION.SDK_INT >= 31) use.add(LocationManager.FUSED_PROVIDER);
        for (String p : use) if (all.contains(p)) try {
            any |= lm.isProviderEnabled(p);
            Location l = lm.getLastKnownLocation(p);
            if (l != null && age(l) < 30000) onLocationChanged(l);
            lm.requestLocationUpdates(p, 1000, 0, this, Looper.getMainLooper());
            listening = true;
        } catch (RuntimeException e) { /* máy không có nguồn này */ }
        if (!any) emit("gps", "{\"state\":\"off\"}");
    }
    private static long age(Location l) { return (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000; }

    @Override public void onLocationChanged(Location l) {
        float acc = l.hasAccuracy() ? l.getAccuracy() : 999;
        // Giữ vị trí chính xác hơn, trừ khi nó đã cũ quá 8 giây
        if (best != null && age(best) < 8000 && best.hasAccuracy() && acc > best.getAccuracy() * 1.5f) return;
        best = l;
        try {
            emit("gps", new JSONObject().put("state", "ok").put("lat", l.getLatitude()).put("lon", l.getLongitude())
                    .put("acc", Math.round(acc)).put("alt", l.hasAltitude() ? (Object) Math.round(l.getAltitude()) : JSONObject.NULL)
                    .put("age", age(l)));
        } catch (JSONException e) { /* không xảy ra */ }
    }
    @Override public void onProviderDisabled(String p) {
        LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER) && !lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) emit("gps", "{\"state\":\"off\"}");
    }
    @Override public void onProviderEnabled(String p) { emit("gps", "{\"state\":\"wait\"}"); }
    @Override public void onStatusChanged(String p, int s, Bundle b) { }

    private String geocode(double lat, double lon) {
        if (!Geocoder.isPresent()) return "";
        try {
            List<Address> r = new Geocoder(this, new Locale("vi", "VN")).getFromLocation(lat, lon, 1);
            if (r == null || r.isEmpty()) return "";
            String s = r.get(0).getAddressLine(0);
            return s == null ? "" : s;
        } catch (IOException e) { return ""; }
    }

    // ---------- vòng đời ----------
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); listen(); emit("resume", "null"); }
    @Override protected void onPause() {
        super.onPause();
        if (listening) { ((LocationManager) getSystemService(LOCATION_SERVICE)).removeUpdates(this); listening = false; }
        emit("pause", "null");
        if (web != null) web.onPause();
    }
    @Override protected void onDestroy() {
        super.onDestroy();
        io.shutdown(); net.shutdown();
        if (web != null) { web.destroy(); web = null; }
    }
    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.__back?__back():false", new ValueCallback<String>() {
            public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }
    @Override public boolean onKeyDown(int k, KeyEvent e) {
        if (cameraOpen && (k == KeyEvent.KEYCODE_VOLUME_UP || k == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (e.getRepeatCount() == 0) emit("shutter", "null");
            return true;
        }
        return super.onKeyDown(k, e);
    }
}
