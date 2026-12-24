// Peças de interface sem dependência: textos, ícones, janelas, avisos, tema e atualização da tela.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
export const ball = (cls = '') => `<svg class="ball ${cls}" viewBox="0 0 256 256" aria-hidden="true"><circle class="ball-seam" cx="128" cy="128" r="103"/><use class="ball-felt" href="icons.svg#tennis-ball-fill"/></svg>`;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- textos e datas ---------- */
const pad = (n) => String(n).padStart(2, '0');
const dateOf = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m && new Date(+m[1], +m[2] - 1, +m[3]); };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const yearOf = (iso) => (dateOf(iso) || new Date()).getFullYear();
export const fmtDate = (iso) => dateOf(iso)?.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) || '';
export const fmtTime = (ts) => ts?.toDate?.().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) || '';
export const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/* ---------- atualização da tela ----------
   Troca só o que mudou. Assim o foco, a rolagem e as transições sobrevivem a cada dado novo que chega. */
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
function patch(a, b) {
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeType !== 1) return;
  if (a.dataset?.still && a.dataset.still === b.dataset?.still) return;
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  patchKids(a, b);
}
function patchKids(a, b) {
  const keyed = new Map([...a.childNodes].filter(keyOf).map((n) => [keyOf(n), n]));
  let cur = a.firstChild;
  for (const n of [...b.childNodes]) {
    const k = keyOf(n);
    let hit = k ? keyed.get(k) : null;
    if (!k) { let c = cur; while (c && keyOf(c)) c = c.nextSibling; if (c && c.nodeName === n.nodeName) hit = c; }
    if (hit && hit.nodeName === n.nodeName) {
      if (hit !== cur) a.insertBefore(hit, cur); else cur = cur.nextSibling;
      patch(hit, n);
    } else a.insertBefore(n, cur);
  }
  while (cur) { const next = cur.nextSibling; cur.remove(); cur = next; }
}
export function update(root, html) {
  const from = new Map([...root.querySelectorAll('[data-flip]')].map((e) => [e.dataset.key, e.getBoundingClientRect().top]));
  const t = document.createElement('template'); t.innerHTML = html;
  patchKids(root, t.content);
  if (calm()) return;
  for (const e of root.querySelectorAll('[data-flip]')) {
    const dy = from.has(e.dataset.key) ? from.get(e.dataset.key) - e.getBoundingClientRect().top : 0;
    if (Math.abs(dy) > 1) e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.32,.72,0,1)' });
  }
}

/* ---------- janelas ----------
   submit roda no botão principal ou no Enter. Devolver false mantém a janela aberta.
   live roda quando chegam dados novos com a janela aberta. */
let current = null, onData = null;
export const closeSheet = () => current?.();
export const refreshSheet = () => onData?.();
export function openSheet(html, { mount, submit, live } = {}) {
  current?.(true);
  const d = document.createElement('dialog');
  d.className = 'sheet'; d.setAttribute('aria-labelledby', 'sheet-title');
  d.innerHTML = `<form class="sheet-in" novalidate>${html}<button type="button" class="ib sheet-x" data-x aria-label="Fechar">${icon('x')}</button></form>`;
  const h = d.querySelector('h2'); h.id = 'sheet-title'; h.tabIndex = -1;
  document.body.append(d);
  const close = (now) => {
    if (current !== close) return;
    current = onData = null; d.close();
    if (now === true || calm()) d.remove(); else setTimeout(() => d.remove(), 220);
  };
  current = close; onData = live ? () => live(d) : null;
  // Tocar fora fecha, menos quando já tem algo digitado.
  let down = false, edited = false;
  d.addEventListener('input', () => { edited = true; });
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  d.addEventListener('pointerdown', (e) => { down = e.target === d; });
  d.addEventListener('click', (e) => { if ((e.target === d && down && !edited) || e.target.closest('[data-x]')) close(); });
  d.addEventListener('submit', (e) => { e.preventDefault(); if (submit && submit(d) !== false) close(); });
  mount?.(d, close);
  d.showModal();
  // No celular o teclado não sobe sozinho: o foco vai para o título.
  const first = innerWidth >= 700 && matchMedia('(pointer: fine)').matches ? d.querySelector('[data-focus]') : null;
  (first || h).focus();
  first?.select?.();
}

// Apagar pede um segundo toque no mesmo botão: data-confirm é o texto que aparece no primeiro.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-confirm]');
  if (!b || 'armed' in b.dataset) return;
  e.stopImmediatePropagation();
  const label = b.innerHTML; b.dataset.armed = ''; b.textContent = b.dataset.confirm;
  setTimeout(() => { delete b.dataset.armed; b.innerHTML = label; }, 4000);
}, true);

/* ---------- avisos ---------- */
let toastT = 0;
export function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.dataset.on = '1';
  clearTimeout(toastT); toastT = setTimeout(() => { delete t.dataset.on; }, 3200);
}

/* ---------- tema ---------- */
const root = document.documentElement, sys = matchMedia('(prefers-color-scheme: dark)');
// A barra do navegador acompanha o piso da seção.
export const paintBar = () => { document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--surf').trim(); };
function setTheme(theme) {
  root.dataset.theme = theme;
  $('theme').setAttribute('aria-label', theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro');
  paintBar();
}
const system = () => (sys.matches ? 'dark' : 'light');
export function applyTheme() {
  let saved = null; try { saved = localStorage.getItem('tenis-tema'); } catch (e) { /* sem armazenamento */ }
  setTheme(saved || system());
}
export function toggleTheme() {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { if (next === system()) localStorage.removeItem('tenis-tema'); else localStorage.setItem('tenis-tema', next); } catch (e) { /* sem armazenamento */ }
  setTheme(next);
}
sys.addEventListener('change', applyTheme);
addEventListener('storage', applyTheme);
