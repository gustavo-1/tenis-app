// Dados de mentira da versão de teste (links de branch e `npm run previa`).
// Tudo fica só neste navegador. Este arquivo nunca vai para produção.
const CHAVE = 'tenis-previa';
const eu = { uid: 'teste', email: 'teste@exemplo.com', displayName: 'Teste' };

let dados = null;
try { dados = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { /* começa do zero */ }
if (!dados) {
  // Com um administrador e sem jogadores, o app importa sozinho os playoffs iniciais de 2026.
  dados = { 'config/access': { admins: [eu.email], editors: [] }, 'config/meta': { setup: true } };
  localStorage.setItem('tenis-year', '2026');
}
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
