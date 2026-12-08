export interface DeviceStoragePlugin {
  getFolderStatus?: () => Promise<{
    granted?: boolean;
    treeUri?: string | null;
    folderName?: string | null;
  }>;
  pickFolder?: () => Promise<{
    granted?: boolean;
    cancelled?: boolean;
    treeUri?: string | null;
    folderName?: string | null;
  }>;
  saveToFolder?: (opts: {
    filename: string;
    content: string;
    mimeType: string;
  }) => Promise<{
    saved?: boolean;
    needsPermission?: boolean;
    uri?: string;
    filename?: string;
    folderName?: string;
  }>;
  saveWithDocumentPicker?: (opts: {
    filename: string;
    content: string;
    mimeType: string;
  }) => Promise<{
    saved?: boolean;
    cancelled?: boolean;
    uri?: string;
    filename?: string;
  }>;
}

interface CapacitorFilesystemPlugin {
  writeFile?: (opts: {
    path: string;
    data: string;
    directory?: string;
    encoding?: string;
    recursive?: boolean;
  }) => Promise<{ uri?: string }>;
  getUri?: (opts: { path: string; directory?: string }) => Promise<{ uri: string }>;
  requestPermissions?: () => Promise<{ publicStorage?: string }>;
}

interface CapacitorSharePlugin {
  share?: (opts: {
    title?: string;
    text?: string;
    url?: string;
    dialogTitle?: string;
  }) => Promise<void>;
}

export interface BackupFolderStatus {
  granted: boolean;
  folderName: string | null;
  mode: 'android-saf' | 'web-fs' | 'download';
  isNativeAndroid: boolean;
  canPickFolder: boolean;
}

export interface SaveBackupResult {
  ok: boolean;
  cancelled?: boolean;
  method: 'android-folder' | 'android-picker' | 'android-documents' | 'web-folder' | 'download' | 'none';
  filename: string;
  folderName?: string | null;
  error?: string;
}

export interface WebDirectoryHandle {
  name?: string;
  requestPermission?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<string>;
  getFileHandle: (
    name: string,
    opts?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

let cachedWebDirectoryHandle: WebDirectoryHandle | null = null;

export function resetWebDirectoryHandleForTest(): void {
  cachedWebDirectoryHandle = null;
}

export function normalizeBaseMimeType(mimeType: string): string {
  const clean = mimeType.split(';')[0]?.trim();
  return clean || 'application/octet-stream';
}

export function getCapacitorDeviceStorage(): DeviceStoragePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { DeviceStorage?: DeviceStoragePlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.DeviceStorage ?? null;
}

function getCapacitorFilesystem(): CapacitorFilesystemPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { Filesystem?: CapacitorFilesystemPlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.Filesystem ?? null;
}

function getCapacitorShare(): CapacitorSharePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { Share?: CapacitorSharePlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.Share ?? null;
}

function isNativeCapacitorRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> };
    }
  ).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  return Boolean(cap.Plugins?.DeviceStorage || cap.Plugins?.LocalNotifications);
}

function supportsWebDirectoryPicker(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function getBackupFolderStatus(): Promise<BackupFolderStatus> {
  const nativeStorage = getCapacitorDeviceStorage();
  const isNativeAndroid = isNativeCapacitorRuntime();

  if (nativeStorage?.getFolderStatus) {
    try {
      const res = await nativeStorage.getFolderStatus();
      return {
        granted: Boolean(res?.granted),
        folderName: res?.folderName ?? null,
        mode: 'android-saf',
        isNativeAndroid: true,
        canPickFolder: Boolean(nativeStorage.pickFolder),
      };
    } catch {
      return {
        granted: false,
        folderName: null,
        mode: 'android-saf',
        isNativeAndroid: true,
        canPickFolder: Boolean(nativeStorage.pickFolder),
      };
    }
  }

  if (supportsWebDirectoryPicker()) {
    return {
      granted: Boolean(cachedWebDirectoryHandle),
      folderName: cachedWebDirectoryHandle?.name ?? null,
      mode: 'web-fs',
      isNativeAndroid,
      canPickFolder: true,
    };
  }

  return {
    granted: false,
    folderName: null,
    mode: 'download',
    isNativeAndroid,
    canPickFolder: false,
  };
}

export async function requestBackupFolderPermission(): Promise<{
  granted: boolean;
  cancelled?: boolean;
  folderName?: string | null;
  supported: boolean;
  error?: string;
}> {
  const nativeStorage = getCapacitorDeviceStorage();
  if (nativeStorage?.pickFolder) {
    try {
      const res = await nativeStorage.pickFolder();
      if (res?.cancelled) {
        return { granted: false, cancelled: true, folderName: null, supported: true };
      }
      return {
        granted: Boolean(res?.granted),
        cancelled: false,
        folderName: res?.folderName ?? null,
        supported: true,
      };
    } catch (err) {
      return {
        granted: false,
        supported: true,
        error: err instanceof Error ? err.message : 'Không thể mở chọn thư mục trên Android.',
      };
    }
  }

  const win = typeof window !== 'undefined' ? (window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<WebDirectoryHandle>;
  }) : null;

  if (win?.showDirectoryPicker) {
    try {
      const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
      cachedWebDirectoryHandle = dirHandle;
      return {
        granted: true,
        cancelled: false,
        folderName: dirHandle.name ?? 'Thư mục đã chọn',
        supported: true,
      };
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      return {
        granted: false,
        cancelled: isAbort,
        supported: true,
        error: isAbort ? undefined : 'Không thể truy cập thư mục trên trình duyệt.',
      };
    }
  }

  const fs = getCapacitorFilesystem();
  if (fs?.requestPermissions) {
    try {
      const res = await fs.requestPermissions();
      return {
        granted: res?.publicStorage === 'granted',
        supported: true,
      };
    } catch {
      return { granted: false, supported: false };
    }
  }

  return {
    granted: false,
    supported: false,
  };
}

export function triggerBrowserBlobDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SaveBackupDeps {
  deviceStorage?: DeviceStoragePlugin | null;
  filesystem?: CapacitorFilesystemPlugin | null;
  isNative?: boolean;
  blobDownload?: (filename: string, content: string, mimeType: string) => void;
}

export async function saveBackupFileToDevice(
  filename: string,
  content: string,
  mimeType: string,
  deps?: SaveBackupDeps
): Promise<SaveBackupResult> {
  const cleanMime = normalizeBaseMimeType(mimeType);
  const nativeStorage = deps?.deviceStorage !== undefined ? deps.deviceStorage : getCapacitorDeviceStorage();
  const fs = deps?.filesystem !== undefined ? deps.filesystem : getCapacitorFilesystem();
  const native = deps?.isNative !== undefined ? deps.isNative : isNativeCapacitorRuntime();
  const downloadFn = deps?.blobDownload ?? triggerBrowserBlobDownload;

  // 1. Native Android SAF Folder Flow (prompts folder permission if missing)
  if (nativeStorage?.saveToFolder) {
    try {
      let saveRes = await nativeStorage.saveToFolder({
        filename,
        content,
        mimeType: cleanMime,
      });

      if (saveRes?.needsPermission && nativeStorage.pickFolder) {
        const pickRes = await nativeStorage.pickFolder();
        if (pickRes?.cancelled || !pickRes?.granted) {
          // If user dismissed folder picker, offer system "Save as..." picker as convenience
          if (nativeStorage.saveWithDocumentPicker) {
            const docRes = await nativeStorage.saveWithDocumentPicker({
              filename,
              content,
              mimeType: cleanMime,
            });
            if (docRes?.saved) {
              return {
                ok: true,
                method: 'android-picker',
                filename: docRes.filename || filename,
              };
            }
          }
          return {
            ok: false,
            cancelled: true,
            method: 'none',
            filename,
          };
        }
        saveRes = await nativeStorage.saveToFolder({
          filename,
          content,
          mimeType: cleanMime,
        });
      }

      if (saveRes?.saved) {
        return {
          ok: true,
          method: 'android-folder',
          filename: saveRes.filename || filename,
          folderName: saveRes.folderName ?? null,
        };
      }
    } catch (err) {
      if (nativeStorage.saveWithDocumentPicker) {
        try {
          const docRes = await nativeStorage.saveWithDocumentPicker({
            filename,
            content,
            mimeType: cleanMime,
          });
          if (docRes?.saved) {
            return {
              ok: true,
              method: 'android-picker',
              filename: docRes.filename || filename,
            };
          }
          if (docRes?.cancelled) {
            return { ok: false, cancelled: true, method: 'none', filename };
          }
        } catch {
          // Fall through
        }
      }
      if (native) {
        return {
          ok: false,
          method: 'none',
          filename,
          error: err instanceof Error ? err.message : 'Không thể lưu file vào bộ nhớ Android.',
        };
      }
    }
  }

  // 2. Fallback for native Capacitor if DeviceStorage plugin isn't present
  if (native && fs?.writeFile) {
    try {
      await fs.requestPermissions?.();
      await fs.writeFile({
        path: `SoChamCong/${filename}`,
        data: content,
        directory: 'DOCUMENTS',
        encoding: 'utf8',
        recursive: true,
      });
      return {
        ok: true,
        method: 'android-documents',
        filename,
        folderName: 'Documents/SoChamCong',
      };
    } catch (err) {
      return {
        ok: false,
        method: 'none',
        filename,
        error: err instanceof Error ? err.message : 'Không có quyền ghi vào bộ nhớ thiết bị.',
      };
    }
  }

  // 3. Web File System Access API (when user previously chose a folder in Chromium)
  if (!native && cachedWebDirectoryHandle) {
    try {
      if (cachedWebDirectoryHandle.requestPermission) {
        const perm = await cachedWebDirectoryHandle.requestPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          cachedWebDirectoryHandle = null;
        }
      }
      if (cachedWebDirectoryHandle) {
        const fileHandle = await cachedWebDirectoryHandle.getFileHandle(filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        return {
          ok: true,
          method: 'web-folder',
          filename,
          folderName: cachedWebDirectoryHandle.name ?? 'Thư mục đã chọn',
        };
      }
    } catch {
      cachedWebDirectoryHandle = null;
    }
  }

  // 4. Standard Web Browser Download Fallback
  if (!native) {
    downloadFn(filename, content, mimeType);
    return {
      ok: true,
      method: 'download',
      filename,
    };
  }

  return {
    ok: false,
    method: 'none',
    filename,
    error: 'Thiết bị chưa hỗ trợ lưu tệp trực tiếp.',
  };
}

export async function shareBackupFileOnDevice(
  filename: string,
  content: string,
  mimeType: string
): Promise<{ ok: boolean; error?: string }> {
  const fs = getCapacitorFilesystem();
  const share = getCapacitorShare();

  if (fs?.writeFile && fs?.getUri && share?.share) {
    try {
      await fs.writeFile({
        path: filename,
        data: content,
        directory: 'CACHE',
        encoding: 'utf8',
      });
      const uriRes = await fs.getUri({
        path: filename,
        directory: 'CACHE',
      });
      await share.share({
        title: `Sao lưu ${filename}`,
        text: 'Tệp sao lưu dữ liệu Sổ Chấm Công',
        url: uriRes.uri,
        dialogTitle: 'Chia sẻ hoặc lưu tệp sao lưu',
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Không thể mở bảng chia sẻ tệp.',
      };
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([content], filename, { type: normalizeBaseMimeType(mimeType) });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Sao lưu ${filename}`,
          files: [file],
        });
        return { ok: true };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false };
      }
    }
  }

  return {
    ok: false,
    error: 'Trình duyệt không hỗ trợ chia sẻ tệp trực tiếp.',
  };
}
