// Dados do app: o que vem do Firestore, quem está logado e o que se calcula a partir disso.
import * as fb from './fb.js';
import { DEFAULT_POINTS, resolve, resolveFriendly, standings, seasonRanking, records } from './logic.js';
import { toast } from './ui.js';

export const FIRST_YEAR = 2026;

/**
 * boot: a configuração do Firebase carregou?
 * feeds: situação de cada consulta. "offline" é não ter internet nem cópia guardada.
 * session: quem está usando. "unknown" até o Firebase responder, "checking" enquanto a permissão não chega.
 * tview: null deixa a largura da tela escolher entre chave e lista.
 * @typedef {'wait'|'ok'|'fail'|'offline'} Feed
 * @typedef {{role: 'unknown'|'out'|'checking'|'viewer'|'editor'|'admin', user: any, access: {admins?: string[], editors?: string[]}|null}} Session
 * @type {{boot: 'starting'|'ready'|'failed', feeds: Record<string, Feed>, session: Session, unclaimed: boolean,
 *   players: any[], tours: any[], matches: any[], season: any, year: number,
 *   route: {page: string, tid: string|null}, open: Set<string>, tview: 'tree'|'list'|null}}
 */
export const S = {
  boot: 'starting', feeds: { players: 'wait', tours: 'wait', matches: 'wait', season: 'wait' },
  session: { role: 'unknown', user: null, access: null }, unclaimed: false,
  players: [], tours: [], matches: [], season: null, year: savedYear() || new Date().getFullYear(),
  route: { page: 'ranking', tid: null }, open: new Set(), tview: null,
};

/** @returns {'loading'|'broken'|'failed'|'offline'|'ready'} */
export function phase() {
  const feeds = Object.values(S.feeds);
  if (S.boot === 'failed') return 'broken';
  if (feeds.includes('fail')) return 'failed';
  if (feeds.includes('offline')) return 'offline';
  return S.boot === 'starting' || feeds.includes('wait') ? 'loading' : 'ready';
}

let emit = () => {};
export const onChange = (fn) => { emit = fn; };

export const isAdmin = () => S.session.role === 'admin';
export const canEdit = () => isAdmin() || S.session.role === 'editor';
export const author = () => { const u = S.session.user; return { uid: u?.uid || '', name: u?.displayName || u?.email || '' }; };

/* ---------- dados derivados ---------- */
function byName(a, b) { return a.name.localeCompare(b.name, 'pt-BR'); }
/** @type {{byId: Map<string, any>, colors: Map<string, number>, tours: any[], friendlies: any[], byT: Record<string, any>, rank: any[], rankOf: Map<string, any>, records: Record<string, any>}} */
export let D = derive();
function derive() {
  const byT = {}, friendlies = [];
  for (const m of S.matches) {
    if (m.kind === 'f') friendlies.push(resolveFriendly(m));
    else if (m.tid) (byT[m.tid] || (byT[m.tid] = {}))[m.key] = m;
  }
  const newest = (date, at) => (x, y) => date(y).localeCompare(date(x)) || (at(y)?.seconds || 0) - (at(x)?.seconds || 0);
  const tours = S.tours.map((t) => { const R = resolve(t, byT[t.id] || {}); return { t, R, st: standings(t, R) }; })
    .sort(newest((x) => x.t.date || '', (x) => x.t.createdAt));
  friendlies.sort(newest((f) => f.m.date || '', (f) => f.m.at));
  const rank = seasonRanking([...S.players].sort(byName), tours, friendlies, S.season);
  // A cor de cada jogador segue a ordem de cadastro, então não muda quando entra alguém novo.
  const since = (p) => p.createdAt?.seconds || 9e12;
  const colors = new Map([...S.players].sort((a, b) => since(a) - since(b) || a.id.localeCompare(b.id)).map((p, i) => [p.id, (i % 8) + 1]));
  return {
    byId: new Map(S.players.map((p) => [p.id, p])), colors, tours, friendlies, byT,
    rank, rankOf: new Map(rank.map((r) => [r.p, r])), records: records(tours, friendlies),
  };
}

export const nameOf = (pid) => (pid ? D.byId.get(pid)?.name || 'Jogador removido' : 'A definir');
export const tourOf = (tid) => D.tours.find((x) => x.t.id === tid);
export const activePlayers = () => S.players.filter((p) => p.active !== false).sort(byName);
export const seasonPts = () => (S.season?.pts?.length ? S.season.pts : DEFAULT_POINTS);
export const winBonus = () => Number(S.season?.win) || 0;

/* ---------- consultas ---------- */
let stopSeason = [], stopPlayers = () => {};
function feed(name, ref, take) {
  S.feeds[name] = 'wait';
  return fb.sub(ref, (data, meta) => {
    take(data);
    S.feeds[name] = name === 'players' && !data.length && meta?.fromCache ? 'offline' : 'ok';
    if (phase() === 'ready') D = derive();
    emit();
  }, (e) => { console.error(name, e); S.feeds[name] = 'fail'; emit(); });
}
function watchPlayers() {
  stopPlayers();
  stopPlayers = feed('players', 'players', (l) => { S.players = l; });
}
function watchSeason() {
  for (const stop of stopSeason) stop();
  const ofYear = (col) => ({ col, where: [['year', '==', S.year]] });
  stopSeason = [
    feed('tours', ofYear('tournaments'), (l) => { S.tours = l.map((t) => ({ ...t, seeds: t.seeds || [] })); }),
    feed('matches', ofYear('matches'), (l) => { S.matches = l; }),
    feed('season', `seasons/${S.year}`, (d) => { S.season = d; }),
  ];
}
export function retry() {
  if (S.boot === 'failed') { location.reload(); return; }
  watchPlayers(); watchSeason(); emit();
}

// Vale só para a visita atual: assim o app abre sempre na temporada corrente.
function savedYear() { try { return Number(sessionStorage.getItem('tenis-year')); } catch (e) { return 0; } }
export function setYear(y) {
  if (!y || y === S.year) return;
  S.year = y; try { sessionStorage.setItem('tenis-year', String(y)); } catch (e) { /* sem armazenamento */ }
  if (S.boot === 'ready') { watchSeason(); emit(); }
}

/* ---------- acesso ---------- */
let stopAccess = () => {}, again = 0;
function setUser(user) {
  clearTimeout(again); stopAccess(); stopAccess = () => {};
  S.session = { role: user ? 'checking' : 'out', user, access: null };
  if (user) watchAccess(user);
  emit();
}
function watchAccess(user) {
  const email = (user.email || '').toLowerCase();
  const enter = (role, access) => { S.session = { role, user, access }; emit(); };
  stopAccess(); clearTimeout(again);
  stopAccess = fb.sub('config/access', (d) => enter(d?.admins?.includes(email) ? 'admin' : d?.editors?.includes(email) ? 'editor' : 'viewer', d), () => {
    enter('viewer', null);
    // Se o administrador liberar este e-mail depois, a permissão aparece sem recarregar.
    again = setTimeout(() => watchAccess(user), 30000);
  });
}
export async function login() {
  try { await fb.signIn(); }
  catch (e) { console.error(e); toast(`Não foi possível entrar. ${e?.code === 'auth/unauthorized-domain' ? 'Este endereço não está autorizado no Firebase.' : 'Tente de novo.'}`); }
}
export const logout = () => fb.signOutUser();
export function claimAdmin() {
  const { user } = S.session, em = user?.email?.toLowerCase(); if (!em) return;
  const done = fb.batch([
    { op: 'set', path: 'config/access', data: { admins: [em], editors: [] } },
    { op: 'set', path: 'config/meta', data: { setup: true, at: fb.now() } },
  ]);
  save(done, 'Pronto: você administra o app.');
  done.then(() => watchAccess(user), () => {});
}

/* ---------- gravação ---------- */
// O aviso espera a resposta do servidor. Sem ela, a gravação fica na fila do Firestore e o aviso diz isso.
export function save(done, msg) {
  const queued = setTimeout(() => toast(`${msg} Vai sincronizar quando a conexão voltar.`), navigator.onLine ? 3000 : 0);
  done.then(() => { clearTimeout(queued); if (navigator.onLine) toast(msg); }, (e) => {
    clearTimeout(queued); console.error(e);
    toast(/permission/i.test(String(e?.code || e?.message)) ? 'Sem permissão para salvar. Confira se o seu e-mail está liberado.' : 'Não foi possível salvar. Tente de novo.');
  });
}

export async function boot() {
  try { await fb.init(); } catch (e) { console.error(e); S.boot = 'failed'; emit(); return; }
  S.boot = 'ready';
  watchPlayers(); watchSeason();
  fb.sub('config/meta', (d) => { S.unclaimed = d === null; emit(); }, () => {});
  fb.onUser(setUser);
}
