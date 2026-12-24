// Telas do app. Cada função lê o estado e devolve o HTML da tela inteira.
import { FORMATS, DE6 } from './logic.js';
import { S, D, FIRST_YEAR, canEdit, isAdmin, nameOf, tourOf, seasonPts, winBonus } from './store.js';
import { esc, icon, ball, fmtDate, fmtTime, many } from './ui.js';
import { courtSvg, ballScene } from './court.js';
import { canImport } from './playoffs.js';

/* ---------- peças ---------- */
// Toda tela é a faixa do piso (título e desenho), a rede e o conteúdo.
const screen = (head, body = '', art = ballScene()) => `<div class="band"><div class="wrap">${head}</div>${art}</div><div class="netting"></div><div class="wrap body">${body}</div>`;
const titled = ({ title, text = '', acts = '', back = '' }, body) => screen(`<div class="head">${back}<div><h1 tabindex="-1">${title}</h1>${text ? `<p>${text}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`, body);
const backTo = (page, label) => `<a class="back" href="#${page}">${icon('arrow-left')}${label}</a>`;
const section = (title, body, side = '') => `<section class="sec"><div class="sec-h"><h2>${title}</h2>${side}</div>${body}</section>`;
const empty = (title, text, acts = '') => `<div class="empty">${ball()}<h2>${title}</h2><p>${text}</p>${acts ? `<p class="acts">${acts}</p>` : ''}</div>`;

const color = (pid) => (D.colors.has(pid) ? `--pc:var(--c${D.colors.get(pid)})` : '');
const dot = (pid) => (D.colors.has(pid) ? `<i class="dot" style="${color(pid)}" aria-hidden="true"></i>` : '');
const medal = (i) => (i < 3 ? `style="--mc:var(--m${i + 1})"` : '');
export const av = (pid) => `<span class="av" style="${color(pid)}" aria-hidden="true">${esc(nameOf(pid).trim()[0]?.toUpperCase() || '?')}</span>`;
export const rec = (w, l) => `<span class="rec"><span aria-hidden="true">${w}V ${l}D</span><span class="vh">${many(w, 'vitória', 'vitórias')} e ${many(l, 'derrota', 'derrotas')}</span></span>`;
export const formDots = (pid) => {
  const list = D.records[pid]?.form || [];
  return `<span class="form">${list.length ? `<span class="vh">Últimos jogos: ${list.map((w) => (w ? 'vitória' : 'derrota')).join(', ')}</span>` : ''}${list.map((w) => `<i class="${w ? 'v' : ''}" aria-hidden="true">${w ? 'V' : 'D'}</i>`).join('')}</span>`;
};
export const setsName = (bestOf) => (bestOf === 3 ? 'melhor de 3 sets' : '1 set');
const points = (n) => `<span class="pts">${esc(n)}<small> ${n === 1 ? 'pt' : 'pts'}</small></span>`;
const scale = (pts) => `<ol class="scale">${pts.map((v, i) => `<li class="${i < 3 ? 'm' : ''}" ${medal(i)}><span>${i + 1}º</span><b>${esc(v)}</b></li>`).join('')}</ol>`;
const tourInfo = (t) => `${esc(fmtDate(t.date))} · ${esc(FORMATS[t.format]?.name || '')} · ${setsName(t.bestOf)}`;
const importBtn = () => (canImport() ? '<button type="button" class="btn" data-act="import">Importar playoffs iniciais</button>' : '');
const pointsBtn = () => (isAdmin() ? '<button type="button" class="btn sm" data-act="points">Editar pontuação</button>' : '');

/* ---------- jogos ---------- */
const slot = (x) => (x.seed != null ? 'A definir' : `${x.w ? 'Vencedor' : 'Perdedor'} do jogo ${DE6.find((d) => d.k === (x.w || x.l)).n}`);
export const sideNames = (r) => [r.a != null ? nameOf(r.a) : slot(r.def.a), r.b != null ? nameOf(r.b) : slot(r.def.b)];
// Quando só se sabe quem venceu cada set (1 a 0), mostra o total de sets em vez de games falsos.
function scoreCells({ m, j }, side) {
  if (j.wo) return side === j.dec ? '<span class="sc"><i class="wo">W.O.</i></span>' : '';
  const sets = (m.sets || []).filter((s) => s?.a != null && s?.b != null).map((s) => (side ? [s.b, s.a] : [s.a, s.b]));
  if (sets.length && sets.every((s) => Math.max(...s) <= 1)) return `<span class="sc"><i class="${side === j.dec ? 'up' : ''}">${side ? j.sb : j.sa}</i></span>`;
  return `<span class="sc">${sets.map(([x, y]) => `<i class="${x > y ? 'up' : ''}">${esc(x)}</i>`).join('')}</span>`;
}
export function sides(r) {
  const names = sideNames(r);
  return [r.a, r.b].map((pid, i) => {
    const cls = pid == null ? 'tbd' : r.win == null ? '' : r.win === pid ? 'w' : 'l';
    return `<span class="pl ${cls}"><span class="nm">${dot(pid)}<span>${esc(names[i])}</span>${cls === 'w' ? '<span class="vh"> venceu</span>' : ''}</span>${r.j ? scoreCells(r, i) : ''}</span>`;
  }).join('');
}
function matchCard(t, r, next) {
  const by = r.m?.by?.name, time = fmtTime(r.m?.at);
  const foot = r.stale ? `<span class="ft warn">${icon('warning')}Os jogadores mudaram. Lance o placar de novo.</span>`
    : r.on && r.win == null && canEdit() ? '<span class="ft">Lançar resultado</span>'
      : by && by !== 'Importado' ? `<span class="ft">Por ${esc(by)}${time ? `, ${esc(time)}` : ''}</span>` : '';
  return `<li data-key="m-${esc(r.k)}"><button type="button" class="mc ${r === next ? 'next' : ''} ${r.stale ? 'stale' : ''}" data-act="match" data-t="${esc(t.id)}" data-k="${esc(r.k)}">
    <span class="mh"><span>Jogo ${r.def.n}</span>${r === next ? '<span class="tag live">Próximo</span>' : ''}</span>${sides(r)}${foot}</button></li>`;
}
function nextCard({ t, st: { next } }, home) {
  if (!next) return '';
  const acts = (home ? `<a class="btn" href="#t-${esc(t.id)}">Ver campeonato</a>` : '')
    + (canEdit() ? `<button type="button" class="btn pri" data-act="match" data-t="${esc(t.id)}" data-k="${esc(next.k)}">Lançar resultado</button>` : '');
  return `<div class="nextup">${ball()}<div><p>Próximo jogo${home ? ` · ${esc(t.name)}` : ''}</p><b>${esc(nameOf(next.a))} <span>contra</span> ${esc(nameOf(next.b))}</b></div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
}

/* ---------- ranking ---------- */
function leadLine([a, b], live) {
  if (!S.players.length) return 'Cadastre o grupo e crie o primeiro campeonato.';
  if (!(a?.pts > 0)) return live.length ? 'Os pontos entram quando o campeonato em andamento terminar.' : 'Ninguém pontuou ainda.';
  const first = esc(nameOf(a.p)), lead = `${first} lidera com ${many(a.pts, 'ponto', 'pontos')}`;
  if (!b) return `${lead}.`;
  const second = esc(nameOf(b.p));
  return a.pts > b.pts ? `${lead}, ${a.pts - b.pts} à frente de ${second}.` : `${first} e ${second} têm ${a.pts} pontos. ${first} leva no desempate.`;
}
function rankRow(r, max) {
  const id = esc(r.p), open = S.open.has(r.p);
  const per = D.tours.filter((x) => r.per[x.t.id]).map(({ t }) => `<li><a href="#t-${esc(t.id)}">${esc(t.name)}</a><span>${r.per[t.id].place}º lugar</span><b>+${esc(r.per[t.id].pts)}</b></li>`).join('');
  const facts = [['Campanha', rec(r.w, r.l)], ['Títulos', r.titles], ['Sets', `${r.sw} a ${r.sl}`], r.gw || r.gl ? ['Games', `${r.gw} a ${r.gl}`] : null, r.fw || r.fl ? ['Avulsos', rec(r.fw, r.fl)] : null];
  return `<li class="rk" style="${color(r.p)}" data-key="r-${id}" data-flip>
    <button type="button" class="rk-b" data-act="expand" data-p="${id}" aria-expanded="${open}" aria-controls="d-${id}">
      <span class="pos ${r.pos <= 3 && r.pts > 0 ? 'm' : ''}" ${medal(r.pos - 1)}>${r.pos}<span class="vh">º lugar</span></span><span class="who">${esc(nameOf(r.p))}</span>
      <span class="bar" aria-hidden="true"><i style="width:${((r.pts / max) * 100).toFixed(1)}%">${ball()}</i></span>
      ${formDots(r.p)}${points(r.pts)}${icon('caret-down', 'car')}
    </button>
    <div class="more" id="d-${id}" data-open="${open}" ${open ? '' : 'inert'}><div><div class="more-in">
      <dl class="facts">${facts.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${per ? `<ul class="per">${per}</ul>` : ''}<button type="button" class="btn sm" data-act="player" data-p="${id}">Ver jogador</button>
    </div></div></div></li>`;
}
export function vRanking() {
  const live = D.tours.filter((x) => !x.st.done), done = D.tours.length - live.length;
  const rows = D.rank.filter((r) => r.played || r.fw || r.fl || D.byId.get(r.p)?.active !== false);
  const meta = [done && many(done, 'campeonato encerrado', 'campeonatos encerrados'), live.length && `${live.length} em andamento`, D.friendlies.length && many(D.friendlies.length, 'jogo avulso', 'jogos avulsos')].filter(Boolean).join(' · ');
  const head = `<div class="hero"><div><h1 tabindex="-1">Temporada ${S.year}</h1><p class="lede">${leadLine(rows, live)}</p>${meta ? `<p class="meta">${meta}</p>` : ''}</div>
    <button type="button" class="court-b" data-act="rally" data-still="court" aria-label="Jogar um ponto na quadra">${courtSvg()}</button></div>`;
  if (!S.players.length) return screen(head, empty('Nenhum jogador ainda', isAdmin() ? 'Cadastre quem joga para começar.' : 'O administrador ainda não cadastrou o grupo.', isAdmin() ? `<a class="btn pri" href="#jogadores">Cadastrar jogadores</a>${importBtn()}` : ''), '');
  const up = live.find((x) => x.st.next), max = Math.max(1, ...rows.map((r) => r.pts)), pts = [...seasonPts()];
  while (pts.length && !Number(pts[pts.length - 1])) pts.pop();
  return screen(head, `${up ? nextCard(up, true) : ''}
    ${section('Classificação', `<ol class="rank">${rows.map((r) => rankRow(r, max)).join('')}</ol>`, S.year > FIRST_YEAR && !(rows[0]?.pts > 0) ? `<button type="button" class="btn sm" data-act="prevyear">Ver ${S.year - 1}</button>` : '')}
    ${section('Pontuação', `${scale(pts)}<p class="note">Os pontos entram quando o campeonato termina.${winBonus() ? ` Cada vitória vale mais ${esc(winBonus())}.` : ''} No empate, contam títulos, saldo de vitórias e saldo de games, nesta ordem.</p>`, pointsBtn())}`, '');
}

/* ---------- campeonatos ---------- */
function tourRow({ t, st }) {
  const info = st.done ? `<span class="podium">${st.order.slice(0, 3).map((p, i) => `<span ${medal(i)}><i>${i + 1}º</i>${esc(nameOf(p))}</span>`).join('')}</span>`
    : `<span class="prog" aria-hidden="true"><i style="width:${st.total ? (st.decided / st.total) * 100 : 0}%"></i></span>${st.next ? `<span class="muted">Próximo: ${esc(nameOf(st.next.a))} contra ${esc(nameOf(st.next.b))}</span>` : ''}`;
  return `<li data-key="t-${esc(t.id)}"><a class="tour" href="#t-${esc(t.id)}"><span class="tour-h"><b>${esc(t.name)}</b>${st.done ? '' : `<span class="tag live">${st.decided} de ${st.total} jogos</span>`}</span><span class="muted">${tourInfo(t)}</span>${info}${icon('caret-right', 'go')}</a></li>`;
}
export function vTours() {
  const add = canEdit() ? `<button type="button" class="btn pri" data-act="newtour">${icon('plus')}Novo campeonato</button>` : '';
  if (!D.tours.length) return titled({ title: 'Campeonatos' }, empty(`Nenhum campeonato em ${S.year}`, canEdit() ? 'Crie o primeiro e escolha quem vai jogar.' : 'Quando alguém criar um campeonato, ele aparece aqui.', add + importBtn()));
  const group = (title, list) => (list.length ? section(title, `<ul class="rows">${list.map(tourRow).join('')}</ul>`) : '');
  return titled({ title: 'Campeonatos', acts: add }, group('Em andamento', D.tours.filter((x) => !x.st.done)) + group('Encerrados', D.tours.filter((x) => x.st.done)));
}

// Larguras em que a chave cabe na tela e em que ela pode respirar.
export const treeFits = matchMedia('(min-width:900px)'), treeWide = matchMedia('(min-width:1040px)');
const PLACES = ['Campeão da superior', 'Vice da superior', 'Campeão da inferior', 'Vice da inferior', '', ''];
const RULES = {
  de6: 'Quem perde na superior cai para a inferior. A final da superior define 1º e 2º, a da inferior define 3º e 4º, e quem perde na primeira rodada da inferior disputa o 5º lugar.',
  rr: 'Ordem: vitórias, confronto direto entre dois empatados, saldo de sets e saldo de games.',
};
export function vTour() {
  const x = tourOf(S.route.tid), back = backTo('campeonatos', 'Campeonatos');
  if (!x) return titled({ title: 'Campeonato não encontrado', text: 'Ele pode ter sido apagado ou ser de outra temporada.', back });
  const { t, R, st } = x, de6 = t.format === 'de6', view = de6 ? S.tview || (treeFits.matches ? 'tree' : 'list') : 'list';
  const acts = `<button type="button" class="btn" data-act="share">${icon('share-network')}<span>Compartilhar</span></button>${canEdit() ? `<button type="button" class="btn" data-act="edittour">${icon('pencil-simple')}Editar</button>` : ''}`;
  // Na chave, as colocações só aparecem quando a primeira sai.
  const placed = st.order.some(Boolean), rules = `<p class="note">${RULES[t.format]}</p>`;
  const earned = (p) => D.rankOf.get(p)?.per[t.id]?.pts ?? 0;
  const top = st.done ? `<div class="nextup">${ball()}<div><b>${esc(nameOf(st.order[0]))} venceu</b><p>${many(earned(st.order[0]), 'ponto', 'pontos')} no ranking de ${S.year}</p></div></div>` : nextCard(x, false);
  const toggle = de6 ? `<div class="seg" role="group" aria-label="Ver jogos em" style="--i:${view === 'tree' ? 0 : 1}"><i aria-hidden="true"></i>${[['tree', 'Chave'], ['list', 'Lista']].map(([v, l]) => `<button type="button" data-act="tview" data-v="${v}" aria-pressed="${v === view}">${l}</button>`).join('')}</div>` : '';
  return titled({ title: esc(t.name), text: `${tourInfo(t)} · ${t.seeds.length} jogadores`, acts, back }, `${top}
    ${section('Jogos', (view === 'tree' ? tree(t, R, st.next) : matchList(t, R, st.next)) + (placed ? '' : rules), toggle)}
    ${placed ? section(st.done ? 'Classificação final' : 'Classificação', (de6 ? bracketTable(st, earned) : leagueTable(st, earned)) + rules) : ''}`);
}
function matchList(t, R, next) {
  const groups = new Map();
  for (const r of Object.values(R)) {
    const g = t.format !== 'de6' ? r.def.ph : r.k[0] === 'U' ? 'Chave superior' : r.k === 'P5' ? r.def.ph : 'Chave inferior';
    groups.set(g, (groups.get(g) || '') + matchCard(t, r, next));
  }
  return [...groups].map(([g, cards]) => `<h3>${esc(g)}</h3><ul class="mlist">${cards}</ul>`).join('');
}
function bracketTable(st, earned) {
  return `<table class="tb"><thead class="vh"><tr><th>Lugar</th><th>Jogador</th><th>Campanha</th>${st.done ? '<th>Pontos</th>' : ''}</tr></thead><tbody>${st.order.map((p, i) => `<tr><td class="pos">${i + 1}º</td><td class="n"><b class="${p ? '' : 'tbd'}">${esc(nameOf(p))}</b>${PLACES[i] ? `<small>${PLACES[i]}</small>` : ''}</td><td class="num muted">${p ? rec(st.stats[p].w, st.stats[p].l) : ''}</td>${st.done ? `<td class="num">+${esc(earned(p))}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function leagueTable(st, earned) {
  return `<div class="scrollx" tabindex="0" role="region" aria-label="Classificação do campeonato"><table class="tb"><thead><tr><th><span class="vh">Lugar</span></th><th class="n">Jogador</th><th class="num">V</th><th class="num">D</th><th class="num">Sets</th><th class="num">Games</th>${st.done ? '<th class="num">Pontos</th>' : ''}</tr></thead><tbody>${st.order.map((p, i) => { const s = st.stats[p]; return `<tr><td class="pos">${i + 1}º</td><td class="n"><b>${esc(nameOf(p))}</b></td><td class="num">${s.w}</td><td class="num">${s.l}</td><td class="num">${s.sw} a ${s.sl}</td><td class="num">${s.gw || s.gl ? `${s.gw} a ${s.gl}` : ''}</td>${st.done ? `<td class="num">+${esc(earned(p))}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
}

function tree(t, R, next) {
  const wide = treeWide.matches, W = wide ? 272 : 212, H = 84, G = wide ? 80 : 44, P = {};
  const X = (c) => c * (W + G);
  const put = (k, c, y) => { P[k] = { x: X(c), y, c: y + H / 2 }; };
  put('U1', 0, 40); put('U2', 0, 40 + H + 24); put('U4', 1, P.U1.y); put('U3', 1, P.U2.y); put('U5', 2, (P.U4.y + P.U3.y) / 2);
  const L = P.U2.y + H + 88;
  put('L1', 0, L); put('L2', 0, L + H + 24); put('L3', 1, (L + L + H + 24) / 2); put('P5', 2, P.L3.y);
  const w = X(3) - G, h = P.L2.y + H + 4;
  const bend = (x1, y1, x2, y2, xm) => { const dy = y2 - y1, r = Math.min(12, Math.abs(dy) / 2), s = Math.sign(dy); return r < 1 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${xm - r}q${r} 0 ${r} ${s * r}V${y2 - s * r}q0 ${s * r} ${r} ${s * r}H${x2}`; };
  // O caminho de quem venceu a final da superior fica na cor dessa pessoa, desenhado por cima dos outros.
  const champ = R.U5.win;
  const lines = [['U1', 'U4'], ['U2', 'U3'], ['U4', 'U5'], ['U3', 'U5'], ['L1', 'L3'], ['L2', 'L3']]
    .map(([a, b]) => { const x1 = P[a].x + W; return { on: champ != null && R[a].win === champ && b[0] === 'U', d: bend(x1, P[a].c, P[b].x, P[b].c, x1 + G / 2) }; })
    .sort((a, b) => Number(a.on) - Number(b.on)).map((l) => `<path class="${l.on ? 'on' : ''}" style="${l.on ? color(champ) : ''}" pathLength="1" d="${l.d}"/>`).join('');
  const labels = [['Chave superior', 0, 0], ['Semifinal', X(1), 0], ['Final', X(2), P.U5.y - 40], ['Chave inferior', 0, L - 40], ['Final', X(1), P.L3.y - 40], ['5º lugar', X(2), P.P5.y - 40]]
    .map(([s, x, y]) => `<span class="tl" style="left:${x}px;top:${y}px">${s}</span>`).join('');
  const nodes = Object.values(R).map((r) => `<button type="button" class="mc tn ${r === next ? 'next' : ''} ${r.stale ? 'stale' : ''}" style="left:${P[r.k].x}px;top:${P[r.k].y}px;width:${W}px" data-key="n-${r.k}" data-act="match" data-t="${esc(t.id)}" data-k="${r.k}"><span class="vh">Jogo ${r.def.n}, ${esc(r.def.ph)}${r.stale ? ', placar para revisar' : ''}. </span>${sides(r)}</button>`).join('');
  return `<div class="scrollx treew" tabindex="0" role="region" aria-label="Chave do campeonato"><div class="tree" style="width:${w}px;height:${h}px"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${lines}</svg>${labels}${nodes}</div></div>`;
}

/* ---------- jogos avulsos ---------- */
export function vGames() {
  const add = canEdit() ? `<button type="button" class="btn pri" data-act="friendly">${icon('plus')}Registrar jogo</button>` : '';
  const title = 'Jogos avulsos', text = 'Contam no retrospecto, mas não dão pontos.';
  if (!D.friendlies.length) return titled({ title, text }, empty(`Nenhum jogo avulso em ${S.year}`, canEdit() ? 'Jogou fora do campeonato? Registre o placar.' : 'Os jogos registrados pelo grupo aparecem aqui.', add));
  return titled({ title, text, acts: add }, `<ul class="mlist">${D.friendlies.map((f) => `<li data-key="f-${esc(f.m.id)}"><button type="button" class="mc" data-act="friendly" data-id="${esc(f.m.id)}"><span class="mh">${esc(fmtDate(f.m.date))}</span>${sides(f)}${f.m.by?.name ? `<span class="ft">Por ${esc(f.m.by.name)}</span>` : ''}</button></li>`).join('')}</ul>`);
}

/* ---------- jogadores ---------- */
function versus(ids) {
  const cell = (p, o) => {
    if (p === o) return '<td class="self"></td>';
    const x = D.records[p].vs[o];
    return x ? `<td class="${x.w > x.l ? 'up' : x.w < x.l ? 'down' : ''}">${x.w} a ${x.l}</td>` : '<td><span class="vh">Não jogaram</span></td>';
  };
  return `<div class="scrollx" tabindex="0" role="region" aria-label="Tabela de confrontos diretos"><table class="tb h2h"><thead><tr><th class="n">Vitórias de</th>${ids.map((p) => `<th scope="col">${esc(nameOf(p))}</th>`).join('')}</tr></thead><tbody>${ids.map((p) => `<tr><th scope="row" class="n">${dot(p)}${esc(nameOf(p))}</th>${ids.map((o) => cell(p, o)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export function vPlayers() {
  const acts = isAdmin() ? `<a class="btn" href="#admin">${icon('sliders-horizontal')}Administração</a><button type="button" class="btn pri" data-act="addplayer">${icon('plus')}Adicionar</button>` : '';
  if (!S.players.length) return titled({ title: 'Jogadores', acts }, empty('Nenhum jogador ainda', isAdmin() ? 'Adicione o pessoal do grupo.' : 'O administrador ainda não cadastrou o grupo.', importBtn()));
  const list = D.rank.filter((r) => D.byId.has(r.p));
  const cards = list.map((r) => `<li data-key="p-${esc(r.p)}"><button type="button" class="pc" data-act="player" data-p="${esc(r.p)}">${av(r.p)}<span class="pc-t"><b>${esc(nameOf(r.p))}</b><span class="muted">${D.byId.get(r.p).active === false ? 'Inativo · ' : ''}${rec(r.w, r.l)}${r.titles ? ` · ${many(r.titles, 'título', 'títulos')}` : ''}</span></span>${points(r.pts)}</button></li>`).join('');
  const played = list.map((r) => r.p).filter((p) => D.records[p]);
  return titled({ title: 'Jogadores', acts }, `<ul class="people">${cards}</ul>${played.length > 1 ? section('Confrontos diretos', versus(played)) : ''}`);
}

/* ---------- administração ---------- */
export function vAdmin() {
  const back = backTo('jogadores', 'Jogadores');
  if (!isAdmin()) return titled({ title: 'Só para administradores', text: 'Entre com a conta de quem administra o app.', back });
  const { admins = [], editors = [] } = S.session.access || {}, self = (S.session.user.email || '').toLowerCase();
  const person = (list, e) => `<li data-key="${list}-${esc(e)}"><span>${esc(e)}</span>${e === self ? '<span class="muted">Você</span>' : `<button type="button" class="btn sm danger" data-act="revoke" data-list="${list}" data-e="${esc(e)}" data-confirm="Confirmar: remover">Remover<span class="vh"> ${esc(e)}</span></button>`}</li>`;
  const people = (list, emails, label, button) => `${emails.length ? `<ul class="rows list2">${emails.map((e) => person(list, e)).join('')}</ul>` : ''}
    <form class="inline" data-grant="${list}"><label class="fld"><span>${label}</span><input class="in" type="email" placeholder="nome@gmail.com" autocomplete="off" required></label><button class="btn" type="submit">${button}</button></form>`;
  return titled({ title: 'Administração', back }, `
    ${section('Quem pode lançar placares', `<p class="note">Qualquer pessoa com o link vê o app. Para editar, ela entra com o Google usando um destes e-mails.</p>${people('editors', editors, 'E-mail de quem vai editar', 'Liberar e-mail')}`)}
    ${section('Administradores', people('admins', admins, 'E-mail do novo administrador', 'Tornar administrador'))}
    ${section(`Pontuação de ${S.year}`, scale(seasonPts()), pointsBtn())}
    ${canImport() ? section('Playoffs iniciais', importBtn()) : ''}`);
}

/* ---------- espera e falhas ---------- */
export const vLoading = () => `<div class="band"><div class="loading" role="status">${ball('bounce')}<i></i><span class="vh">Carregando a temporada</span></div></div><div class="netting"></div>`;
const TROUBLE = {
  broken: ['O app não abriu', 'A configuração do Firebase não carregou. Confira a conexão.'],
  failed: ['Os dados não carregaram', 'O servidor recusou ou não respondeu.'],
  offline: ['Sem internet', 'Este aparelho ainda não tem uma cópia dos dados. Conecte para ver o ranking.'],
};
export const vTrouble = (kind) => titled({ title: TROUBLE[kind][0], text: TROUBLE[kind][1], acts: '<button type="button" class="btn pri" data-act="retry">Tentar de novo</button>' });
