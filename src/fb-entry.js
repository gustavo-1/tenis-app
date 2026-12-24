// Camada fina sobre o Firebase. O app só fala com estas funções,
// o que permite testar a interface com uma versão falsa deste arquivo.
import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, setPersistence, browserLocalPersistence,
  connectAuthEmulator,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp,
  query, where, getDoc, getDocs, connectFirestoreEmulator,
} from 'firebase/firestore';

let app, auth, db;

export async function init() {
  let cfg = null;
  try {
    const r = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (r.ok) cfg = await r.json();
  } catch (e) { /* sem hosting do Firebase */ }
  if (!cfg && window.FIREBASE_CONFIG) cfg = window.FIREBASE_CONFIG;
  if (!cfg) throw new Error('Configuração do Firebase não encontrada.');
  // Login no mesmo domínio do app evita problemas de cookies de terceiros no celular.
  app = initializeApp(cfg);
  auth = getAuth(app);
  // Só existe na montagem de `npm run local` (scripts/testar.mjs). Em produção este trecho não faz nada.
  if (typeof EMULADORES !== 'undefined') {
    connectAuthEmulator(auth, `http://${EMULADORES.auth}`);
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
    connectFirestoreEmulator(db, ...EMULADORES.firestore);
    return true;
  }
  try { await setPersistence(auth, browserLocalPersistence); } catch (e) { /* segue com o padrão */ }
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
  }
  getRedirectResult(auth).catch(() => {});
  return true;
}

export function onUser(cb) { return onAuthStateChanged(auth, cb); }

export async function signIn() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e && /popup-blocked|operation-not-supported|cancelled-popup/.test(e.code || '')) await signInWithRedirect(auth, p);
    else if (!/popup-closed-by-user/.test((e && e.code) || '')) throw e;
  }
}
export function signOutUser() { return signOut(auth); }

const ref = (path) => doc(db, ...path.split('/'));
const toObj = (s) => ({ id: s.id, ...s.data() });

// spec: 'players' | { col, where: [[campo, op, valor]] } | 'config/meta' (documento)
export function sub(spec, cb, onErr) {
  if (typeof spec === 'string' && spec.split('/').length % 2 === 0) {
    return onSnapshot(ref(spec), (s) => cb(s.exists() ? toObj(s) : null), onErr);
  }
  const col = typeof spec === 'string' ? spec : spec.col;
  const ws = (typeof spec === 'string' ? [] : spec.where || []).map((w) => where(...w));
  return onSnapshot(query(collection(db, col), ...ws), (s) => cb(s.docs.map(toObj), s.metadata), onErr);
}
export async function get(path) { const s = await getDoc(ref(path)); return s.exists() ? toObj(s) : null; }
export async function list(col, ws = []) { const s = await getDocs(query(collection(db, col), ...ws.map((w) => where(...w)))); return s.docs.map(toObj); }
export function put(path, data) { return setDoc(ref(path), data); }
export function patch(path, data) { return updateDoc(ref(path), data); }
export function del(path) { return deleteDoc(ref(path)); }
export function newId(col) { return doc(collection(db, col)).id; }
export async function batch(ops) {
  // ops: [{op:'set'|'update'|'delete', path, data}]
  for (let i = 0; i < ops.length; i += 450) {
    const b = writeBatch(db);
    for (const o of ops.slice(i, i + 450)) {
      if (o.op === 'delete') b.delete(ref(o.path));
      else if (o.op === 'update') b.update(ref(o.path), o.data);
      else b.set(ref(o.path), o.data);
    }
    await b.commit();
  }
}
export const now = () => serverTimestamp();
