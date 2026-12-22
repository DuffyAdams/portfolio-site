import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';
import type { IUniform } from 'three';
import { terrainFragment, terrainVertex } from './glsl';

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t;
}
const ridges = (x: number, y: number) => { let a = 0.55, sum = 0, carry = 1; for (let k = 0; k < 5; k++) { const n = (1 - Math.abs(2 * noise(x + k * 7.3, y - k * 3.1) - 1)) ** 2; sum += a * n * carry; carry = 0.35 + 0.65 * n; a *= 0.5; const t = x; x = x * 1.62 + y * 1.18; y = y * 1.62 - t * 1.18; } return sum; };

const EDGE = 130, BACK = -135; // the modelled city fills |x| < EDGE down to z = BACK

/** Ground height around the city: suburbs, foothills, then the Cuyamacas. Point Loma guards the harbour mouth. */
export function ground(x: number, z: number) {
  const wander = 12 * (noise(x * 0.03 + 9, z * 0.03) - 0.5);
  const coast = x < -EDGE ? -47 + (x + EDGE) * 0.12 : x > EDGE ? -2 + (x - EDGE) * 0.2 : BACK + 400;
  const land = smooth(-1, 9, Math.min(coast - z + (Math.abs(x) > EDGE ? wander * smooth(0, 20, Math.abs(x) - EDGE) : 0), x + 262 + wander * 2 + Math.max(0, -z - 160) * 0.5));
  const away = Math.hypot(Math.max(0, Math.abs(x) - EDGE), Math.max(0, BACK - z));
  const hills = 5 * smooth(8, 90, away) * noise(x * 0.028, z * 0.028) ** 2, mountains = 46 * smooth(70, 330, away) * ridges(x * 0.0066 + 3.7, z * 0.0066 + 1.9);
  let h = land > 0 ? -3 + (3 + Math.min(0.12, away * 0.03) + hills + mountains) * land : -3;
  // Point Loma, a long flat ridge running out to sea
  const along = Math.max(0, Math.min(1, (z + 80) / 115)), d = Math.hypot(x + 212 - along * 24, z - (-80 + along * 115));
  h = Math.max(h, -3 + (8.6 - 2 * along + 1.6 * noise(x * 0.09, z * 0.09)) * smooth(17, 5, d));
  // the Coronado Islands, out past the surf
  for (const [ix, iz, r, top] of [[-238, 262, 19, 9.5], [-214, 282, 11, 6]]) h = Math.max(h, -3 + top * smooth(r, 0, Math.hypot(x - ix, (z - iz) * 1.3)) * (0.75 + 0.5 * noise(x * 0.16, z * 0.16)));
  return h;
}

/** Lines that get further apart with distance. */
const spread = (from: number, to: number, n: number, power = 1.5) => Array.from({ length: n }, (_, i) => from + (to - from) * ((i + 1) / n) ** power);

export function createTerrain(uniforms: Record<string, IUniform>, small: boolean) {
  const f = small ? 0.62 : 1, k = (n: number) => Math.round(n * f), at: number[] = [], normal: number[] = [], index: number[] = [];
  const patch = (xs: number[], zs: number[]) => {
    const base = at.length / 3, w = xs.length, h = xs.map((x) => zs.map((z) => ground(x, z)));
    zs.forEach((z, j) => xs.forEach((x, i) => {
      at.push(x, h[i][j], z); const e = 1.6, nx = ground(x - e, z) - ground(x + e, z), nz = ground(x, z - e) - ground(x, z + e), l = Math.hypot(nx, 2 * e, nz); normal.push(nx / l, (2 * e) / l, nz / l);
    }));
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) {
      const inside = xs[i] >= -EDGE && xs[i + 1] <= EDGE && zs[j + 1] <= zs[j] && zs[j + 1] >= BACK;
      if (inside || Math.max(h[i][j], h[i + 1][j], h[i][j + 1], h[i + 1][j + 1]) < -0.4) continue;
      const a = base + j * w + i; index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  };
  patch([...spread(-EDGE, -560, k(44), 1.35).reverse(), ...Array.from({ length: k(44) + 1 }, (_, i) => -EDGE + (2 * EDGE * i) / k(44)), ...spread(EDGE, 640, k(46), 1.35)], [...spread(BACK, 130, k(34), 1).reverse(), BACK, ...spread(BACK, -600, k(74), 1.4)]);
  patch(Array.from({ length: 22 }, (_, i) => -262 + i * 3), Array.from({ length: 18 }, (_, i) => 292 - i * 3));
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('normal', new Float32BufferAttribute(normal, 3)); g.setIndex(index);
  const m = new ShaderMaterial({ vertexShader: terrainVertex, fragmentShader: terrainFragment, uniforms }), mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1;
  return { mesh, dispose() { g.dispose(); m.dispose(); } };
}

/** Street lights and porches running out to the foothills, as x, y, z and the lamp kinds in glow.ts. */
export function suburbLights(count: number) {
  const rows: number[][] = [];
  for (let i = 0; rows.length < count && i < count * 6; i++) {
    const west = i % 5 === 0, a = hash(i, 1), b = hash(i, 2); let x = west ? -130 - 105 * a : -125 + 330 * a, z = west ? -52 - 150 * b : -110 - 185 * b ** 1.6 + (x > 130 ? 80 * hash(i, 5) : 0);
    // Most sit along a street grid, so rows of light run off into the distance.
    if (hash(i, 3) < 0.92) { if (hash(i, 4) < 0.5) x = Math.round(x / 13) * 13; else z = Math.round(z / 10) * 10; }
    const h = ground(x, z); if (h < -0.02 || h > 7 || hash(i, 6) < h / 9) continue;
    const c = hash(i, 7); rows.push([x, h + 0.7, z, c < 0.68 ? 20 : c < 0.9 ? 21 : 22]);
  }
  return rows;
}
