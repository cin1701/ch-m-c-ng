import fs from 'node:fs';
import path from 'node:path';

const androidMainDir = path.resolve(process.cwd(), 'android', 'app', 'src', 'main');
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.log('AndroidManifest.xml not found, skipping Android native patches.');
  process.exit(0);
}

// 1. Patch AndroidManifest.xml with notification, background stability, and storage permissions
let xml = fs.readFileSync(manifestPath, 'utf8');

const requiredPermissionEntries = [
  {
    name: 'android.permission.INTERNET',
    tag: '    <uses-permission android:name="android.permission.INTERNET" />',
  },
  {
    name: 'android.permission.ACCESS_NETWORK_STATE',
    tag: '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  },
  {
    name: 'android.permission.POST_NOTIFICATIONS',
    tag: '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  },
  {
    name: 'android.permission.SCHEDULE_EXACT_ALARM',
    tag: '    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
  },
  {
    name: 'android.permission.RECEIVE_BOOT_COMPLETED',
    tag: '    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
  },
  {
    name: 'android.permission.VIBRATE',
    tag: '    <uses-permission android:name="android.permission.VIBRATE" />',
  },
  {
    name: 'android.permission.WAKE_LOCK',
    tag: '    <uses-permission android:name="android.permission.WAKE_LOCK" />',
  },
  {
    name: 'android.permission.READ_EXTERNAL_STORAGE',
    tag: '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  },
  {
    name: 'android.permission.WRITE_EXTERNAL_STORAGE',
    tag: '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
  },
];

const missingLines = requiredPermissionEntries
  .filter((entry) => !xml.includes(entry.name))
  .map((entry) => entry.tag);

if (missingLines.length > 0) {
  const insertion = `${missingLines.join('\n')}\n`;
  if (xml.includes('<application')) {
    xml = xml.replace('<application', `${insertion}\n    <application`);
  } else {
    xml = xml.replace('</manifest>', `${insertion}</manifest>`);
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log(`Added ${missingLines.length} Android permissions to AndroidManifest.xml.`);
} else {
  console.log('All required Android permissions already present in AndroidManifest.xml.');
}

// 2. Write crisp monochrome white status-bar notification icon drawable
const drawableDir = path.join(androidMainDir, 'res', 'drawable');
fs.mkdirSync(drawableDir, { recursive: true });
const smallIconXml = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M19,4h-1L18,2h-2v2L8,4L8,2L6,2v2L5,4c-1.11,0 -1.99,0.9 -1.99,2L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2L21,6c0,-1.1 -0.9,-2 -2,-2zM19,20L5,20L5,9h14v11zM10.5,18l-3.2,-3.2 1.4,-1.4 1.8,1.8 4.8,-4.8 1.4,1.4L10.5,18z" />
</vector>
`;
fs.writeFileSync(path.join(drawableDir, 'ic_stat_sochamcong.xml'), smallIconXml, 'utf8');
console.log('Generated res/drawable/ic_stat_sochamcong.xml.');

// 3. Inject native Capacitor SAF folder-permission & backup plugin (DeviceStoragePlugin.java)
const javaPkgDir = path.join(androidMainDir, 'java', 'vn', 'socong', 'luong');
fs.mkdirSync(javaPkgDir, { recursive: true });

const deviceStoragePluginJava = `package vn.socong.luong;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

@CapacitorPlugin(name = "DeviceStorage")
public class DeviceStoragePlugin extends Plugin {
    private static final String PREFS_NAME = "so_cham_cong_backup_prefs";
    private static final String KEY_TREE_URI = "backup_tree_uri";

    private Uri getPersistedBackupTreeUri() {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_TREE_URI, null);
        if (raw == null || raw.isEmpty()) return null;

        Uri target = Uri.parse(raw);
        List<UriPermission> perms = ctx.getContentResolver().getPersistedUriPermissions();
        for (UriPermission perm : perms) {
            if (perm.getUri().equals(target) && perm.isWritePermission()) {
                return target;
            }
        }
        return null;
    }

    private String resolveFolderDisplayName(Uri treeUri) {
        if (treeUri == null) return "";
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            if (docId != null && docId.contains(":")) {
                String[] parts = docId.split(":", 2);
                String tail = parts[1];
                if (tail == null || tail.isEmpty()) {
                    return "Bộ nhớ trong";
                }
                int slash = tail.lastIndexOf('/');
                return slash >= 0 ? tail.substring(slash + 1) : tail;
            }
            if (docId != null && !docId.isEmpty()) {
                return docId;
            }
        } catch (Exception ignored) {
        }
        return "Thư mục đã chọn";
    }

    private String resolveDocumentDisplayName(Uri uri) {
        if (uri == null) return "";
        try (Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.isEmpty()) return name;
                }
            }
        } catch (Exception ignored) {
        }
        String last = uri.getLastPathSegment();
        return last != null ? last : "";
    }

    @PluginMethod
    public void getFolderStatus(PluginCall call) {
        Uri treeUri = getPersistedBackupTreeUri();
        JSObject ret = new JSObject();
        ret.put("granted", treeUri != null);
        ret.put("treeUri", treeUri != null ? treeUri.toString() : null);
        ret.put("folderName", treeUri != null ? resolveFolderDisplayName(treeUri) : null);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handlePickFolderResult");
    }

    @ActivityCallback
    private void handlePickFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            call.reject("Không nhận được đường dẫn thư mục từ Android.");
            return;
        }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            resolver.takePersistableUriPermission(treeUri, flags);
            getContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_TREE_URI, treeUri.toString())
                .apply();

            JSObject ret = new JSObject();
            ret.put("granted", true);
            ret.put("cancelled", false);
            ret.put("treeUri", treeUri.toString());
            ret.put("folderName", resolveFolderDisplayName(treeUri));
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Không thể cấp quyền ghi cho thư mục đã chọn: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void saveToFolder(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        if (filename == null || filename.isEmpty() || content == null) {
            call.reject("Thiếu tên tệp hoặc nội dung sao lưu.");
            return;
        }

        Uri treeUri = getPersistedBackupTreeUri();
        if (treeUri == null) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        try {
            ContentResolver resolver = getContext().getContentResolver();
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            Uri createdUri = DocumentsContract.createDocument(resolver, parentDocUri, mimeType, filename);
            if (createdUri == null) {
                call.reject("Không thể tạo tệp sao lưu trong thư mục đã chọn.");
                return;
            }
            try (OutputStream out = resolver.openOutputStream(createdUri, "wt")) {
                if (out == null) {
                    call.reject("Không thể mở luồng ghi tệp.");
                    return;
                }
                out.write(content.getBytes(StandardCharsets.UTF_8));
                out.flush();
            }

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("needsPermission", false);
            ret.put("uri", createdUri.toString());
            ret.put("filename", resolveDocumentDisplayName(createdUri));
            ret.put("folderName", resolveFolderDisplayName(treeUri));
            call.resolve(ret);
        } catch (SecurityException secEx) {
            getContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .remove(KEY_TREE_URI)
                .apply();
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Lỗi ghi tệp vào thư mục: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void saveWithDocumentPicker(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        if (filename == null || filename.isEmpty() || content == null) {
            call.reject("Thiếu tên tệp hoặc nội dung sao lưu.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "handleCreateDocumentResult");
    }

    @ActivityCallback
    private void handleCreateDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        Uri docUri = result.getData().getData();
        String content = call.getString("content", "");
        if (docUri == null) {
            call.reject("Không nhận được đường dẫn lưu tệp.");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(docUri, "wt")) {
            if (out == null) {
                call.reject("Không thể mở tệp để ghi.");
                return;
            }
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("cancelled", false);
            ret.put("uri", docUri.toString());
            ret.put("filename", resolveDocumentDisplayName(docUri));
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Lỗi khi lưu tệp: " + ex.getMessage(), ex);
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'DeviceStoragePlugin.java'), deviceStoragePluginJava, 'utf8');
console.log('Injected DeviceStoragePlugin.java.');

// 4. Register DeviceStoragePlugin in MainActivity before super.onCreate(savedInstanceState)
const mainActivityJavaPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityJavaPath)) {
  let javaSrc = fs.readFileSync(mainActivityJavaPath, 'utf8');
  if (!javaSrc.includes('DeviceStoragePlugin.class')) {
    const updatedMainActivity = `package vn.socong.luong;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
    fs.writeFileSync(mainActivityJavaPath, updatedMainActivity, 'utf8');
    console.log('Registered DeviceStoragePlugin in MainActivity.java.');
  } else {
    console.log('DeviceStoragePlugin already registered in MainActivity.java.');
  }
}
