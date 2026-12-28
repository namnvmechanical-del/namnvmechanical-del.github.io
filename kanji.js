// Phần Kanji: trang học từng chữ (thứ tự nét, âm Hán Việt, cách đọc, từ, câu ví dụ) và quiz.
// k5…k1: mỗi bài có k [{k chữ, hv âm Hán Việt, n nghĩa, on, kun, s nét vẽ, w [[từ có cách đọc, nghĩa]], e [câu Nhật, câu Việt]}].
window.KANJI = app => {
  const { $, esc, ruby, plain, speak, ICON } = app;
  const LEVELS = ['k5', 'k4', 'k3', 'k2', 'k1'];
  const doc = f => f.replace(/[一-龯々〆ヶ]+\[([^\]]*)\]/g, '$1');
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let at = 0, Q = null;

  // Từ và chữ của mỗi bài cũng vào phần tra từ và tìm bài
  const words = c => ({
    ja: c.k.map(x => x.k).join(''),
    v: c.k.flatMap(x => [[x.k, [...x.on, ...x.kun].join(', '), `${x.hv}: ${x.n}`], ...x.w.filter(w => plain(w[0]) !== x.k).map(w => [plain(w[0]), doc(w[0]), w[1]])]),
  });

  // Chữ hay sai và điểm kiểm tra cả cấp, lưu cùng tiến độ nên các máy dùng chung
  const store = () => { let o = {}; try { o = JSON.parse(app.S.text.kj || '{}'); } catch {} return { sai: o.sai || {}, thi: o.thi || {} }; };
  const keep = o => { app.S.text.kj = JSON.stringify(o); app.touch('kj'); };

  // ---- Học từng chữ ----
  const net = (x, so) => `<svg class="net" viewBox="0 0 109 109" role="img" aria-label="Cách viết chữ ${x.k}, ${x.s.length} nét"><path class="o" d="M54.5 3v103M3 54.500h103"/>${x.s.map(d => `<path class="m" d="${d}"/>`).join('')}${x.s.map((d, i) => `<path class="v" pathLength="1" style="--i:${i}" d="${d}"/>`).join('')}${so ? x.s.map((d, i) => { const [, a, b] = /^M\s*(-?[\d.]+)[ ,]*(-?[\d.]+)/.exec(d) || [0, 0, 0]; return `<text x="${+a - 5}" y="${+b + 1}">${i + 1}</text>`; }).join('') : ''}</svg>`;
  function draw(c, first) {
    if (first !== undefined) at = first;
    at = Math.min(at, c.k.length - 1);
    const x = c.k[at], last = at === c.k.length - 1, r = app.S.res[c.id];
    $('kj').innerHTML = `<div class="in pad"><div class="kchips" role="group" aria-label="Các chữ trong bài">${c.k.map((y, i) => `<button data-i="${i}" lang="ja" aria-pressed="${i === at}">${y.k}</button>`).join('')}</div>
<div class="kc"><div class="kv">${net(x, app.S.kso)}<div class="row"><button class="sm" data-ve>Xem viết lại</button><button class="sm" data-so aria-pressed="${!!app.S.kso}">Số thứ tự nét</button></div></div>
<div class="ki"><div class="hd"><div><p class="khv">${esc(x.hv)}</p><p class="kn">${esc(x.n)}</p></div><button class="rnd" data-say="${esc(x.w[0][0])}" aria-label="Nghe từ ${esc(plain(x.w[0][0]))}">${ICON.say}</button></div>
<dl>${x.on.length ? `<dt>Âm On</dt><dd lang="ja">${x.on.map(esc).join('、')}</dd>` : ''}${x.kun.length ? `<dt>Âm Kun</dt><dd lang="ja">${x.kun.map(esc).join('、')}</dd>` : ''}<dt>Số nét</dt><dd>${x.s.length}</dd></dl>
<h2>Từ hay gặp</h2><div class="kw2">${x.w.map(w => `<button data-say="${esc(w[0])}"><b class="jp" lang="ja">${ruby(w[0])}</b><span>${esc(w[1])}</span></button>`).join('')}</div>
${x.e ? `<h2>Trong câu</h2><button class="kex" data-say="${esc(x.e[0])}"><span class="jp" lang="ja">${ruby(x.e[0])}</span><span>${esc(x.e[1])}</span></button>` : ''}</div></div>
<p class="msg" id="kmsg" role="status"></p><div class="bot"><button data-d="-1" ${at ? '' : 'disabled'}>Chữ trước</button>${last ? '<button class="main" data-quiz>Làm quiz</button>' : '<button class="main" data-d="1">Chữ tiếp theo</button>'}</div>
<p class="kq">${last ? '' : `<button class="ln" data-quiz>Làm quiz luôn</button>`} ${r?.score !== undefined ? `Điểm quiz lần trước: ${r.score}.` : ''}</p></div>`;
    $('prog').firstChild.style.width = (at + 1) / c.k.length * 100 + '%';
  }
  $('kj').addEventListener('click', e => {
    const b = e.target.closest('button'), c = app.cur(); if (!b) return;
    if (b.dataset.i) draw(c, +b.dataset.i);
    else if (b.dataset.d) { draw(c, at + +b.dataset.d); if (scrollY > 200) scrollTo(0, 0); }
    else if ('ve' in b.dataset) { const s = $('kj').querySelector('.net'); s.replaceWith(s.cloneNode(true)); }
    else if ('so' in b.dataset) { app.S.kso = !app.S.kso; app.save(); draw(c); }
    else if ('quiz' in b.dataset) lesson(c);
  });

  // ---- Quiz ----
  // Ba kiểu câu: chữ -> nghĩa, từ -> cách đọc, nghĩa và cách đọc -> chữ còn thiếu
  const four = (right, list) => { const o = [right]; for (const x of list) if (o.length < 4 && x && !o.includes(x)) o.push(x); return shuffle(o); };
  const mean = x => `${x.hv}: ${x.n}`;
  function ask(x, kind, pool, all) {
    const others = shuffle(pool.filter(y => y !== x));
    if (kind === 'nghia') return { x, kind, h: 'Chữ này nghĩa là gì?', big: x.k, right: mean(x), o: four(mean(x), others.map(mean)) };
    const w = shuffle(x.w)[0], t = plain(w[0]), r = doc(w[0]);
    if (kind === 'doc') {
      const tail = /[ぁ-ん]*$/.exec(t)[0], rs = others.flatMap(y => y.w).filter(z => /[ぁ-ん]*$/.exec(plain(z[0]))[0] === tail && plain(z[0]) !== t).map(z => doc(z[0])).filter(z => z !== r).sort((a, b) => Math.abs(a.length - r.length) - Math.abs(b.length - r.length));
      const any = others.flatMap(y => y.w).map(z => doc(z[0])).filter(z => z !== r);
      return { x, w, kind, h: 'Từ này đọc thế nào?', big: t, sub: w[1], right: r, o: four(r, [...rs.slice(0, 12).sort(() => Math.random() - .5), ...any]) };
    }
    // Chữ sai không được tạo thành một từ khác có thật
    const near = others.filter(y => !all.has(t.replaceAll(x.k, y.k))), same = near.filter(y => y.on.some(a => x.on.includes(a)));
    return { x, w, kind: 'chu', h: 'Chọn chữ còn thiếu', big: t.replaceAll(x.k, '＿'), sub: `${r}, ${w[1]}`, right: x.k, o: four(x.k, [...same.slice(0, 2), ...near].map(y => y.k)) };
  }
  const every = ls => ls.flatMap(l => app.set(l)).flatMap(c => c.k);
  const texts = p => new Set(p.flatMap(y => y.w.map(w => plain(w[0]))));
  function start(o) { Q = { ...o, i: 0, bad: new Map(), good: 0, first: o.qs.length }; app.go('quiz'); }
  function lesson(c, only) {
    const level = every([c.id.slice(0, 2)]), i = level.indexOf(c.k[0]), pool = [...new Set([...c.k, ...level.slice(Math.max(0, i - 15), i + 40)])], all = texts(level), ks = only || c.k;
    const qs = shuffle(ks.flatMap((x, n) => only ? ['nghia', 'doc', 'chu'].map(k => ask(x, k, pool, all)) : [ask(x, 'nghia', pool, all), ask(x, n % 2 ? 'doc' : 'chu', pool, all)]));
    start({ qs, c, only: !!only, name: c.t, back: 'lesson' });
  }
  async function exam(l) {
    await app.load(l); const p = every([l]), all = texts(p), kinds = ['nghia', 'doc', 'chu'];
    start({ qs: shuffle(p).slice(0, 30).map((x, i) => ask(x, kinds[i % 3], p, all)), level: l, name: `Kiểm tra N${l[1]}`, back: 'list' });
  }
  async function review() {
    await Promise.all(LEVELS.map(app.load)); const p = every(LEVELS), sai = store().sai, ks = shuffle(p.filter(x => sai[x.k])).sort((a, b) => sai[b.k] - sai[a.k]).slice(0, 15), all = texts(p);
    if (ks.length) start({ qs: shuffle(ks.flatMap(x => { const l = LEVELS.find(l => app.set(l).some(c => c.k.includes(x))), q = every([l]); return [ask(x, 'nghia', q, all), ask(x, Math.random() < .5 ? 'doc' : 'chu', q, all)]; })), name: 'Ôn chữ hay sai', review: true, back: 'list' });
  }
  const box = x => `<div class="kr"><b lang="ja">${x.k}</b><div><p><b>${esc(x.hv)}</b>: ${esc(x.n)}</p><p lang="ja">${x.w.map(w => ruby(w[0])).join('、')}</p></div><button class="rnd sm" data-say="${esc(x.w[0][0])}" aria-label="Nghe">${ICON.say}</button></div>`;
  function show() {
    if (!Q) return app.go('list');
    $('qname').textContent = Q.name; $('qbar').style.width = Q.i / Q.qs.length * 100 + '%';
    if (Q.i >= Q.qs.length) return end();
    const q = Q.qs[Q.i];
    $('qn').textContent = `Câu ${Q.i + 1} trên ${Q.qs.length}`;
    $('qz').innerHTML = `<p class="qh">${q.h}${q.again ? ' <span class="soft">(làm lại câu sai)</span>' : ''}</p><p class="qbig" lang="ja">${esc(q.big)}</p><p class="qsub">${esc(q.sub || '')}</p><div class="qo ${q.kind === 'chu' ? 'c' : ''}">${q.o.map((t, i) => `<button data-a="${i}" ${q.kind === 'nghia' ? '' : 'lang="ja"'}><i aria-hidden="true">${i + 1}</i><span>${esc(t)}</span></button>`).join('')}</div><div id="qf" role="status"></div>`;
  }
  function answer(i) {
    const q = Q?.qs[Q.i]; if (!q || q.done) return;
    q.done = true; const ok = q.o[i] === q.right, o = store();
    for (const b of $('qz').querySelectorAll('[data-a]')) { const t = q.o[b.dataset.a]; b.disabled = true; b.className = t === q.right ? 'y' : +b.dataset.a === i ? 'x' : ''; }
    if (ok) { if (!q.again) { Q.good++; if (o.sai[q.x.k] > 1) o.sai[q.x.k]--; else delete o.sai[q.x.k]; } }
    else { Q.bad.set(q.x.k, q.x); if (!q.again) o.sai[q.x.k] = Math.min(4, (o.sai[q.x.k] || 0) + 2); Q.qs.push({ ...q, o: shuffle(q.o), done: false, again: true }); }
    keep(o);
    $('qf').innerHTML = `<div class="fb ${ok ? 'y' : ''}"><p><b>${ok ? 'Đúng rồi!' : 'Chưa đúng. Đáp án: ' + (q.kind === 'nghia' ? '' : '<span lang="ja">') + esc(q.right) + (q.kind === 'nghia' ? '' : '</span>')}</b></p>${box(q.x)}</div><div class="row"><button class="main" data-n>${Q.i + 1 < Q.qs.length ? 'Câu tiếp theo' : 'Xem kết quả'}</button></div>`;
    $('qf').querySelector('[data-n]').focus({ preventScroll: true });
    $('qf').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function end() {
    const s = Math.round(Q.good / Q.first * 100), bad = [...Q.bad.values()], more = Q.c && app.set(Q.c.id.slice(0, 2)).at(-1) !== Q.c;
    if (!Q.saved) {
      Q.saved = true;
      if (Q.c && !Q.only) { app.S.res[Q.c.id] = { score: s, summary: bad.length ? 'Cần ôn: ' + bad.map(x => x.k).join('、') : 'Đúng hết.' }; app.touch(Q.c.id); }
      if (Q.level) { const o = store(); o.thi[Q.level] = Math.max(o.thi[Q.level] || 0, s); keep(o); }
    }
    $('qn').textContent = 'Kết quả'; $('qbar').style.width = '100%';
    $('qz').innerHTML = `<div class="head"><div class="score" style="--p:${s}">${s}</div><div><h2>${s === 100 ? 'Đúng hết, giỏi lắm!' : s >= 80 ? 'Tốt lắm!' : s >= 50 ? 'Khá rồi, ôn thêm nhé.' : 'Học lại các chữ dưới đây nhé.'}</h2><p>Đúng ngay lần đầu ${Q.good} trên ${Q.first} câu.</p></div></div>${bad.length ? `<h2>Chữ cần ôn</h2>${bad.map(box).join('')}` : ''}<div class="row">${more ? '<button class="main" data-e="next">Bài tiếp theo</button>' : ''}${bad.length && Q.c ? '<button data-e="bad">Làm lại chữ sai</button>' : ''}<button data-e="again">Làm lại từ đầu</button><button data-e="back">${Q.c ? 'Về bài học' : 'Về danh sách'}</button></div>`;
  }
  $('qz').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.say) return speak([b.dataset.say]);
    if (b.dataset.a) return answer(+b.dataset.a);
    if ('n' in b.dataset) { Q.i++; show(); scrollTo(0, 0); return; }
    const c = Q.c;
    if (b.dataset.e === 'next') app.step(1);
    else if (b.dataset.e === 'bad') lesson(c, [...Q.bad.values()]);
    else if (b.dataset.e === 'back') back();
    else if (b.dataset.e === 'again') Q.level ? exam(Q.level) : Q.review ? review().then(() => { if (!Object.keys(store().sai).length) back(); }) : lesson(c);
  });
  const back = () => app.go(Q?.back || 'list');
  $('qback').onclick = back;
  addEventListener('keydown', e => { if (app.V === 'quiz' && /^[1-4]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) answer(e.key - 1); });

  // Hàng nút trên danh sách bài Kanji
  function bar(l) {
    const o = store(), n = Object.keys(o.sai).length;
    $('kbar').innerHTML = `<button class="main" data-x="exam">Kiểm tra N${l[1]}</button><button data-x="review" ${n ? '' : 'disabled'}>Ôn chữ hay sai (${n})</button>${o.thi[l] !== undefined ? `<span class="soft">Điểm kiểm tra cao nhất: ${o.thi[l]}</span>` : ''}`;
    $('kbar').onclick = e => { const b = e.target.closest('button'); if (b) (b.dataset.x === 'exam' ? exam(l) : review()).catch(() => { $('lstat').textContent = 'Không đọc được bài. Bạn mở lại app nhé.'; }); };
  }
  return { draw, show, bar, words, back };
};
