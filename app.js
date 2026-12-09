(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const base = new URL('./', location.href).href;
  let items = [];
  let filter = 'all';

  const fmtSize = (n) => {
    if (n < 1024) return n + ' B';
    const u = ['KB', 'MB', 'GB'];
    let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
    return n.toFixed(n >= 100 ? 0 : 1) + ' ' + u[i];
  };

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 1800);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    toast('Copied');
  }

  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const kid of kids) if (kid) e.append(kid);
    return e;
  }

  function card(it) {
    const abs = new URL(it.url, base).href;
    const meta = el('div', { class: 'meta' },
      el('span', { class: 'badge', text: it.ext || 'file' }),
      it.version && el('span', { text: 'v' + it.version.replace(/^v/i, '') }),
      el('span', { text: fmtSize(it.size) }),
      el('span', { text: it.added }));
    const codes = el('div', { class: 'codes' },
      el('span', { class: 'code' }, document.createTextNode('2pct # '), el('b', { text: String(it.id) })),
      it.aftv && el('span', { class: 'code', title: 'Enter this number in the Downloader app (AFTVnews)' },
        document.createTextNode('Downloader code '), el('b', { text: it.aftv })));
    const a = el('a', { class: 'btn primary', href: abs, download: it.name, text: 'Download' });
    const share = el('button', { class: 'btn', type: 'button', text: 'Copy link', onclick: () => copy(base + '#' + it.id) });
    const hash = el('details', {}, el('summary', { text: 'SHA-256' }), el('div', { class: 'hash', text: it.sha256 }));
    return el('article', { class: 'card', id: 'f' + it.id },
      el('h2', { text: it.title }), meta,
      it.description && el('p', { class: 'desc', text: it.description }),
      explain(it),
      codes, el('div', { class: 'actions' }, a, share), hash);
  }

  const LEVEL = { high: 'Sensitive', med: 'Device access', low: 'Routine' };

  function explain(it) {
    const d = it.detail;
    if (!d) return null;
    const body = el('div', { class: 'explain' });
    if (d.about) for (const para of d.about.split(/\n\s*\n/)) body.append(el('p', { text: para.trim() }));
    if (d.features && d.features.length) {
      body.append(el('h3', { text: 'Highlights' }), el('ul', {}, ...d.features.map((f) => el('li', { text: f }))));
    }
    if (d.notes && d.notes.length) {
      body.append(el('h3', { text: 'Good to know' }), el('ul', {}, ...d.notes.map((f) => el('li', { text: f }))));
    }
    const a = d.apk;
    if (a) {
      const rows = [];
      if (a.package) rows.push(['App ID', a.package]);
      if (a.versionName) rows.push(['Version', a.versionName + (a.versionCode ? ' (build ' + a.versionCode + ')' : '')]);
      if (a.minAndroid) rows.push(['Needs', a.minAndroid + ' or newer']);
      rows.push(['Made for', a.isTv ? 'Android TV / Fire TV' : 'Phones and tablets']);
      if (a.abis && a.abis.length) rows.push(['CPU types', a.abis.join(', ')]);
      body.append(el('h3', { text: 'App details' }),
        el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])));
      const perms = a.permissions || [];
      body.append(el('h3', { text: 'What it can access (' + perms.length + ')' }));
      if (!perms.length) body.append(el('p', { text: 'It asks for no special permissions.' }));
      else body.append(el('ul', { class: 'perms' }, ...perms.map((p) =>
        el('li', {}, el('span', { class: 'lvl ' + p.level, text: LEVEL[p.level] || 'Routine' }), document.createTextNode(' ' + p.label)))));
      body.append(el('p', { class: 'hash', text: 'Read directly from the APK file, so this list is what the app really requests.' }));
    }
    const how = /\.apk$/i.test(it.name)
      ? 'To install: download it, open it, and allow installs from this source if Android asks. On Fire TV or Android TV, use the Downloader app and enter the code above.'
      : 'Download it and open it with an app that supports this file type.';
    body.append(el('p', { class: 'hash', text: how }));
    return el('details', { class: 'what' }, el('summary', { text: 'What is this?' }), body);
  }

  function render(highlightId) {
    const q = $('#q').value.trim().toLowerCase();
    const list = items.filter((it) => {
      if (filter === 'apk' && it.ext !== 'apk') return false;
      if (filter === 'other' && it.ext === 'apk') return false;
      if (!q) return true;
      return [it.title, it.name, it.description, String(it.id), it.aftv].join(' ').toLowerCase().includes(q);
    });
    const box = $('#list');
    box.replaceChildren(...list.map(card));
    const empty = $('#empty');
    empty.hidden = list.length > 0;
    if (!list.length) empty.textContent = items.length ? 'Nothing matches that search.' : 'No files yet. Check back soon.';
    if (highlightId) {
      const c = document.getElementById('f' + highlightId);
      if (c) { c.classList.add('hit'); c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }
  }

  function findByNumber(n) {
    n = String(n).replace(/\D/g, '');
    if (!n) return null;
    return items.find((i) => String(i.id) === n) || items.find((i) => i.aftv === n) || null;
  }

  function lookup(n) {
    const it = findByNumber(n);
    if (!it) { toast('No file with that number'); return; }
    filter = 'all';
    document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.f === 'all')));
    $('#q').value = '';
    render(it.id);
  }

  function platformNote() {
    const ua = navigator.userAgent;
    const n = $('#platformNote');
    const set = (html) => { n.replaceChildren(); n.insertAdjacentHTML('afterbegin', html); n.hidden = false; };
    if (/Android/i.test(ua)) {
      set('<b>On Android:</b> tap Download, then open the file from your notifications or Downloads. If asked, allow installs from this browser.');
    } else if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) {
      set('<b>On a computer:</b> files download normally. APKs are Android apps &mdash; copy them to an Android phone, tablet or TV to install.');
    }
  }

  async function init() {
    platformNote();
    try {
      const r = await fetch('catalog.json?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      items = (await r.json()).items || [];
    } catch {
      $('#empty').hidden = false;
      $('#empty').textContent = 'Could not load the file list. Try again in a minute.';
      return;
    }
    const h = location.hash.replace('#', '');
    render();
    if (h) lookup(h);
  }

  $('#q').addEventListener('input', () => render());
  $('#go').addEventListener('click', () => lookup($('#num').value));
  $('#num').addEventListener('keydown', (e) => { if (e.key === 'Enter') lookup($('#num').value); });
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
    render();
  });
  window.addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (h) lookup(h); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  init();
})();
