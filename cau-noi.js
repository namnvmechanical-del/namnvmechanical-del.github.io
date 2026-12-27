// Trên Android, giao diện nói chuyện với phần Java qua LTNA. Trên Windows, preload.js đã tạo sẵn window.ltn.
// Còn lại là trang web (iPhone): mọi thứ nằm trong trình duyệt.
(() => {
  const N = window.LTNA;
  if (!N) return window.ltn || web();
  let id = 0;
  const wait = {};
  window.onNative = (i, ok, v) => { const w = wait[i]; delete wait[i]; if (w) ok ? w[0](v) : w[1](new Error(v)); };
  const ask = fn => new Promise((ok, no) => { wait[++id] = [ok, no]; fn(id); });
  window.ltn = window.makeCore({
    http: (method, url, headers, body, ms) => ask(i => N.http(i, JSON.stringify({ method, url, headers, body, ms }))).then(JSON.parse),
    load: () => { try { return JSON.parse(N.load()); } catch { return {}; } },
    save: o => N.save(JSON.stringify(o)),
    listen: async state => { let port; const code = ask(i => { port = N.listen(i, state); }); code.catch(() => {}); if (!port) throw new Error('listen'); return { url: `http://127.0.0.1:${port}`, code, close: () => N.unlisten() }; },
    open: url => N.open(url),
    pick: () => ask(i => N.pick(i)),
    remind: o => ask(i => N.remind(i, JSON.stringify(o))),
    google: window.LTN_GOOGLE?.desktop, focus() {}, version: N.version(), voice: 'tts:', hosts: JSON.parse(N.hosts()),
  });

  function web() {
    const KHO = 'ltn-kho', home = location.origin + location.pathname.replace(/index\.html$/, ''), test = location.hostname === '127.0.0.1';
    window.LTNWEB = { home, hash: location.hash.slice(1) };
    if (location.hash) history.replaceState(null, '', home); // không để mã truy cập nằm lại trên thanh địa chỉ
    window.ltn = window.makeCore({
      kind: 'web', home,
      http: async (method, url, headers, body, ms) => {
        const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
        try { const r = await fetch(url, { method, headers, body, signal: c.signal }); return { status: r.status, text: await r.text() }; } finally { clearTimeout(t); }
      },
      load: () => { try { return JSON.parse(localStorage.getItem(KHO)); } catch { return {}; } },
      save: o => localStorage.setItem(KHO, JSON.stringify(o)),
      redirect: url => { location.href = url; return new Promise(() => {}); }, // trang sẽ rời đi
      online: () => fetch('https://www.googleapis.com/generate_204', { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => test),
      open: url => { window.open(url, '_blank', 'noopener'); },
      google: window.LTN_GOOGLE?.web, pick: async () => null, focus() {}, version: document.documentElement.dataset.v || '', voice: '',
      hosts: test ? JSON.parse(localStorage.getItem('ltn-thu') || '{}') : {},
    });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
