// Turns reps from FLEX's own figure engine into animated meshes for the beach gym.
// CHROME=... node scene/figures.mjs <path to FLEX-app>   writes static/scene/flex.bin
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';

const reps = [['jerk', 'clean-and-jerk-barbell', 52], ['curl', 'biceps-curl-dumbbell', 20], ['pushup', 'push-up', 20], ['pullup', 'pull-up', 24], ['squat', 'back-squat-barbell', 26]];
const engine = readFileSync(`${process.argv[2]}/src/lib/figure/figureEngine.generated.js`, 'utf8')
  .replace('  return {\n    get failed()', '  return {\n    partsAt: (p) => { phase = p; return figure(p).parts; }, joined: joinedBody, inBody: inJoinedBody,\n    get failed()');
const server = createServer((q, r) => { r.setHeader('content-type', q.url === '/' ? 'text/html' : 'text/javascript'); r.end(q.url === '/' ? '<body>' : engine); }).listen(8931);
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.error(e.message)); await page.goto('http://localhost:8931/');

const out = await page.evaluate(async (reps) => {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); }, mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const v3 = (f, i) => [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]];
  const segment = (p, a, b) => { const pa = sub(p, a), ba = sub(b, a), h = clamp(dot(pa, ba) / Math.max(dot(ba, ba), 1e-10), 0, 1); return len(sub(pa, mul(ba, h))); };
  const bez = (A, B, C, t) => add(add(mul(A, (1 - t) ** 2), mul(B, 2 * t * (1 - t))), mul(C, t * t));
  const smin = (a, b, k) => { if (k <= 1e-5) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // The engine's body distance field, from its fragment shader.
  function field(j) {
    const TA = j.shape.a, TB = j.T.points[1], R = j.R, L = len(sub(TB, TA)), ax = norm(sub(TB, TA)), sq = j.T.squash;
    const line = (f, i) => { const q = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => v3(f, i + k)), pts = [q[0], q[1]]; for (let k = 1; k < 7; k++) pts.push(bez(q[1], q[2], q[3], k / 7)); pts.push(q[3], q[4]); for (let k = 1; k < 7; k++) pts.push(bez(q[4], q[5], q[6], k / 7)); pts.push(q[6], q[7]); return pts; };
    const legs = [line(j.legPoints, 0), line(j.legPoints, 8)], arms = j.armsOn ? [line(j.armPoints, 0), line(j.armPoints, 8)] : [];
    const poly = (p, l, r) => { let d = 1e9; for (let i = 0; i + 1 < l.length; i++) d = Math.min(d, segment(p, l[i], l[i + 1])); return d - r; };
    const ellipsoid = (p, r) => { const k0 = Math.hypot(p[0] / r[0], p[1] / r[1], p[2] / r[2]), k1 = Math.hypot(p[0] / r[0] ** 2, p[1] / r[1] ** 2, p[2] / r[2] ** 2); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(...r); };
    const torso = (p) => {
      const q = sub(p, TA), a = dot(q, ax), x = dot(q, j.x), z = dot(q, j.z); if (a > L) return ellipsoid([x, z, a - L], [R, R * sq, R]);
      const s = clamp(a / L, 0, 1), k = s * s * (3 - 2 * s), r = R * (j.shape.taper + (1 - j.shape.taper) * k), depth = R * j.shape.taper * j.shape.squashBottom * (1 - k) + R * sq * k, n = j.shape.square * (1 - k) + 2 * k;
      let m = ((Math.abs(x) / r) ** n + (Math.abs(z) / depth) ** n) ** (1 / n); const cap = R * j.shape.taper * j.shape.seat; if (a < 0) m = Math.hypot(m, a / cap);
      const lo = Math.min(cap, depth), hi = Math.min(r, depth), w = smooth(0, 0.12, a); return (m - 1) * (lo * (1 - w) + hi * w);
    };
    const flat = (p, a, b, up, r, s) => { const pa = sub(p, a), ba = sub(b, a), h = clamp(dot(pa, ba) / Math.max(dot(ba, ba), 1e-10), 0, 1), q = sub(pa, mul(ba, h)), v = dot(q, up); return (Math.hypot(len(sub(q, mul(up, v))), v / s) - r) * s; };
    const ends = (on, pts, ups, r, s) => [0, 1].filter((i) => on[i] > 0.5).map((i) => ({ a: v3(pts, i * 2), b: v3(pts, i * 2 + 1), up: v3(ups, i), r, s }));
    const feet = ends(j.footOn, j.footPoints, j.footUp, j.footR || 0.05, j.footSquash), hands = ends(j.handOn, j.handPoints, j.handUp, j.handR, j.handSquash);
    const d = (p) => {
      let l = Math.min(poly(p, legs[0], j.legR), poly(p, legs[1], j.legR)); if (feet.length) l = smin(l, Math.min(...feet.map((f) => flat(p, f.a, f.b, f.up, f.r, f.s))), 0.025);
      let v = smin(torso(p), l, j.blend);
      if (arms.length) { let a = Math.min(poly(p, arms[0], j.armR), poly(p, arms[1], j.armR)); if (hands.length) a = smin(a, Math.min(...hands.map((f) => flat(p, f.a, f.b, f.up, f.r, f.s))), 0.018); v = smin(v, a, j.armBlend); }
      return v;
    };
    return { d, legs, arms, feet, hands, TA, TB };
  }

  const colours = { clay: [239, 230, 219], rubber: [40, 41, 46], iron: [58, 60, 66], metal: [205, 208, 212], dark: [36, 38, 43], frame: [228, 226, 220], flex: [28, 111, 224] };
  const { createFigureEngine } = await import('/engine.js'); const e = createFigureEngine(document.createElement('canvas')); e.setWeights({ unit: 'lb', barbellLb: 225, dumbbellLb: 45 });
  const results = [];
  for (const [name, id, frames] of reps) {
    if (!e.select(id)) throw new Error(`no exercise ${id}`);
    e.draw(0, 64, 64);
    const index = [], colour = [], P = [], N = [], frameRef = {}; let total = 0;
    for (let f = 0; f < frames; f++) {
      const parts = e.partsAt(f / frames), j = e.joined(parts), F = field(j), pos = [], nor = [];
      const first = f === 0, grid = (rings, closedStart, closedEnd) => { // rings: arrays of {p, n}
        const base = pos.length / 3, M = rings[0].length; rings.forEach((r) => r.forEach((v) => { pos.push(...v.p); nor.push(...v.n); }));
        if (first) for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < M; k++) { const a = base + i * M + k, b = base + i * M + (k + 1) % M; index.push(a, b, a + M, b, b + M, a + M); }
      };
      const paint = (c) => { if (first) while (colour.length < pos.length) colour.push(...c); };
      // Sideways direction for a tube, carried from frame to frame so the mesh never spins.
      const side = (key, t) => { let r = frameRef[key] ?? (Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]); r = norm(sub(r, mul(t, dot(r, t)))); frameRef[key] = r; return r; };
      const grad = (p) => { const h = 0.001; return norm([F.d([p[0] + h, p[1], p[2]]) - F.d([p[0] - h, p[1], p[2]]), F.d([p[0], p[1] + h, p[2]]) - F.d([p[0], p[1] - h, p[2]]), F.d([p[0], p[1], p[2] + h]) - F.d([p[0], p[1], p[2] - h])]); };
      const shoot = (c, u, r, reach) => { let s = r * 0.4; for (let i = 0; i < 60 && s < reach; i++) { const d = F.d(add(c, mul(u, s))); if (d > -2e-4) break; s += Math.max(-d * 0.95, 0.0015); } if (s >= reach) s = r * 0.8; const p = add(c, mul(u, s)); return { p, n: grad(p) }; };
      const wrap = (key, line, r, M, reach, start, end) => {
        const tan = line.map((p, i) => norm(sub(line[Math.min(i + 1, line.length - 1)], line[Math.max(i - 1, 0)]))); let x = side(key, tan[0]); const rings = [];
        const dome = (c, t, x, z, sign) => [[0.35, 0.94], [0.75, 0.66], [0.97, 0.24], [1, 0.001]].map(([along, out]) => Array.from({ length: M }, (_, k) => { const a = (k / M) * 2 * Math.PI, u = norm(add(mul(t, along * sign), mul(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), out))); return shoot(c, u, r, reach); }));
        line.forEach((c, i) => {
          x = norm(sub(x, mul(tan[i], dot(x, tan[i])))); const z = cross(tan[i], x);
          if (i === 0 && start) rings.push(...dome(c, tan[0], x, z, -1).reverse());
          rings.push(Array.from({ length: M }, (_, k) => { const a = (k / M) * 2 * Math.PI; return shoot(c, add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), r, reach); }));
          if (i === line.length - 1 && end) rings.push(...dome(c, tan[i], x, z, 1));
        });
        grid(rings); paint(colours.clay);
      };
      const thin = (l) => l.filter((_, i) => ![3, 5, 7, 11, 13, 15].includes(i)); // fewer rings than the distance field uses
      wrap('torso', [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1].map((t) => mix(F.TA, F.TB, t)), j.R * 0.6, 18, j.R * 1.35, true, true);
      F.legs.forEach((l, i) => wrap('leg' + i, thin(l), j.legR, 12, j.legR * 1.9, false, true)); F.arms.forEach((l, i) => wrap('arm' + i, thin(l), j.armR, 10, j.armR * 1.9, false, true));
      [...F.feet, ...F.hands].forEach((q, i) => wrap('end' + i, [q.a, mix(q.a, q.b, 0.5), q.b], q.r * q.s, 10, q.r * 1.7, true, true));
      parts.forEach((item, n) => {
        if (e.inBody(j, item)) return;
        const [a, b] = item.points, r = item.radii[0], c = colours[item.material] ?? colours.metal;
        let t = sub(b, a); t = len(t) > 1e-6 ? norm(t) : [0, 1, 0]; const x = side('p' + n, t), z = cross(t, x);
        if (item.role === 'head') {
          const M = 20, rings = []; for (let i = 0; i <= 12; i++) { const la = -Math.PI / 2 + (Math.PI * i) / 12, o = i < 6 ? a : b; rings.push(Array.from({ length: M }, (_, k) => { const an = (k / M) * 2 * Math.PI, n = add(mul(t, Math.sin(la)), mul(add(mul(x, Math.cos(an)), mul(z, Math.sin(an))), Math.cos(la) + 1e-4)); return { p: add(o, mul(n, r)), n: norm(n) }; })); }
          grid(rings); paint(c); return;
        }
        const plate = item.lathe?.kind === 'plate', M = plate ? 28 : item.lathe ? 14 : 8, h = item.lathe?.h ?? 0, o0 = plate || item.lathe ? sub(mix(a, b, 0.5), mul(t, h / 2)) : a, o1 = plate || item.lathe ? add(mix(a, b, 0.5), mul(t, h / 2)) : b;
        const ring = (o, rad, nn) => Array.from({ length: M }, (_, k) => { const an = (k / M) * 2 * Math.PI, u = add(mul(x, Math.cos(an)), mul(z, Math.sin(an))); return { p: add(o, mul(u, rad)), n: nn ?? u }; });
        grid([ring(o0, r), ring(o1, r)]); paint(c);
        if (plate) { for (const [o, s] of [[o0, -1], [o1, 1]]) { const q = [[r, c], [r * 0.93, c], [r * 0.93, colours.flex], [r * 0.87, colours.flex], [r * 0.87, c], [0.001, c]]; for (let i = 0; i < 6; i += 2) { const rs = [ring(add(o, mul(t, s * 0.001)), q[i][0], mul(t, s)), ring(add(o, mul(t, s * 0.001)), q[i + 1][0], mul(t, s))]; grid(s > 0 ? rs : rs.reverse()); paint(q[i][1]); } } }
        else { grid([ring(o0, 0.0005, mul(t, -1)), ring(o0, r, mul(t, -1))]); grid([ring(o1, r, t), ring(o1, 0.0005, t)]); paint(c); }
      });
      if (first) total = pos.length / 3; else if (pos.length / 3 !== total) throw new Error(`${id}: ${pos.length / 3} vertices at frame ${f}, expected ${total}`);
      P.push(pos); N.push(nor);
    }
    // Make every triangle face the way its normals point.
    for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i], index[i + 1], index[i + 2]], g = (k) => v3(P[0], k), n = cross(sub(g(b), g(a)), sub(g(c), g(a))), m = add(add(v3(N[0], a), v3(N[0], b)), v3(N[0], c)); if (dot(n, m) < 0) { index[i + 1] = c; index[i + 2] = b; } }
    let low = 1e9; P.forEach((p) => { for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]); });
    results.push({ name, seconds: e.seconds(), frames, count: total, low, index, colour, P, N });
  }
  return results;
}, reps);
await browser.close(); server.close();

// Positions as int16 steps between frames and normals as two bytes, laid out so gzip can shrink them.
const SCALE = 8000, chunks = []; let at = 0; const put = (typed) => { const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), start = at; chunks.push(b); at += b.length; if (at % 4) { chunks.push(Buffer.alloc(4 - (at % 4))); at += 4 - (at % 4); } return start; };
const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s; if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; return [Math.round((u * 0.5 + 0.5) * 255), Math.round((v * 0.5 + 0.5) * 255)]; };
const meta = out.map((f) => {
  const lo = new Uint8Array(f.count * 3 * f.frames), hi = new Uint8Array(lo.length), nor = new Uint8Array(f.count * 2 * f.frames); let n = 0;
  for (let c = 0; c < 3; c++) for (let v = 0; v < f.count; v++) { let last = 0; for (let k = 0; k < f.frames; k++) { const q = Math.round((f.P[k][v * 3 + c] - (c === 1 ? f.low : 0)) * SCALE), d = (q - last + 65536) & 65535; lo[n] = d & 255; hi[n++] = d >> 8; last = q; } }
  for (let v = 0; v < f.count; v++) { let a = 0, b = 0; for (let k = 0; k < f.frames; k++) { const [x, y] = oct(f.N[k][v * 3], f.N[k][v * 3 + 1], f.N[k][v * 3 + 2]), i = v * f.frames + k; nor[i] = (x - a) & 255; nor[f.count * f.frames + i] = (y - b) & 255; a = x; b = y; } }
  return { name: f.name, seconds: +f.seconds.toFixed(3), frames: f.frames, count: f.count, triangles: f.index.length, lo: put(lo), hi: put(hi), nor: put(nor), index: put(new Uint16Array(f.index)), colour: put(new Uint8Array(f.colour)) };
});
let head = JSON.stringify({ scale: SCALE, figures: meta }); head += ' '.repeat((4 - (head.length % 4)) % 4); const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const file = gzipSync(Buffer.concat([size, Buffer.from(head), ...chunks]), { level: 9 }); writeFileSync(new URL('../static/scene/flex.bin', import.meta.url), file);
console.log(meta.map((m) => `${m.name}: ${m.count} vertices, ${m.frames} frames, ${m.seconds}s`).join('\n'), `\n${(file.length / 1024) | 0} KB`);
