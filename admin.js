(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const CFG = { owner: 'KRAN-K', repo: '2pctdownloader', branch: 'main' };
  const MAX_BYTES = 95 * 1024 * 1024;
  let token = '';
  let file = null;
  let apk = null;      // analysis of the picked APK
  let editing = null;  // catalog item being edited (no new file)

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
  }
  const log = (msg) => { const l = $('#log'); l.hidden = false; l.textContent += (l.textContent ? '\n' : '') + msg; };

  // ---------- GitHub API ----------
  async function gh(path, opts = {}) {
    const r = await fetch('https://api.github.com' + path, {
      ...opts,
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    return r;
  }
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  const contentsPath = (p) => `/repos/${CFG.owner}/${CFG.repo}/contents/${enc(p)}`;

  async function getSha(path) {
    const r = await gh(contentsPath(path) + '?ref=' + CFG.branch);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('GitHub said ' + r.status + ' reading ' + path);
    return (await r.json()).sha;
  }
  async function put(path, b64, message) {
    const sha = await getSha(path);
    const r = await gh(contentsPath(path), {
      method: 'PUT',
      body: JSON.stringify({ message, content: b64, branch: CFG.branch, ...(sha ? { sha } : {}) }),
    });
    if (!r.ok) throw new Error('Upload of ' + path + ' failed (' + r.status + '): ' + ((await r.json().catch(() => ({}))).message || ''));
  }
  async function remove(path, message) {
    const sha = await getSha(path);
    if (!sha) return;
    const r = await gh(contentsPath(path), { method: 'DELETE', body: JSON.stringify({ message, sha, branch: CFG.branch }) });
    if (!r.ok) throw new Error('Delete of ' + path + ' failed (' + r.status + ')');
  }
  const textToB64 = (t) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
  const fileToB64 = (f) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(f); });

  // ---------- sign in ----------
  async function signIn(t, silent) {
    token = t.trim();
    if (!token) return;
    try {
      const r = await gh(`/repos/${CFG.owner}/${CFG.repo}`);
      if (r.status === 401 || r.status === 404) throw new Error('That token was not accepted for this repo.');
      if (!r.ok) throw new Error('GitHub error ' + r.status);
      const j = await r.json();
      if (!j.permissions?.push) throw new Error('This token can read the repo but not write to it. Give it Contents: Read and write.');
      localStorage.setItem('ghToken', token);
      $('#who').textContent = 'Signed in for ' + j.full_name;
      $('#loginBox').hidden = true; $('#adminBox').hidden = false;
      loadManage();
    } catch (e) {
      token = '';
      if (!silent) $('#loginMsg').textContent = e.message;
      else localStorage.removeItem('ghToken');
    }
  }
  $('#login').addEventListener('click', () => signIn($('#token').value));
  $('#token').addEventListener('keydown', (e) => { if (e.key === 'Enter') signIn($('#token').value); });
  $('#logout').addEventListener('click', () => { localStorage.removeItem('ghToken'); location.reload(); });

  // ---------- explanation builder ----------
  const safeName = (n) => n.replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^\.+/, '_');
  const fmtSize = (n) => (n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  const lowerFirst = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

  function describeFacts(a) {
    const parts = [];
    if (a.package) parts.push('Package: ' + a.package);
    if (a.versionName) parts.push('Version: ' + a.versionName + (a.versionCode ? ' (build ' + a.versionCode + ')' : ''));
    if (a.minAndroid) parts.push('Needs: ' + a.minAndroid + ' or newer');
    if (a.abis.length) parts.push('CPU types: ' + a.abis.join(', '));
    parts.push('Permissions requested: ' + a.permissions.length);
    return parts.join('\n');
  }

  function baselineExplanation(a, title) {
    const device = a.isTv ? 'Android TV and Fire TV devices' : 'Android phones and tablets';
    const high = a.permissions.filter((p) => p.level === 'high');
    const med = a.permissions.filter((p) => p.level === 'med');
    let s = `${title} is an Android app${a.package ? ' (' + a.package + ')' : ''}. It is built for ${device}`;
    if (a.minAndroid) s += ` and needs ${a.minAndroid} or newer`;
    s += '.';
    if (high.length) s += ` It asks for sensitive access: ${high.map((p) => lowerFirst(p.label)).join('; ')}.`;
    else if (med.length) s += ` It asks for some access to your device: ${med.map((p) => lowerFirst(p.label)).join('; ')}.`;
    else s += ' It only asks for routine permissions.';
    return s;
  }

  function readForm() {
    return {
      title: $('#title').value.trim(),
      version: $('#version').value.trim(),
      summary: $('#summary').value.trim(),
      about: $('#about').value.trim(),
      features: lines($('#features').value),
      notes: lines($('#notes').value),
      aftv: $('#aftv').value.replace(/\D/g, ''),
    };
  }

  function draft() {
    const f = readForm();
    const title = f.title || (file ? file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ') : '');
    if (!f.title) $('#title').value = title;
    if (apk) {
      if (!f.version && apk.versionName) $('#version').value = apk.versionName;
      if (!f.summary) $('#summary').value = (apk.isTv ? 'Android TV / Fire TV app' : 'Android app') + (apk.minAndroid ? ', needs ' + apk.minAndroid + '+' : '') + '.';
      if (!f.about) $('#about').value = baselineExplanation(apk, title);
    } else if (file) {
      const ext = (file.name.split('.').pop() || 'file').toUpperCase();
      if (!f.summary) $('#summary').value = ext + ' file, ' + fmtSize(file.size) + '.';
      if (!f.about) $('#about').value = `${title} is a ${ext} file (${fmtSize(file.size)}). Add a few sentences here about what it is and what to do with it.`;
    }
    toast('Draft filled in. Edit anything you like.');
  }

  async function improveWithClaude() {
    const key = localStorage.getItem('aiKey');
    if (!key) { toast('Add a Claude API key first (see below)'); $('#aiKey').closest('details').open = true; return; }
    const f = readForm();
    const facts = apk ? { kind: 'Android APK', ...apk, permissions: apk.permissions.map((p) => `${p.label} [${p.level}]`) } : { kind: 'file', name: file?.name, size: file ? fmtSize(file.size) : '' };
    const prompt = `You write the description shown on a small download site, so people know exactly what they are downloading.
Use ONLY the verified facts and the owner's notes below. Do not invent features, publishers or claims. If you are unsure what the app does, say what the facts show and keep it short.
Write plain, friendly English for non-technical people. Mention anything sensitive it can access.

VERIFIED FACTS:
${JSON.stringify(facts, null, 2)}

OWNER'S NOTES:
Title: ${f.title}
Summary: ${f.summary}
About: ${f.about}
Highlights: ${f.features.join('; ')}
Warnings: ${f.notes.join('; ')}

Reply with ONLY a JSON object: {"summary": "one line, max 160 chars", "about": "2-4 short paragraphs separated by blank lines", "features": ["up to 6 short bullets"]}`;
    $('#aiBtn').disabled = true; $('#aiBtn').textContent = 'Working…';
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 1200, messages: [{ role: 'user', content: prompt }] }),
      });
      if (!r.ok) throw new Error('Claude API said ' + r.status);
      const txt = (await r.json()).content?.map((c) => c.text || '').join('') || '';
      const j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
      if (j.summary) $('#summary').value = String(j.summary).slice(0, 200);
      if (j.about) $('#about').value = String(j.about);
      if (Array.isArray(j.features)) $('#features').value = j.features.map(String).join('\n');
      toast('Updated. Please read it before publishing.');
    } catch (e) { toast('Could not use Claude: ' + e.message); }
    finally { $('#aiBtn').disabled = false; $('#aiBtn').textContent = 'Improve with Claude'; }
  }

  // ---------- file picking ----------
  $('#file').addEventListener('change', async () => {
    file = $('#file').files[0] || null; apk = null; editing = null;
    const box = $('#facts');
    if (!file) { box.hidden = true; return; }
    box.hidden = false;
    if (file.size > MAX_BYTES) { box.textContent = 'This file is ' + fmtSize(file.size) + '. The limit through GitHub is about 95 MB.'; file = null; return; }
    box.textContent = file.name + ' · ' + fmtSize(file.size);
    if (/\.apk$/i.test(file.name)) {
      try {
        apk = await ApkInfo.analyzeApk(file);
        box.textContent = file.name + ' · ' + fmtSize(file.size) + '\n' + describeFacts(apk) +
          (apk.debuggable ? '\nWarning: this is a debug build.' : '');
      } catch (e) { box.textContent += '\nCould not read APK details: ' + e.message; }
    }
    if (!$('#title').value) draft();
  });

  $('#draft').addEventListener('click', draft);
  $('#aiBtn').addEventListener('click', improveWithClaude);
  $('#saveKey').addEventListener('click', () => { const k = $('#aiKey').value.trim(); if (k) { localStorage.setItem('aiKey', k); $('#aiKey').value = ''; toast('Key saved on this device'); } });

  // ---------- publish ----------
  $('#publish').addEventListener('click', async () => {
    const f = readForm();
    if (!editing && !file) { toast('Choose a file first'); return; }
    if (!f.title || !f.summary) { toast('Add a title and a one-line summary'); return; }
    const name = editing ? editing.name : safeName(file.name);
    const btn = $('#publish'); btn.disabled = true;
    $('#log').textContent = ''; $('#log').hidden = true;
    try {
      const detail = {
        title: f.title, version: f.version, summary: f.summary, about: f.about,
        features: f.features, notes: f.notes, aftv: f.aftv,
        apk: apk || editing?.detail?.apk || null,
        updated: new Date().toISOString(),
      };
      log('Saving explanation…');
      await put('details/' + name + '.json', textToB64(JSON.stringify(detail, null, 2) + '\n'), 'Details for ' + name);
      if (!editing) {
        log('Uploading ' + name + ' (' + fmtSize(file.size) + ')… this can take a minute.');
        await put('files/' + name, await fileToB64(file), 'Add ' + name);
      }
      log('Done. The site rebuilds now and the file appears in about a minute.');
      toast('Published');
      editing = null; file = null; apk = null; $('#file').value = '';
      setTimeout(loadManage, 4000);
    } catch (e) { log('Failed: ' + e.message); }
    finally { btn.disabled = false; }
  });

  // ---------- manage ----------
  async function loadManage() {
    const box = $('#manage');
    try {
      const items = (await (await fetch('catalog.json?_=' + Date.now(), { cache: 'no-store' })).json()).items || [];
      box.replaceChildren();
      if (!items.length) { box.textContent = 'Nothing uploaded yet.'; return; }
      for (const it of items) {
        const row = document.createElement('div');
        row.className = 'row'; row.style.alignItems = 'center';
        const label = document.createElement('span');
        label.style.flex = '1 1 200px'; label.textContent = it.title + ' (#' + it.id + ', ' + fmtSize(it.size) + ')';
        const edit = document.createElement('button'); edit.className = 'btn'; edit.type = 'button'; edit.textContent = 'Edit explanation';
        edit.onclick = () => startEdit(it);
        const del = document.createElement('button'); del.className = 'btn'; del.type = 'button'; del.textContent = 'Delete';
        del.onclick = () => deleteItem(it);
        row.append(label, edit, del); box.append(row);
      }
    } catch { box.textContent = 'Could not load the list.'; }
  }

  function startEdit(it) {
    editing = it; file = null; apk = null; $('#file').value = '';
    const d = it.detail || {};
    $('#title').value = it.title; $('#version').value = it.version || '';
    $('#summary').value = it.description || ''; $('#about').value = d.about || '';
    $('#features').value = (d.features || []).join('\n'); $('#notes').value = (d.notes || []).join('\n');
    $('#aftv').value = it.aftv || '';
    const box = $('#facts'); box.hidden = false; box.textContent = 'Editing the explanation for ' + it.name + ' (the file itself stays as it is).';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteItem(it) {
    if (!confirm('Delete ' + it.name + ' from the site? This cannot be undone.')) return;
    try {
      await remove('files/' + it.name, 'Remove ' + it.name);
      await remove('details/' + it.name + '.json', 'Remove details for ' + it.name);
      toast('Deleted. The site updates in about a minute.');
      setTimeout(loadManage, 4000);
    } catch (e) { toast(e.message); }
  }

  const saved = localStorage.getItem('ghToken');
  if (saved) signIn(saved, true);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
