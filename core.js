// Phần dùng chung cho Windows và Android: đăng nhập Google, lưu tiến độ lên Google Drive, gọi Gemini.
// d là phần riêng của từng máy: http(method, url, headers, body, ms) → {status, text}, load(), save(obj), listen(state) → {url, code, close},
// (riêng trang web: kind 'web', wipe() và redirect(địa chỉ) thay cho listen; Google trả thẳng mã truy cập về trang)
// remind(lịch) → đặt giờ nhắc học trên máy, 'denied' nếu máy không cho hiện thông báo
// open(url), pick() → chữ trong file hoặc null, focus(), version, voice (địa chỉ cài đặt giọng nói), hosts (chỉ dùng khi chạy thử).
(root => {
  const SCOPE = 'openid email https://www.googleapis.com/auth/drive.appdata', FILE = 'tien-do.json';
  const HOSTS = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', drive: 'https://www.googleapis.com', gemini: 'https://generativelanguage.googleapis.com' };
  class Fail extends Error {
    constructor(code) { super(code); this.code = code; }
  }
  const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
  const sha = async s => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const parse = t => { try { return JSON.parse(t); } catch { return {}; } };

  function makeCore(d) {
    const H = { ...HOSTS, ...d.hosts }, secret = d.load() || {};
    // Mã kết nối gắn sẵn trong app (google.json); người đang đăng nhập bằng mã riêng thì giữ nguyên
    if (d.google?.id && !secret.user) secret.google = { ...d.google };
    const store = () => d.save(secret);
    const good = r => r.status >= 200 && r.status < 300;
    async function call(method, url, headers = {}, body = null, ms = 30000) {
      let r;
      try { r = await d.http(method, url, headers, body, ms); } catch { throw new Fail('offline'); }
      return r;
    }
    const form = (url, o) => call('POST', url, { 'content-type': 'application/x-www-form-urlencoded' }, new URLSearchParams(o).toString());

    // ---- Google ----
    let access = null, attempt = null;
    const client = () => ({ client_id: secret.google.id, ...(secret.google.secret ? { client_secret: secret.google.secret } : {}) });
    const state = () => ({ google: !!secret.google, ready: !!d.google?.id, user: secret.user ? { id: secret.user.id, email: secret.user.email } : null, gemini: !!secret.gemini, version: d.version, web: d.kind === 'web', client: d.kind === 'web' ? secret.google?.id || '' : undefined });
    // ---- Trang web: Google chỉ cấp mã dùng trong một giờ, nên mỗi lần mở app xin lại lặng lẽ (prompt=none) ----
    const webLogin = quiet => {
      const state = random(24);
      secret.asked = { state, quiet };
      store();
      return d.redirect(`${H.auth}?${new URLSearchParams({ client_id: secret.google.id, redirect_uri: d.home, response_type: 'token', scope: SCOPE, state, ...(quiet ? { prompt: 'none', login_hint: secret.user.email } : { prompt: 'select_account' }) })}`);
    };
    // Gọi khi trang vừa mở; trả về mã lỗi nếu lần đăng nhập vừa rồi không thành
    async function webReturn(hash) {
      if (secret.access) access = secret.access;
      const q = new URLSearchParams(hash), asked = secret.asked;
      if (q.get('state') && asked && q.get('state') === asked.state) {
        secret.asked = null;
        store();
        if (!q.get('access_token')) return asked.quiet ? 'expired' : 'denied';
        if (!String(q.get('scope')).includes('drive.appdata')) return 'no_drive';
        const token = q.get('access_token'), r = await call('GET', `${H.drive}/oauth2/v3/userinfo`, { authorization: `Bearer ${token}` });
        if (!good(r)) return 'login_failed';
        const who = parse(r.text);
        access = secret.access = { token, until: Date.now() + (Number(q.get('expires_in')) - 60) * 1000 };
        secret.user = { id: who.sub, email: who.email || '', file: secret.user?.id === who.sub ? secret.user.file : null };
        store();
        return null;
      }
      if (secret.user && !(access?.until > Date.now()) && await d.online()) { await webLogin(true); return 'leaving'; }
      return null;
    }
    async function setClient(id) {
      id = String(id || '').trim();
      if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw new Fail('bad_id');
      if (secret.google?.id !== id) { secret.user = null; access = secret.access = null; }
      secret.google = { id };
      store();
      return state();
    }
    async function login() {
      if (!secret.google) throw new Fail('no_client');
      if (d.kind === 'web') return webLogin(false);
      attempt?.(new Fail('cancelled'));
      const verifier = random(48), nonce = random(24);
      let timer, stop;
      const halt = new Promise((_, no) => { stop = no; timer = setTimeout(() => no(new Fail('login_timeout')), 5 * 60000); });
      halt.catch(() => {});
      attempt = stop;
      const door = await d.listen(nonce);
      try {
        const redirect_uri = door.url;
        await d.open(`${H.auth}?${new URLSearchParams({ client_id: secret.google.id, redirect_uri, response_type: 'code', scope: SCOPE, state: nonce, code_challenge: await sha(verifier), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent select_account' })}`);
        const code = await Promise.race([door.code, halt]);
        if (!code) throw new Fail('denied');
        const r = await form(H.token, { ...client(), code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri }), t = parse(r.text);
        if (!good(r) || !t.refresh_token || !t.id_token) throw new Fail(t.error === 'invalid_client' ? 'bad_client' : 'login_failed');
        if (!String(t.scope).includes('drive.appdata')) throw new Fail('no_drive');
        const who = JSON.parse(unb64(t.id_token.split('.')[1])); // nhận thẳng từ Google qua HTTPS
        access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
        secret.user = { id: who.sub, email: who.email || '', refresh: t.refresh_token, file: null };
        store();
        d.focus();
        return state();
      } finally {
        clearTimeout(timer);
        if (attempt === stop) attempt = null;
        door.close();
      }
    }
    async function logout() {
      const old = d.kind === 'web' ? access?.token : secret.user?.refresh;
      secret.user = null;
      access = secret.access = null;
      store();
      if (old) form(H.revoke, { token: old }).catch(() => {});
      return state();
    }
    async function token() {
      if (!secret.user) throw new Fail('signed_out');
      if (access && access.until > Date.now()) return access.token;
      if (d.kind === 'web') throw new Fail('expired');
      const r = await form(H.token, { ...client(), refresh_token: secret.user.refresh, grant_type: 'refresh_token' }), t = parse(r.text);
      if (t.error === 'invalid_grant') throw new Fail('expired');
      if (!good(r)) throw new Fail('server');
      access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
      return access.token;
    }
    async function drive(method, url, headers = {}, body = null) {
      const r = await call(method, H.drive + url, { ...headers, authorization: `Bearer ${await token()}` }, body, 60000);
      if (r.status === 401) access = null;
      return r;
    }
    const driveFail = r => new Fail(/accessNotConfigured|SERVICE_DISABLED/.test(r.text) ? 'drive_off' : 'server');
    async function findFile() {
      if (secret.user.file) return secret.user.file;
      const r = await drive('GET', `/drive/v3/files?${new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}'`, orderBy: 'createdTime', fields: 'files(id)', pageSize: '1' })}`);
      if (!good(r)) throw driveFail(r);
      const id = parse(r.text).files?.[0]?.id || null;
      if (id) { secret.user.file = id; store(); }
      return id;
    }
    async function pull() {
      if (!secret.user) throw new Fail('signed_out');
      const id = await findFile();
      if (!id) return null;
      const r = await drive('GET', `/drive/v3/files/${id}?alt=media`);
      if (r.status === 404) { secret.user.file = null; return null; }
      if (!good(r)) throw driveFail(r);
      return r.text;
    }
    async function push(user, text) {
      if (!secret.user || secret.user.id !== user) throw new Fail('signed_out');
      const id = await findFile();
      let r;
      if (id) r = await drive('PATCH', `/upload/drive/v3/files/${id}?uploadType=media`, { 'content-type': 'application/json' }, text);
      else {
        const cut = 'ltn' + random(18), part = (type, s) => `--${cut}\r\ncontent-type: ${type}\r\n\r\n${s}\r\n`;
        r = await drive('POST', '/upload/drive/v3/files?uploadType=multipart&fields=id', { 'content-type': `multipart/related; boundary=${cut}` }, part('application/json; charset=UTF-8', JSON.stringify({ name: FILE, parents: ['appDataFolder'] })) + part('application/json', text) + `--${cut}--`);
      }
      if (r.status === 404) secret.user.file = null;
      if (!good(r)) throw driveFail(r);
      if (!id) { secret.user.file = parse(r.text).id; store(); }
      return true;
    }
    // File JSON tải từ Google Cloud khi tạo "OAuth client" loại Desktop app
    async function pickClient() {
      const text = await d.pick();
      if (text === null) return state();
      const c = parse(text).installed;
      if (!/\.apps\.googleusercontent\.com$/.test(c?.client_id || '')) throw new Fail('bad_file');
      if (secret.google?.id !== c.client_id) { secret.user = null; access = null; } // phiên cũ thuộc về ứng dụng Google khác
      secret.google = { id: c.client_id, secret: c.client_secret || '' };
      store();
      return state();
    }

    // ---- Gemini ----
    let models = null;
    const gem = (method, url, key, body) => call(method, `${H.gemini}/v1beta/${url}`, { 'content-type': 'application/json', 'x-goog-api-key': key }, body, 90000);
    async function listModels(key) {
      const r = await gem('GET', 'models?pageSize=1000', key, null);
      if ([400, 401, 403].includes(r.status)) throw new Fail('bad_key');
      if (!good(r)) throw new Fail('server');
      const names = (parse(r.text).models || []).filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/', ''));
      // Chỉ lấy bản flash ổn định, bản mới nhất trước, rồi tới flash-lite
      const got = names.map(n => /^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(n)).filter(Boolean).sort((a, b) => b[1] - a[1]);
      const list = [...got.filter(m => !m[2]).slice(0, 4), ...got.filter(m => m[2]).slice(0, 2)].map(m => m[0]);
      if (!list.length) throw new Fail('no_model');
      return list;
    }
    async function setKey(key) {
      key = String(key || '').trim();
      if (key) models = await listModels(key);
      secret.gemini = key || null;
      store();
      return state();
    }
    async function ask(prompt) {
      const key = secret.gemini;
      if (!key) throw new Fail('no_key');
      models ||= await listModels(key);
      let last = new Fail('server');
      for (const m of [...models]) {
        const r = await gem('POST', `models/${m}:generateContent`, key, JSON.stringify({ contents: [{ role: 'user', parts: [{ text: String(prompt) }] }], generationConfig: { responseMimeType: 'application/json' } }));
        if (good(r)) {
          models = [m, ...models.filter(x => x !== m)]; // lần sau dùng ngay bản vừa chạy được
          const parts = parse(r.text).candidates?.[0]?.content?.parts || [];
          try { return JSON.parse(parts.filter(p => !p.thought).map(p => p.text || '').join('').replace(/^\s*```(?:json)?|```\s*$/g, '')); } catch { throw new Fail('bad_answer'); }
        }
        if (r.status === 401 || r.status === 403) throw new Fail('bad_key');
        if (r.status === 400) throw new Fail(/API_KEY_INVALID/.test(r.text) ? 'bad_key' : 'server');
        last = new Fail(r.status === 429 ? 'rate_limited' : 'server');
      }
      throw last;
    }

    const LINKS = { gemini: 'https://aistudio.google.com/apikey', driveApi: 'https://console.cloud.google.com/apis/library/drive.googleapis.com', consent: 'https://console.cloud.google.com/auth/overview', clients: 'https://console.cloud.google.com/auth/clients', voice: d.voice };
    const all = { state, remind: o => (d.remind ? d.remind(o) : null), login, logout, pull, push, pickClient, setClient, webReturn, setKey, ask, link: k => LINKS[k] && d.open(LINKS[k]) };
    // Mọi lời gọi trả về {ok} hoặc {err: mã lỗi}
    return Object.fromEntries(Object.entries(all).map(([n, fn]) => [n, async (...a) => {
      try { return { ok: (await fn(...a)) ?? null }; } catch (x) { return { err: x instanceof Fail ? x.code : 'server' }; }
    }]));
  }
  if (typeof module === 'object') module.exports = makeCore;
  else root.makeCore = makeCore;
})(this);
