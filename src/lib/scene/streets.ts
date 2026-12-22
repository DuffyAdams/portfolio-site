import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points, ShaderMaterial } from 'three';
import type { IUniform } from 'three';
import { DETAIL } from './crowd';
import { beamVertex, glowFragment, propFragment, rideVertex } from './glsl';

const paint = ['#f3f1ec', '#d8d9db', '#2d3036', '#9ea3a8', '#8b2d27', '#f3f1ec', '#2c4a6d', '#c08a3e', '#5f7160'];
// Places where a building or the ballpark sits across the street grid, as x0, z0, x1, z1.
const blocked = [[-28, -74, -20.5, -66], [-20, -69, -14.4, -63], [-1, -80.4, 6.2, -74.6], [16.8, -58.6, 24.6, -54.4], [36.6, -67, 53.6, -50.4], [-10, -52, 13, -40]];

/** Cars that go one block on green and wait on red. The graphics card works out where each one is, so hundreds cost nothing to update. */
export function createStreets(car: BufferGeometry, uniforms: Record<string, IUniform>, count: number) {
  const rows: { road: number[]; ride: number[]; order: number }[] = []; let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const street = (from: number, blocks: number, pitch: number, cross: number, flat: boolean) => {
    const free = (k: number) => { const a = from + k * pitch, b = a + pitch, [x0, z0, x1, z1] = flat ? [a, cross - 0.4, b, cross + 0.4] : [cross - 0.4, -b, cross + 0.4, -a]; return !blocked.some((r) => x0 < r[2] && x1 > r[0] && z0 < r[3] && z1 > r[1]) && !(x1 < -57 && z1 < -54 && z0 > -100); };
    for (let k = 0; k < blocks; ) {
      if (!free(k)) { k++; continue; }
      let n = k; while (n < blocks && free(n)) n++;
      const length = (n - k) * pitch, a = from + k * pitch, b = a + length;
      if (n - k > 1) for (const dir of [1, -1]) for (let j = 0; j < n - k; j++) for (let slot = 0; slot < 3; slot++) {
        const start = dir > 0 ? a : b, mid = flat ? Math.hypot((start + dir * j * pitch) * 0.8, cross + 62) : Math.hypot(cross * 0.8, start + dir * j * pitch - 62);
        if (random() > (slot ? 0.4 : 0.75) - mid * 0.004) continue;
        rows.push({ road: flat ? [start, cross + dir * 0.2, dir, 0] : [cross + dir * 0.2, -start, 0, -dir], ride: [j * pitch + pitch - 0.85 - slot * 0.56, pitch, length, flat ? 0 : 0.5], order: mid + random() * 30 });
      }
      k = n;
    }
  };
  for (let j = 0; j < 15; j++) street(-84.5, 29, 6, -(52.8 + 5 * j), true);
  for (let i = 0; i < 30; i++) { const x = -84.5 + 6 * i; street(52.8, 14, 5, x, false); }
  rows.sort((a, b) => a.order - b.order); rows.length = Math.min(rows.length, count);

  const n = rows.length, color = new Color(), road = new Float32Array(n * 4), ride = new Float32Array(n * 4), tint = new Float32Array(n * 4);
  rows.forEach((r, i) => { road.set(r.road, i * 4); ride.set(r.ride, i * 4); color.set(paint[i % paint.length]); tint.set([color.r, color.g, color.b, 0.5], i * 4); });
  const g = new InstancedBufferGeometry(); for (const k in car.attributes) if (k === 'position' || k === 'normal' || k === 'color') g.setAttribute(k, car.attributes[k]); g.setIndex(car.index); g.instanceCount = n;
  g.setAttribute('aRoad', new InstancedBufferAttribute(road, 4)); g.setAttribute('aRide', new InstancedBufferAttribute(ride, 4)); g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4));
  const material = new ShaderMaterial({ vertexShader: rideVertex, fragmentShader: propFragment, side: DoubleSide, uniforms: { ...uniforms, uWrap: { value: 0.15 }, uLeaf: { value: 0 } } });
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.layers.set(DETAIL);

  // head and tail lights: two points for each car
  const twice = (a: Float32Array) => { const out = new Float32Array(a.length * 2); for (let i = 0; i < n; i++) { out.set(a.subarray(i * 4, i * 4 + 4), i * 8); out.set(a.subarray(i * 4, i * 4 + 4), i * 8 + 4); } return new BufferAttribute(out, 4); };
  const p = new BufferGeometry(); p.setAttribute('position', new BufferAttribute(new Float32Array(n * 6), 3)); p.setAttribute('aRoad', twice(road)); p.setAttribute('aRide', twice(ride)); p.setAttribute('aEnd', new BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? -1 : 1)), 1));
  const beam = new ShaderMaterial({ vertexShader: beamVertex, fragmentShader: glowFragment, uniforms, defines: { RIDE: 1 }, transparent: true, blending: AdditiveBlending, depthWrite: false }), lights = new Points(p, beam); lights.frustumCulled = false; lights.layers.set(DETAIL);
  return { mesh, lights, /** keep only the busiest third */ thin() { g.instanceCount = Math.ceil(n / 3); p.setDrawRange(0, g.instanceCount * 2); }, dispose() { g.dispose(); material.dispose(); p.dispose(); beam.dispose(); } };
}

/** Head and tail lights for cars whose positions change every frame. Write x, y, z and the way each car faces, then call flush(). */
export function createBeams(count: number, uniforms: Record<string, IUniform>) {
  const g = new BufferGeometry(), position = new BufferAttribute(new Float32Array(count * 6), 3), facing = new BufferAttribute(new Float32Array(count * 6), 3);
  g.setAttribute('position', position); g.setAttribute('aDir', facing); g.setAttribute('aEnd', new BufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => (i % 2 ? -1 : 1)), 1));
  const m = new ShaderMaterial({ vertexShader: beamVertex, fragmentShader: glowFragment, uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false }), mesh = new Points(g, m); mesh.frustumCulled = false;
  return {
    mesh,
    set(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) { for (const k of [i * 2, i * 2 + 1]) { position.setXYZ(k, x, y, z); facing.setXYZ(k, dx, dy, dz); } },
    flush() { position.needsUpdate = facing.needsUpdate = true; },
    dispose() { g.dispose(); m.dispose(); }
  };
}
