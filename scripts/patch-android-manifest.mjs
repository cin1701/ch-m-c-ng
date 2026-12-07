import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve(
  process.cwd(),
  'android',
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);

if (!fs.existsSync(manifestPath)) {
  console.log('AndroidManifest.xml not found, skipping manifest patch.');
  process.exit(0);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const requiredPermissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
];

const missingLines = requiredPermissions
  .filter((perm) => !xml.includes(perm))
  .map((perm) => `    <uses-permission android:name="${perm}" />`);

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
