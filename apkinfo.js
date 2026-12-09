// Reads facts out of an APK in the browser: manifest fields, permissions, CPU types.
// Nothing is uploaded anywhere; it only reads the file you picked.
(() => {
  'use strict';

  const ANDROID = { 14: '4.0', 16: '4.1', 19: '4.4', 21: '5.0', 22: '5.1', 23: '6.0', 24: '7.0', 25: '7.1', 26: '8.0', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
  const androidName = (sdk) => {
    if (!sdk) return '';
    if (ANDROID[sdk]) return 'Android ' + ANDROID[sdk];
    const keys = Object.keys(ANDROID).map(Number).sort((a, b) => a - b);
    const lower = keys.filter((k) => k <= sdk).pop();
    return lower ? 'Android ' + ANDROID[lower] + (lower === sdk ? '' : '+') : 'API ' + sdk;
  };

  // level: low = ordinary, med = touches personal data/hardware, high = sensitive or powerful
  const PERMS = {
    INTERNET: ['Connect to the internet', 'low'],
    ACCESS_NETWORK_STATE: ['See whether you are online', 'low'],
    ACCESS_WIFI_STATE: ['See Wi-Fi status', 'low'],
    CHANGE_WIFI_STATE: ['Turn Wi-Fi on or off', 'med'],
    BLUETOOTH: ['Use Bluetooth', 'low'],
    BLUETOOTH_CONNECT: ['Connect to Bluetooth devices', 'med'],
    BLUETOOTH_SCAN: ['Scan for nearby Bluetooth devices', 'med'],
    VIBRATE: ['Vibrate the device', 'low'],
    WAKE_LOCK: ['Keep the device awake', 'low'],
    FOREGROUND_SERVICE: ['Run ongoing background work with a notification', 'low'],
    RECEIVE_BOOT_COMPLETED: ['Start automatically when the device boots', 'low'],
    POST_NOTIFICATIONS: ['Show notifications', 'low'],
    REQUEST_INSTALL_PACKAGES: ['Ask to install other apps (APKs)', 'med'],
    REQUEST_DELETE_PACKAGES: ['Ask to uninstall apps', 'med'],
    QUERY_ALL_PACKAGES: ['See the full list of apps installed', 'med'],
    READ_EXTERNAL_STORAGE: ['Read files on shared storage', 'med'],
    WRITE_EXTERNAL_STORAGE: ['Write files to shared storage', 'med'],
    MANAGE_EXTERNAL_STORAGE: ['Access ALL files on the device', 'high'],
    READ_MEDIA_IMAGES: ['Read your photos', 'med'],
    READ_MEDIA_VIDEO: ['Read your videos', 'med'],
    READ_MEDIA_AUDIO: ['Read your audio files', 'med'],
    CAMERA: ['Use the camera', 'high'],
    RECORD_AUDIO: ['Record audio with the microphone', 'high'],
    ACCESS_FINE_LOCATION: ['Know your precise location', 'high'],
    ACCESS_COARSE_LOCATION: ['Know your approximate location', 'med'],
    ACCESS_BACKGROUND_LOCATION: ['Know your location even when the app is closed', 'high'],
    READ_CONTACTS: ['Read your contacts', 'high'],
    WRITE_CONTACTS: ['Change your contacts', 'high'],
    READ_CALENDAR: ['Read your calendar', 'high'],
    READ_SMS: ['Read your text messages', 'high'],
    SEND_SMS: ['Send text messages', 'high'],
    RECEIVE_SMS: ['Receive text messages', 'high'],
    READ_PHONE_STATE: ['See phone status and identity', 'high'],
    CALL_PHONE: ['Place phone calls', 'high'],
    READ_CALL_LOG: ['Read your call history', 'high'],
    SYSTEM_ALERT_WINDOW: ['Draw on top of other apps', 'high'],
    BIND_ACCESSIBILITY_SERVICE: ['Read and control the screen (accessibility)', 'high'],
    BIND_DEVICE_ADMIN: ['Act as a device administrator', 'high'],
    PACKAGE_USAGE_STATS: ['See which apps you use and when', 'high'],
    WRITE_SETTINGS: ['Change system settings', 'med'],
    SCHEDULE_EXACT_ALARM: ['Set exact alarms', 'low'],
    USE_BIOMETRIC: ['Use fingerprint or face unlock', 'low'],
    USE_FINGERPRINT: ['Use fingerprint unlock', 'low'],
    NFC: ['Use NFC', 'low'],
    FOREGROUND_SERVICE_DATA_SYNC: ['Run background data sync', 'low'],
    FOREGROUND_SERVICE_MEDIA_PLAYBACK: ['Play media in the background', 'low'],
    REORDER_TASKS: ['Move other apps to front', 'med'],
    KILL_BACKGROUND_PROCESSES: ['Close other apps running in the background', 'med'],
    GET_TASKS: ['See which apps are running', 'med'],
    DISABLE_KEYGUARD: ['Turn off the lock screen', 'med'],
    CHANGE_NETWORK_STATE: ['Change network connectivity', 'med'],
    NEARBY_WIFI_DEVICES: ['Find nearby Wi-Fi devices', 'med'],
    ACTIVITY_RECOGNITION: ['See your physical activity', 'med'],
  };

  function describePermission(full) {
    const short = full.replace(/^android\.permission\./, '');
    const hit = PERMS[short];
    if (hit) return { name: short, label: hit[0], level: hit[1] };
    const custom = !full.startsWith('android.permission.');
    return { name: short.split('.').slice(-1)[0] || short, label: custom ? 'App-specific permission' : 'Other system permission', level: 'low', raw: full };
  }

  // ---- zip ----
  const u16 = (dv, o) => dv.getUint16(o, true);
  const u32 = (dv, o) => dv.getUint32(o, true);

  async function readZipEntries(file) {
    const tailLen = Math.min(file.size, 70000);
    const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Not a valid zip/APK file');
    const count = u16(tail, eocd + 10);
    const cdSize = u32(tail, eocd + 12);
    const cdOff = u32(tail, eocd + 16);
    const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
    const dec = new TextDecoder();
    const entries = [];
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
      if (u32(cd, p) !== 0x02014b50) break;
      const method = u16(cd, p + 10);
      const csize = u32(cd, p + 20);
      const usize = u32(cd, p + 24);
      const nlen = u16(cd, p + 28), elen = u16(cd, p + 30), clen = u16(cd, p + 32);
      const lho = u32(cd, p + 42);
      const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nlen));
      entries.push({ name, method, csize, usize, lho });
      p += 46 + nlen + elen + clen;
    }
    return entries;
  }

  async function readEntry(file, e) {
    const lh = new DataView(await file.slice(e.lho, e.lho + 30).arrayBuffer());
    const start = e.lho + 30 + u16(lh, 26) + u16(lh, 28);
    const raw = file.slice(start, start + e.csize);
    if (e.method === 0) return new Uint8Array(await raw.arrayBuffer());
    if (e.method !== 8) throw new Error('Unsupported compression');
    const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // ---- binary AndroidManifest.xml ----
  function parseAxml(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (u16(dv, 0) !== 0x0003) throw new Error('Not a binary manifest');
    const total = u32(dv, 4);
    let off = u16(dv, 2);
    let strings = [];
    const elements = [];
    const utf16 = new TextDecoder('utf-16le');
    const utf8 = new TextDecoder('utf-8');

    while (off + 8 <= total && off + 8 <= bytes.length) {
      const type = u16(dv, off), hsize = u16(dv, off + 2), size = u32(dv, off + 4);
      if (size === 0) break;
      if (type === 0x0001) {
        const count = u32(dv, off + 8), flags = u32(dv, off + 16), sStart = u32(dv, off + 20);
        const isUtf8 = (flags & 0x100) !== 0;
        strings = new Array(count);
        for (let i = 0; i < count; i++) {
          let p = off + sStart + u32(dv, off + hsize + i * 4);
          if (isUtf8) {
            let l = bytes[p++]; if (l & 0x80) p++;                 // char length
            let bl = bytes[p++]; if (bl & 0x80) { bl = ((bl & 0x7f) << 8) | bytes[p++]; }
            strings[i] = utf8.decode(bytes.subarray(p, p + bl));
          } else {
            let l = u16(dv, p); p += 2;
            if (l & 0x8000) { l = ((l & 0x7fff) << 16) | u16(dv, p); p += 2; }
            strings[i] = utf16.decode(bytes.subarray(p, p + l * 2));
          }
        }
      } else if (type === 0x0102) {
        const nameIdx = u32(dv, off + 20);
        const aStart = u16(dv, off + 24), aSize = u16(dv, off + 26), aCount = u16(dv, off + 28);
        const attrs = {};
        for (let i = 0; i < aCount; i++) {
          const a = off + 16 + aStart + i * aSize;
          const an = strings[u32(dv, a + 4)];
          const rawIdx = u32(dv, a + 8);
          const dtype = bytes[a + 15];
          const data = dv.getUint32(a + 16, true);
          let val;
          if (dtype === 0x03) val = strings[data] ?? (rawIdx !== 0xffffffff ? strings[rawIdx] : '');
          else if (dtype === 0x10) val = dv.getInt32(a + 16, true);
          else if (dtype === 0x11) val = data;
          else if (dtype === 0x12) val = data !== 0;
          else if (dtype === 0x01) val = { ref: data };
          else val = data;
          attrs[an] = val;
        }
        elements.push({ tag: strings[nameIdx], attrs });
      }
      off += size;
    }
    return elements;
  }

  async function analyzeApk(file) {
    const entries = await readZipEntries(file);
    const man = entries.find((e) => e.name === 'AndroidManifest.xml');
    if (!man) throw new Error('No AndroidManifest.xml found. Is this really an APK?');
    const els = parseAxml(await readEntry(file, man));
    const get = (tag) => els.filter((e) => e.tag === tag);
    const m = get('manifest')[0]?.attrs || {};
    const sdk = get('uses-sdk')[0]?.attrs || {};
    const app = get('application')[0]?.attrs || {};
    const str = (v) => (typeof v === 'string' ? v : '');
    const perms = [...new Set(
      [...get('uses-permission'), ...get('uses-permission-sdk-23')].map((e) => e.attrs.name).filter(Boolean))].map(describePermission);
    const order = { high: 0, med: 1, low: 2 };
    perms.sort((a, b) => order[a.level] - order[b.level] || a.name.localeCompare(b.name));
    const abis = [...new Set(entries.map((e) => /^lib\/([^/]+)\//.exec(e.name)?.[1]).filter(Boolean))];
    const features = get('uses-feature').map((e) => ({ name: e.attrs.name || (e.attrs.glEsVersion ? 'OpenGL ES' : ''), required: e.attrs.required !== false })).filter((f) => f.name);
    return {
      package: str(m.package),
      versionName: str(m.versionName) || (typeof m.versionName === 'object' ? '' : String(m.versionName ?? '')),
      versionCode: typeof m.versionCode === 'number' ? m.versionCode : (m.versionCode ?? 0),
      minSdk: typeof sdk.minSdkVersion === 'number' ? sdk.minSdkVersion : 0,
      targetSdk: typeof sdk.targetSdkVersion === 'number' ? sdk.targetSdkVersion : 0,
      minAndroid: androidName(typeof sdk.minSdkVersion === 'number' ? sdk.minSdkVersion : 0),
      label: str(app.label),
      debuggable: app.debuggable === true,
      activities: get('activity').length + get('activity-alias').length,
      services: get('service').length,
      abis,
      features,
      permissions: perms,
      dexFiles: entries.filter((e) => /^classes\d*\.dex$/.test(e.name)).length,
      isTv: els.some((e) => e.tag === 'category' && /LEANBACK_LAUNCHER/.test(e.attrs.name || '')),
    };
  }

  window.ApkInfo = { analyzeApk, androidName, describePermission };
})();
