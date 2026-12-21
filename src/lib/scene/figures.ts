import { BufferAttribute, BufferGeometry, DataTexture, FloatType, FrontSide, Group, Mesh, NearestFilter, RGBAFormat, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { IUniform } from 'three';
import { DETAIL } from './crowd';
import { figureFragment, figureVertex } from './glsl';
import { loadPacked } from './load';

type Entry = { name: string; seconds: number; frames: number; count: number; triangles: number; lo: number; hi: number; nor: number; index: number; colour: number };
const SCALE = 1.62;
const turn: Record<string, number> = { jerk: 0.25, curl: 0.55, pushup: Math.PI / 2, pullup: -0.25, squat: 0.7 };

/** The clay figures from FLEX, doing real reps on the beach. Data comes from scene/figures.mjs. */
export async function loadFigures(url: string, stands: Record<string, [number, number, number]>, shared: Record<string, IUniform>) {
  const { data, meta, base } = await loadPacked<{ scale: number; figures: Entry[] }>(url);
  const group = new Group(), trash: { dispose(): void }[] = [];
  const figures = meta.figures.map((f) => {
    const n = f.count * f.frames, lo = new Uint8Array(data, base + f.lo, n * 3), hi = new Uint8Array(data, base + f.hi, n * 3), nor = new Uint8Array(data, base + f.nor, n * 2);
    const texels = new Float32Array(n * 4);
    for (let v = 0; v < f.count; v++) {
      let a = 0, b = 0; const p = [0, 0, 0];
      for (let k = 0; k < f.frames; k++) {
        const o = (k * f.count + v) * 4;
        for (let c = 0; c < 3; c++) { const i = (c * f.count + v) * f.frames + k; p[c] += ((lo[i] | (hi[i] << 8)) << 16) >> 16; texels[o + c] = p[c] / meta.scale; }
        const i = v * f.frames + k; a = (a + nor[i]) & 255; b = (b + nor[n + i]) & 255; texels[o + 3] = a * 256 + b;
      }
    }
    const frames = new DataTexture(texels, f.count, f.frames, RGBAFormat, FloatType); frames.minFilter = frames.magFilter = NearestFilter; frames.needsUpdate = true;
    const g = new BufferGeometry();
    // Positions live in the texture; this attribute only tells three.js how many vertices there are.
    g.setAttribute('position', new BufferAttribute(new Int8Array(f.count * 4), 4, true));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(data, base + f.colour, f.count * 3), 3, true)); g.setIndex(new BufferAttribute(new Uint16Array(data, base + f.index, f.triangles), 1));
    const [x, y, z] = stands[f.name], own = { uFrames: { value: frames }, uFrame: { value: new Vector2() }, uMix: { value: 0 }, uScale: { value: SCALE }, uGround: { value: y + 0.012 }, uLamp: { value: 1 }, uSunAt: { value: (shared.uSun.value as Vector3) } };
    const make = (flat: number) => {
      const m = new ShaderMaterial({ vertexShader: figureVertex, fragmentShader: figureFragment, side: FrontSide, transparent: !!flat, uniforms: { ...shared, ...own, uFlat: { value: flat } }, polygonOffset: !!flat, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.position.set(x, y, z); mesh.rotation.y = turn[f.name] ?? 0; if (flat) mesh.layers.set(DETAIL); group.add(mesh); trash.push(m); return mesh;
    };
    make(0); if (y < 1) make(1); // no shadow for the two standing on the letters
    trash.push(g, frames);
    return { f, own };
  });
  return {
    group,
    update(time: number) {
      figures.forEach(({ f, own }, i) => { const t = ((time / f.seconds + i * 0.23) % 1) * f.frames, k = Math.floor(t); own.uFrame.value.set(k, (k + 1) % f.frames); own.uMix.value = t - k; });
    },
    dispose() { trash.forEach((x) => x.dispose()); }
  };
}
