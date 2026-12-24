// Importação única dos playoffs de 19/12/2026, jogados antes de o app existir.
import * as fb from './fb.js';
import { matchId } from './logic.js';
import { S, author, isAdmin, save } from './store.js';

const KEY = 'playoffs-iniciais-2026-12-19', NAMES = ['Luísa', 'Vic', 'Amanda', 'Bruno', 'Gustavo', 'Poliana'];
// Índice dos dois jogadores em NAMES e quem venceu cada set (os games não foram anotados).
const GAMES = {
  U1: [2, 5, 'bab'], U2: [3, 4, 'bb'], U3: [0, 4, 'aba'], U4: [1, 5, 'bab'], L1: [2, 4, 'bab'],
  L2: [3, 1, 'abb'], U5: [0, 5, 'aa'], L3: [4, 1, 'aba'], P5: [2, 3, 'aa'],
};

// Só por botão: importar sozinho traria de volta o campeonato depois de apagado.
export const canImport = () => isAdmin() && S.year === 2026 && !S.tours.some((t) => t.importKey === KEY);

export function importPlayoffs() {
  if (!canImport()) return;
  const ops = [], ids = NAMES.map((name) => {
    const id = 'p-' + name.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
    // Procura também pelo id para não desfazer um nome que já foi corrigido.
    const known = S.players.find((p) => p.id === id) || S.players.find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
    if (!known) ops.push({ op: 'set', path: `players/${id}`, data: { name, active: true, createdAt: fb.now() } });
    return known?.id || id;
  });
  const tid = `import-${KEY}`;
  ops.push({ op: 'set', path: `tournaments/${tid}`, data: { name: 'Playoffs iniciais', date: '2026-12-19', year: 2026, format: 'de6', seeds: ids, bestOf: 3, importKey: KEY, createdBy: author(), createdAt: fb.now() } });
  for (const [key, [a, b, won]] of Object.entries(GAMES)) {
    const sets = [...won].map((w) => (w === 'a' ? { a: 1, b: 0 } : { a: 0, b: 1 }));
    ops.push({ op: 'set', path: `matches/${matchId(tid, key)}`, data: { kind: 't', tid, year: 2026, key, a: ids[a], b: ids[b], sets, wo: null, bestOf: 3, by: { uid: author().uid, name: 'Importado' }, at: fb.now() } });
  }
  save(fb.batch(ops), 'Playoffs iniciais importados.');
  location.hash = `#t-${tid}`;
}
