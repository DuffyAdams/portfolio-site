import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { IUniform } from 'three';
import { burstVertex, glowFragment, glowVertex } from './glsl';

const points = (count: number, uniforms: Record<string, IUniform>) => {
  const g = new BufferGeometry(), position = new BufferAttribute(new Float32Array(count * 3), 3), glow = new BufferAttribute(new Float32Array(count * 4), 4), size = new BufferAttribute(new Float32Array(count), 1);
  g.setAttribute('position', position); g.setAttribute('aGlow', glow); g.setAttribute('aSize', size);
  const m = new ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment, uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const mesh = new Points(g, m); mesh.frustumCulled = false; return { mesh, position, glow, size, dispose() { g.dispose(); m.dispose(); } };
};

// Colour and size for each kind of lamp in scene/build.py
const kinds: Record<number, [string, number]> = { 0: ['#ffb067', 1.5], 1: ['#ffc98a', 0.55], 2: ['#ffd9ac', 1.4], 4: ['#ff3a24', 1.6], 7: ['#ffc07c', 0.85], 8: ['#ffe2bd', 0.95], 9: ['#fff1d6', 3.4], 10: ['#ffe9c0', 0.34], 11: ['#ffb8c8', 0.8], 14: ['#ffb067', 1.15], 15: ['#ffcf94', 0.3], 20: ['#ffb873', 1.25], 21: ['#fff0d8', 1.1], 22: ['#ff8a5a', 1] };

/** Every street lamp, string light and bridge light in the city. */
export function createLamps(rows: number[][], uniforms: Record<string, IUniform>) {
  const p = points(rows.length, uniforms), c = new Color();
  rows.forEach(([x, y, z, kind], i) => {
    const [colour, size] = kinds[kind] ?? kinds[0]; c.set(colour);
    p.position.setXYZ(i, x, y, z); p.glow.setXYZW(i, c.r, c.g, c.b, (Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1 * 0.5 + 0.5); p.size.setX(i, size);
  });
  return p;
}

/** The nightly show over the bay. JavaScript only picks the shells; the shader flies every spark. */
export function createFireworks(uniforms: Record<string, IUniform>, small: boolean) {
  const SHELLS = small ? 4 : 6, SPARKS = small ? 90 : 150, TRAIL = small ? 7 : 16, n = SHELLS * SPARKS * TRAIL, PERIOD = 6.4, RISE = 1.25;
  const palette = [['#ffb066', '#ff5a3c'], ['#ff6b8f', '#ffe3b0'], ['#ffe3b0', '#7fd7ff'], ['#7fd7ff', '#c79bff'], ['#c79bff', '#ff8fc0'], ['#9df0b4', '#ffe08a']], gold = ['#ffd68a', '#ff9a3c'], c = new Color();
  const spark = new Float32Array(n * 4), shell = new Float32Array(n), trail = new Float32Array(n), rand = (x: number) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let s = 0, k = 0; s < SHELLS; s++) for (let i = 0; i < SPARKS; i++) {
    const y = 1 - (2 * (i + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = i * 2.39996 + s;
    for (let j = 0; j < TRAIL; j++, k++) { spark.set([Math.cos(a) * r, y, Math.sin(a) * r, (i + 0.5) / SPARKS], k * 4); shell[k] = s; trail[k] = j / TRAIL; }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSpark', new BufferAttribute(spark, 4)); g.setAttribute('aShell', new BufferAttribute(shell, 1)); g.setAttribute('aTrail', new BufferAttribute(trail, 1));
  const list = () => Array.from({ length: SHELLS }, () => new Vector4()), own = { uShell: { value: list() }, uHot: { value: list() }, uCool: { value: list() } };
  const m = new ShaderMaterial({ vertexShader: burstVertex, fragmentShader: glowFragment, defines: { SHELLS, SPARKS }, uniforms: { ...uniforms, ...own }, transparent: true, blending: AdditiveBlending, depthWrite: false }), mesh = new Points(g, m); mesh.frustumCulled = false; mesh.visible = false;
  const flash = uniforms.uFlash.value as Color, flashAt = uniforms.uFlashAt.value as Vector3;
  return {
    mesh,
    update(time: number, on: boolean) {
      mesh.visible = on; flash.setRGB(0, 0, 0); if (!on) return;
      let brightest = 0;
      for (let s = 0; s < SHELLS; s++) {
        const t0 = time + s * (PERIOD / SHELLS) * 1.07, turn = Math.floor(t0 / PERIOD) * 7 + s, t = t0 % PERIOD, pick = rand(turn + 0.2), kind = pick < 0.5 ? 0 : pick < 0.78 ? 1 : 2;
        const [hot, cool] = kind === 1 ? gold : palette[Math.floor(rand(turn + 0.9) * palette.length)];
        const place = own.uShell.value[s].set(-70 + rand(turn) * 44, 17 + rand(turn + 0.3) * 11, -14 - rand(turn + 0.6) * 18, t);
        c.set(cool); own.uCool.value[s].set(c.r, c.g, c.b, kind); c.set(hot); own.uHot.value[s].set(c.r, c.g, c.b, (6.5 + rand(turn + 0.8) * 4.5) * (kind === 1 ? 1.15 : 1));
        const glow = t > RISE ? Math.exp(-(t - RISE) * 3.2) * Math.min(1, (t - RISE) * 30) : 0; flash.r += c.r * glow * 0.75; flash.g += c.g * glow * 0.75; flash.b += c.b * glow * 0.75;
        if (glow > brightest) { brightest = glow; flashAt.set(place.x, place.y, place.z); }
      }
    },
    dispose() { g.dispose(); m.dispose(); }
  };
}
