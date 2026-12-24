// Deixa o app abrir sem internet. A rede vem primeiro, então um deploy novo aparece na hora.
// Se a página demorar mais que PATIENCE, a visita inteira usa a cópia guardada, sem misturar versões.
const CACHE = 'tenis-v4', PATIENCE = 3000;
const FONTS = ['/fonts/inter-latin-wght-normal.woff2', '/fonts/geist-latin-wght-normal.woff2'];
const SHELL = ['/', '/style.css', '/app.js', '/store.js', '/views.js', '/dialogs.js', '/playoffs.js', '/ui.js', '/court.js', '/logic.js', '/fb.js',
  '/icons.svg', '/icon.svg', '/manifest.webmanifest', '/__/firebase/init.json', ...FONTS];
const fromCopy = new Set();

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('tenis-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url), key = url.pathname === '/index.html' ? '/' : url.pathname;
  if (request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(key)) return;
  e.respondWith(request.mode === 'navigate' ? openPage(e) : FONTS.includes(key) || fromCopy.has(e.clientId) ? copyFirst(request, key) : networkFirst(request, key));
});

async function openPage({ request, resultingClientId }) {
  const c = await caches.open(CACHE), copy = await c.match('/'), net = fetch(request);
  if (!copy) return net;
  const r = await Promise.race([net.catch(() => null), new Promise((ok) => { setTimeout(ok, PATIENCE, null); })]);
  if (!r) { fromCopy.add(resultingClientId); return copy; }
  if (r.ok) await c.put('/', r.clone());
  return r;
}

async function networkFirst(request, key) {
  const c = await caches.open(CACHE);
  try {
    // Revalida sempre: sem isso, um CSS antigo do cache HTTP se misturaria com o código novo.
    const r = await fetch(request, { cache: 'no-cache' });
    if (r.ok) await c.put(key, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function copyFirst(request, key) {
  return (await (await caches.open(CACHE)).match(key)) || networkFirst(request, key);
}
