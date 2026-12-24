// Monta uma versão de teste em .teste/, que nunca fala com o banco da turma.
//   node scripts/testar.mjs montar   só monta, com dados de mentira (usado nos links de branch)
//   node scripts/testar.mjs previa   monta e abre em http://localhost:5000, com dados de mentira
//   node scripts/testar.mjs local    monta e abre com os emuladores do Firebase (login e regras de verdade)
import { spawn } from 'node:child_process';
import { cpSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ler = (f) => readFileSync(join(raiz, f), 'utf8');
const saida = join(raiz, '.teste');
const site = join(saida, 'public');
const modo = process.argv[2];
const FIREBASE_TOOLS = 'firebase-tools@15.40.0';

async function montar() {
  rmSync(saida, { recursive: true, force: true });
  cpSync(join(raiz, 'public'), site, { recursive: true });
  if (modo === 'local') return montarEmuladores();
  const versao = (process.env.VERSAO || 'no computador').replace(/[^\w ./-]/g, '');
  writeFileSync(join(site, 'previa-dados.js'), ler('test/previa-dados.js').replaceAll('__VERSAO__', versao));
  writeFileSync(join(site, 'mock-fb.js'), ler('test/mock-fb.js'));
  writeFileSync(join(site, 'fb.js'), "import './previa-dados.js';\nexport * from './mock-fb.js';\n");
  const { hosting } = JSON.parse(ler('firebase.json'));
  writeFileSync(join(saida, 'firebase.json'), JSON.stringify({ hosting: { ...hosting, public: 'public' } }));
}

async function montarEmuladores() {
  let esbuild;
  try { esbuild = await import('esbuild'); }
  catch (e) { console.error('Rode primeiro: npm install --no-package-lock'); process.exit(1); }
  const { emulators: em } = JSON.parse(ler('firebase.local.json'));
  await esbuild.build({
    entryPoints: [join(raiz, 'src/fb-entry.js')], outfile: join(site, 'fb.js'),
    bundle: true, format: 'esm', allowOverwrite: true,
    define: { EMULADORES: JSON.stringify({ auth: `127.0.0.1:${em.auth.port}`, firestore: ['127.0.0.1', em.firestore.port] }) },
  });
}

// Mudou algo em public/? Copia de novo: basta recarregar a página.
function acompanhar() {
  watch(join(raiz, 'public'), (_, nome) => {
    if (!nome || nome === 'fb.js') return;
    try { cpSync(join(raiz, 'public', nome), join(site, nome)); } catch (e) { /* arquivo sendo salvo ou apagado */ }
  });
}

function servir() {
  const tipos = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  createServer((req, res) => {
    const nome = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const arq = resolve(site, '.' + (nome === '/' ? '/index.html' : nome));
    try {
      if (!arq.startsWith(site + sep)) throw new Error('fora da pasta');
      const corpo = readFileSync(arq);
      res.writeHead(200, { 'Content-Type': `${tipos[extname(arq)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
      res.end(corpo);
    } catch (e) { res.writeHead(404); res.end('Não encontrado'); }
  }).listen(5000, '127.0.0.1', () => console.log('Abra http://localhost:5000 (Ctrl+C para sair)'));
}

if (!['montar', 'previa', 'local'].includes(modo)) {
  console.error('Uso: node scripts/testar.mjs montar|previa|local');
  process.exit(1);
}
await montar();
if (modo === 'previa') { acompanhar(); servir(); }
if (modo === 'local') {
  acompanhar();
  console.log('Quando aparecer "All emulators ready", abra http://localhost:5000 (Ctrl+C para sair)');
  // Projeto "demo-": os emuladores não têm acesso a nenhum projeto real.
  const p = spawn(`npx --yes ${FIREBASE_TOOLS} emulators:start --config firebase.local.json --project demo-tenis-turma`, { cwd: raiz, shell: true, stdio: 'inherit' });
  p.on('exit', (c) => process.exit(c ?? 1));
  process.on('SIGINT', () => {}); // os emuladores recebem o Ctrl+C e fecham sozinhos
}
