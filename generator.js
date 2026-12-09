(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const base = new URL('./', location.href).href;
  let items = [];
  let current = null; // selected catalog item or null for a custom link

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

  const saved = () => { try { return JSON.parse(localStorage.getItem('aftvCodes') || '{}'); } catch { return {}; } };
  const store = (k, v) => { try { const s = saved(); s[k] = v; localStorage.setItem('aftvCodes', JSON.stringify(s)); } catch { /* ignore */ } };

  function selectItem() {
    const v = $('#pick').value;
    current = items.find((i) => String(i.id) === v) || null;
    if (current) $('#url').value = new URL(current.url, base).href;
    refresh();
  }

  function refresh() {
    const own = $('#ownNum');
    const link = $('#ownLink');
    if (current) {
      own.textContent = current.id;
      link.textContent = base + '#' + current.id;
    } else {
      own.textContent = '—';
      link.textContent = 'Upload the file to the files/ folder to get a 2pct number.';
    }
    $('#copyOwn').disabled = !current;
    const code = current ? (current.aftv || saved()[current.name] || '') : '';
    $('#aftv').value = code;
    showAftv(code);
  }

  function showAftv(code) {
    const box = $('#aftvResult');
    if (!code) { box.hidden = true; return; }
    $('#aftvNum').textContent = code;
    $('#aftvHow').textContent = 'In the Downloader app, type ' + code + ' in the URL box (or open aftv.news/' + code + ').';
    const name = current ? current.name : 'YourFile.apk';
    $('#snippet').textContent = JSON.stringify(name) + ': { "aftv": ' + JSON.stringify(code) + ' }';
    box.hidden = false;
  }

  async function init() {
    const sel = $('#pick');
    try {
      const r = await fetch('catalog.json?_=' + Date.now(), { cache: 'no-store' });
      items = (await r.json()).items || [];
    } catch { items = []; }
    sel.replaceChildren(new Option(items.length ? 'Choose a file…' : 'No uploaded files yet (paste a link below)', ''));
    for (const it of items) sel.append(new Option(it.title + ' (#' + it.id + ')', String(it.id)));
    const want = location.hash.replace('#', '');
    if (want && items.some((i) => String(i.id) === want)) sel.value = want;
    selectItem();
  }

  $('#pick').addEventListener('change', selectItem);
  $('#url').addEventListener('input', () => {
    const typed = $('#url').value.trim();
    const match = items.find((i) => new URL(i.url, base).href === typed);
    if (match) { $('#pick').value = String(match.id); current = match; } else { $('#pick').value = ''; current = null; }
    refresh();
  });
  $('#copyUrl').addEventListener('click', () => { const u = $('#url').value.trim(); if (u) copy(u); else toast('Pick a file or paste a link first'); });
  $('#copyOwn').addEventListener('click', () => current && copy(base + '#' + current.id));
  $('#openAftv').addEventListener('click', () => {
    const u = $('#url').value.trim();
    if (!/^https?:\/\//i.test(u)) { toast('Pick a file or paste a link first'); return; }
    copy(u);
    window.open('https://go.aftvnews.com/', '_blank', 'noopener');
  });
  $('#saveAftv').addEventListener('click', () => {
    const code = $('#aftv').value.replace(/\D/g, '');
    if (!code) { toast('Enter the number you got from AFTVnews'); return; }
    if (current) store(current.name, code);
    showAftv(code);
  });
  $('#aftv').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#saveAftv').click(); });
  $('#copySnippet').addEventListener('click', () => copy($('#snippet').textContent));

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  init();
})();
