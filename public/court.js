// Quadra em perspectiva com uma troca de bola simulada em 3D.
// Medidas oficiais em metros: x é a largura, y o comprimento (rede em 0), z a altura.
const W = 480, H = 300, G = 9.8;
const EYE = [-19, -17.5, 11.5], AIM = [0, 0, 0], ZOOM = 560;

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const FWD = unit(sub(AIM, EYE)), RIGHT = unit(cross(FWD, [0, 0, 1])), UP = cross(RIGHT, FWD);

function project(p) {
  const d = sub(p, EYE), depth = dot(d, FWD);
  return { x: W / 2 + (dot(d, RIGHT) / depth) * ZOOM, y: H / 2 - (dot(d, UP) / depth) * ZOOM, s: ZOOM / depth };
}
const pt = (p) => { const q = project(p); return `${q.x.toFixed(1)} ${q.y.toFixed(1)}`; };
const line = (...ps) => 'M' + ps.map(pt).join('L');

const SIDE = 5.485, SINGLE = 4.115, BASE = 11.885, SERVICE = 6.4, POST = 6.4;
const rect = (x, y) => line([-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]) + 'Z';
const netTop = (x) => 0.914 + 0.156 * Math.abs(x / POST);

const LINES = [
  rect(SIDE, BASE),
  line([-SINGLE, -BASE, 0], [-SINGLE, BASE, 0]), line([SINGLE, -BASE, 0], [SINGLE, BASE, 0]),
  line([-SINGLE, -SERVICE, 0], [SINGLE, -SERVICE, 0]), line([-SINGLE, SERVICE, 0], [SINGLE, SERVICE, 0]),
  line([0, -SERVICE, 0], [0, SERVICE, 0]),
  line([0, -BASE, 0], [0, -BASE + 0.35, 0]), line([0, BASE, 0], [0, BASE - 0.35, 0]),
].join('');

const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const NET = steps(-POST, POST, 32).map((x) => line([x, 0, 0], [x, 0, netTop(x)])).join('')
  + [0.25, 0.5, 0.75].map((k) => line(...steps(-POST, POST, 8).map((x) => [x, 0, netTop(x) * k]))).join('');
const TAPE = line(...steps(-POST, POST, 8).map((x) => [x, 0, netTop(x)]));
const POSTS = line([-POST, 0, 0], [-POST, 0, 1.12]) + line([POST, 0, 0], [POST, 0, 1.12]);

// Enquadra a quadra inteira, com folga em cima para a bola no alto.
const corners = [[-SIDE, -BASE, 0], [SIDE, -BASE, 0], [SIDE, BASE, 0], [-SIDE, BASE, 0], [POST, 0, 0], [-POST, 0, 0]].map(project);
const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
const BOX = [Math.min(...xs) - 8, Math.min(...ys) - 40, Math.max(...xs) - Math.min(...xs) + 16, Math.max(...ys) - Math.min(...ys) + 48].map((v) => v.toFixed(1)).join(' ');

const REST = [2.3, -8.6, 0];

export function courtSvg() {
  const r = project(REST);
  return `<svg class="court" viewBox="${BOX}" fill="none" aria-hidden="true">
    <path class="c-floor" d="${rect(SIDE, BASE)}"/><path class="c-line" d="${LINES}"/>
    <g data-c="marks"></g>
    <ellipse class="c-shadow" data-c="shadow" cx="${r.x.toFixed(1)}" cy="${r.y.toFixed(1)}" rx="8" ry="3.6"/>
    <g data-c="far"></g>
    <path class="c-net" d="${NET}"/><path class="c-tape" d="${TAPE}"/><path class="c-post" d="${POSTS}"/>
    <g data-c="near"><path class="c-trail" data-c="trail"/><g data-c="ball" transform="translate(${r.x.toFixed(1)} ${(r.y - 7.5).toFixed(1)}) scale(.07)"><circle class="ball-seam" r="103"/><use class="ball-felt" href="icons.svg#tennis-ball-fill" x="-128" y="-128" width="256" height="256"/></g></g>
  </svg>`;
}

// Bola quicando até parar, desenhada traço a traço no topo das outras telas.
export const ballScene = () => `<svg class="scene" data-still="scene" viewBox="0 0 640 300" aria-hidden="true">
  <defs><mask id="reveal" maskUnits="userSpaceOnUse" x="0" y="-40" width="640" height="360"><path class="s-mask" pathLength="1" d="M24 60Q92 74 150 262Q214 20 300 236Q352 92 414 196"/></mask></defs>
  <path class="s-floor" d="M-60 330L250 150L2650 491V330Z"/>
  <path class="s-line" d="M-60 330L250 150L1515 330M118 330L344 163M420 330L560 194"/>
  <ellipse class="s-hit" cx="150" cy="264" rx="17" ry="6"/><ellipse class="s-hit" cx="300" cy="238" rx="14" ry="5"/>
  <g mask="url(#reveal)"><path class="s-path" d="M24 60Q92 74 150 262Q214 20 300 236Q352 92 414 196"/></g>
  <ellipse cx="486" cy="246" rx="66" ry="14" fill="rgb(0 0 0/.24)"/>
  <g class="s-ball"><circle class="s-felt" cx="486" cy="156" r="84"/><circle class="s-ink" pathLength="1" cx="486" cy="156" r="84"/>
  <path class="s-ink b" pathLength="1" d="M426 97C470 122 474 190 430 218"/><path class="s-ink c" pathLength="1" d="M546 97C502 122 498 190 542 218"/></g>
</svg>`;

const rnd = (a, b) => a + Math.random() * (b - a);

// Cada trecho é um arco: sai de um ponto, chega em outro no tempo T, com a gravidade fechando a conta.
function rally() {
  const segs = [], add = (a, b, T, hit) => segs.push({ a, b, T, vz: (b[2] - a[2] + (G * T * T) / 2) / T, hit });
  let from = [rnd(1.5, 3), -11.6, 1.1];
  for (const dir of [1, -1, 1]) {
    const bounce = [rnd(-3, 3), dir * rnd(6.8, 8.8), 0];
    const next = [bounce[0] + rnd(-0.8, 0.8), dir * 11.9, 1];
    add(from, bounce, 0.98, true); add(bounce, next, 0.42, false);
    from = next;
  }
  let p = from, q = [1.1, -5.2, 0];
  add(p, q, 1, true);
  for (const [k, T] of [[0.5, 0.58], [0.8, 0.38], [0.94, 0.22]]) {
    const n = [1.1 + (REST[0] - 1.1) * k, -5.2 + (REST[1] + 5.2) * k, 0];
    add(q, n, T, false); q = n;
  }
  segs.push({ a: q, b: REST, T: 0.5, roll: true });
  return segs;
}

let raf = 0;
export function stopCourt() { cancelAnimationFrame(raf); raf = 0; }

export function playCourt(svg) {
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopCourt();
  const $ = (n) => svg.querySelector(`[data-c="${n}"]`);
  const ball = $('ball'), shadow = $('shadow'), trail = $('trail'), near = $('near'), far = $('far'), marks = $('marks');
  const segs = rally(), tail = [];
  let i = 0, t0 = 0, spin = 0, prev = 0;
  marks.replaceChildren();
  const mark = (p) => {
    const q = project(p), e = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    for (const [k, v] of Object.entries({ class: 'c-mark', cx: q.x, cy: q.y, rx: q.s * 0.42, ry: q.s * 0.2 })) e.setAttribute(k, v);
    e.addEventListener('animationend', () => e.remove()); marks.append(e);
  };
  const frame = (now) => {
    if (!svg.isConnected) { raf = 0; return; }
    if (!t0) { t0 = now; prev = now; }
    let t = (now - t0) / 1000;
    while (i < segs.length && t >= segs[i].T) {
      t -= segs[i].T; t0 += segs[i].T * 1000;
      if (!segs[i].roll && segs[i].b[2] === 0) mark(segs[i].b);
      i++;
    }
    const done = i >= segs.length, g = segs[Math.min(i, segs.length - 1)], k = done ? 1 : t / g.T;
    const e = g.roll ? 1 - (1 - k) ** 2 : k;
    const p = [g.a[0] + (g.b[0] - g.a[0]) * e, g.a[1] + (g.b[1] - g.a[1]) * e, g.roll || done ? 0 : Math.max(0, g.a[2] + g.vz * t - (G * t * t) / 2)];
    const q = project(p), f = project([p[0], p[1], 0]), size = 0.07 * (q.s / project(REST).s);
    spin += (now - prev) * (g.roll ? 0.35 * (1 - k) : 0.55); prev = now;
    ball.setAttribute('transform', `translate(${q.x.toFixed(2)} ${(q.y - 107 * size).toFixed(2)}) scale(${size.toFixed(4)}) rotate(${spin.toFixed(1)})`);
    const lift = Math.min(1, p[2] / 3);
    shadow.setAttribute('cx', f.x.toFixed(2)); shadow.setAttribute('cy', f.y.toFixed(2));
    shadow.setAttribute('rx', (112 * size * (1 + lift * 0.5)).toFixed(2)); shadow.setAttribute('ry', (50 * size * (1 + lift * 0.5)).toFixed(2));
    shadow.style.opacity = (1 - lift * 0.65).toFixed(2);
    const layer = p[1] > 0 ? far : near;
    if (ball.parentNode !== layer) layer.append(trail, ball);
    if (!g.roll) tail.push(`${q.x.toFixed(1)} ${(q.y - 107 * size).toFixed(1)}`);
    if (tail.length > 16 || g.roll) tail.shift();
    trail.setAttribute('d', tail.length > 1 ? 'M' + tail.join('L') : '');
    raf = done ? 0 : requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
