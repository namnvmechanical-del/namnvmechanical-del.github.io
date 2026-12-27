// Chữa bài không cần mạng: so bài làm với bài mẫu theo cách đọc.
// Chấp nhận viết hiragana, kanji hoặc romaji; câu khác bài mẫu vẫn có thể đúng, nên chỉ nêu chỗ khác.
(() => {
  const RUBY = /([一-龯々〆ヶ0-9０-９.]*[一-龯々〆ヶ0-9０-９])\[([^\]]*)\]/g;
  const HINT = { は: 'chủ đề', が: 'chủ ngữ', を: 'đối tượng của động từ', に: 'thời điểm, nơi đến hoặc người nhận', で: 'nơi diễn ra việc hoặc phương tiện', へ: 'hướng đi', の: 'sở hữu, bổ nghĩa cho danh từ', と: 'cùng với, và', も: 'cũng', から: 'từ, vì', まで: 'đến' };
  const hira = t => t.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  const strip = t => t.normalize('NFKC').replace(/[\s、。，．,.!?！？「」『』・…〜~()（）]/g, '');
  const plain = t => t.replace(/\[[^\]]*\]/g, '');

  // Bảng kanji → cách đọc lấy từ chính bài đó
  function table(c) {
    const m = new Map();
    for (const s of c.s) for (const r of s[1].matchAll(RUBY)) m.set(r[1].normalize('NFKC'), r[2]);
    for (const v of c.v) if (/[一-龯]/.test(v[0]) && v[1]) m.set(v[0].normalize('NFKC'), v[1]);
    return [...m].sort((a, b) => b[0].length - a[0].length);
  }
  function read(t, map) {
    t = t.normalize('NFKC').replace(/[A-Za-zāīūēō'-]+/g, w => (window.wanakana ? wanakana.toHiragana(w.toLowerCase()) : w));
    for (const [k, r] of map) t = t.replaceAll(k, r);
    return hira(strip(t));
  }
  const modelRead = (s, map) => (s[2] ? hira(strip(s[2])) : read(s[1].replace(RUBY, '$2'), map));

  // Khoảng cách sửa chữ, có vết để tìm chỗ khác
  function grid(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => new Uint16Array(b.length + 1).fill(0).map((_, j) => (i ? 0 : j)));
    for (let i = 1; i <= a.length; i++) {
      d[i][0] = i;
      for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d;
  }
  const near = (a, b) => (a.length || b.length ? 1 - grid(a, b)[a.length][b.length] / Math.max(a.length, b.length) : 1);
  function diffs(a, b) {
    const d = grid(a, b), out = [];
    let i = a.length, j = b.length;
    while (i || j) {
      const same = i && j && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1];
      if (same) { i--; j--; continue; }
      const e1 = i, e2 = j;
      // gom các chỗ khác cách nhau đúng một chữ thành một
      for (;;) {
        if (i && j && d[i][j] === d[i - 1][j - 1] + 1 && a[i - 1] !== b[j - 1]) { i--; j--; }
        else if (i && d[i][j] === d[i - 1][j] + 1) i--;
        else if (j && d[i][j] === d[i][j - 1] + 1) j--;
        else if (i > 1 && j > 1 && a[i - 1] === b[j - 1] && a[i - 2] !== b[j - 2] && d[i][j] === d[i - 1][j - 1]) { i--; j--; }
        else break;
      }
      out.unshift({ wrong: a.slice(i, e1), right: b.slice(j, e2), at: j });
    }
    return out;
  }
  // Ghép câu người học với câu mẫu theo thứ tự, cho phép thiếu câu
  function pair(mine, refs) {
    if (mine.length === refs.length) return refs.map((_, i) => [i]);
    const n = mine.length, m = refs.length, best = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0)), way = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) for (let j = 0; j <= n; j++) {
      best[i][j] = -1;
      for (let k = 0; k <= Math.min(3, j); k++) {
        const v = best[i - 1][j - k] + (k ? near(mine.slice(j - k, j).join(''), refs[i - 1]) * refs[i - 1].length : 0);
        if (v > best[i][j]) { best[i][j] = v; way[i][j] = k; }
      }
    }
    let j = 0;
    for (let x = 1; x <= n; x++) if (best[m][x] > best[m][j]) j = x;
    const out = [];
    for (let i = m; i; i--) { const k = way[i][j]; out.unshift(Array.from({ length: k }, (_, x) => j - k + x)); j -= k; }
    return out;
  }
  function explain(x) {
    if (HINT[x.right] && HINT[x.wrong]) return `Khác trợ từ. Bài mẫu dùng ${x.right} (${HINT[x.right]}).`;
    if (HINT[x.right] && !x.wrong) return `Bài mẫu có trợ từ ${x.right} (${HINT[x.right]}).`;
    if (!x.right) return 'Bài mẫu không có phần này.';
    if (!x.wrong) return 'Bài mẫu có thêm phần này.';
    return 'Bài mẫu viết khác ở chỗ này.';
  }

  window.chamBai = (c, text) => {
    const map = table(c), refs = c.s.map(s => modelRead(s, map));
    // một dòng tiếng Việt có thể ứng với nhiều câu Nhật, nên đếm lại theo dấu chấm của bài mẫu
    const cut = t => t.split(/(?<=[。．.!?！？\n]」?)(?!」)|(?<=」)(?![とはがをにのでもなだ、。」』])/).map(x => x.trim()).filter(x => strip(x));
    let mine = cut(text);
    // viết từng câu: mỗi dòng là một câu tiếng Việt
    const rows = text.split('\n'), byRow = rows.length === c.s.length && rows.length > 1;
    const per = c.s.map(s => cut(plain(s[1])).length), total = per.reduce((a, b) => a + b, 0);
    let groups;
    if (byRow) { mine = rows.map(x => x.trim()); groups = rows.map((_, i) => (mine[i] ? [i] : [])); }
    else if (mine.length === total) { let p = 0; groups = per.map(k => Array.from({ length: k }, () => p++)); }
    else groups = pair(mine.map(x => read(x, map)), refs);
    if (mine.length && groups.every(g => !g.length)) groups[0] = mine.map((_, i) => i);
    const sentences = c.s.map((s, i) => {
      const user = groups[i].map(k => mine[k]).join(''), b = refs[i];
      // cách đọc trong chính câu này được ưu tiên hơn cách đọc ở câu khác
      const here = table({ s: [s], v: [] }), a = read(user, [...here, ...map]);
      const same = hira(strip(user)) === hira(strip(plain(s[1])));
      const ok = !!user && (same || a === b), sim = ok ? 1 : user ? near(a, b) : 0;
      const list = ok || !user ? [] : diffs(a, b);
      const errors = !user ? [] : sim < 0.45 ? [{ wrong: '', right: 'Câu này khác nhiều so với bài mẫu', why: 'Bạn tự so lại với bài mẫu. Cách viết khác vẫn có thể đúng.' }] : list.slice(0, 6).map(x => ({ wrong: x.wrong, right: x.right || 'bỏ đi', why: explain(x) }));
      return { vi: s[0], user, ok, fixed: plain(s[1]), reading: ok ? '' : b, errors, sim };
    });
    const good = sentences.filter(x => x.ok).length, all = refs.reduce((n, r) => n + r.length, 0) || 1;
    const score = Math.round((100 * sentences.reduce((n, x, i) => n + x.sim * refs[i].length, 0)) / all);
    const bad = new Set(sentences.filter(x => !x.ok).map(x => x.fixed));
    const words = c.v.filter(v => [...bad].some(f => f.includes(v[0])) && !read(text, map).includes(read(v[1] || v[0], map))).slice(0, 6).map(v => ({ w: v[0], r: v[1] === v[0] ? '' : v[1], m: v[2] }));
    return {
      off: true, score,
      summary: good === sentences.length ? 'Cả bài trùng với bài mẫu.' : `${good} trên ${sentences.length} câu trùng với bài mẫu. Điểm cho biết bài của bạn giống bài mẫu bao nhiêu phần trăm, cách dịch khác vẫn có thể đúng.`,
      full: c.s.map(s => plain(s[1])).join(''), words,
      sentences: sentences.map(({ sim, ...x }) => x),
    };
  };
})();
