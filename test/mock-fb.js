// Versão falsa do fb.js para testar a interface sem Firebase.
const store = window.__STORE || (window.__STORE = {});
const subs = new Set();
let user = window.__USER || null;
const userCbs = [];
let n = 0;
const clone = (v) => JSON.parse(JSON.stringify(v, (k, x) => (x && x.__ts ? { seconds: Math.floor(Date.now() / 1000) } : x)));
const notify = () => setTimeout(() => subs.forEach((f) => f()), 10);
const role = () => {
  if (!user) return 'anon';
  const a = store['config/access'];
  if (!a) return 'none';
  const e = user.email.toLowerCase();
  return a.admins.includes(e) ? 'admin' : a.editors.includes(e) ? 'editor' : 'viewer';
};
const deny = () => { const e = new Error('permission-denied'); e.code = 'permission-denied'; throw e; };
const canWrite = (path) => {
  const r = role();
  if (path === 'config/access') return r === 'admin' || (r === 'none' && !store['config/access']) ;
  if (path === 'config/meta') return !!user;
  if (path.startsWith('players/') || path.startsWith('seasons/')) return r === 'admin';
  return r === 'admin' || r === 'editor';
};
export async function init() { return true; }
export function onUser(cb) { userCbs.push(cb); setTimeout(() => cb(user), 5); return () => {}; }
export async function signIn() { user = window.__LOGIN || { uid: 'u1', email: 'gustavo@gmail.com', displayName: 'Gustavo' }; userCbs.forEach((c) => c(user)); }
export async function signOutUser() { user = null; userCbs.forEach((c) => c(null)); }
export function sub(spec, cb, onErr) {
  const run = () => {
    if (typeof spec === 'string' && spec.split('/').length % 2 === 0) {
      if (spec === 'config/access' && !['admin', 'editor'].includes(role())) { onErr && onErr(Object.assign(new Error('denied'), { code: 'permission-denied' })); subs.delete(run); return; }
      const v = store[spec]; cb(v ? { id: spec.split('/').pop(), ...clone(v) } : null); return;
    }
    const col = typeof spec === 'string' ? spec : spec.col, ws = typeof spec === 'string' ? [] : spec.where || [];
    const docs = Object.keys(store).filter((k) => k.startsWith(col + '/') && k.split('/').length === 2)
      .map((k) => ({ id: k.split('/')[1], ...clone(store[k]) }))
      .filter((d) => ws.every(([f, , v]) => d[f] === v));
    cb(docs, {});
  };
  subs.add(run); setTimeout(run, 20);
  return () => subs.delete(run);
}
export async function get(path) { return store[path] ? { id: path.split('/').pop(), ...clone(store[path]) } : null; }
export async function put(path, data) { if (!canWrite(path)) deny(); store[path] = clone(data); notify(); }
export async function patch(path, data) { if (!canWrite(path)) deny(); store[path] = { ...store[path], ...clone(data) }; notify(); }
export async function del(path) { if (!canWrite(path)) deny(); delete store[path]; notify(); }
export function newId(col) { return col.slice(0, 2) + (++n) + Math.random().toString(36).slice(2, 6); }
export async function batch(ops) {
  for (const o of ops) if (!canWrite(o.path)) deny();
  for (const o of ops) { if (o.op === 'delete') delete store[o.path]; else if (o.op === 'update') store[o.path] = { ...store[o.path], ...clone(o.data) }; else store[o.path] = clone(o.data); }
  notify();
}
export const now = () => ({ __ts: true });
