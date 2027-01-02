package com.kargago.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "KargaGoOta")
public class OtaUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getStatus(PluginCall call) {
        long nativeVersionCode = 1;
        String nativeVersionName = "1.0";
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            PackageInfo pInfo = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
                : getPackageInfoLegacy(pm, pkg);
            nativeVersionCode = PackageInfoCompat.getLongVersionCode(pInfo);
            if (pInfo.versionName != null) {
                nativeVersionName = pInfo.versionName;
            }
        } catch (Exception ignored) {}

        SharedPreferences prefs = getContext().getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
        String serverBasePath = prefs.getString(WebView.CAP_SERVER_PATH, "");
        boolean isOtaActive = serverBasePath != null && !serverBasePath.isEmpty() && new File(serverBasePath, "index.html").isFile();

        JSObject ret = new JSObject();
        ret.put("nativeVersionCode", nativeVersionCode);
        ret.put("nativeVersionName", nativeVersionName);
        ret.put("serverBasePath", serverBasePath != null ? serverBasePath : "");
        ret.put("isOtaActive", isOtaActive);
        call.resolve(ret);
    }

    @PluginMethod
    public void resetToBundled(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
        prefs.edit().putString(WebView.CAP_SERVER_PATH, "").apply();
        deleteRecursively(new File(getContext().getFilesDir(), "kargago_ota"));
        getActivity().runOnUiThread(() -> {
            bridge.setServerAssetPath("public");
            call.resolve();
        });
    }

    @PluginMethod
    public void setSystemBars(PluginCall call) {
        final String statusColor = call.getString("statusColor", "#FF6B00");
        final boolean lightStatusIcons = call.getBoolean("lightStatusIcons", false);
        final String navColor = call.getString("navColor", "#FFFFFF");
        final boolean lightNavIcons = call.getBoolean("lightNavIcons", true);
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).applySystemBarAppearance(statusColor, lightStatusIcons, navColor, lightNavIcons);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void downloadAndApply(PluginCall call) {
        final String zipUrl = call.getString("zipUrl", "");
        final String hash = call.getString("hash", "");

        if (zipUrl == null || !zipUrl.startsWith("https://")) {
            call.reject("Invalid update URL.");
            return;
        }
        if (hash == null || !hash.matches("^[a-zA-Z0-9_-]{4,32}$")) {
            call.reject("Invalid update hash.");
            return;
        }

        executor.execute(() -> {
            File tmpZip = new File(getContext().getCacheDir(), "kargago_ota_tmp.zip");
            File otaRoot = new File(getContext().getFilesDir(), "kargago_ota");
            File stageDir = new File(otaRoot, hash + "_tmp");
            File targetDir = new File(otaRoot, hash);

            try {
                emitProgress("downloading", 2);
                downloadFile(zipUrl, tmpZip);

                emitProgress("preparing", 84);
                deleteRecursively(stageDir);
                if (!stageDir.mkdirs() && !stageDir.isDirectory()) {
                    throw new IOException("Unable to create update staging directory.");
                }

                emitProgress("installing", 92);
                unzip(tmpZip, stageDir);

                File entryHtml = new File(stageDir, "index.html");
                if (!entryHtml.isFile() || entryHtml.length() == 0) {
                    throw new IOException("Update package is missing index.html.");
                }

                deleteRecursively(targetDir);
                if (!stageDir.renameTo(targetDir)) {
                    throw new IOException("Unable to finalize update directory.");
                }

                SharedPreferences prefs = getContext().getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
                prefs.edit().putString(WebView.CAP_SERVER_PATH, targetDir.getAbsolutePath()).apply();

                File[] children = otaRoot.listFiles();
                if (children != null) {
                    for (File child : children) {
                        if (!child.getName().equals(hash)) {
                            deleteRecursively(child);
                        }
                    }
                }
                if (tmpZip.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpZip.delete();
                }

                emitProgress("reloading", 100);

                final String finalPath = targetDir.getAbsolutePath();
                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("path", finalPath);
                res.put("hash", hash);
                call.resolve(res);

                getActivity().runOnUiThread(() -> bridge.setServerBasePath(finalPath));
            } catch (Exception ex) {
                deleteRecursively(stageDir);
                if (tmpZip.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tmpZip.delete();
                }
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Update failed.", ex);
            }
        });
    }

    private void emitProgress(String status, int progress) {
        JSObject data = new JSObject();
        data.put("status", status);
        data.put("progress", progress);
        notifyListeners("otaProgress", data);
    }

    private void downloadFile(String urlStr, File destFile) throws IOException {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr + (urlStr.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis());
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(60000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Cache-Control", "no-cache");

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("Update download failed (HTTP " + code + ").");
            }

            long total = conn.getContentLengthLong();
            long downloaded = 0;
            int lastPct = 2;

            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(destFile)) {
                byte[] buf = new byte[16384];
                int read;
                while ((read = in.read(buf)) != -1) {
                    out.write(buf, 0, read);
                    downloaded += read;
                    if (total > 0) {
                        int pct = 2 + (int) Math.min(80, (downloaded * 80L) / total);
                        if (pct >= lastPct + 3) {
                            lastPct = pct;
                            emitProgress("downloading", pct);
                        }
                    }
                }
            }
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void unzip(File zipFile, File targetDir) throws IOException {
        String canonicalDest = targetDir.getCanonicalPath() + File.separator;
        byte[] buf = new byte[16384];
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(targetDir, entry.getName());
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalDest)) {
                    throw new IOException("Blocked invalid zip entry: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("Cannot create dir: " + outFile.getAbsolutePath());
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("Cannot create parent dir: " + parent.getAbsolutePath());
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int len;
                        while ((len = zis.read(buf)) > 0) {
                            fos.write(buf, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    @SuppressWarnings("deprecation")
    private PackageInfo getPackageInfoLegacy(PackageManager pm, String pkg) throws PackageManager.NameNotFoundException {
        return pm.getPackageInfo(pkg, 0);
    }
}
