// Ponto de entrada: rotas, desenho da tela e ações dos botões.
import * as fb from './fb.js';
import { S, FIRST_YEAR, boot, claimAdmin, login, onChange, phase, retry, save, setYear, tourOf } from './store.js';
import { $, esc, icon, calm, update, closeSheet, refreshSheet, toast, applyTheme, toggleTheme, paintBar } from './ui.js';
import { playCourt, stopCourt } from './court.js';
import { vRanking, vTours, vTour, vGames, vPlayers, vAdmin, vLoading, vTrouble, treeFits, treeWide } from './views.js';
import { openMatch, openFriendly, openNewTour, openEditTour, openPlayer, openAddPlayers, openPoints, openAccount } from './dialogs.js';
import { importPlayoffs } from './playoffs.js';

/* ---------- telas ---------- */
const SCREENS = {
  ranking: { tab: 'ranking', view: vRanking }, campeonatos: { tab: 'campeonatos', view: vTours }, torneio: { tab: 'campeonatos', view: vTour },
  jogos: { tab: 'jogos', view: vGames }, jogadores: { tab: 'jogadores', view: vPlayers }, admin: { tab: 'jogadores', view: vAdmin },
};
let shown = '', opened = false;

function render() {
  const { page, tid } = S.route, { tab, view } = SCREENS[page], now = phase(), v = $('view');
  for (const a of document.querySelectorAll('[data-tab]')) if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  if (document.documentElement.dataset.page !== tab) { document.documentElement.dataset.page = tab; paintBar(); }
  moveTab(); renderYears(); renderMe(); renderBanner();

  // Ao trocar de temporada, a tela anterior fica apagada até os dados novos chegarem.
  v.inert = now === 'loading' && shown.startsWith('ready');
  if (v.inert) return;
  const key = now === 'ready' ? `ready ${page} ${tid || ''}` : now, entering = key !== shown;
  if (entering) v.replaceChildren();
  update(v, now === 'ready' ? view() : now === 'loading' ? vLoading() : vTrouble(now));
  const h1 = v.querySelector('h1');
  document.title = h1 ? `${h1.textContent} · Tênis da turma` : 'Tênis da turma';
  shown = key;
  if (!entering || now !== 'ready') return;
  if (!calm()) for (const e of v.querySelectorAll('.band > .wrap, .body')) e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' });
  if (page === 'ranking' && !opened) setTimeout(() => playCourt(v.querySelector('.court')), 260);
  opened = true;
}

function moveTab() {
  const on = document.querySelector('.tabs [aria-current]'), hl = $('tabhl');
  if (!on?.offsetWidth) return;
  hl.style.width = `${on.offsetWidth}px`; hl.style.transform = `translateX(${on.offsetLeft}px)`;
  requestAnimationFrame(() => { hl.dataset.ready = ''; });
}
function renderYears() {
  const last = Math.max(new Date().getFullYear(), S.year), years = Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => last - i);
  update($('year'), years.map((y) => `<option value="${y}">${y}</option>`).join(''));
  $('year').value = String(S.year);
}
function renderMe() {
  const b = $('me'), { user, role } = S.session, name = user?.displayName || user?.email || '';
  b.dataset.role = role;
  b.className = user ? 'av av-b' : 'btn sm';
  b.textContent = user ? name.trim()[0]?.toUpperCase() || '?' : 'Entrar';
  b.setAttribute('aria-label', user ? `Conta de ${name}` : 'Entrar com o Google');
}
function renderBanner() {
  const { user, role } = S.session;
  update($('banner'), !navigator.onLine ? `<p>${icon('wifi-slash')}<span>Sem internet. O que você salvar fica neste aparelho e sincroniza quando a conexão voltar.</span></p>`
    : user && S.unclaimed ? '<p><span>Este app ainda não tem administrador.</span><button type="button" class="btn sm" data-act="claim">Virar administrador</button></p>'
      : role === 'viewer' ? `<p><span>A conta ${esc(user.email)} ainda não pode lançar placares. Peça ao administrador para liberar este e-mail.</span></p>` : '');
}

/* ---------- rotas ---------- */
function readRoute() {
  const [page, year] = location.hash.slice(1).split('@'), tid = page.startsWith('t-') ? page.slice(2) : null;
  if (tid !== S.route.tid) S.tview = null;
  S.route = { page: tid ? 'torneio' : page !== 'torneio' && page in SCREENS ? page : 'ranking', tid };
  if (Number(year) >= FIRST_YEAR) setYear(Number(year));
}
// Voltar devolve a rolagem de onde a pessoa estava. Abrir um link começa do topo.
const scrolls = [];
let at = history.state?.at ?? 0;
history.scrollRestoration = 'manual';
history.replaceState({ at }, '');
addEventListener('hashchange', () => {
  scrolls[at] = scrollY;
  const back = history.state?.at;
  at = back ?? at + 1;
  if (back == null) history.replaceState({ at }, '');
  closeSheet(); stopCourt(); readRoute(); render();
  scrollTo(0, back == null ? 0 : scrolls[at] ?? 0);
  $('view').querySelector('h1')?.focus({ preventScroll: true });
});

/* ---------- ações ---------- */
async function share(btn) {
  const { t } = tourOf(S.route.tid), url = `${location.origin}/#t-${t.id}@${t.year}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title: t.name, url }).catch(() => {}); return; }
  try { await navigator.clipboard.writeText(url); } catch (e) { toast('Não foi possível copiar. Copie o endereço do navegador.'); return; }
  const s = btn.querySelector('span'); s.textContent = 'Link copiado'; setTimeout(() => { s.textContent = 'Compartilhar'; }, 2000);
}
const emails = (list) => S.session.access?.[list] || [];
const ACTIONS = {
  match: (b) => openMatch(b.dataset.t, b.dataset.k),
  friendly: (b) => openFriendly(b.dataset.id),
  player: (b) => openPlayer(b.dataset.p),
  newtour: openNewTour, edittour: openEditTour, addplayer: openAddPlayers, points: openPoints, import: importPlayoffs, claim: claimAdmin, retry, share,
  login: () => { closeSheet(); login(); },
  rally: (b) => playCourt(b.querySelector('.court')),
  prevyear: () => setYear(S.year - 1),
  tview: (b) => { S.tview = b.dataset.v; render(); },
  expand: ({ dataset: { p } }) => { if (!S.open.delete(p)) S.open.add(p); render(); },
  revoke: ({ dataset: { list, e } }) => save(fb.patch('config/access', { [list]: emails(list).filter((x) => x !== e) }), 'Acesso removido.'),
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACTIONS[b.dataset.act](b); });
document.addEventListener('submit', (e) => {
  const list = e.target.dataset.grant; if (!list) return;
  e.preventDefault();
  const input = e.target.querySelector('input'), email = input.value.trim().toLowerCase();
  if (emails(list).includes(email)) { toast('Esse e-mail já está na lista.'); return; }
  save(fb.patch('config/access', { [list]: [...emails(list), email] }), list === 'admins' ? 'Administrador adicionado.' : 'E-mail liberado.');
  input.value = '';
});
$('me').addEventListener('click', openAccount);
$('theme').addEventListener('click', toggleTheme);
$('skip').addEventListener('click', (e) => { e.preventDefault(); $('view').focus(); });
$('year').addEventListener('change', (e) => { setYear(Number(e.target.value)); if (S.route.tid) location.hash = '#campeonatos'; });
new ResizeObserver(moveTab).observe(document.querySelector('.tabs'));
for (const q of [treeFits, treeWide]) q.addEventListener('change', render);
addEventListener('offline', render);
addEventListener('online', () => { if (['offline', 'failed', 'broken'].includes(phase())) retry(); else render(); });

applyTheme(); onChange(() => { render(); refreshSheet(); }); readRoute(); render(); boot();
navigator.serviceWorker?.register('/sw.js').catch((e) => console.error('sw', e));
