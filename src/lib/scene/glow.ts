import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3 } from 'three';
import type { IUniform } from 'three';
import { glowFragment, glowVertex } from './glsl';

const points = (count: number, uniforms: Record<string, IUniform>) => {
  const g = new BufferGeometry(), position = new BufferAttribute(new Float32Array(count * 3), 3), glow = new BufferAttribute(new Float32Array(count * 4), 4), size = new BufferAttribute(new Float32Array(count), 1);
  g.setAttribute('position', position); g.setAttribute('aGlow', glow); g.setAttribute('aSize', size);
  const m = new ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment, uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const mesh = new Points(g, m); mesh.frustumCulled = false; return { mesh, position, glow, size, dispose() { g.dispose(); m.dispose(); } };
};

// Colour and size for each kind of lamp in scene/build.py
const kinds: Record<number, [string, number]> = { 0: ['#ffb067', 1.5], 1: ['#ffc98a', 0.55], 2: ['#ffd9ac', 1.4], 4: ['#ff3a24', 1.6], 7: ['#ffc07c', 0.85], 8: ['#ffe2bd', 0.95], 9: ['#fff1d6', 3.4] };

/** Every street lamp, string light and bridge light in the city. */
export function createLamps(rows: number[][], uniforms: Record<string, IUniform>) {
  const p = points(rows.length, uniforms), c = new Color();
  rows.forEach(([x, y, z, kind], i) => {
    const [colour, size] = kinds[kind] ?? kinds[0]; c.set(colour);
    p.position.setXYZ(i, x, y, z); p.glow.setXYZW(i, c.r, c.g, c.b, (Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1 * 0.5 + 0.5); p.size.setX(i, size);
  });
  return p;
}

/** The nightly show over the bay. */
export function createFireworks(uniforms: Record<string, IUniform>) {
  const SHELLS = 5, SPARKS = 110, p = points(SHELLS * SPARKS, uniforms), palette = ['#ffb066', '#ff6b57', '#ffe3b0', '#7fd7ff', '#c79bff'], c = new Color();
  const dirs = Array.from({ length: SPARKS }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.86 + 0.14 * Math.sin(i * 7.7)); });
  const rand = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  p.size.array.fill(1.5); p.size.needsUpdate = true;
  return {
    ...p,
    update(time: number, on: boolean) {
      p.mesh.visible = on; if (!on) return;
      for (let s = 0; s < SHELLS; s++) {
        const period = 5.2, t0 = time + s * 1.31, n = Math.floor(t0 / period) * 7 + s, t = t0 % period, rise = 1.15;
        const x = -64 + rand(n) * 34, top = 17 + rand(n + 0.3) * 9, z = -14 - rand(n + 0.6) * 16, spread = 6 + rand(n + 0.8) * 3.5;
        c.set(palette[Math.floor(rand(n + 0.9) * palette.length)]);
        for (let i = 0; i < SPARKS; i++) {
          const k = s * SPARKS + i, d = dirs[i];
          if (t < rise) { const u = t / rise, lag = Math.max(0, u - i * 0.012); p.position.setXYZ(k, x, top * (1 - (1 - lag) ** 2), z); const f = i < 10 ? (1 - i / 10) * 0.8 : 0; p.glow.setXYZW(k, 1 * f, 0.7 * f, 0.4 * f, 0); continue; }
          const u = t - rise, r = spread * (1 - Math.exp(-u * 2.3)), fade = Math.max(0, 1 - u / 2.6) ** 1.6 * (u > 1.2 ? 0.65 + 0.35 * Math.sin(u * 30 + i * 2.1) : 1);
          p.position.setXYZ(k, x + d.x * r, top + d.y * r - u * u * 0.75, z + d.z * r); p.glow.setXYZW(k, c.r * fade * 1.5, c.g * fade * 1.5, c.b * fade * 1.5, 0);
        }
      }
      p.position.needsUpdate = p.glow.needsUpdate = true;
    }
  };
}
