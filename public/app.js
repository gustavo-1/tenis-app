import * as fb from './fb.js';
import {
  DE6, FORMATS, DEFAULT_POINTS, matchId, judge, hasResult, resolve, standings, defsOf,
  seasonRanking, headToHead, validateResult, dependents,
} from './logic.js';

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const yearOf = (iso) => Number(String(iso || '').slice(0, 4)) || new Date().getFullYear();
const fmtDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const fmtTime = (ts) => { try { const d = ts?.toDate ? ts.toDate() : null; return d ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''; } catch (e) { return ''; } };
const FIRST_YEAR = 2026;

/* ---------- estado ---------- */
const S = {
  user: null, role: 'anon', access: null, meta: undefined,
  players: [], tours: [], matches: [], season: null,
  year: Number(localStorage.getItem('tenis-year')) || new Date().getFullYear(),
  loaded: { players: false, tours: false, matches: false },
  route: 'ranking', tid: null, open: new Set(), tview: null, online: navigator.onLine, error: '',
};
let unsubYear = [], unsubAccess = null, D = null;

const canEdit = () => S.role === 'editor' || S.role === 'admin';
const isAdmin = () => S.role === 'admin';
const pmap = () => Object.fromEntries(S.players.map((p) => [p.id, p]));
const nameOf = (pid) => (pid && pmap()[pid]?.name) || (pid ? 'Jogador removido' : '—');
const activePlayers = () => S.players.filter((p) => p.active !== false).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
const byName = (ids) => [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'pt-BR'));
const seasonPts = () => (Array.isArray(S.season?.pts) && S.season.pts.length ? S.season.pts : DEFAULT_POINTS);
const me = () => ({ uid: S.user?.uid || '', name: S.user?.displayName || S.user?.email || '' });

/* ---------- dados derivados ---------- */
function derive() {
  const byT = {};
  const friendlies = [];
  for (const m of S.matches) {
    if (m.kind === 'f') friendlies.push(m);
    else if (m.tid) (byT[m.tid] || (byT[m.tid] = {}))[m.key] = m;
  }
  const tours = S.tours.map((t) => { const R = resolve(t, byT[t.id] || {}); return { t, R, st: standings(t, R) }; })
    .sort((a, b) => (b.t.date || '').localeCompare(a.t.date || '') || (b.t.createdAt?.seconds || 0) - (a.t.createdAt?.seconds || 0));
  friendlies.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at?.seconds || 0) - (a.at?.seconds || 0));
  const rank = seasonRanking(S.players, tours, friendlies, S.season || {});
  D = { tours, friendlies, rank, byT };
  return D;
}

/* ---------- render geral ---------- */
function render() {
  maybeAutoImport();
  derive();
  for (const a of document.querySelectorAll('[data-tab]')) a.classList.toggle('on', a.dataset.tab === (S.route === 'torneio' ? 'campeonatos' : S.route));
  renderMe(); renderBanner();
  const v = $('view');
  if (S.error) { v.innerHTML = `<div class="card empty"><h2>Não deu pra abrir o app</h2><p class="muted">${esc(S.error)}</p></div>`; return; }
  const ready = S.loaded.players && S.loaded.tours && S.loaded.matches;
  if (!ready) { v.innerHTML = '<p class="muted">Carregando…</p>'; return; }
  const fn = { ranking: vRanking, campeonatos: vTours, torneio: vTour, jogos: vGames, jogadores: vPlayers, admin: vAdmin }[S.route] || vRanking;
  v.innerHTML = fn();
  if (S.route === 'torneio') afterTour();
}

function renderMe() {
  const b = $('me');
  if (!S.user) { b.innerHTML = 'Entrar'; b.setAttribute('aria-label', 'Entrar com Google'); return; }
  const n = S.user.displayName || S.user.email || '?';
  b.innerHTML = `<span class="av">${esc(n.trim()[0]?.toUpperCase() || '?')}</span><span>${esc(n.split(' ')[0])}</span>`;
  b.setAttribute('aria-label', 'Sua conta');
}

function renderBanner() {
  const el = $('banner');
  let html = '';
  if (!S.online) html = '<p>Sem internet. O que você salvar fica guardado no celular e sincroniza quando a conexão voltar.</p>';
  else if (S.user && S.meta === null) html = `<p><span>Este app ainda não tem administrador. Como você é o primeiro, pode assumir.</span><button type="button" data-act="claim">Virar administrador</button></p>`;
  else if (S.user && S.role === 'viewer') html = `<p><span>Sua conta (${esc(S.user.email)}) ainda não pode lançar placares. Peça ao administrador para liberar este e-mail.</span></p>`;
  el.innerHTML = html; el.hidden = !html;
}

/* ---------- componentes ---------- */
function scoreChips(r, side) {
  const m = r.m;
  if (!m || r.stale || !r.j) return '';
  if (r.j.wo) return `<span class="sc"><i>${(side === 0) === (r.j.dec === 0) ? 'W.O.' : '–'}</i></span>`;
  const cells = (m.sets || []).filter((s) => s && (s.a !== null && s.a !== '' || s.b !== null && s.b !== '')).map((s) => `<i>${esc(side ? s.b : s.a)}</i>`).join('');
  return `<span class="sc">${cells}</span>`;
}
function srcLabel(t, x) {
  if (x.seed != null) return nameOf((t.seeds || [])[x.seed]);
  const d = DE6.find((q) => q.k === (x.w || x.l));
  return `${x.w ? 'Vencedor' : 'Perdedor'} do J${d ? d.n : '?'}`;
}
function playerRow(t, r, side) {
  const p = side ? r.b : r.a;
  const label = p != null ? nameOf(p) : srcLabel(t, side ? r.def.b : r.def.a);
  const cls = p == null ? 'tbd' : r.win == null ? '' : r.win === p ? 'w' : 'l';
  return `<div class="pl ${cls}"><span class="nm">${esc(label)}</span>${scoreChips(r, side)}</div>`;
}
function matchCard(t, r, nextK) {
  const foot = r.m && !r.stale && r.m.by?.name ? `<div class="ft">Lançado por ${esc(r.m.by.name)}${fmtTime(r.m.at) ? ' · ' + esc(fmtTime(r.m.at)) : ''}</div>` : '';
  const warn = r.stale ? '<div class="warn">Os jogadores mudaram depois deste placar. Lance o resultado de novo.</div>' : '';
  const hint = !r.on ? '' : r.win == null && canEdit() ? '<div class="ft"><b>Toque para lançar o resultado</b></div>' : '';
  return `<button type="button" class="mc ${r.k === nextK ? 'next' : ''} ${r.stale ? 'stale' : ''}" data-act="match" data-k="${esc(r.k)}">
    <div class="mh"><b>J${r.def.n}</b><span>${esc(r.def.ph)}</span></div>
    ${playerRow(t, r, 0)}${playerRow(t, r, 1)}${warn}${foot}${hint}</button>`;
}
const placeLabel = (t, i) => (t.format === 'de6' ? ['1º · campeão da superior', '2º · vice da superior', '3º · campeão da inferior', '4º · vice da inferior', '5º lugar', '6º lugar'][i] : `${i + 1}º lugar`);

/* ---------- ranking ---------- */
function vRanking() {
  const done = D.tours.filter((x) => x.st.done), live = D.tours.filter((x) => !x.st.done);
  const rows = D.rank.filter((r) => r.played || r.fw || r.fl || pmap()[r.p]?.active !== false);
  const ptsLine = seasonPts().map((v, i) => `<span class="chip">${i + 1}º ${esc(v)}</span>`).join('') + (Number(S.season?.win) ? `<span class="chip">+${esc(S.season.win)} por vitória</span>` : '');
  const head = `<div class="hero"><h1>Temporada ${S.year}</h1><p>${done.length} campeonato${done.length === 1 ? '' : 's'} encerrado${done.length === 1 ? '' : 's'}${live.length ? ` · ${live.length} em andamento` : ''} · ${D.friendlies.length} jogo${D.friendlies.length === 1 ? '' : 's'} avulso${D.friendlies.length === 1 ? '' : 's'}</p></div>`;
  if (!S.players.length) {
    return head + `<div class="card empty"><h2>Comece pelo grupo</h2><p class="muted">Cadastre os jogadores e crie o primeiro campeonato.</p>${isAdmin() ? '<p><a class="btn pri" href="#jogadores">Cadastrar jogadores</a></p>' : ''}${isAdmin() ? '<p><button class="btn" data-act="import">Importar os playoffs iniciais (19/12)</button></p>' : ''}</div>`;
  }
  const leader = rows[0];
  const max = Math.max(1, ...rows.map((r) => r.pts));
  let html = head;
  if (leader && leader.pts > 0) {
    html += `<div class="card lead"><div class="big">${esc(leader.pts)}</div><div><span class="chip live">Líder</span><h2>${esc(nameOf(leader.p))}</h2><p style="margin:2px 0 0;opacity:.9">${leader.titles} título${leader.titles === 1 ? '' : 's'} · ${leader.w}V ${leader.l}D nos campeonatos</p></div></div>`;
    html += `<div class="sec"><h2>Pontos</h2></div><div class="card"><div class="bars">${rows.map((r) => `<div class="bar"><span>${esc(nameOf(r.p))}</span><span><i style="width:${(r.pts / max) * 100}%"></i></span><b>${esc(r.pts)}</b></div>`).join('')}</div></div>`;
  } else {
    html += `<div class="card"><p style="margin:0">Ninguém pontuou ainda em ${S.year}. Os pontos entram quando um campeonato termina.</p>${live.length ? `<p style="margin:10px 0 0"><a class="btn pri" href="#t-${esc(live[0].t.id)}">Ver ${esc(live[0].t.name)}</a></p>` : canEdit() ? '<p style="margin:10px 0 0"><button class="btn pri" data-act="newtour">Novo campeonato</button></p>' : ''}</div>`;
  }
  html += `<div class="sec"><h2>Classificação</h2><span class="muted" style="font-size:14px">Toque num nome para ver os detalhes</span></div>
  <div class="card" style="padding:4px 12px"><table class="rk"><thead><tr><th class="pos">#</th><th class="n">Jogador</th><th>Pts</th><th class="hide-s">Títulos</th><th>V–D</th><th class="hide-s">Saldo de games</th></tr></thead><tbody>
  ${rows.map((r, i) => {
    const open = S.open.has(r.p);
    const per = D.tours.filter((x) => r.per[x.t.id]).map((x) => `<span class="chip">${esc(x.t.name)}: ${r.per[x.t.id].place}º · ${r.per[x.t.id].pts} pts</span>`).join('');
    const gd = r.gw - r.gl;
    return `<tr class="row ${i === 0 && r.pts > 0 ? 'first' : ''}" data-act="rk" data-p="${esc(r.p)}" aria-expanded="${open}"><td class="pos">${r.pos}º</td><td class="n"><b>${esc(nameOf(r.p))}</b></td><td class="pt">${esc(r.pts)}</td><td class="hide-s">${r.titles}</td><td>${r.w}–${r.l}</td><td class="hide-s">${gd > 0 ? '+' : ''}${gd}</td></tr>
    ${open ? `<tr class="det"><td colspan="6"><div class="perl">${per || '<span class="muted">Ainda sem campeonato encerrado.</span>'}</div><div class="muted">Campeonatos: ${r.played} · melhor colocação: ${r.best ? r.best + 'º' : '—'} · sets ${r.sw}–${r.sl} · games ${r.gw}–${r.gl} · avulsos ${r.fw}V ${r.fl}D</div><p style="margin:8px 0 2px"><button class="btn" data-act="player" data-p="${esc(r.p)}">Ver jogador</button></p></td></tr>` : ''}`;
  }).join('')}</tbody></table></div>
  <div class="sec"><h2>Pontuação</h2>${isAdmin() ? '<button class="btn" data-act="pts">Editar pontuação</button>' : ''}</div>
  <div class="card"><div class="ptsrule">${ptsLine}</div><p class="muted" style="margin:10px 0 0;font-size:14px">Cada campeonato soma pontos pela colocação final quando todos os jogos terminam. Empate no ranking: mais títulos, depois saldo de vitórias, depois saldo de games. Jogos avulsos aparecem nas estatísticas, mas não dão pontos.</p></div>`;
  return html;
}

/* ---------- campeonatos ---------- */
function tourCard({ t, st }) {
  const pct = st.total ? Math.round((st.decided / st.total) * 100) : 0;
  const next = st.next ? `<div class="muted">Próximo: J${st.next.def.n} · ${esc(nameOf(st.next.a))} × ${esc(nameOf(st.next.b))}</div>` : '';
  const pod = st.done ? `<div class="pod">${st.order.slice(0, 3).map((p, i) => `<span data-p="${i + 1}º">${esc(nameOf(p))}</span>`).join('')}</div>` : '';
  return `<a class="card tc" href="#t-${esc(t.id)}"><div class="row1"><div><h3>${esc(t.name)}</h3><div class="muted">${esc(fmtDate(t.date))} · ${esc(FORMATS[t.format]?.name || '')} · ${t.bestOf === 3 ? 'melhor de 3 sets' : '1 set'}</div></div><span class="chip ${st.done ? 'done' : 'live'}">${st.done ? 'Encerrado' : 'Em andamento'}</span></div>
  ${st.done ? pod : `<div class="prog"><i style="width:${pct}%"></i></div><div class="muted">${st.decided} de ${st.total} jogos</div>${next}`}</a>`;
}
function vTours() {
  const live = D.tours.filter((x) => !x.st.done), done = D.tours.filter((x) => x.st.done);
  let html = `<div class="hero"><h1>Campeonatos ${S.year}</h1><p>Cada campeonato fica salvo sozinho e entra no ranking quando termina.</p></div>`;
  if (canEdit()) html += `<p><button class="btn pri" data-act="newtour">Novo campeonato</button></p>`;
  if (!D.tours.length) {
    html += `<div class="card empty"><h2>Nenhum campeonato em ${S.year}</h2><p class="muted">${canEdit() ? 'Crie o primeiro e escolha quem vai jogar.' : 'Quando alguém criar um campeonato, ele aparece aqui.'}</p>${isAdmin() && !S.tours.some((t) => t.importKey) && S.year === 2026 ? '<p><button class="btn" data-act="import">Importar os playoffs iniciais (19/12)</button></p>' : ''}</div>`;
    return html;
  }
  if (live.length) html += `<div class="sec"><h2>Em andamento</h2></div><div class="grid">${live.map(tourCard).join('')}</div>`;
  if (done.length) html += `<div class="sec"><h2>Encerrados</h2></div><div class="grid">${done.map(tourCard).join('')}</div>`;
  return html;
}

function vTour() {
  const x = D.tours.find((q) => q.t.id === S.tid);
  if (!x) return `<a class="back" href="#campeonatos">← Campeonatos</a><div class="card empty"><h2>Campeonato não encontrado</h2><p class="muted">Ele pode ter sido apagado ou ser de outra temporada.</p></div>`;
  const { t, R, st } = x, defs = defsOf(t);
  const nextK = st.next?.k;
  if (!S.tview) S.tview = t.format === 'de6' && innerWidth >= 900 ? 'tree' : 'list';
  let html = `<a class="back" href="#campeonatos">← Campeonatos</a>
  <div class="thead"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="chip ${st.done ? 'done' : 'live'}">${st.done ? 'Encerrado' : `Em andamento · ${st.decided} de ${st.total}`}</span><span class="chip">${esc(FORMATS[t.format]?.name || '')}</span><span class="chip">${t.bestOf === 3 ? 'Melhor de 3 sets' : '1 set'}</span></div>
  <h1>${esc(t.name)}</h1><div class="muted">${esc(fmtDate(t.date))} · ${t.seeds.length} jogadores</div></div>`;
  if (st.next) html += `<div class="card nextbox"><div><div style="font-size:13px;font-weight:700">Próximo jogo · J${st.next.def.n}</div><b>${esc(nameOf(st.next.a))} × ${esc(nameOf(st.next.b))}</b></div>${canEdit() ? `<button class="btn" style="border-color:var(--ballink);color:var(--ballink)" data-act="match" data-k="${esc(st.next.k)}">Lançar resultado</button>` : ''}</div>`;
  if (st.done) html += `<div class="card nextbox"><div><div style="font-size:13px;font-weight:700">Campeão</div><b>${esc(nameOf(st.order[0]))}</b></div><span>Já está somado no ranking de ${S.year}.</span></div>`;
  html += `<div class="sec"><h2>Jogos</h2>${t.format === 'de6' ? `<div class="seg" role="tablist"><button type="button" data-act="tview" data-v="list" class="${S.tview === 'list' ? 'on' : ''}">Lista</button><button type="button" data-act="tview" data-v="tree" class="${S.tview === 'tree' ? 'on' : ''}">Chave</button></div>` : ''}</div>`;
  if (t.format === 'de6' && S.tview === 'tree') html += treeHtml(t, R, nextK);
  else {
    let ph = '', block = [];
    const flush = () => { if (block.length) html += `<h3 class="ph">${esc(ph)}</h3><div class="mlist">${block.join('')}</div>`; block = []; };
    const groupOf = (d) => (t.format !== 'de6' ? d.ph : d.k[0] === 'U' ? 'Chave superior' : d.k === 'P5' ? 'Disputa de 5º lugar' : 'Chave inferior');
    const rankG = { 'Chave superior': 0, 'Chave inferior': 1, 'Disputa de 5º lugar': 2 };
    const ordered = t.format === 'de6' ? [...DE6].sort((p, q) => rankG[groupOf(p)] - rankG[groupOf(q)] || p.n - q.n) : defs;
    for (const d of ordered) {
      const group = groupOf(d);
      if (group !== ph) { flush(); ph = group; }
      block.push(matchCard(t, R[d.k], nextK));
    }
    flush();
  }
  html += `<div class="sec"><h2>${st.done ? 'Classificação final' : 'Classificação'}</h2></div>`;
  if (t.format === 'de6') {
    html += `<div class="card"><table class="std"><tbody>${st.order.map((p, i) => `<tr><td class="n">${esc(placeLabel(t, i))}</td><td class="n"><b>${esc(p ? nameOf(p) : '—')}</b></td><td>${p ? `${st.stats[p]?.w || 0}V ${st.stats[p]?.l || 0}D` : ''}</td><td>${st.done && p ? esc(seasonPts()[i] ?? 0) + (Number(seasonPts()[i]) === 1 ? ' pt' : ' pts') : ''}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    html += `<div class="card" style="overflow-x:auto"><table class="std"><thead><tr><th class="n">#</th><th class="n">Jogador</th><th>V</th><th>D</th><th>Sets</th><th>Games</th>${st.done ? '<th>Pts</th>' : ''}</tr></thead><tbody>${st.order.map((p, i) => { const s = st.stats[p] || {}; return `<tr><td class="n">${i + 1}º</td><td class="n"><b>${esc(nameOf(p))}</b></td><td>${s.w || 0}</td><td>${s.l || 0}</td><td>${s.sw || 0}–${s.sl || 0}</td><td>${s.gw || 0}–${s.gl || 0}</td>${st.done ? `<td>${esc(seasonPts()[i] ?? 0)}</td>` : ''}</tr>`; }).join('')}</tbody></table><p class="muted" style="font-size:14px;margin:8px 0 0">Ordem: vitórias, confronto direto (empate entre dois), saldo de sets, saldo de games.</p></div>`;
  }
  if (t.format === 'de6') html += `<p class="muted" style="font-size:14px">Perdeu na superior, cai pra inferior. Não tem grande final: a final da superior define 1º e 2º, a da inferior 3º e 4º, e quem perde na rodada 1 da inferior disputa o 5º lugar.</p>`;
  if (canEdit()) html += `<p class="actions"><button class="btn" data-act="edittour">Editar campeonato</button></p>`;
  return html;
}

function treeHtml(t, R, nextK) {
  const W = 210, H = 88, G = 44, P = {};
  const X = (c) => c * (W + G);
  const put = (k, c, y) => { P[k] = { x: X(c), y, c: y + H / 2 }; };
  put('U1', 0, 34); put('U2', 0, 34 + H + 28); put('U4', 1, P.U1.y); put('U3', 1, P.U2.y); put('U5', 2, (P.U4.y + P.U3.y) / 2);
  const L = P.U2.y + H + 84;
  put('L1', 0, L); put('L2', 0, L + H + 28); put('L3', 1, (L + L + H + 28) / 2); put('P5', 1, P.L2.y + H + 56);
  const w = X(3) - G, h = P.P5.y + H + 6;
  const lines = [['U1', 'U4'], ['U2', 'U3'], ['U4', 'U5'], ['U3', 'U5'], ['L1', 'L3'], ['L2', 'L3']].map(([a, b]) => {
    const s = P[a], e = P[b], x1 = s.x + W, xm = x1 + G / 2;
    return `<path class="${R[a].win != null ? 'on' : ''}" d="M${x1} ${s.c}H${xm}V${e.c}H${e.x}"/>`;
  }).join('') + ['L1', 'L2'].map((a, i) => { const s = P[a], x1 = s.x + W, xm = x1 + G / 4; return `<path class="dash" d="M${x1} ${s.c + 20}H${xm}V${P.P5.c + (i ? 12 : -12)}H${P.P5.x}"/>`; }).join('');
  const labels = [['Chave superior', 0, 0, 1], ['Semifinal', X(1), 8, 0], ['Final da superior', X(2), 8, 0], ['Chave inferior', 0, L - 34, 1], ['Final da inferior', X(1), L - 26, 0], ['Disputa de 5º lugar', X(1), P.P5.y - 24, 0]]
    .map(([s, x, y, big]) => `<span class="tl ${big ? 'big' : ''}" style="left:${x}px;top:${y}px">${esc(s)}</span>`).join('');
  const nodes = DE6.map((d) => { const r = R[d.k], p = P[d.k]; return `<button type="button" class="tn ${d.k === nextK ? 'next' : ''}" style="left:${p.x}px;top:${p.y}px" data-act="match" data-k="${d.k}"><small>J${d.n}${r.stale ? ' · revisar' : ''}</small>${playerRow(t, r, 0)}${playerRow(t, r, 1)}</button>`; }).join('');
  return `<div class="treew"><div class="tree" style="width:${w}px;height:${h}px"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${lines}</svg>${labels}${nodes}</div></div>`;
}
function afterTour() { /* reservado para ajustes depois de desenhar */ }

/* ---------- jogos avulsos ---------- */
function friendlyCard(m) {
  const j = judge(m.sets, m.bestOf || 3, m.wo);
  const row = (pid, side) => {
    const cls = j.dec == null ? '' : j.dec === side ? 'w' : 'l';
    const sc = j.wo ? `<span class="sc"><i>${j.dec === side ? 'W.O.' : '–'}</i></span>` : `<span class="sc">${(m.sets || []).filter((s) => s && (s.a != null || s.b != null)).map((s) => `<i>${esc(side ? s.b : s.a)}</i>`).join('')}</span>`;
    return `<div class="pl ${cls}"><span class="nm">${esc(nameOf(pid))}</span>${sc}</div>`;
  };
  return `<button type="button" class="mc" data-act="friendly" data-id="${esc(m.id)}"><div class="mh"><b>${esc(fmtDate(m.date))}</b><span>${m.bestOf === 1 ? '1 set' : 'Melhor de 3'}</span></div>${row(m.a, 0)}${row(m.b, 1)}${m.by?.name ? `<div class="ft">Lançado por ${esc(m.by.name)}</div>` : ''}</button>`;
}
function vGames() {
  let html = `<div class="hero"><h1>Jogos avulsos ${S.year}</h1><p>Partidas fora de campeonato. Contam nas estatísticas e no retrospecto, mas não dão pontos no ranking.</p></div>`;
  if (canEdit()) html += `<p><button class="btn pri" data-act="newfriendly">Registrar jogo avulso</button></p>`;
  if (!D.friendlies.length) return html + `<div class="card empty"><h2>Nenhum jogo avulso em ${S.year}</h2><p class="muted">Bateu uma bola fora do campeonato? Registre aqui.</p></div>`;
  return html + `<div class="mlist">${D.friendlies.map(friendlyCard).join('')}</div>`;
}

/* ---------- jogadores ---------- */
function vPlayers() {
  const rk = Object.fromEntries(D.rank.map((r) => [r.p, r]));
  const list = [...S.players].sort((a, b) => ((rk[a.id]?.pos || 99) - (rk[b.id]?.pos || 99)) || a.name.localeCompare(b.name, 'pt-BR'));
  let html = `<div class="hero"><h1>Jogadores</h1><p>Toque em alguém para ver estatísticas e retrospecto em ${S.year}.</p></div>`;
  if (isAdmin()) html += `<p class="actions"><button class="btn pri" data-act="addplayer">Adicionar jogador</button><a class="btn" href="#admin">Administração</a></p>`;
  if (!list.length) return html + `<div class="card empty"><h2>Nenhum jogador ainda</h2><p class="muted">${isAdmin() ? 'Adicione o pessoal do grupo.' : 'O administrador ainda não cadastrou o grupo.'}</p>${isAdmin() && S.year === 2026 ? '<p><button class="btn" data-act="import">Importar os playoffs iniciais (19/12)</button></p>' : ''}</div>`;
  return html + `<div class="grid">${list.map((p) => { const r = rk[p.id] || { pts: 0, titles: 0, w: 0, l: 0 }; return `<button type="button" class="card pc ${r.pos === 1 && r.pts > 0 ? 'first' : ''}" data-act="player" data-p="${esc(p.id)}"><span class="av">${esc((p.name || '?').trim()[0]?.toUpperCase())}</span><span><h3>${esc(p.name)}${p.active === false ? ' <span class="chip">inativo</span>' : ''}</h3><span class="muted">${r.titles} título${r.titles === 1 ? '' : 's'} · ${r.w}V ${r.l}D</span></span><span class="pts">${esc(r.pts)}<small>pontos</small></span></button>`; }).join('')}</div>`;
}

/* ---------- administração ---------- */
function vAdmin() {
  if (!isAdmin()) return `<div class="card empty"><h2>Só para administradores</h2><p class="muted">Entre com a conta de quem administra o app.</p></div>`;
  const a = S.access || { admins: [], editors: [] };
  return `<div class="hero"><h1>Administração</h1><p>Quem pode lançar placares, pontuação da temporada e dados.</p></div>
  <div class="sec"><h2>Quem pode editar</h2></div>
  <div class="card"><p class="muted" style="margin:0 0 8px">Qualquer pessoa com o link vê o app. Para lançar placares, a pessoa entra com o Google usando um destes e-mails.</p>
  <form id="addEditor" class="actions" style="margin-top:4px"><input class="in grow" type="email" id="edEmail" placeholder="email@gmail.com" autocomplete="off" required style="flex:1 1 220px"><button class="btn pri" type="submit">Liberar</button></form>
  <ul class="list2">${(a.editors || []).map((e) => `<li><span>${esc(e)}</span><button type="button" data-act="rmeditor" data-e="${esc(e)}">Remover</button></li>`).join('') || '<li><span class="muted">Ninguém liberado ainda além dos administradores.</span></li>'}</ul>
  <p class="muted" style="margin:12px 0 4px;font-size:14px">Administradores (também editam): ${(a.admins || []).map(esc).join(', ')}</p>
  <form id="addAdmin" class="actions"><input class="in" type="email" id="adEmail" placeholder="Adicionar administrador" autocomplete="off" required style="flex:1 1 220px"><button class="btn" type="submit">Tornar admin</button></form></div>
  <div class="sec"><h2>Pontuação de ${S.year}</h2><button class="btn" data-act="pts">Editar</button></div>
  <div class="card"><div class="ptsrule">${seasonPts().map((v, i) => `<span class="chip">${i + 1}º ${esc(v)}</span>`).join('')}</div></div>
  <div class="sec"><h2>Dados</h2></div>
  <div class="card"><p style="margin:0 0 10px">Importa os resultados dos playoffs iniciais de 19/12/2026 (Luísa, Vic, Amanda, Bruno, Gustavo e Poliana).</p><button class="btn" data-act="import" ${S.tours.some((t) => t.importKey === IMPORT.key) ? 'disabled' : ''}>${S.tours.some((t) => t.importKey === IMPORT.key) ? 'Já importado' : 'Importar playoffs iniciais'}</button></div>`;
}

/* ---------- janelas ---------- */
let sheetClose = null;
function openSheet(html, mount) {
  const root = $('sheet');
  root.innerHTML = `<div class="sheetbg" data-close="1"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  const bg = root.firstElementChild, box = bg.firstElementChild;
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); sheetClose = null; };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
  document.addEventListener('keydown', onKey);
  sheetClose = close;
  if (mount) mount(box, close);
  const f = box.querySelector('input:not([type=hidden]),select,button.btn.pri'); if (f && innerWidth >= 700) f.focus();
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}
async function guarded(fn, okMsg) {
  try { await fn(); if (okMsg) toast(S.online ? okMsg : okMsg + ' Vai sincronizar quando a internet voltar.'); return true; }
  catch (e) {
    console.error(e);
    toast(/permission/i.test(String(e?.code || e?.message)) ? 'Sem permissão para salvar. Confira se seu e-mail está liberado.' : 'Não deu pra salvar. Tente de novo.');
    return false;
  }
}
// Gravações offline ficam na fila do Firestore; não esperamos a confirmação do servidor.
const fire = (p, okMsg) => { p.then(() => {}, (e) => { console.error(e); toast(/permission/i.test(String(e?.code || e?.message)) ? 'Sem permissão para salvar. Confira se seu e-mail está liberado.' : 'Não deu pra salvar. Tente de novo.'); }); if (okMsg) toast(S.online ? okMsg : okMsg + ' Vai sincronizar quando a internet voltar.'); };

function setsForm(bestOf, sets, nameA, nameB) {
  const rows = bestOf === 3 ? 3 : 1;
  return `<div class="sethead"><span></span><span>${esc(nameA)}</span><span>${esc(nameB)}</span></div><div class="sets">${Array.from({ length: rows }, (_, i) => `<div class="setrow"><span class="lbl">Set ${i + 1}</span><input inputmode="numeric" pattern="[0-9]*" maxlength="2" data-s="${i}" data-side="a" aria-label="Set ${i + 1}, ${esc(nameA)}" value="${esc(sets?.[i]?.a ?? '')}"><input inputmode="numeric" pattern="[0-9]*" maxlength="2" data-s="${i}" data-side="b" aria-label="Set ${i + 1}, ${esc(nameB)}" value="${esc(sets?.[i]?.b ?? '')}"></div>`).join('')}</div>`;
}
function readSets(box, bestOf) {
  const rows = bestOf === 3 ? 3 : 1, out = [];
  for (let i = 0; i < rows; i++) {
    const g = (side) => { const v = box.querySelector(`[data-s="${i}"][data-side="${side}"]`).value.replace(/\D/g, ''); return v === '' ? null : Number(v); };
    out.push({ a: g('a'), b: g('b') });
  }
  while (out.length && out[out.length - 1].a == null && out[out.length - 1].b == null) out.pop();
  return out;
}

function openMatch(k) {
  const x = D.tours.find((q) => q.t.id === S.tid); if (!x) return;
  const { t, R } = x, r = R[k];
  if (!r) return;
  const A = r.a != null ? nameOf(r.a) : srcLabel(t, r.def.a), B = r.b != null ? nameOf(r.b) : srcLabel(t, r.def.b);
  if (!r.on || !canEdit()) {
    const why = !r.on ? 'Este jogo ainda depende de resultados anteriores.' : S.user ? 'Sua conta ainda não pode lançar placares.' : 'Entre com o Google para lançar placares.';
    openSheet(`<h2>J${r.def.n} · ${esc(r.def.ph)}</h2><p class="sub">${esc(A)} × ${esc(B)}</p><p>${esc(why)}</p>${t.format === 'de6' ? `<p class="muted">${esc(r.def.go)}</p>` : ''}<div class="actions">${!S.user ? '<button class="btn pri" data-act="login">Entrar com Google</button>' : ''}<button class="btn" data-x="1">Fechar</button></div>`);
    return;
  }
  const m = r.m && !r.stale ? r.m : null;
  const deps = dependents(t, k).filter((q) => hasResult(R[q]?.m)).map((q) => 'J' + R[q].def.n);
  openSheet(`<h2>J${r.def.n} · ${esc(r.def.ph)}</h2><p class="sub">${t.bestOf === 3 ? 'Melhor de 3 sets' : '1 set'}. Digite os games de cada set${t.bestOf === 3 ? '; o 3º set só se precisar' : ''}.</p>
    ${setsForm(t.bestOf, m?.sets, A, B)}
    <label class="fld"><span>W.O.</span><select class="in" id="wo"><option value="">Sem W.O.</option><option value="a" ${m?.wo === 'a' ? 'selected' : ''}>${esc(A)} venceu por W.O.</option><option value="b" ${m?.wo === 'b' ? 'selected' : ''}>${esc(B)} venceu por W.O.</option></select></label>
    <div class="preview" id="pv"></div>
    ${deps.length ? `<p class="muted" style="font-size:14px">Mudar o vencedor pode trocar quem jogou ${deps.join(', ')}. Se trocar, esses placares ficam marcados para revisar.</p>` : ''}
    ${t.format === 'de6' ? `<p class="muted" style="font-size:14px;margin:0">${esc(r.def.go)}</p>` : ''}
    <div class="actions"><button class="btn pri grow" id="save">Salvar resultado</button>${r.m ? '<button class="btn danger" id="clear">Apagar</button>' : ''}<button class="btn" data-x="1">Cancelar</button></div>`,
  (box, close) => {
    const upd = () => {
      const wo = box.querySelector('#wo').value || null, sets = readSets(box, t.bestOf);
      const err = validateResult(sets, t.bestOf, wo), pv = box.querySelector('#pv');
      if (err) { pv.className = 'preview err'; pv.textContent = sets.length || wo ? err : ''; return null; }
      const j = judge(sets, t.bestOf, wo); pv.className = 'preview'; pv.textContent = `Vencedor: ${j.dec ? B : A}${wo ? ' (W.O.)' : ''}`;
      return { wo, sets: wo ? [] : sets };
    };
    box.addEventListener('input', (e) => { if (e.target.dataset.s != null) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); } upd(); });
    box.querySelector('#wo').addEventListener('change', upd);
    upd();
    box.querySelector('#save').addEventListener('click', () => {
      const v = upd(); if (!v) { box.querySelector('#pv').className = 'preview err'; box.querySelector('#pv').textContent = validateResult(readSets(box, t.bestOf), t.bestOf, box.querySelector('#wo').value || null); return; }
      fire(fb.put(`matches/${matchId(t.id, k)}`, { kind: 't', tid: t.id, year: t.year, key: k, a: r.a, b: r.b, sets: v.sets, wo: v.wo, bestOf: t.bestOf, by: me(), at: fb.now() }), 'Resultado salvo.');
      close();
    });
    const c = box.querySelector('#clear');
    if (c) c.addEventListener('click', () => {
      if (!c.dataset.arm) { c.dataset.arm = '1'; c.textContent = 'Toque de novo para apagar'; return; }
      fire(fb.del(`matches/${matchId(t.id, k)}`), 'Resultado apagado.'); close();
    });
  });
}

function openNewTour() {
  if (!canEdit()) return;
  const act = activePlayers();
  if (act.length < 3) { openSheet(`<h2>Novo campeonato</h2><p>Precisa de pelo menos 3 jogadores cadastrados.</p><div class="actions">${isAdmin() ? '<a class="btn pri" href="#jogadores" data-x="1">Cadastrar jogadores</a>' : ''}<button class="btn" data-x="1">Fechar</button></div>`); return; }
  const last = D.tours[0]?.t;
  let sel = act.map((p) => p.id).slice(0, 8), seeds = [...sel], fmt = sel.length === 6 ? 'de6' : 'rr';
  const n = S.tours.filter((t) => t.year === S.year).length + 1;
  openSheet(`<h2>Novo campeonato</h2><p class="sub">Escolha quem joga, o formato e a ordem dos cabeças de chave.</p>
    <label class="fld"><span>Nome</span><input class="in" id="tname" maxlength="40" value="${esc(`${n}ª etapa`)}"></label>
    <label class="fld"><span>Data</span><input class="in" type="date" id="tdate" value="${today()}"></label>
    <div class="fld"><span>Quem joga</span><div class="pick" id="tpick"></div></div>
    <div class="fld"><span>Formato</span><div class="radio" id="tfmt"></div></div>
    <label class="fld"><span>Sets por jogo</span><select class="in" id="tbo"><option value="1">1 set</option><option value="3" ${last?.bestOf === 3 ? 'selected' : ''}>Melhor de 3 sets</option></select></label>
    <div class="fld"><span id="seedlbl">Ordem</span><ol class="order" id="tseeds"></ol><div class="actions" style="margin-top:6px"><button type="button" class="btn" id="tshuf">Sortear ordem</button></div></div>
    <div class="preview err" id="terr"></div>
    <div class="actions"><button class="btn pri grow" id="tcreate">Criar campeonato</button><button class="btn" data-x="1">Cancelar</button></div>`,
  (box, close) => {
    const draw = () => {
      seeds = seeds.filter((p) => sel.includes(p)).concat(sel.filter((p) => !seeds.includes(p)));
      if (fmt === 'de6' && sel.length !== 6) fmt = 'rr';
      box.querySelector('#tpick').innerHTML = act.map((p) => `<button type="button" class="${sel.includes(p.id) ? 'on' : ''}" data-pid="${esc(p.id)}" aria-pressed="${sel.includes(p.id)}">${esc(p.name)}</button>`).join('');
      box.querySelector('#tfmt').innerHTML = Object.entries(FORMATS).map(([k, f]) => {
        const ok = sel.length >= f.min && sel.length <= f.max;
        const desc = k === 'de6' ? 'Chave superior e inferior, sem grande final, com disputa de 5º. Exatamente 6 jogadores.' : 'Cada um joga contra todos. De 3 a 8 jogadores.';
        return `<label><input type="radio" name="fmt" value="${k}" ${fmt === k ? 'checked' : ''} ${ok ? '' : 'disabled'}><span><b>${esc(f.name)}</b><small>${desc}</small></span></label>`;
      }).join('');
      box.querySelector('#seedlbl').textContent = fmt === 'de6' ? 'Cabeças de chave (1 e 2 folgam na rodada 1)' : 'Ordem dos jogadores';
      box.querySelector('#tseeds').innerHTML = seeds.map((p, i) => `<li><b>${i + 1}</b><span>${esc(nameOf(p))}</span><button type="button" data-up="${i}" aria-label="Subir ${esc(nameOf(p))}" ${i ? '' : 'disabled'}>↑</button><button type="button" data-down="${i}" aria-label="Descer ${esc(nameOf(p))}" ${i < seeds.length - 1 ? '' : 'disabled'}>↓</button></li>`).join('');
      const f = FORMATS[fmt]; box.querySelector('#terr').textContent = sel.length < 3 ? 'Escolha pelo menos 3 jogadores.' : sel.length > f.max ? `Esse formato aceita no máximo ${f.max}.` : '';
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pid) { const id = b.dataset.pid; sel = sel.includes(id) ? sel.filter((q) => q !== id) : [...sel, id]; if (sel.length === 6 && !box.dataset.fmtTouched) fmt = 'de6'; draw(); }
      else if (b.dataset.up) { const i = +b.dataset.up; [seeds[i - 1], seeds[i]] = [seeds[i], seeds[i - 1]]; draw(); }
      else if (b.dataset.down) { const i = +b.dataset.down; [seeds[i + 1], seeds[i]] = [seeds[i], seeds[i + 1]]; draw(); }
      else if (b.id === 'tshuf') { for (let i = seeds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [seeds[i], seeds[j]] = [seeds[j], seeds[i]]; } draw(); }
    });
    box.addEventListener('change', (e) => { if (e.target.name === 'fmt') { fmt = e.target.value; box.dataset.fmtTouched = '1'; draw(); } });
    draw();
    box.querySelector('#tcreate').addEventListener('click', () => {
      const f = FORMATS[fmt];
      if (sel.length < f.min || sel.length > f.max) { box.querySelector('#terr').textContent = fmt === 'de6' ? 'Superior e inferior precisa de exatamente 6 jogadores.' : 'Escolha de 3 a 8 jogadores.'; return; }
      const date = box.querySelector('#tdate').value || today();
      const id = fb.newId('tournaments');
      const t = { name: box.querySelector('#tname').value.trim().slice(0, 40) || `${n}ª etapa`, date, year: yearOf(date), format: fmt, seeds: [...seeds], bestOf: Number(box.querySelector('#tbo').value) === 3 ? 3 : 1, createdBy: me(), createdAt: fb.now() };
      fire(fb.put(`tournaments/${id}`, t), 'Campeonato criado.');
      close();
      if (t.year !== S.year) setYear(t.year);
      location.hash = '#t-' + id;
    });
  });
}

function openEditTour() {
  const x = D.tours.find((q) => q.t.id === S.tid); if (!x || !canEdit()) return;
  const { t, st } = x;
  const locked = st.decided > 0 || Object.keys(D.byT[t.id] || {}).length > 0;
  let seeds = [...t.seeds];
  openSheet(`<h2>Editar campeonato</h2>
    <label class="fld"><span>Nome</span><input class="in" id="ename" maxlength="40" value="${esc(t.name)}"></label>
    <label class="fld"><span>Data</span><input class="in" type="date" id="edate" value="${esc(t.date)}"></label>
    <label class="fld"><span>Sets por jogo</span><select class="in" id="ebo"><option value="1">1 set</option><option value="3" ${t.bestOf === 3 ? 'selected' : ''}>Melhor de 3 sets</option></select></label>
    ${locked ? '<p class="muted" style="font-size:14px">A ordem dos jogadores não pode mudar depois do primeiro resultado. Mudar os sets por jogo recalcula quem venceu cada partida.</p>' : `<div class="fld"><span>Ordem</span><ol class="order" id="eseeds"></ol><div class="actions" style="margin-top:6px"><button type="button" class="btn" id="eshuf">Sortear ordem</button></div></div>`}
    <div class="actions"><button class="btn pri grow" id="esave">Salvar</button><button class="btn" data-x="1">Cancelar</button></div>
    ${isAdmin() ? '<div class="actions" style="margin-top:24px"><button class="btn danger" id="edel">Apagar campeonato</button></div>' : ''}`,
  (box, close) => {
    const draw = () => { const ol = box.querySelector('#eseeds'); if (ol) ol.innerHTML = seeds.map((p, i) => `<li><b>${i + 1}</b><span>${esc(nameOf(p))}</span><button type="button" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><button type="button" data-down="${i}" ${i < seeds.length - 1 ? '' : 'disabled'}>↓</button></li>`).join(''); };
    draw();
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.up) { const i = +b.dataset.up; [seeds[i - 1], seeds[i]] = [seeds[i], seeds[i - 1]]; draw(); }
      else if (b.dataset.down) { const i = +b.dataset.down; [seeds[i + 1], seeds[i]] = [seeds[i], seeds[i + 1]]; draw(); }
      else if (b.id === 'eshuf') { for (let i = seeds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [seeds[i], seeds[j]] = [seeds[j], seeds[i]]; } draw(); }
    });
    box.querySelector('#esave').addEventListener('click', () => {
      const date = box.querySelector('#edate').value || t.date, year = yearOf(date);
      const data = { name: box.querySelector('#ename').value.trim().slice(0, 40) || t.name, date, year, bestOf: Number(box.querySelector('#ebo').value) === 3 ? 3 : 1 };
      if (!locked) data.seeds = seeds;
      const ops = [{ op: 'update', path: `tournaments/${t.id}`, data }];
      if (year !== t.year) for (const m of Object.values(D.byT[t.id] || {})) ops.push({ op: 'update', path: `matches/${m.id}`, data: { year } });
      fire(fb.batch(ops), 'Campeonato atualizado.'); close();
      if (year !== S.year) setYear(year);
    });
    const del = box.querySelector('#edel');
    if (del) del.addEventListener('click', () => {
      if (!del.dataset.arm) { del.dataset.arm = '1'; del.textContent = 'Toque de novo: apaga o campeonato e todos os resultados'; return; }
      const ops = Object.values(D.byT[t.id] || {}).map((m) => ({ op: 'delete', path: `matches/${m.id}` }));
      ops.push({ op: 'delete', path: `tournaments/${t.id}` });
      fire(fb.batch(ops), 'Campeonato apagado.'); close(); location.hash = '#campeonatos';
    });
  });
}

function openFriendly(id) {
  const m = id ? D.friendlies.find((q) => q.id === id) : null;
  const act = activePlayers();
  if (!canEdit()) {
    if (!m) return;
    const j = judge(m.sets, m.bestOf || 3, m.wo);
    openSheet(`<h2>Jogo avulso</h2><p class="sub">${esc(fmtDate(m.date))}</p><p><b>${esc(nameOf(m.a))}</b> × <b>${esc(nameOf(m.b))}</b></p><p>${j.dec == null ? 'Sem vencedor definido.' : 'Vencedor: ' + esc(nameOf(j.dec ? m.b : m.a))}</p><div class="actions"><button class="btn" data-x="1">Fechar</button></div>`);
    return;
  }
  if (act.length < 2) { openSheet(`<h2>Jogo avulso</h2><p>Cadastre pelo menos 2 jogadores.</p><div class="actions"><button class="btn" data-x="1">Fechar</button></div>`); return; }
  let bo = m?.bestOf || 3;
  const opts = (sel) => act.map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const a0 = m?.a || act[0].id, b0 = m?.b || act[1].id;
  openSheet(`<h2>${m ? 'Editar jogo avulso' : 'Registrar jogo avulso'}</h2>
    <label class="fld"><span>Data</span><input class="in" type="date" id="fdate" value="${esc(m?.date || today())}"></label>
    <div class="sethead" style="grid-template-columns:1fr 1fr;margin-top:8px"><select class="in" id="fa" aria-label="Jogador 1">${opts(a0)}</select><select class="in" id="fb" aria-label="Jogador 2">${opts(b0)}</select></div>
    <label class="fld"><span>Sets</span><select class="in" id="fbo"><option value="1" ${bo === 1 ? 'selected' : ''}>1 set</option><option value="3" ${bo === 3 ? 'selected' : ''}>Melhor de 3 sets</option></select></label>
    <div id="fsets"></div>
    <label class="fld"><span>W.O.</span><select class="in" id="fwo"><option value="">Sem W.O.</option><option value="a" ${m?.wo === 'a' ? 'selected' : ''}>Jogador 1 venceu por W.O.</option><option value="b" ${m?.wo === 'b' ? 'selected' : ''}>Jogador 2 venceu por W.O.</option></select></label>
    <div class="preview" id="fpv"></div>
    <div class="actions"><button class="btn pri grow" id="fsave">Salvar</button>${m ? '<button class="btn danger" id="fdel">Apagar</button>' : ''}<button class="btn" data-x="1">Cancelar</button></div>`,
  (box, close) => {
    const names = () => [nameOf(box.querySelector('#fa').value), nameOf(box.querySelector('#fb').value)];
    const drawSets = (sets) => { const [A, B] = names(); box.querySelector('#fsets').innerHTML = setsForm(bo, sets, A, B); };
    drawSets(m?.sets);
    const upd = () => {
      const a = box.querySelector('#fa').value, b = box.querySelector('#fb').value, wo = box.querySelector('#fwo').value || null, sets = readSets(box, bo), pv = box.querySelector('#fpv');
      if (a === b) { pv.className = 'preview err'; pv.textContent = 'Escolha dois jogadores diferentes.'; return null; }
      const err = validateResult(sets, bo, wo);
      if (err) { pv.className = 'preview err'; pv.textContent = sets.length || wo ? err : ''; return null; }
      const j = judge(sets, bo, wo); pv.className = 'preview'; pv.textContent = `Vencedor: ${nameOf(j.dec ? b : a)}`;
      return { a, b, wo, sets: wo ? [] : sets };
    };
    box.addEventListener('input', (e) => { if (e.target.dataset.s != null) e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); upd(); });
    box.addEventListener('change', (e) => {
      if (e.target.id === 'fbo') { const cur = readSets(box, bo); bo = Number(e.target.value) === 1 ? 1 : 3; drawSets(cur); }
      if (e.target.id === 'fa' || e.target.id === 'fb') drawSets(readSets(box, bo));
      upd();
    });
    upd();
    box.querySelector('#fsave').addEventListener('click', () => {
      const v = upd(); if (!v) { const pv = box.querySelector('#fpv'); if (!pv.textContent) { pv.className = 'preview err'; pv.textContent = 'Preencha o placar.'; } return; }
      const date = box.querySelector('#fdate').value || today();
      const docId = m?.id || fb.newId('matches');
      fire(fb.put(`matches/${docId}`, { kind: 'f', tid: null, key: null, year: yearOf(date), date, a: v.a, b: v.b, sets: v.sets, wo: v.wo, bestOf: bo, by: me(), at: fb.now() }), 'Jogo salvo.');
      close();
      if (yearOf(date) !== S.year) setYear(yearOf(date));
    });
    const d = box.querySelector('#fdel');
    if (d) d.addEventListener('click', () => { if (!d.dataset.arm) { d.dataset.arm = '1'; d.textContent = 'Toque de novo para apagar'; return; } fire(fb.del(`matches/${m.id}`), 'Jogo apagado.'); close(); });
  });
}

function openPlayer(pid) {
  const p = pmap()[pid]; if (!p) return;
  const r = D.rank.find((q) => q.p === pid) || { pts: 0, titles: 0, w: 0, l: 0, sw: 0, sl: 0, gw: 0, gl: 0, fw: 0, fl: 0, per: {}, played: 0 };
  const h = headToHead(pid, D.tours, D.friendlies);
  const hist = D.tours.filter((x) => x.t.seeds.includes(pid)).map((x) => {
    const i = x.st.order.indexOf(pid);
    return `<li><span><b>${esc(x.t.name)}</b> <span class="muted">${esc(fmtDate(x.t.date))}</span></span><span>${x.st.done && i >= 0 ? `${i + 1}º · ${r.per[x.t.id]?.pts ?? 0} pts` : 'em andamento'}</span></li>`;
  }).join('');
  const opp = byName(Object.keys(h)).map((o) => `<li><span>${esc(nameOf(o))}</span><b>${h[o].w}V ${h[o].l}D</b></li>`).join('');
  openSheet(`<h2>${esc(p.name)}</h2><p class="sub">Temporada ${S.year}${p.active === false ? ' · inativo' : ''}</p>
    <div class="stats"><div><b>${esc(r.pts)}</b><span>pontos${r.pos ? ` · ${r.pos}º` : ''}</span></div><div><b>${r.titles}</b><span>títulos</span></div><div><b>${r.w}–${r.l}</b><span>V–D em campeonatos</span></div><div><b>${r.fw}–${r.fl}</b><span>V–D avulsos</span></div><div><b>${r.gw}–${r.gl}</b><span>games</span></div></div>
    <h3 style="font-size:20px;margin-top:6px">Campeonatos</h3><ul class="h2h">${hist || '<li><span class="muted">Ainda não jogou em ' + S.year + '.</span></li>'}</ul>
    <h3 style="font-size:20px;margin-top:16px">Retrospecto contra cada um</h3><ul class="h2h">${opp || '<li><span class="muted">Sem jogos ainda.</span></li>'}</ul>
    ${isAdmin() ? `<div class="fld" style="margin-top:18px"><span>Nome</span><input class="in" id="pname" maxlength="24" value="${esc(p.name)}"></div><label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="pact" ${p.active === false ? '' : 'checked'} style="width:22px;height:22px"><span>Ativo (aparece ao criar campeonatos)</span></label>` : ''}
    <div class="actions">${isAdmin() ? '<button class="btn pri grow" id="psave">Salvar</button>' : ''}<button class="btn" data-x="1">Fechar</button></div>`,
  (box, close) => {
    const s = box.querySelector('#psave');
    if (s) s.addEventListener('click', () => { const name = box.querySelector('#pname').value.trim().slice(0, 24); if (!name) return; fire(fb.patch(`players/${pid}`, { name, active: box.querySelector('#pact').checked }), 'Jogador atualizado.'); close(); });
  });
}

function openAddPlayer() {
  openSheet(`<h2>Adicionar jogador</h2><p class="sub">Um nome por linha para adicionar vários de uma vez.</p><label class="fld"><span>Nomes</span><textarea class="in" id="pnames" rows="5" style="height:auto;padding:10px 12px"></textarea></label><div class="actions"><button class="btn pri grow" id="padd">Adicionar</button><button class="btn" data-x="1">Cancelar</button></div>`,
    (box, close) => {
      box.querySelector('#padd').addEventListener('click', () => {
        const names = box.querySelector('#pnames').value.split('\n').map((s) => s.trim().slice(0, 24)).filter(Boolean);
        const have = new Set(S.players.map((p) => p.name.toLowerCase()));
        const ops = names.filter((n) => !have.has(n.toLowerCase())).map((name) => ({ op: 'set', path: `players/${fb.newId('players')}`, data: { name, active: true, createdAt: fb.now() } }));
        if (!ops.length) { close(); return; }
        fire(fb.batch(ops), ops.length === 1 ? 'Jogador adicionado.' : `${ops.length} jogadores adicionados.`); close();
      });
    });
}

function openPoints() {
  const pts = [...seasonPts()]; while (pts.length < 8) pts.push(0);
  openSheet(`<h2>Pontuação de ${S.year}</h2><p class="sub">Pontos por colocação final em cada campeonato. Vale para todos os campeonatos da temporada.</p>
    <div class="ptsgrid">${pts.slice(0, 8).map((v, i) => `<label class="fld" style="margin:0"><span>${i + 1}º</span><input class="in" type="number" inputmode="decimal" data-pi="${i}" value="${esc(v)}"></label>`).join('')}</div>
    <label class="fld"><span>Extra por vitória em campeonato</span><input class="in" type="number" inputmode="decimal" id="pwin" value="${esc(Number(S.season?.win) || 0)}"></label>
    <div class="actions"><button class="btn pri grow" id="ptsave">Salvar</button><button class="btn" data-x="1">Cancelar</button></div>`,
  (box, close) => {
    box.querySelector('#ptsave').addEventListener('click', () => {
      const v = [...box.querySelectorAll('[data-pi]')].map((i) => { const n = Number(i.value); return Number.isFinite(n) ? n : 0; });
      const win = Number(box.querySelector('#pwin').value) || 0;
      fire(fb.put(`seasons/${S.year}`, { pts: v, win }), 'Pontuação salva.'); close();
    });
  });
}

function openAccount() {
  if (!S.user) { login(); return; }
  const roleTxt = { admin: 'Administrador: lança placares e gerencia o app.', editor: 'Pode lançar placares e criar campeonatos.', viewer: 'Só visualiza. Peça ao administrador para liberar seu e-mail.', anon: '' }[S.role];
  openSheet(`<h2>${esc(S.user.displayName || 'Sua conta')}</h2><p class="sub">${esc(S.user.email || '')}</p><p>${esc(roleTxt)}</p><div class="actions">${isAdmin() ? '<a class="btn" href="#admin" data-x="1">Administração</a>' : ''}<button class="btn" id="logout">Sair</button><button class="btn" data-x="1">Fechar</button></div>`,
    (box, close) => { box.querySelector('#logout').addEventListener('click', () => { fb.signOutUser(); close(); }); });
}

async function login() {
  try { await fb.signIn(); }
  catch (e) { console.error(e); toast('Não deu pra entrar. ' + (e?.code === 'auth/unauthorized-domain' ? 'Este endereço não está autorizado no Firebase.' : 'Tente de novo.')); }
}

/* ---------- importação dos playoffs iniciais ---------- */
const IMPORT = {
  key: 'playoffs-iniciais-2026-12-19', name: 'Playoffs iniciais', date: '2026-12-19', bestOf: 3,
  names: ['Luísa', 'Vic', 'Amanda', 'Bruno', 'Gustavo', 'Poliana'],
  // índice dos jogadores (na ordem acima) e sets de cada jogo
  m: {
    U1: [2, 5, [[0, 1], [1, 0], [0, 1]]], U2: [3, 4, [[0, 1], [0, 1]]], U3: [0, 4, [[1, 0], [0, 1], [1, 0]]],
    U4: [1, 5, [[0, 1], [1, 0], [0, 1]]], L1: [2, 4, [[0, 1], [1, 0], [0, 1]]], L2: [3, 1, [[1, 0], [0, 1], [0, 1]]],
    U5: [0, 5, [[1, 0], [1, 0]]], L3: [4, 1, [[1, 0], [0, 1], [1, 0]]], P5: [2, 3, [[1, 0], [1, 0]]],
  },
};
// Traz sozinho os dados do chaveamento antigo quando o administrador abre o app pela primeira vez.
let autoImportDone = false;
function maybeAutoImport() {
  if (autoImportDone || !isAdmin() || !S.user || S.year !== 2026 || !S.loaded.tours || !S.loaded.players) return;
  autoImportDone = true;
  if (S.tours.some((t) => t.importKey === IMPORT.key)) return;
  setTimeout(() => doImport(true), 0);
}
function doImport(auto) {
  if (!isAdmin() || S.tours.some((t) => t.importKey === IMPORT.key)) return;
  const ops = [], ids = IMPORT.names.map((n) => {
    const ex = S.players.find((p) => p.name.trim().toLowerCase() === n.toLowerCase());
    if (ex) return ex.id;
    const id = 'p-' + n.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase(); ops.push({ op: 'set', path: `players/${id}`, data: { name: n, active: true, createdAt: fb.now() } }); return id;
  });
  const tid = 'import-' + IMPORT.key;
  ops.push({ op: 'set', path: `tournaments/${tid}`, data: { name: IMPORT.name, date: IMPORT.date, year: 2026, format: 'de6', seeds: ids, bestOf: IMPORT.bestOf, importKey: IMPORT.key, createdBy: me(), createdAt: fb.now() } });
  for (const [k, [a, b, sets]] of Object.entries(IMPORT.m)) {
    ops.push({ op: 'set', path: `matches/${matchId(tid, k)}`, data: { kind: 't', tid, year: 2026, key: k, a: ids[a], b: ids[b], sets: sets.map(([x, y]) => ({ a: x, b: y })), wo: null, bestOf: 3, by: { uid: S.user.uid, name: 'Importado' }, at: fb.now() } });
  }
  fire(fb.batch(ops), 'Playoffs iniciais importados.');
  if (S.year !== 2026) setYear(2026);
  if (!auto) location.hash = '#t-' + tid;
}

/* ---------- ações ---------- */
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'match') openMatch(a.dataset.k);
  else if (act === 'rk') { const p = a.dataset.p; if (S.open.has(p)) S.open.delete(p); else S.open.add(p); render(); }
  else if (act === 'player') openPlayer(a.dataset.p);
  else if (act === 'newtour') openNewTour();
  else if (act === 'edittour') openEditTour();
  else if (act === 'tview') { S.tview = a.dataset.v; render(); }
  else if (act === 'newfriendly') openFriendly(null);
  else if (act === 'friendly') openFriendly(a.dataset.id);
  else if (act === 'addplayer') openAddPlayer();
  else if (act === 'pts') openPoints();
  else if (act === 'import') doImport();
  else if (act === 'login') { if (sheetClose) sheetClose(); login(); }
  else if (act === 'claim') claimAdmin();
  else if (act === 'rmeditor') { const em = a.dataset.e; const ac = S.access; fire(fb.patch('config/access', { editors: (ac.editors || []).filter((x) => x !== em) }), 'Acesso removido.'); }
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'addEditor' || e.target.id === 'addAdmin') {
    e.preventDefault();
    const inp = e.target.querySelector('input'), em = inp.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('Digite um e-mail válido.'); return; }
    const ac = S.access || { admins: [], editors: [] };
    const field = e.target.id === 'addAdmin' ? 'admins' : 'editors';
    if ((ac[field] || []).includes(em)) { toast('Esse e-mail já está na lista.'); return; }
    fire(fb.patch('config/access', { [field]: [...(ac[field] || []), em] }), field === 'admins' ? 'Administrador adicionado.' : 'E-mail liberado.');
    inp.value = '';
  }
});
$('me').addEventListener('click', openAccount);
$('year').addEventListener('change', (e) => setYear(Number(e.target.value)));
addEventListener('online', () => { S.online = true; render(); });
addEventListener('offline', () => { S.online = false; render(); });
addEventListener('hashchange', () => { if (sheetClose) sheetClose(); route(); render(); scrollTo(0, 0); });

function claimAdmin() {
  if (!S.user?.email) return;
  const em = S.user.email.toLowerCase();
  fire(fb.batch([
    { op: 'set', path: 'config/access', data: { admins: [em], editors: [] } },
    { op: 'set', path: 'config/meta', data: { setup: true, at: fb.now() } },
  ]), 'Pronto: você administra o app.');
  setTimeout(refreshRole, 1500);
}

/* ---------- rotas, temporada e assinaturas ---------- */
function route() {
  const h = location.hash.replace(/^#/, '');
  if (h.startsWith('t-')) { if (S.tid !== h.slice(2)) S.tview = null; S.route = 'torneio'; S.tid = h.slice(2); }
  else { S.route = ['ranking', 'campeonatos', 'jogos', 'jogadores', 'admin'].includes(h) ? h : 'ranking'; S.tid = null; }
}
function fillYears() {
  const max = Math.max(new Date().getFullYear(), S.year, FIRST_YEAR), min = Math.min(FIRST_YEAR, S.year);
  const sel = $('year'); sel.innerHTML = '';
  for (let y = max; y >= min; y--) sel.insertAdjacentHTML('beforeend', `<option value="${y}" ${y === S.year ? 'selected' : ''}>${y}</option>`);
}
function setYear(y) {
  if (!y || y === S.year) { fillYears(); return; }
  S.year = y; try { localStorage.setItem('tenis-year', String(y)); } catch (e) { /* ignore */ }
  fillYears(); subYear(); render();
}
const onErr = (what) => (e) => { console.error(what, e); S.loaded[what] = true; render(); };
function subYear() {
  unsubYear.forEach((u) => u && u()); unsubYear = [];
  S.loaded.tours = S.loaded.matches = false; S.tours = []; S.matches = []; S.season = null;
  unsubYear.push(fb.sub({ col: 'tournaments', where: [['year', '==', S.year]] }, (l) => { S.tours = l; S.loaded.tours = true; render(); }, onErr('tours')));
  unsubYear.push(fb.sub({ col: 'matches', where: [['year', '==', S.year]] }, (l) => { S.matches = l; S.loaded.matches = true; render(); }, onErr('matches')));
  unsubYear.push(fb.sub(`seasons/${S.year}`, (d) => { S.season = d; render(); }, () => {}));
}
async function refreshRole() {
  if (unsubAccess) { unsubAccess(); unsubAccess = null; }
  S.access = null;
  if (!S.user) { S.role = 'anon'; render(); return; }
  S.role = 'viewer';
  const em = (S.user.email || '').toLowerCase();
  unsubAccess = fb.sub('config/access', (d) => {
    S.access = d;
    S.role = d && (d.admins || []).includes(em) ? 'admin' : d && (d.editors || []).includes(em) ? 'editor' : 'viewer';
    render();
  }, () => {
    S.access = null; S.role = 'viewer'; render();
    // Se o administrador liberar este e-mail depois, a permissão aparece sem recarregar.
    clearTimeout(refreshRole.t); refreshRole.t = setTimeout(() => { if (S.user) refreshRole(); }, 30000);
  });
  render();
}

async function boot() {
  route(); fillYears(); render();
  try { await fb.init(); }
  catch (e) { S.error = 'Configuração do Firebase não encontrada. O app precisa estar publicado no Firebase Hosting.'; render(); return; }
  fb.sub('players', (l) => { S.players = l; S.loaded.players = true; render(); }, onErr('players'));
  fb.sub('config/meta', (d) => { S.meta = d; render(); }, () => { S.meta = undefined; });
  subYear();
  fb.onUser((u) => { S.user = u; refreshRole(); });
}
boot();
