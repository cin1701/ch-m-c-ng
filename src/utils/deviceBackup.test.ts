import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DeviceStoragePlugin,
  normalizeBaseMimeType,
  saveBackupFileToDevice,
} from './deviceBackup.ts';

test('normalizeBaseMimeType strips charset suffix for Android SAF createDocument', () => {
  assert.equal(normalizeBaseMimeType('text/csv;charset=utf-8;'), 'text/csv');
  assert.equal(normalizeBaseMimeType('application/json;charset=utf-8;'), 'application/json');
  assert.equal(normalizeBaseMimeType(''), 'application/octet-stream');
});

test('saveBackupFileToDevice asks folder permission on Android when missing and saves into chosen folder', async () => {
  let hasPermission = false;
  let picked = false;
  let capturedSave: { filename: string; content: string; mimeType: string } | null = null;

  const mockDeviceStorage: DeviceStoragePlugin = {
    saveToFolder: async (opts) => {
      if (!hasPermission) {
        return { saved: false, needsPermission: true };
      }
      capturedSave = opts;
      return {
        saved: true,
        needsPermission: false,
        filename: opts.filename,
        folderName: 'SoChamCong',
      };
    },
    pickFolder: async () => {
      picked = true;
      hasPermission = true;
      return { granted: true, cancelled: false, folderName: 'SoChamCong' };
    },
  };

  const res = await saveBackupFileToDevice(
    'sao-luu-sochamcong-2026-12-08.json',
    '{"ok":true}',
    'application/json;charset=utf-8;',
    { deviceStorage: mockDeviceStorage, isNative: true }
  );

  assert.equal(picked, true);
  assert.equal(res.ok, true);
  assert.equal(res.method, 'android-folder');
  assert.equal(res.folderName, 'SoChamCong');
  assert.deepEqual(capturedSave, {
    filename: 'sao-luu-sochamcong-2026-12-08.json',
    content: '{"ok":true}',
    mimeType: 'application/json',
  });
});

test('saveBackupFileToDevice falls back to document picker if user cancels folder tree picker', async () => {
  const mockDeviceStorage: DeviceStoragePlugin = {
    saveToFolder: async () => ({ saved: false, needsPermission: true }),
    pickFolder: async () => ({ granted: false, cancelled: true }),
    saveWithDocumentPicker: async (opts) => ({
      saved: true,
      cancelled: false,
      filename: opts.filename,
    }),
  };

  const res = await saveBackupFileToDevice(
    'bang-cong-2026-12.csv',
    'col1,col2',
    'text/csv;charset=utf-8;',
    { deviceStorage: mockDeviceStorage, isNative: true }
  );

  assert.equal(res.ok, true);
  assert.equal(res.method, 'android-picker');
  assert.equal(res.filename, 'bang-cong-2026-12.csv');
});

test('saveBackupFileToDevice returns cancelled when user dismisses both pickers on Android', async () => {
  const mockDeviceStorage: DeviceStoragePlugin = {
    saveToFolder: async () => ({ saved: false, needsPermission: true }),
    pickFolder: async () => ({ granted: false, cancelled: true }),
    saveWithDocumentPicker: async () => ({ saved: false, cancelled: true }),
  };

  const res = await saveBackupFileToDevice(
    'backup.json',
    '{}',
    'application/json',
    { deviceStorage: mockDeviceStorage, isNative: true }
  );

  assert.equal(res.ok, false);
  assert.equal(res.cancelled, true);
});

test('saveBackupFileToDevice uses browser blob download fallback on web', async () => {
  let downloaded: { filename: string; content: string; mimeType: string } | null = null;
  const res = await saveBackupFileToDevice(
    'backup.json',
    '{"web":1}',
    'application/json;charset=utf-8;',
    {
      deviceStorage: null,
      filesystem: null,
      isNative: false,
      blobDownload: (filename, content, mimeType) => {
        downloaded = { filename, content, mimeType };
      },
    }
  );

  assert.equal(res.ok, true);
  assert.equal(res.method, 'download');
  assert.deepEqual(downloaded, {
    filename: 'backup.json',
    content: '{"web":1}',
    mimeType: 'application/json;charset=utf-8;',
  });
});
