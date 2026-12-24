// Dados de mentira da versão de teste (links de branch e `npm run previa`).
// Tudo fica só neste navegador. Este arquivo nunca vai para produção.
import { matchId } from './logic.js';

const CHAVE = 'tenis-previa';
const eu = { uid: 'teste', email: 'teste@exemplo.com', displayName: 'Teste' };

// Um campeonato completo e um jogo avulso, para toda tela ter o que mostrar.
function exemplo() {
  const ano = new Date().getFullYear(), at = { seconds: Math.floor(Date.now() / 1000) }, by = { uid: eu.uid, name: eu.displayName };
  const nomes = ['Ana', 'Beto', 'Carla', 'Davi', 'Elisa', 'Fábio'], ids = nomes.map((_, i) => `p${i + 1}`);
  // Índice dos dois jogadores e quem venceu cada set.
  const jogos = {
    U1: [2, 5, 'bab'], U2: [3, 4, 'bb'], U3: [0, 4, 'aba'], U4: [1, 5, 'bab'], L1: [2, 4, 'bab'],
    L2: [3, 1, 'abb'], U5: [0, 5, 'aa'], L3: [4, 1, 'aba'], P5: [2, 3, 'aa'],
  };
  const d = {
    'config/access': { admins: [eu.email], editors: [] },
    'config/meta': { setup: true },
    'tournaments/exemplo': { name: 'Campeonato de exemplo', date: `${ano}-01-10`, year: ano, format: 'de6', seeds: ids, bestOf: 3, createdBy: by, createdAt: at },
    'matches/avulso': { kind: 'f', year: ano, date: `${ano}-01-15`, a: ids[0], b: ids[1], sets: [{ a: 6, b: 4 }], wo: null, bestOf: 1, by, at },
  };
  nomes.forEach((name, i) => { d[`players/${ids[i]}`] = { name, active: true, createdAt: at }; });
  for (const [key, [a, b, sets]] of Object.entries(jogos)) {
    d[`matches/${matchId('exemplo', key)}`] = {
      kind: 't', tid: 'exemplo', year: ano, key, a: ids[a], b: ids[b], wo: null, bestOf: 3, by, at,
      sets: [...sets].map((v) => (v === 'a' ? { a: 6, b: 3 } : { a: 3, b: 6 })),
    };
  }
  return d;
}

let dados = null;
try { dados = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { /* começa do zero */ }
dados ||= exemplo();
const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(dados));
window.__STORE = new Proxy(dados, {
  set(o, k, v) { o[k] = v; salvar(); return true; },
  deleteProperty(o, k) { delete o[k]; salvar(); return true; },
});
window.__USER = eu;
window.__LOGIN = eu;

const faixa = document.createElement('div');
faixa.style.cssText = 'background:#ffd84d;color:#1a1a1a;padding:8px 14px;font:600 14px/1.4 system-ui;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;text-align:center';
faixa.innerHTML = '<span>Versão de teste (__VERSAO__). Os dados são de mentira e ficam só neste navegador.</span><button type="button" style="font:inherit;color:inherit;background:#fff;border:1px solid #1a1a1a;border-radius:8px;padding:6px 12px">Recomeçar</button>';
faixa.querySelector('button').onclick = () => { localStorage.removeItem(CHAVE); location.reload(); };
document.body.prepend(faixa);
