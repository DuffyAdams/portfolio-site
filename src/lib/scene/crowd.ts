import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Material, PerspectiveCamera, Scene, Vector3 } from 'three';

export type Level = { geometry: BufferGeometry; /** used up to this distance from the camera */ until: number };
/** Layer for things too small to notice in the water's reflection. */
export const DETAIL = 1;
/** Layer only the reflection sees. */
export const MIRROR = 2;
type Options = { tints: string[]; spin?: boolean; radius: number; /** the simple model the water reflects, if any */ mirror?: BufferGeometry };

/**
 * Thousands of copies of a prop. Only the ones the camera can see are drawn, with a detailed
 * model up close and simpler ones further away. Rows are x, y, z, scale, sun, turn, lamplight.
 */
export function createCrowd(scene: Scene, levels: Level[], rows: number[][], material: Material, { tints, spin, radius, mirror }: Options) {
  const n = rows.length, matrices = new Float32Array(n * 16), tint = new Float32Array(n * 4), lamp = new Float32Array(n), dummy = new Object3D(), color = new Color(), paint = tints.map((t) => color.set(t).toArray());
  rows.forEach((r, i) => {
    dummy.position.set(r[0], r[1], r[2]); dummy.scale.setScalar(r[3]); dummy.rotation.set(0, spin ? r[0] * 7 : r[5] ?? 0, 0); dummy.updateMatrix(); dummy.matrix.toArray(matrices, i * 16);
    tint.set([...paint[i % paint.length], r[4] ?? 1], i * 4); lamp[i] = r[6] ?? 0;
  });
  const build = (geometry: BufferGeometry, layer: number) => {
    const g = geometry.clone(), mesh = new InstancedMesh(g, material, n), tints_ = new InstancedBufferAttribute(new Float32Array(n * 4), 4), lamps = new InstancedBufferAttribute(new Float32Array(n), 1);
    g.setAttribute('aTint', tints_); g.setAttribute('aLamp', lamps); mesh.frustumCulled = false; mesh.count = 0; mesh.layers.set(layer); scene.add(mesh);
    return { mesh, g, tints: tints_, lamps };
  };
  const sets = levels.map((l) => ({ ...build(l.geometry, DETAIL), until: l.until ** 2 })), echo = mirror && build(mirror, MIRROR), all = echo ? [...sets, echo] : sets;
  const put = (s: ReturnType<typeof build>, at: number, i: number) => { s.mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), at * 16); s.tints.array.set(tint.subarray(i * 4, i * 4 + 4), at * 4); s.lamps.array[at] = lamp[i]; };
  const m = new Matrix4(), last = new Matrix4();
  return {
    /** Picks what to draw. Works on the sides of the view only, so the water's reflection can share the result. */
    update(camera: PerspectiveCamera) {
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (m.equals(last)) return; last.copy(m);
      const e = m.elements, c = camera.position, wide = e[0] * e[0] + e[4] * e[4] + e[8] * e[8], pad = radius * Math.sqrt(wide) + radius;
      const counts = all.map(() => 0), spare = sets.length;
      for (let i = 0; i < n; i++) {
        const r = rows[i], x = r[0], y = r[1], z = r[2], w = e[3] * x + e[7] * y + e[11] * z + e[15];
        if (w < -radius || Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) > w + pad) continue;
        if (echo) put(echo, counts[spare]++, i);
        const d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2, k = sets.findIndex((s) => d < s.until); if (k < 0) continue;
        put(sets[k], counts[k]++, i);
      }
      all.forEach((s, k) => {
        s.mesh.count = counts[k]; s.mesh.visible = counts[k] > 0; if (!counts[k]) return;
        for (const [a, size] of [[s.mesh.instanceMatrix, 16], [s.tints, 4], [s.lamps, 1]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, counts[k] * size); a.needsUpdate = true; }
      });
    },
    dispose() { all.forEach((s) => { s.g.dispose(); s.mesh.dispose(); }); }
  };
}

/** Cuts a big baked mesh into square tiles, so tiles out of view are skipped. Each gets its own vertices: drivers can charge for a whole shared buffer on every draw. */
export function tiles(geometry: BufferGeometry, size: number) {
  const index = geometry.index!.array, p = geometry.attributes.position.array, groups = new Map<string, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], x = (p[a] + p[b] + p[c]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3, key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    let g = groups.get(key); if (!g) groups.set(key, (g = [])); g.push(index[i], index[i + 1], index[i + 2]);
  }
  const renamed = new Int32Array(geometry.attributes.position.count);
  return [...groups.values()].map((list) => {
    const g = new BufferGeometry(), used: number[] = []; renamed.fill(-1);
    const own = list.map((v) => (renamed[v] < 0 ? (renamed[v] = used.push(v) - 1) : renamed[v]));
    for (const k in geometry.attributes) {
      const { array, itemSize, normalized } = geometry.attributes[k] as BufferAttribute, part = new (array.constructor as Uint8ArrayConstructor)(used.length * itemSize);
      used.forEach((v, i) => { for (let c = 0; c < itemSize; c++) part[i * itemSize + c] = array[v * itemSize + c]; }); g.setAttribute(k, new BufferAttribute(part, itemSize, normalized));
    }
    g.setIndex(new BufferAttribute(used.length > 65535 ? new Uint32Array(own) : new Uint16Array(own), 1)); g.computeBoundingSphere(); return g;
  });
}

/** People strolling back and forth along the paths. The shader swings their arms and legs. */
export function createWalkers(scene: Scene, geometry: BufferGeometry, material: Material, walks: { path: number[][]; count: number }[]) {
  const total = walks.reduce((s, w) => s + w.count, 0), g = geometry.clone(), mesh = new InstancedMesh(g, material, total), tint = new Float32Array(total * 4), color = new Color(), dummy = new Object3D();
  const clothes = ['#e0703c', '#f3ead9', '#4c7a94', '#d9a441', '#8b2d27', '#3c5a45', '#c9a0a0'], people: { path: number[][]; lengths: number[]; length: number; at: number; speed: number; side: number }[] = [];
  walks.forEach(({ path, count }) => {
    const lengths = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[2] - path[i][2])), length = lengths.reduce((a, b) => a + b, 0);
    for (let i = 0; i < count; i++) people.push({ path, lengths, length, at: ((i + 0.5) / count) * length * 2, speed: 0.13 + ((i * 37) % 10) * 0.007, side: (((i * 53) % 17) / 17 - 0.5) * 0.32 });
  });
  people.forEach((_, i) => { color.set(clothes[i % clothes.length]); tint.set([color.r, color.g, color.b, 0.9], i * 4); });
  g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4)); g.setAttribute('aLamp', new InstancedBufferAttribute(new Float32Array(total).fill(0.8), 1)); mesh.frustumCulled = false; mesh.layers.set(DETAIL); scene.add(mesh);
  const hidden = new Matrix4().makeScale(0, 0, 0);
  return {
    update(time: number, camera: Vector3) {
      let any = false;
      people.forEach((p, i) => {
        let s = (p.at + time * p.speed) % (p.length * 2); const back = s > p.length; if (back) s = p.length * 2 - s;
        let k = 0; while (k < p.lengths.length - 1 && s > p.lengths[k]) s -= p.lengths[k++];
        const a = p.path[k], b = p.path[k + 1], t = Math.min(1, s / p.lengths[k]), dx = (b[0] - a[0]) / p.lengths[k], dz = (b[2] - a[2]) / p.lengths[k], x = a[0] + (b[0] - a[0]) * t - dz * p.side, z = a[2] + (b[2] - a[2]) * t + dx * p.side;
        if ((x - camera.x) ** 2 + (z - camera.z) ** 2 > 75 * 75) { mesh.setMatrixAt(i, hidden); return; }
        any = true; dummy.position.set(x, a[1] + (b[1] - a[1]) * t, z); dummy.rotation.set(0, Math.atan2(-dz, dx) + (back ? Math.PI : 0), 0); dummy.scale.setScalar(1.15); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.visible = any; if (any) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { g.dispose(); mesh.dispose(); }
  };
}

/** Gulls circling over the beach and the bay; their flight is worked out in the shader. */
export function createGulls(material: Material) {
  const wing = [[0, 0, -0.09], [0, 0, 0.07], [0.2, 0.02, 0.05], [0.2, 0.02, -0.06], [0.44, 0, 0.09], [0.44, 0, 0.03]], at: number[] = [], index: number[] = [];
  for (const s of [-1, 1]) { const b = at.length / 3; wing.forEach(([x, y, z]) => at.push(x * s, y, z)); index.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 3, b + 2, b + 4, b + 3, b + 4, b + 5); }
  // slim body, beak forward
  const b = at.length / 3; at.push(0, 0, 0.21, 0, 0, -0.17, 0.034, 0, 0.03, -0.034, 0, 0.03, 0, 0.03, 0.04, 0, -0.03, 0.03);
  for (const [i, j, k] of [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]]) index.push(b + i, b + j, b + k);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index);
  const homes = [[-6, 5, 66], [10, 7, 74], [26, 6, 70], [-20, 6, 62], [2, 4.5, 30], [-10, 7, 8], [-26, 6, 26], [40, 8, 10]], mesh = new InstancedMesh(g, material, homes.length * 3), m = new Matrix4();
  homes.forEach(([x, y, z], i) => { for (let k = 0; k < 3; k++) mesh.setMatrixAt(i * 3 + k, m.makeTranslation(x + k * 1.3, y + k * 0.7, z - k * 1.1)); });
  mesh.frustumCulled = false; return { mesh, dispose() { g.dispose(); mesh.dispose(); } };
}

/** A street lantern: a frosted glass body between a collar and a pointed cap. */
export function createLantern() {
  const part = (top: number, bottom: number, height: number, y: number, colour: string) => {
    const g = new CylinderGeometry(top, bottom, height, 8, 1).translate(0, y + height / 2, 0), c = new Color(colour).convertLinearToSRGB(), n = g.attributes.position.count, color = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) color.set([c.r, c.g, c.b, 1], i * 4);
    g.setAttribute('color', new BufferAttribute(color, 4)); g.deleteAttribute('uv'); return g;
  };
  return mergeGeometries([part(0.05, 0.034, 0.03, 0, '#3c4148'), part(0.078, 0.05, 0.13, 0.03, '#f4e6c8'), part(0.03, 0.1, 0.05, 0.16, '#3c4148'), part(0.004, 0.014, 0.04, 0.21, '#3c4148')]);
}
