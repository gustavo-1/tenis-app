import assert from 'node:assert/strict';
import { judge, resolve, resolveFriendly, standings, rrSchedule, seasonRanking, records, sameResult, validateResult, dependents, DE6 } from '../public/logic.js';

// judge
assert.equal(judge([{ a: 6, b: 4 }], 1).dec, 0);
assert.equal(judge([{ a: 4, b: 6 }, { a: 6, b: 3 }], 3).dec, null);
assert.equal(judge([{ a: 4, b: 6 }, { a: 6, b: 3 }, { a: 7, b: 6 }], 3).dec, 0);
assert.equal(judge([{ a: 6, b: 6 }], 1).tie, true);
assert.equal(judge([], 1, 'b').dec, 1);
assert.equal(judge([{ a: 6, b: 1 }, { a: 6, b: 2 }], 1).extra, true);
assert.equal(validateResult([{ a: 6, b: 4 }, { a: '', b: '' }, { a: '', b: '' }], 3), 'Ainda não tem vencedor: alguém precisa ganhar 2 sets.');
assert.equal(validateResult([{ a: 6, b: 4 }, { a: 6, b: 2 }], 3), '');

// De6 completo com os dados reais dos playoffs iniciais (sets como 1 e 0)
const P = ['luisa', 'vic', 'amanda', 'bruno', 'gustavo', 'poliana'];
const t = { id: 'T', format: 'de6', seeds: P, bestOf: 3 };
const S = (arr) => [0, 1, 2].map((i) => ({ a: arr[i * 2] ?? '', b: arr[i * 2 + 1] ?? '' }));
const m = {
  U1: { a: 'amanda', b: 'poliana', sets: S(['0', '1', '1', '0', '0', '1']) },
  U2: { a: 'bruno', b: 'gustavo', sets: S(['0', '1', '0', '1']) },
  U3: { a: 'luisa', b: 'gustavo', sets: S(['1', '0', '0', '1', '1', '0']) },
  U4: { a: 'vic', b: 'poliana', sets: S(['0', '1', '1', '0', '0', '1']) },
  L1: { a: 'amanda', b: 'gustavo', sets: S(['0', '1', '1', '0', '0', '1']) },
  L2: { a: 'bruno', b: 'vic', sets: S(['1', '0', '0', '1', '0', '1']) },
  U5: { a: 'luisa', b: 'poliana', sets: S(['1', '0', '1', '0']) },
  L3: { a: 'gustavo', b: 'vic', sets: S(['1', '0', '0', '1', '1', '0']) },
  P5: { a: 'amanda', b: 'bruno', sets: S(['1', '0', '1', '0']) },
};
const R = resolve(t, m);
const st = standings(t, R);
assert.deepEqual(st.order, ['luisa', 'poliana', 'gustavo', 'vic', 'amanda', 'bruno']);
assert.equal(st.done, true);
assert.equal(st.stats.luisa.w, 2);
// mudar U1 deixa U4 com placar velho marcado
const m2 = { ...m, U1: { a: 'amanda', b: 'poliana', sets: S(['1', '0', '1', '0']) } };
const R2 = resolve(t, m2);
assert.equal(R2.U4.stale, true);
assert.equal(standings(t, R2).done, false);
assert.deepEqual(dependents(t, 'U1').sort(), ['L1', 'L2', 'P5', 'U4', 'U5', 'L3'].sort());

// todos contra todos
for (const n of [3, 4, 5, 6, 7, 8]) {
  const seeds = Array.from({ length: n }, (_, i) => 'p' + i);
  const sch = rrSchedule(seeds);
  assert.equal(sch.length, (n * (n - 1)) / 2, 'rr size ' + n);
  assert.equal(new Set(sch.map((x) => x.k)).size, sch.length);
}
const rt = { id: 'R', format: 'rr', seeds: ['a', 'b', 'c'], bestOf: 1 };
const sch = rrSchedule(rt.seeds);
const rm = {};
for (const d of sch) {
  const [x, y] = d.fixed;
  const aw = (x === 'a') || (x === 'b' && y === 'c');
  rm[d.k] = { a: x, b: y, sets: [aw ? { a: 6, b: 2 } : { a: 2, b: 6 }] };
}
const rR = resolve(rt, rm), rst = standings(rt, rR);
assert.deepEqual(rst.order, ['a', 'b', 'c']);
assert.equal(rst.done, true);

// ranking
const players = P.map((id) => ({ id }));
const rank = seasonRanking(players, [{ t, R, st }], [resolveFriendly({ a: 'bruno', b: 'luisa', sets: [{ a: 6, b: 3 }], bestOf: 1 })], { pts: [10, 7, 5, 3, 2, 1], win: 0 });
assert.equal(rank[0].p, 'luisa'); assert.equal(rank[0].pts, 10); assert.equal(rank[5].p, 'bruno'); assert.equal(rank[5].fw, 1);
const { luisa, poliana } = records([{ t, R, st }], []);
assert.deepEqual(luisa.vs.poliana, { w: 1, l: 0 });
assert.deepEqual(poliana.vs.luisa, { w: 0, l: 1 });

// set lançado como 1 a 0 conta como set, não como game
assert.equal(st.stats.luisa.sw, 4);
assert.equal(st.stats.luisa.gw + st.stats.luisa.gl, 0);
assert.equal(rst.stats.a.gw, 12);
// aviso de edição ao mesmo tempo
const jogo = { a: 'x', b: 'y', sets: [{ a: 6, b: 3 }], bestOf: 1, wo: null, by: { uid: '1' } };
assert.equal(sameResult(jogo, { ...jogo, by: { uid: '2' }, at: 5 }), true);
assert.equal(sameResult(jogo, { ...jogo, sets: [{ a: 6, b: 4 }] }), false);
assert.equal(sameResult(jogo, { ...jogo, sets: [], wo: 'a' }), false);
assert.equal(sameResult(jogo, undefined), false);
assert.equal(sameResult(undefined, null), true);
console.log('logic ok', DE6.length);
