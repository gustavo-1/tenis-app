// Pega erros que deixariam o site fora do ar: JavaScript ou JSON inválido
// e arquivos citados no index.html, no sw.js ou em imports que não existem.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(f, raiz), 'utf8');

const existe = (f) => existsSync(new URL('public/' + f, raiz));
const modulos = readdirSync(new URL('public/', raiz)).filter((f) => f.endsWith('.js'));

for (const f of [...modulos.map((m) => 'public/' + m), 'src/fb-entry.js']) {
  const r = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: ler(f), encoding: 'utf8' });
  assert.equal(r.status, 0, `${f} tem erro de sintaxe:\n${r.stderr}`);
}
for (const f of ['firebase.json', 'firestore.indexes.json', 'public/manifest.webmanifest']) {
  assert.doesNotThrow(() => JSON.parse(ler(f)), `${f} não é um JSON válido`);
}
for (const [, f] of ler('public/index.html').matchAll(/(?:src|href)="(?:\.?\/)?([\w./-]+\.\w+)(?:\?[^"]*)?"/g)) {
  assert.ok(existe(f), `index.html usa ${f}, que não existe em public/`);
}
const guardados = [...ler('public/sw.js').match(/SHELL = \[([^\]]*)\]/)[1].matchAll(/'\/?([^'?]+)[^']*'/g)].map((x) => x[1]).filter((f) => f !== '/' && !f.startsWith('__/')); // __/ é do próprio Hosting
for (const f of guardados) assert.ok(existe(f), `sw.js guarda ${f}, que não existe em public/`);
for (const m of modulos.filter((f) => f !== 'fb.js')) {
  for (const [, f] of ler('public/' + m).matchAll(/from '\.\/([\w-]+\.js)'/g)) {
    assert.ok(existe(f), `${m} importa ${f}, que não existe em public/`);
    assert.ok(guardados.includes(f), `${f} falta na lista SHELL do sw.js: o app não abriria sem internet`);
  }
}
console.log('sintaxe ok');
