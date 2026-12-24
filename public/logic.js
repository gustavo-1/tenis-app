// Regras do app: chaves, placares, classificação e ranking da temporada.
// Funções puras, sem Firebase, para poderem ser testadas sozinhas.

export const DEFAULT_POINTS = [10, 7, 5, 3, 2, 1, 0, 0];

// Chave superior e inferior para 6 jogadores, sem grande final.
// Final da superior define 1º e 2º, final da inferior 3º e 4º, e há disputa de 5º.
export const DE6 = [
  { k: 'U1', n: 1, ph: 'Superior · rodada 1', a: { seed: 2 }, b: { seed: 5 }, go: 'Vencedor vai para o jogo 4. Perdedor cai para o jogo 5.' },
  { k: 'U2', n: 2, ph: 'Superior · rodada 1', a: { seed: 3 }, b: { seed: 4 }, go: 'Vencedor vai para o jogo 3. Perdedor cai para o jogo 6.' },
  { k: 'U3', n: 3, ph: 'Superior · semifinal', a: { seed: 0 }, b: { w: 'U2' }, go: 'Vencedor vai para o jogo 7. Perdedor cai para o jogo 5.' },
  { k: 'U4', n: 4, ph: 'Superior · semifinal', a: { seed: 1 }, b: { w: 'U1' }, go: 'Vencedor vai para o jogo 7. Perdedor cai para o jogo 6.' },
  { k: 'L1', n: 5, ph: 'Inferior · rodada 1', a: { l: 'U1' }, b: { l: 'U3' }, go: 'Vencedor vai para o jogo 8. Perdedor vai para o jogo 9 (5º lugar).' },
  { k: 'L2', n: 6, ph: 'Inferior · rodada 1', a: { l: 'U2' }, b: { l: 'U4' }, go: 'Vencedor vai para o jogo 8. Perdedor vai para o jogo 9 (5º lugar).' },
  { k: 'U5', n: 7, ph: 'Final da superior', a: { w: 'U3' }, b: { w: 'U4' }, go: 'Vencedor fica em 1º. Perdedor fica em 2º.' },
  { k: 'L3', n: 8, ph: 'Final da inferior', a: { w: 'L1' }, b: { w: 'L2' }, go: 'Vencedor fica em 3º. Perdedor fica em 4º.' },
  { k: 'P5', n: 9, ph: 'Disputa de 5º lugar', a: { l: 'L1' }, b: { l: 'L2' }, go: 'Vencedor fica em 5º. Perdedor fica em 6º.' },
];

export const FORMATS = {
  de6: { name: 'Superior e inferior', min: 6, max: 6 },
  rr: { name: 'Todos contra todos', min: 3, max: 8 },
};

export const matchId = (tid, k) => `${tid}_${k}`;

const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};

// Decide um jogo a partir dos sets. sets: [{a,b}], bestOf: 1 ou 3, wo: 'a' | 'b' | null.
export function judge(sets, bestOf = 1, wo = null) {
  const need = bestOf === 3 ? 2 : 1;
  const r = { dec: null, sa: 0, sb: 0, ga: 0, gb: 0, tie: false, extra: false, incomplete: false, wo: !!wo };
  if (wo === 'a' || wo === 'b') { r.dec = wo === 'a' ? 0 : 1; return r; }
  for (const s of Array.isArray(sets) ? sets : []) {
    const x = num(s && s.a), y = num(s && s.b);
    if (x == null && y == null) continue;
    if (r.dec != null) { r.extra = true; continue; }
    if (x == null || y == null) { r.incomplete = true; continue; }
    if (x === y) { r.tie = true; continue; }
    // Set 1 a 0 só registra quem venceu (placar de games desconhecido): não conta como game.
    if (Math.max(x, y) > 1) { r.ga += x; r.gb += y; }
    if (x > y) r.sa++; else r.sb++;
    if (r.sa >= need) r.dec = 0; else if (r.sb >= need) r.dec = 1;
  }
  return r;
}

export const hasResult = (m) => !!m && (m.wo === 'a' || m.wo === 'b' || (Array.isArray(m.sets) && m.sets.some((s) => num(s && s.a) != null || num(s && s.b) != null)));

// Dois registros dizem o mesmo resultado? Quem lançou e quando não contam.
export function sameResult(x, y) {
  if (!x || !y) return !x && !y;
  const text = (m) => JSON.stringify([m.a, m.b, m.date || '', m.bestOf || 1, m.wo || '', (m.sets || []).map((s) => [num(s?.a), num(s?.b)])]);
  return text(x) === text(y);
}

// Calendário de todos contra todos (método do círculo).
export function rrSchedule(seeds) {
  const list = [...seeds];
  if (list.length % 2) list.push(null);
  const n = list.length, rounds = n - 1, out = [];
  let arr = [...list], idx = 0;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const p = arr[i], q = arr[n - 1 - i];
      if (p == null || q == null) continue;
      const [a, b] = seeds.indexOf(p) < seeds.indexOf(q) ? [p, q] : [q, p];
      const k = 'R_' + [a, b].sort().join('_');
      out.push({ k, n: ++idx, ph: `Rodada ${r + 1}`, round: r + 1, fixed: [a, b] });
    }
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  return out;
}

const defsOf = (t) => (t.format === 'de6' ? DE6 : rrSchedule(t.seeds));

// Resolve quem joga cada jogo e quem venceu. matches: { [key]: matchDoc }.
export function resolve(t, matches) {
  const R = {}, { seeds } = t;
  const src = (x) => (x.seed != null ? seeds[x.seed] ?? null : x.w ? R[x.w]?.win ?? null : R[x.l]?.lose ?? null);
  for (const d of defsOf(t)) {
    const a = d.fixed ? d.fixed[0] : src(d.a), b = d.fixed ? d.fixed[1] : src(d.b);
    const m = matches[d.k] || null;
    const r = { def: d, k: d.k, a, b, on: a != null && b != null, m, j: null, win: null, lose: null, stale: false };
    if (r.on && hasResult(m)) {
      if (m.a !== a || m.b !== b) r.stale = true;
      else {
        r.j = judge(m.sets, t.bestOf, m.wo);
        if (r.j.dec != null) { r.win = r.j.dec ? b : a; r.lose = r.j.dec ? a : b; }
      }
    }
    R[d.k] = r;
  }
  return R;
}

// Jogo avulso no mesmo formato dos jogos de campeonato.
export function resolveFriendly(m) {
  const j = judge(m.sets, m.bestOf || 3, m.wo), { a, b } = m;
  return { m, a, b, j, win: j.dec == null ? null : j.dec ? b : a, lose: j.dec == null ? null : j.dec ? a : b };
}

const blankStat = () => ({ w: 0, l: 0, sw: 0, sl: 0, gw: 0, gl: 0 });
function addResult(stats, r) {
  for (const p of [r.a, r.b]) if (!stats[p]) stats[p] = blankStat();
  const A = stats[r.a], B = stats[r.b], j = r.j;
  if (r.win === r.a) { A.w++; B.l++; } else { B.w++; A.l++; }
  if (!j.wo) { A.sw += j.sa; A.sl += j.sb; B.sw += j.sb; B.sl += j.sa; A.gw += j.ga; A.gl += j.gb; B.gw += j.gb; B.gl += j.ga; }
}

// Classificação de um campeonato. Devolve { order: [pid], done, stats, next }.
export function standings(t, R) {
  const { seeds } = t, games = Object.values(R), stats = {};
  for (const p of seeds) stats[p] = blankStat();
  let next = null, decided = 0;
  for (const r of games) {
    if (r.win != null) { decided++; addResult(stats, r); }
    else if (!next && r.on) next = r;
  }
  const done = games.length > 0 && decided === games.length;
  let order;
  if (t.format === 'de6') {
    order = [R.U5.win, R.U5.lose, R.L3.win, R.L3.lose, R.P5.win, R.P5.lose];
  } else {
    const h2h = (x, y) => { for (const r of games) if (r.win != null && ((r.a === x && r.b === y) || (r.a === y && r.b === x))) return r.win === x ? -1 : 1; return 0; };
    order = [...seeds].sort((x, y) => {
      const X = stats[x], Y = stats[y];
      if (Y.w !== X.w) return Y.w - X.w;
      const tied = seeds.filter((p) => stats[p].w === X.w);
      if (tied.length === 2) { const h = h2h(x, y); if (h) return h; }
      const sd = (Y.sw - Y.sl) - (X.sw - X.sl); if (sd) return sd;
      const gd = (Y.gw - Y.gl) - (X.gw - X.gl); if (gd) return gd;
      return seeds.indexOf(x) - seeds.indexOf(y);
    });
  }
  return { order, done, stats, next, decided, total: games.length };
}

// Ranking da temporada: pontos por colocação nos campeonatos encerrados.
// tours: [{t, R, st}] e friendlies já resolvidos. season: {pts, win}.
export function seasonRanking(players, tours, friendlies, season) {
  const pts = Array.isArray(season?.pts) ? season.pts : DEFAULT_POINTS;
  const winPts = Number(season?.win) || 0;
  const rows = {};
  const row = (p) => rows[p] || (rows[p] = { p, pts: 0, played: 0, titles: 0, ...blankStat(), per: {}, fw: 0, fl: 0 });
  for (const p of players) row(p.id);
  for (const { t, st } of tours) {
    if (!st.done) continue;
    st.order.forEach((p, i) => {
      if (p == null) return;
      const r = row(p), s = st.stats[p] || blankStat();
      const got = (Number(pts[i]) || 0) + winPts * s.w;
      r.pts += got; r.played++; if (i === 0) r.titles++;
      r.w += s.w; r.l += s.l; r.sw += s.sw; r.sl += s.sl; r.gw += s.gw; r.gl += s.gl;
      r.per[t.id] = { place: i + 1, pts: got };
    });
  }
  for (const f of friendlies) if (f.win != null) { row(f.win).fw++; row(f.lose).fl++; }
  const list = Object.values(rows).filter((r) => players.some((p) => p.id === r.p) || r.played);
  list.sort((x, y) => y.pts - x.pts || y.titles - x.titles || (y.w - y.l) - (x.w - x.l) || (y.gw - y.gl) - (x.gw - x.gl));
  let pos = 0;
  list.forEach((r, i) => {
    const prev = list[i - 1];
    if (!prev || prev.pts !== r.pts || prev.titles !== r.titles || prev.w - prev.l !== r.w - r.l || prev.gw - prev.gl !== r.gw - r.gl) pos = i + 1;
    r.pos = pos;
  });
  return list;
}

// Histórico de cada jogador numa passada só: { [pid]: { form: últimos 5, vs: { [adversário]: {w, l} } } }.
export function records(tours, friendlies) {
  const games = [], out = {};
  for (const { t, R } of tours) for (const r of Object.values(R)) if (r.win != null) games.push([`${t.date}-0-${String(r.def.n).padStart(2, '0')}`, r]);
  for (const f of friendlies) if (f.win != null) games.push([`${f.m.date}-1-${String(f.m.at?.seconds ?? 0).padStart(12, '0')}`, f]);
  games.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
  const add = (p, o, won) => {
    const me = out[p] || (out[p] = { form: [], vs: {} }), x = me.vs[o] || (me.vs[o] = { w: 0, l: 0 });
    if (won) x.w++; else x.l++;
    me.form.push(won); if (me.form.length > 5) me.form.shift();
  };
  for (const [, { win, lose }] of games) { add(win, lose, true); add(lose, win, false); }
  return out;
}

// Validação do formulário de resultado. Devolve mensagem de erro ou ''.
export function validateResult(sets, bestOf, wo) {
  if (wo === 'a' || wo === 'b') return '';
  const j = judge(sets, bestOf, null);
  if (j.incomplete) return 'Tem set com só um lado preenchido.';
  if (j.tie) return 'Set empatado não vale. Termine com um vencedor, por exemplo 7 e 6.';
  if (j.extra) return 'Tem set preenchido depois do jogo já decidido.';
  if (j.dec == null) return bestOf === 3 ? 'Ainda não tem vencedor: alguém precisa ganhar 2 sets.' : 'Preencha o placar do set.';
  return '';
}

// Jogos que dependem do resultado deste (para avisar ao mudar um placar).
export function dependents(t, k) {
  if (t.format !== 'de6') return [];
  const out = new Set([k]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of DE6) {
      if (out.has(d.k)) continue;
      if ([d.a, d.b].some((x) => out.has(x.w) || out.has(x.l))) { out.add(d.k); grew = true; }
    }
  }
  out.delete(k);
  return [...out];
}
