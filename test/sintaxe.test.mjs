// Pega erros que deixariam o site fora do ar: JavaScript ou JSON inválido
// e arquivos citados no index.html que não existem.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(f, raiz), 'utf8');

for (const f of ['public/app.js', 'public/logic.js', 'public/fb.js', 'src/fb-entry.js']) {
  const r = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: ler(f), encoding: 'utf8' });
  assert.equal(r.status, 0, `${f} tem erro de sintaxe:\n${r.stderr}`);
}
for (const f of ['firebase.json', 'firestore.indexes.json', 'public/manifest.webmanifest']) {
  assert.doesNotThrow(() => JSON.parse(ler(f)), `${f} não é um JSON válido`);
}
for (const [, f] of ler('public/index.html').matchAll(/(?:src|href)="(?:\.?\/)?([\w./-]+\.\w+)"/g)) {
  assert.ok(existsSync(new URL('public/' + f, raiz)), `index.html usa ${f}, que não existe em public/`);
}
console.log('sintaxe ok');
