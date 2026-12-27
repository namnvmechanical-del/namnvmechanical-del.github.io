// Chữa bản dịch tiếng Việt không cần mạng: so từng chữ với bài mẫu và xem các từ mới đã được dịch chưa.
// Một câu có nhiều cách dịch, nên kết quả chỉ để tham khảo; người học tự xác nhận được khi thấy mình đúng ý.
(() => {
  const plain = t => t.replace(/\[[^\]]*\]/g, '');
  const bare = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const SAME = { mình: 'tôi', tớ: 'tôi', bố: 'cha', ba: 'cha', má: 'mẹ', rất: 'lắm', chẳng: 'không', chả: 'không', bảo: 'nói', kể: 'nói', nhà: 'nhà', vô: 'vào', khi: 'lúc', do: 'vì', bởi: 'vì', tuy: 'dù', mặc: 'dù', song: 'nhưng', trông: 'nhìn', xem: 'nhìn', to: 'lớn', nom: 'nhìn', gần: 'gần', nên: 'nên', cực: 'lắm', quá: 'lắm', hằng: 'mỗi', mọi: 'mỗi' };
  const SKIP = new Set('thì là mà của và đã đang sẽ được bị cái những các một sự việc này đó ấy kia ở cho với để có rồi nên vậy thế cũng ạ nhé nhỉ à'.split(' '));
  const DIGIT = { không: 0, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10 };
  const syl = t => t.normalize('NFC').toLowerCase().match(/[a-zà-ỹđ0-9]+/g) || [];
  // Người học gõ không dấu thì so không dấu
  const noTone = t => { const l = t.toLowerCase(); return l.length > 3 && l === bare(l); };
  const keys = (t, nt) => { const a = syl(t).map(w => SAME[w] || w), k = a.filter(w => !SKIP.has(w)); return (k.length ? k : a).map(w => (nt ? bare(w) : w)); };
  function sim(user, ref) {
    if (!user.trim()) return 0;
    const nt = noTone(user), a = keys(user, nt), b = keys(ref, nt), n = new Map();
    for (const w of b) n.set(w, (n.get(w) || 0) + 1);
    let hit = 0;
    for (const w of a) if (n.get(w)) { hit++; n.set(w, n.get(w) - 1); }
    return a.length + b.length ? (2 * hit) / (a.length + b.length) : 0;
  }
  // Nghĩa có nhiều cách nói, cách nhau bằng dấu phẩy; thấy hai phần ba số chữ của một cách là được
  function has(user, mean) {
    const nt = noTone(user), u = new Set(syl(user).map(w => SAME[w] || w).map(w => (nt ? bare(w) : w)));
    return mean.replace(/\([^)]*\)/g, '').split(/[,;/]/).some(m => {
      const k = keys(m, nt);
      return !k.length || k.filter(w => u.has(w) || u.has(String(DIGIT[w]))).length / k.length >= 0.6;
    });
  }
  const inText = (w, t) => { const z = w.replace(/[ぁ-ん]+$/, '') || (w.length > 2 ? w.slice(0, -1) : w); return t.includes(w) || t.includes(z); };
  const cut = t => t.split(/(?<=[.!?…]["”']?)\s+|\n+/).map(x => x.trim()).filter(x => syl(x).length);
  // Ghép câu người học với câu mẫu theo thứ tự, cho phép gộp hoặc thiếu câu
  function pair(mine, refs) {
    if (mine.length === refs.length) return refs.map((_, i) => [i]);
    const n = mine.length, m = refs.length, best = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0)), way = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) for (let j = 0; j <= n; j++) {
      best[i][j] = -1;
      for (let k = 0; k <= Math.min(9, j); k++) {
        const v = best[i - 1][j - k] + (k ? sim(mine.slice(j - k, j).join(' '), refs[i - 1]) * refs[i - 1].length : 0);
        if (v > best[i][j]) { best[i][j] = v; way[i][j] = k; }
      }
    }
    let j = 0;
    for (let x = 1; x <= n; x++) if (best[m][x] > best[m][j]) j = x;
    const out = [];
    for (let i = m; i; i--) { const k = way[i][j]; out.unshift(Array.from({ length: k }, (_, x) => j - k + x)); j -= k; }
    return out;
  }
  // yes: số thứ tự các câu người học đã tự xác nhận là đúng ý
  window.chamViet = (c, text, yes = {}) => {
    const refs = c.s.map(s => s[0]), rows = text.split('\n');
    let mine = cut(text), groups;
    if (rows.length === refs.length) { mine = rows.map(x => x.trim()); groups = rows.map((_, i) => (mine[i] ? [i] : [])); }
    else groups = pair(mine, refs);
    if (mine.length && groups.every(g => !g.length)) groups[0] = mine.map((_, i) => i);
    const missed = [];
    const sentences = c.s.map((s, i) => {
      const user = groups[i].map(k => mine[k]).join(' '), t = plain(s[1]), v = sim(user, s[0]);
      const lost = user ? c.v.filter(w => inText(w[0], t) && !has(user, w[2])) : [];
      const ok = !!user && (!!yes[i] || v >= 0.72 || (v >= 0.5 && !lost.length));
      if (!ok) missed.push(...(user ? lost : []));
      const errors = ok || !user ? [] : lost.slice(0, 4).map(w => ({ wrong: '', right: w[0] + (w[1] && w[1] !== w[0] ? `（${w[1]}）` : ''), why: `Nghĩa là “${w[2]}”. Chưa thấy ý này trong câu của bạn.` }));
      return { vi: t, user, ok, fixed: s[0], reading: '', errors, sim: ok ? 1 : Math.min(0.95, v / 0.72) };
    });
    const all = refs.reduce((n, r) => n + r.length, 0) || 1, good = sentences.filter(x => x.ok).length;
    return {
      off: true, vn: true, score: Math.round((100 * sentences.reduce((n, x, i) => n + x.sim * refs[i].length, 0)) / all),
      summary: good === sentences.length ? 'Bản dịch đủ ý so với bài mẫu.' : `${good} trên ${sentences.length} câu đủ ý so với bài mẫu. Cách dịch khác vẫn có thể đúng, bạn tự so lại nhé.`,
      full: refs.join(' '), words: [...new Map(missed.map(w => [w[0], w])).values()].slice(0, 8).map(w => ({ w: w[0], r: w[1] === w[0] ? '' : w[1], m: w[2] })),
      sentences: sentences.map(({ sim, ...x }) => x),
    };
  };
})();
