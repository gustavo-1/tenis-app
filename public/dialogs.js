// Janelas: ver e lançar placar, criar e editar campeonato, jogadores, pontuação e conta.
import * as fb from './fb.js';
import { FORMATS, matchId, judge, hasResult, validateResult, dependents, sameResult } from './logic.js';
import { S, D, author, canEdit, isAdmin, nameOf, tourOf, activePlayers, seasonPts, winBonus, setYear, save, login, logout } from './store.js';
import { esc, icon, ball, fmtDate, today, yearOf, many, update, toast, openSheet, closeSheet } from './ui.js';
import { av, rec, formDots, setsName, sides, sideNames } from './views.js';

/* ---------- peças ---------- */
const head = (title, sub = '') => `<header><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</header>`;
const foot = (html) => `<footer class="acts">${html}</footer>`;
const field = (label, control) => `<label class="fld"><span>${label}</span>${control}</label>`;
const select = (attrs, opts) => `<span class="sel"><select class="in" ${attrs}>${opts}</select>${icon('caret-down')}</span>`;
const opt = (v, label, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(label)}</option>`;
const ERROR = '<p class="err" role="status" data-error></p>';
const CLOSE = '<button type="button" class="btn" data-x>Fechar</button>', CANCEL = '<button type="button" class="btn" data-x>Cancelar</button>';
const submitBtn = (label) => `<button type="submit" class="btn pri">${label}</button>`;
const removeBtn = (confirm) => `<button type="button" class="btn danger" data-remove data-confirm="${confirm}">Apagar</button><span class="grow"></span>`;
// Devolver false mantém a janela aberta.
const onRemove = (box, run) => box.querySelector('[data-remove]')?.addEventListener('click', () => { if (run() !== false) closeSheet(); });
const setsSelect = (id, bestOf) => field('Sets por jogo', select(`id="${id}"`, opt(1, '1 set', bestOf !== 3) + opt(3, 'Melhor de 3 sets', bestOf === 3)));
const bestOfIn = (box, id) => (box.querySelector(id).value === '3' ? 3 : 1);

/* ---------- edição ao mesmo tempo ---------- */
const NOTICE = '<p class="ft warn" role="alert" data-notice></p>';
function notice(box, text) {
  update(box.querySelector('[data-notice]'), text ? `${icon('warning')}<span>${esc(text)}</span>` : '');
}
function resultText(m) {
  const { dec } = judge(m.sets, m.bestOf, m.wo), won = dec == null ? '' : `${nameOf(dec ? m.b : m.a)} venceu `;
  return m.wo ? `${won}por W.O.` : `${won}${won ? 'por ' : ''}${m.sets.map((s) => (dec ? `${s.b} a ${s.a}` : `${s.a} a ${s.b}`)).join(', ')}.`;
}
/**
 * Impede que uma janela aberta apague, sem aviso, o que outra pessoa salvou no mesmo jogo.
 * Se o jogo mudou, o primeiro toque em salvar ou apagar só avisa. O segundo vale.
 * @param {() => any} read o jogo como está agora
 */
function guard(box, read) {
  const opened = read(); let seen = opened;
  const show = () => {
    const m = read(), who = m?.by?.uid === author().uid ? 'Você' : m?.by?.name || 'Outra pessoa';
    notice(box, sameResult(m, opened) ? '' : m ? `${who} lançou este jogo: ${resultText(m)}` : 'Este resultado foi apagado enquanto a janela estava aberta.');
  };
  return {
    show,
    pass() {
      const m = read(); if (sameResult(m, seen)) return true;
      seen = m; show();
      box.querySelector('[type=submit]').textContent = m ? 'Substituir resultado' : 'Salvar de novo';
      return false;
    },
  };
}
// Grava só os campos mexidos nesta janela: outra pessoa pode ter mudado o resto.
function changes(next, was) {
  const diff = Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k]));
  return diff.length ? Object.fromEntries(diff) : null;
}
const GONE = 'Este campeonato foi apagado ou mudou de temporada.';
// Sem o campeonato, o que for salvo ficaria solto no banco.
function lock(box) {
  notice(box, GONE);
  for (const b of box.querySelectorAll('[type=submit], [data-remove]')) b.disabled = true;
}

/* ---------- placar ---------- */
/**
 * Campos de set, W.O. e a prévia de quem vence. Serve ao jogo de campeonato e ao avulso.
 * setup() diz o formato e os nomes no momento, e o erro de fora do placar, se houver.
 * @param {() => {bestOf: number, names: string[], error?: string}} setup
 */
function scoreForm(box, setup, start) {
  const root = box.querySelector('[data-score]');
  const inputs = () => [...root.querySelectorAll('[data-s]')];
  const read = () => {
    const sets = [], wo = root.querySelector('[data-wo]').value || null;
    for (const i of inputs()) (sets[i.dataset.s] || (sets[i.dataset.s] = { a: null, b: null }))[i.dataset.side] = i.value === '' ? null : Number(i.value);
    while (sets.length && sets.at(-1).a == null && sets.at(-1).b == null) sets.pop();
    return { sets, wo };
  };
  const draw = ({ sets, wo } = read()) => {
    const { bestOf, names } = setup(), cols = Array.from({ length: bestOf }, (_, i) => i);
    const line = (side, name) => `<div class="sets-r" data-row="${side}"><span class="nm">${esc(name)}</span>${cols.map((i) => `<input inputmode="numeric" maxlength="2" autocomplete="off" ${side === 'a' && !i ? 'data-focus' : ''} data-s="${i}" data-side="${side}" aria-label="Set ${i + 1}, games de ${esc(name)}" value="${esc(sets?.[i]?.[side] ?? '')}">`).join('')}</div>`;
    root.innerHTML = `<div class="sets" style="--sets:${bestOf}"><div class="sets-r sets-h" aria-hidden="true"><span></span>${cols.map((i) => `<span>${bestOf === 1 ? 'Set' : `Set ${i + 1}`}</span>`).join('')}</div>${line('a', names[0])}${line('b', names[1])}</div>
      <p class="preview" role="status"></p>
      ${field('Teve W.O.?', select('data-wo', opt('', 'Não', !wo) + opt('a', `${names[0]} venceu por W.O.`, wo === 'a') + opt('b', `${names[1]} venceu por W.O.`, wo === 'b')))}`;
    check();
  };
  // Devolve o placar quando ele vale. Com insist, mostra o erro mesmo sem nada digitado.
  const check = (insist = false) => {
    const { bestOf, names, error } = setup(), { sets, wo } = read(), pv = root.querySelector('.preview');
    const err = error || validateResult(sets, bestOf, wo), won = err ? null : judge(sets, bestOf, wo).dec;
    for (const i of inputs()) i.disabled = wo != null;
    for (const r of root.querySelectorAll('[data-row]')) r.classList.toggle('w', won != null && (r.dataset.row === 'b') === (won === 1));
    pv.className = `preview ${err ? '' : 'ok'}`;
    if (err) pv.textContent = insist || error || sets.length ? err : 'Digite os games de cada set.';
    else pv.innerHTML = `${ball()}<span>${esc(names[won])} vence${wo ? ' por W.O.' : ''}</span>`;
    return err ? null : { wo, sets: wo ? [] : sets, bestOf };
  };
  // Digitou um número fechado, pula para o próximo campo: jogador A, jogador B, próximo set.
  const type = (el) => {
    el.value = el.value.replace(/\D/g, '');
    if (!/^([02-9]|\d\d)$/.test(el.value) || judge(read().sets, setup().bestOf).dec != null) return;
    const { s, side } = el.dataset, next = root.querySelector(side === 'a' ? `[data-s="${s}"][data-side=b]` : `[data-s="${Number(s) + 1}"][data-side=a]`);
    if (next && !next.value) next.focus();
  };
  root.addEventListener('input', (e) => { if (e.target.dataset.s) type(e.target); check(); });
  draw(start || { sets: [], wo: null });
  return { draw, check };
}

export function openMatch(tid, k) {
  const x = tourOf(tid), r = x?.R[k]; if (!r) return;
  const { t, R } = x, title = `Jogo ${r.def.n}`, sub = `${esc(r.def.ph)} · ${setsName(t.bestOf)}`;
  const go = r.def.go ? `<p class="note">${esc(r.def.go)}</p>` : '';
  if (!r.on || !canEdit()) {
    const why = !r.on ? 'Este jogo depende de resultados anteriores.' : r.win != null ? '' : S.session.user ? 'Sua conta ainda não pode lançar placares.' : 'Entre com o Google para lançar placares.';
    const enter = r.on && !S.session.user ? '<button type="button" class="btn pri" data-act="login">Entrar com o Google</button>' : '';
    openSheet(`${head(title, sub)}<div class="mc still">${sides(r)}</div>${why ? `<p>${why}</p>` : ''}${go}${foot(CLOSE + enter)}`);
    return;
  }
  const path = `matches/${matchId(t.id, k)}`, names = sideNames(r), now = () => tourOf(tid)?.R[k]?.m;
  const deps = dependents(t, k).filter((q) => hasResult(R[q].m)).map((q) => R[q].def.n);
  let form, others;
  openSheet(`${head(title, sub)}<div data-score></div>
    ${deps.length ? `<p class="note">Trocar o vencedor muda quem joga ${deps.length === 1 ? `o jogo ${deps[0]}` : `os jogos ${deps.join(', ')}`}. Esses placares ficam marcados para revisar.</p>` : ''}${go}${NOTICE}
    ${foot(`${r.m ? removeBtn('Confirmar: apagar resultado') : ''}${CANCEL}${submitBtn('Salvar resultado')}`)}`, {
    mount(box) {
      form = scoreForm(box, () => ({ bestOf: t.bestOf === 3 ? 3 : 1, names }), r.stale ? null : r.m);
      others = guard(box, now);
      onRemove(box, () => others.pass() && save(fb.del(path), 'Resultado apagado.'));
    },
    live(box) { if (tourOf(tid)) others.show(); else lock(box); },
    submit() {
      const v = form.check(true); if (!v || !tourOf(tid)) return false;
      const m = { kind: 't', tid: t.id, year: t.year, key: k, a: r.a, b: r.b, ...v };
      if (now() && sameResult(m, now())) { toast('Esse resultado já está salvo.'); return; }
      if (!others.pass()) return false;
      save(fb.put(path, { ...m, by: author(), at: fb.now() }), 'Resultado salvo.');
    },
  });
}

export function openFriendly(id) {
  const f = id ? D.friendlies.find((q) => q.m.id === id) : null, m = f?.m;
  if (!canEdit()) {
    if (f) openSheet(`${head('Jogo avulso', esc(fmtDate(m.date)))}<div class="mc still">${sides(f)}</div>${foot(CLOSE)}`);
    return;
  }
  // Mantém na lista quem já está no jogo, mesmo que tenha ficado inativo.
  const act = activePlayers(), pool = [...act, ...S.players.filter((p) => p.active === false && (p.id === m?.a || p.id === m?.b))];
  if (pool.length < 2) { openSheet(`${head('Jogo avulso')}<p>Cadastre pelo menos 2 jogadores.</p>${foot(CLOSE)}`); return; }
  const people = (sel) => pool.map((p) => opt(p.id, p.name, p.id === sel)).join('');
  const now = () => S.matches.find((q) => q.id === id);
  let form, pair, others, repeated = false;
  openSheet(`${head(m ? 'Editar jogo avulso' : 'Registrar jogo avulso')}
    <div class="two">${field('Jogador 1', select('id="fa"', people(m?.a || pool[0].id)))}${field('Jogador 2', select('id="fb"', people(m?.b || pool[1].id)))}</div>
    <div class="two">${field('Data', `<input class="in" type="date" id="fdate" value="${esc(m?.date || today())}">`)}${setsSelect('fbo', m?.bestOf || 3)}</div>
    <div data-score></div>${NOTICE}
    ${foot(`${m ? removeBtn('Confirmar: apagar jogo') : ''}${CANCEL}${submitBtn('Salvar jogo')}`)}`, {
    mount(box) {
      pair = () => [box.querySelector('#fa').value, box.querySelector('#fb').value];
      form = scoreForm(box, () => { const [a, b] = pair(); return { bestOf: bestOfIn(box, '#fbo'), names: [nameOf(a), nameOf(b)], error: a === b ? 'Escolha dois jogadores diferentes.' : '' }; }, m);
      box.addEventListener('change', (e) => { if (e.target.matches('#fa, #fb, #fbo')) form.draw(); });
      others = guard(box, now);
      onRemove(box, () => others.pass() && save(fb.del(`matches/${m.id}`), 'Jogo apagado.'));
    },
    live() { if (m) others.show(); },
    submit(box) {
      const v = form.check(true); if (!v) return false;
      const [a, b] = pair(), date = box.querySelector('#fdate').value || today();
      if (!others.pass()) return false;
      // Os dois jogadores podem lançar o mesmo jogo, cada um no seu celular.
      const twin = !m && !repeated && D.friendlies.find((q) => q.m.date === date && [a, b].every((p) => p === q.a || p === q.b));
      if (twin) {
        repeated = true;
        notice(box, `Já existe um jogo entre os dois nesta data: ${resultText(twin.m)}`);
        box.querySelector('[type=submit]').textContent = 'Salvar outro jogo';
        return false;
      }
      save(fb.put(`matches/${m?.id || fb.newId('matches')}`, { kind: 'f', tid: null, key: null, year: yearOf(date), date, a, b, ...v, by: author(), at: fb.now() }), 'Jogo salvo.');
      setYear(yearOf(date));
    },
  });
}

/* ---------- campeonatos ---------- */
const orderField = (label) => `<div class="fld"><div class="fld-h"><span data-order-label>${label}</span><button type="button" class="btn sm" data-shuffle>${icon('shuffle')}Sortear</button></div><ol class="order" data-order></ol></div>`;
const orderRows = (seeds) => seeds.map((p, i) => {
  const move = (to, label, name, off) => `<button type="button" class="ib" data-from="${i}" data-to="${to}" aria-label="${label} ${esc(nameOf(p))}" ${off ? 'disabled' : ''}>${icon(name)}</button>`;
  return `<li data-key="s-${esc(p)}" data-flip><b>${i + 1}</b><span>${esc(nameOf(p))}</span>${move(i - 1, 'Subir', 'arrow-up', i === 0)}${move(i + 1, 'Descer', 'arrow-down', i === seeds.length - 1)}</li>`;
}).join('');
// Muda a própria lista e avisa para redesenhar.
const onReorder = (box, seeds, draw) => box.addEventListener('click', (e) => {
  const b = e.target.closest('[data-from], [data-shuffle]'); if (!b) return;
  if (b.dataset.from) seeds.splice(Number(b.dataset.to), 0, ...seeds.splice(Number(b.dataset.from), 1));
  else for (let i = seeds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [seeds[i], seeds[j]] = [seeds[j], seeds[i]]; }
  draw();
});

export function openNewTour() {
  if (!canEdit()) return;
  const act = activePlayers();
  if (act.length < 3) { openSheet(`${head('Novo campeonato')}<p>É preciso ter pelo menos 3 jogadores cadastrados.</p>${foot(`${CLOSE}${isAdmin() ? '<a class="btn pri" href="#jogadores" data-x>Cadastrar jogadores</a>' : ''}`)}`); return; }
  // Quem está em seeds joga, na ordem da lista. choice é o formato escolhido à mão, que só vale se couber.
  const seeds = act.slice(0, 8).map((p) => p.id), name = `${S.tours.length + 1}ª etapa`;
  let choice = null;
  const fits = (k) => seeds.length >= FORMATS[k].min && seeds.length <= FORMATS[k].max;
  const format = () => (choice && fits(choice) ? choice : fits('de6') ? 'de6' : 'rr');
  const problem = () => (seeds.length < FORMATS.rr.min ? 'Escolha pelo menos 3 jogadores.' : seeds.length > FORMATS.rr.max ? 'Escolha no máximo 8 jogadores.' : '');
  const about = { de6: 'Duas chaves, com disputa de 5º lugar. Exatamente 6 jogadores.', rr: 'Cada um enfrenta todos os outros. De 3 a 8 jogadores.' };
  openSheet(`${head('Novo campeonato')}
    <div class="two">${field('Nome', `<input class="in" id="tname" data-focus maxlength="40" value="${name}">`)}${field('Data', `<input class="in" type="date" id="tdate" value="${today()}">`)}</div>
    <fieldset class="fld"><legend>Quem joga</legend><div class="pick" id="tpick"></div></fieldset>
    <fieldset class="fld"><legend>Formato</legend><div class="radio" id="tfmt"></div></fieldset>
    ${setsSelect('tbo', D.tours[0]?.t.bestOf)}${orderField('')}${ERROR}${foot(CANCEL + submitBtn('Criar campeonato'))}`, {
    mount(box) {
      const q = (s) => box.querySelector(s);
      const draw = () => {
        update(q('#tpick'), act.map((p) => `<button type="button" data-key="k-${esc(p.id)}" data-pick="${esc(p.id)}" aria-pressed="${seeds.includes(p.id)}">${esc(p.name)}</button>`).join(''));
        update(q('#tfmt'), Object.entries(FORMATS).map(([k, f]) => `<label data-key="fm-${k}"><input type="radio" name="fmt" value="${k}" ${fits(k) ? '' : 'disabled'}><span><b>${f.name}</b><small>${about[k]}</small></span></label>`).join(''));
        for (const r of box.querySelectorAll('[name=fmt]')) r.checked = r.value === format();
        q('[data-order-label]').textContent = format() === 'de6' ? 'Ordem (1 e 2 folgam na primeira rodada)' : 'Ordem dos jogadores';
        update(q('[data-order]'), orderRows(seeds));
        q('[data-error]').textContent = problem();
      };
      box.addEventListener('click', (e) => {
        const id = e.target.closest('[data-pick]')?.dataset.pick; if (!id) return;
        if (seeds.includes(id)) seeds.splice(seeds.indexOf(id), 1); else seeds.push(id);
        draw();
      });
      box.addEventListener('change', (e) => { if (e.target.name === 'fmt') { choice = e.target.value; draw(); } });
      onReorder(box, seeds, draw);
      draw();
    },
    submit(box) {
      if (problem()) return false;
      const date = box.querySelector('#tdate').value || today(), id = fb.newId('tournaments'), year = yearOf(date);
      save(fb.put(`tournaments/${id}`, { name: box.querySelector('#tname').value.trim() || name, date, year, format: format(), seeds, bestOf: bestOfIn(box, '#tbo'), createdBy: author(), createdAt: fb.now() }), 'Campeonato criado.');
      setYear(year);
      location.hash = `#t-${id}`;
    },
  });
}

export function openEditTour() {
  const x = tourOf(S.route.tid); if (!x || !canEdit()) return;
  // Lê os jogos na hora de salvar: pode entrar um resultado com a janela aberta.
  const { t } = x, matches = () => Object.values(D.byT[t.id] || {}), seeds = [...t.seeds];
  const LOCKED = '<p class="note">A ordem dos jogadores trava depois do primeiro resultado. Mudar os sets por jogo recalcula quem venceu cada partida.</p>';
  let locked = matches().length > 0;
  openSheet(`${head('Editar campeonato')}
    <div class="two">${field('Nome', `<input class="in" id="ename" data-focus maxlength="40" value="${esc(t.name)}">`)}${field('Data', `<input class="in" type="date" id="edate" value="${esc(t.date)}">`)}</div>
    ${setsSelect('ebo', t.bestOf)}
    <div data-seeds>${locked ? LOCKED : orderField('Ordem')}</div>${NOTICE}
    ${foot(`${isAdmin() ? removeBtn('Confirmar: apagar tudo') : ''}${CANCEL}${submitBtn('Salvar')}`)}`, {
    mount(box) {
      if (!locked) { const draw = () => update(box.querySelector('[data-order]'), orderRows(seeds)); onReorder(box, seeds, draw); draw(); }
      onRemove(box, () => {
        save(fb.batch([...matches().map((m) => `matches/${m.id}`), `tournaments/${t.id}`].map((path) => ({ op: 'delete', path }))), 'Campeonato apagado.');
        location.hash = '#campeonatos';
      });
    },
    live(box) {
      if (!tourOf(t.id)) { lock(box); return; }
      if (!locked && matches().length) { locked = true; box.querySelector('[data-seeds]').innerHTML = LOCKED; }
    },
    submit(box) {
      if (!tourOf(t.id)) return false;
      const date = box.querySelector('#edate').value || t.date, year = yearOf(date);
      const next = { name: box.querySelector('#ename').value.trim() || t.name, date, year, bestOf: bestOfIn(box, '#ebo'), ...(locked ? {} : { seeds }) };
      const data = changes(next, t); if (!data) return;
      const moved = year === t.year ? [] : matches().map((m) => ({ op: 'update', path: `matches/${m.id}`, data: { year } }));
      save(fb.batch([{ op: 'update', path: `tournaments/${t.id}`, data }, ...moved]), 'Campeonato atualizado.');
      setYear(year);
    },
  });
}

/* ---------- jogadores, pontuação e conta ---------- */
export function openPlayer(pid) {
  const p = D.byId.get(pid), r = D.rankOf.get(pid); if (!p) return;
  const vs = D.records[pid]?.vs || {};
  const opp = Object.keys(vs).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'pt-BR')).map((o) => { const { w, l } = vs[o]; return `<li><span>${esc(nameOf(o))}</span><span class="vs" aria-hidden="true"><i style="flex:${w}"></i><i style="flex:${l}"></i></span>${rec(w, l)}</li>`; }).join('');
  const hist = D.tours.filter((x) => x.t.seeds.includes(pid)).map(({ t }) => { const got = r.per[t.id]; return `<li><a href="#t-${esc(t.id)}">${esc(t.name)}</a><span>${got ? `${got.place}º lugar` : 'Em andamento'}</span><b>${got ? `+${got.pts}` : ''}</b></li>`; }).join('');
  const facts = [['Pontos', r.pts], ['Títulos', r.titles], ['Campeonatos', rec(r.w, r.l)], r.fw || r.fl ? ['Avulsos', rec(r.fw, r.fl)] : null, r.gw || r.gl ? ['Games', `${r.gw} a ${r.gl}`] : null];
  const edit = isAdmin() ? `<h3>Cadastro</h3>${field('Nome', `<input class="in" id="pname" maxlength="24" value="${esc(p.name)}">`)}<label class="check"><input type="checkbox" id="pact" ${p.active === false ? '' : 'checked'}><span>Ativo<small>Aparece ao criar campeonatos</small></span></label>${ERROR}` : '';
  openSheet(`<header class="ph">${av(pid)}<div><h2>${esc(p.name)}</h2><p>${r.pos}º lugar${p.active === false ? ' · inativo' : ''}</p></div>${formDots(pid)}</header>
    <dl class="facts big">${facts.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${opp ? `<h3>Contra cada um</h3><ul class="opp">${opp}</ul>` : ''}${hist ? `<h3>Campeonatos</h3><ul class="per">${hist}</ul>` : ''}${edit}
    ${foot(isAdmin() ? CANCEL + submitBtn('Salvar') : CLOSE)}`, {
    submit(box) {
      if (!isAdmin()) return;
      const name = box.querySelector('#pname').value.trim();
      if (!name) { box.querySelector('[data-error]').textContent = 'Digite um nome.'; return false; }
      const data = changes({ name, active: box.querySelector('#pact').checked }, { active: true, ...p });
      if (data) save(fb.patch(`players/${pid}`, data), 'Jogador atualizado.');
    },
  });
}

export function openAddPlayers() {
  openSheet(`${head('Adicionar jogadores')}${field('Nomes, um por linha', '<textarea class="in" id="pnames" data-focus rows="5"></textarea>')}${ERROR}${foot(CANCEL + submitBtn('Adicionar'))}`, {
    submit(box) {
      const have = new Set(S.players.map((p) => p.name.toLowerCase())), fresh = [];
      const typed = box.querySelector('#pnames').value.split('\n').map((s) => s.trim().slice(0, 24)).filter(Boolean);
      for (const n of typed) if (!have.has(n.toLowerCase())) { have.add(n.toLowerCase()); fresh.push(n); }
      if (!fresh.length) { box.querySelector('[data-error]').textContent = typed.length ? 'Esses nomes já estão cadastrados.' : 'Digite pelo menos um nome.'; return false; }
      save(fb.batch(fresh.map((name) => ({ op: 'set', path: `players/${fb.newId('players')}`, data: { name, active: true, createdAt: fb.now() } }))), many(fresh.length, 'jogador adicionado.', 'jogadores adicionados.'));
    },
  });
}

export function openPoints() {
  const pts = Array.from({ length: 8 }, (_, i) => Number(seasonPts()[i]) || 0);
  const number = (attrs, v) => `<input class="in" type="number" inputmode="decimal" min="0" step="any" ${attrs} value="${v}">`;
  openSheet(`${head(`Pontuação de ${S.year}`, 'Vale para todos os campeonatos da temporada.')}
    <div class="ptsgrid">${pts.map((v, i) => field(`${i + 1}º lugar`, number(i ? 'data-place' : 'data-place data-focus', v))).join('')}</div>
    ${field('Pontos extras por vitória', number('id="pwin"', winBonus()))}${foot(CANCEL + submitBtn('Salvar pontuação'))}`, {
    submit(box) {
      const read = (i) => Math.max(0, Number(i.value) || 0);
      save(fb.put(`seasons/${S.year}`, { pts: [...box.querySelectorAll('[data-place]')].map(read), win: read(box.querySelector('#pwin')) }), 'Pontuação salva.');
    },
  });
}

const ROLES = {
  checking: 'Conferindo a permissão desta conta.', viewer: 'Para lançar placares, peça ao administrador para liberar este e-mail.',
  editor: 'Você pode lançar placares e criar campeonatos.', admin: 'Você administra o app e lança placares.',
};
export function openAccount() {
  const { user, role } = S.session;
  if (!user) { login(); return; }
  openSheet(`${head(esc(user.displayName || 'Sua conta'), esc(user.email || ''))}<p>${ROLES[role]}</p>${foot(`<button type="button" class="btn" id="logout">${icon('sign-out')}Sair</button>${isAdmin() ? '<a class="btn pri" href="#admin" data-x>Administração</a>' : ''}`)}`, {
    mount(box, close) { box.querySelector('#logout').addEventListener('click', () => { logout(); close(); }); },
  });
}
