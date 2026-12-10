// Usage: node scripts/describe-apk.mjs path/to/app.apk
// Writes details/<apk name>.json using the same APK reader the Admin page uses,
// so the public explanation always matches what the APK really requests.
import { openAsBlob, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = globalThis;
await import('../apkinfo.js');

const apkPath = process.argv[2];
if (!apkPath) { console.error('Give the APK path'); process.exit(1); }
const apk = await globalThis.ApkInfo.analyzeApk(await openAsBlob(apkPath));
const name = basename(apkPath);

const detail = {
  title: '2% Downloader (Android app)',
  version: apk.versionName,
  summary: 'The Android app for this site: browse and download files, and install APKs in a couple of taps.',
  about:
    'This is the app version of the site you are on. It shows the same list of files, downloads them with Android\'s normal download manager, and offers to install APKs when they finish.\n\n' +
    'Uploading is only possible for the site owner, who signs in with a private GitHub token on the Admin page. Everyone else can only browse and download.',
  features: [
    'Same files and explanations as the website',
    'Downloads go to your Downloads folder with a notification',
    'Offers to install downloaded APKs',
    'Links to other websites open in your normal browser',
  ],
  notes: [
    'Android may ask you to allow installs from this app the first time you open an APK.',
    'Needs an internet connection to load the list of files.',
  ],
  aftv: '',
  apk,
  updated: new Date().toISOString(),
};
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'details', name + '.json');
writeFileSync(out, JSON.stringify(detail, null, 2) + '\n');
console.log('wrote', out, `(${apk.permissions.length} permissions, v${apk.versionName})`);
