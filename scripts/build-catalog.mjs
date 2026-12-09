// Scans ./files, keeps stable download numbers in meta.json, and writes catalog.json.
// Run locally:  node scripts/build-catalog.mjs
// GitHub Actions runs it automatically on every push.
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const filesDir = join(root, 'files');
const detailsDir = join(root, 'details');
const metaPath = join(root, 'meta.json');
const catalogPath = join(root, 'catalog.json');

const meta = existsSync(metaPath)
  ? JSON.parse(readFileSync(metaPath, 'utf8'))
  : { nextId: 1000, items: {} };
meta.nextId ??= 1000;
meta.items ??= {};

const sha256 = (path) =>
  new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(path).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });

const names = existsSync(filesDir)
  ? readdirSync(filesDir).filter((n) => !n.startsWith('.') && statSync(join(filesDir, n)).isFile() && n.toLowerCase() !== 'readme.md')
  : [];
names.sort((a, b) => a.localeCompare(b));

const today = new Date().toISOString().slice(0, 10);
const usedIds = new Set(Object.values(meta.items).map((m) => m.id).filter(Boolean));
const items = [];

for (const name of names) {
  const st = statSync(join(filesDir, name));
  let m = meta.items[name];
  if (!m) m = meta.items[name] = {};
  if (!m.id) {
    while (usedIds.has(meta.nextId)) meta.nextId++;
    m.id = meta.nextId++;
    usedIds.add(m.id);
  }
  m.added ??= today;
  const ext = extname(name).slice(1).toLowerCase();
  // Explanation written on the Admin page lives in details/<file>.json and wins over meta.json.
  let d = {};
  const dPath = join(detailsDir, name + '.json');
  if (existsSync(dPath)) {
    try { d = JSON.parse(readFileSync(dPath, 'utf8')); } catch (e) { console.warn('Bad JSON in', dPath); }
  }
  const aftv = String(d.aftv || m.aftv || '').replace(/\D/g, '');
  items.push({
    id: m.id,
    name,
    title: d.title || m.title || name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '),
    description: d.summary || m.description || '',
    version: d.version || m.version || '',
    detail: (d.about || d.features?.length || d.notes?.length || d.apk) ? {
      about: d.about || '',
      features: d.features || [],
      notes: d.notes || [],
      apk: d.apk || null,
      updated: d.updated || '',
    } : null,
    aftv,
    ext,
    size: st.size,
    sha256: await sha256(join(filesDir, name)),
    added: m.added,
    url: 'files/' + encodeURIComponent(name),
  });
}

items.sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title));

writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
writeFileSync(catalogPath, JSON.stringify({ generated: new Date().toISOString(), items }, null, 2) + '\n');
console.log(`catalog.json: ${items.length} file(s)`);
