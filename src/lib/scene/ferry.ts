import { BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { IUniform } from 'three';
import { DETAIL } from './crowd';
import { surfVertex, wakeFragment } from './glsl';

const CROSSING = 74, DOCK = 9, WAKE = 22;

/** The Coronado ferry's run between the landing and Broadway Pier, with its wake. `place` moves the boat itself. */
export function createFerry(uniforms: Record<string, IUniform>, place: (at: Vector3, heading: number, roll: number) => void) {
  const route = new CatmullRomCurve3([[-14.4, 16.6], [-5, 5], [0, -12], [-4.5, -27], [-9.9, -35]].map(([x, z]) => new Vector3(x, -0.04, z))), length = route.getLength();
  const g = new BufferGeometry(), at = new Float32BufferAttribute(new Float32Array((WAKE + 1) * 6), 3), uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= WAKE; i++) { uv.push(i / WAKE, 0, i / WAKE, 1); if (i < WAKE) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  g.setAttribute('position', at); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const speed = { value: 0 }, m = new ShaderMaterial({ vertexShader: surfVertex, fragmentShader: wakeFragment, uniforms: { ...uniforms, uSpeed: speed }, side: DoubleSide, transparent: true, depthWrite: false }), wake = new Mesh(g, m); wake.frustumCulled = false; wake.layers.set(DETAIL); wake.renderOrder = 3;
  const p = new Vector3(), d = new Vector3();
  return {
    wake,
    update(time: number) {
      const leg = CROSSING + DOCK, t = (time + 21) % (leg * 2), back = t > leg, k = Math.min(1, (t % leg) / CROSSING), run = k * k * (3 - 2 * k), u = back ? 1 - run : run, sign = back ? -1 : 1;
      speed.value = Math.min(1, 6 * k * (1 - k) * 1.1);
      route.getPointAt(u, p); route.getTangentAt(u, d); place(p.setY(-0.04 + Math.sin(time * 0.8) * 0.012), Math.atan2(-d.z * sign, d.x * sign), Math.sin(time * 0.7) * 0.012);
      wake.visible = speed.value > 0.02; if (!wake.visible) return;
      for (let i = 0; i <= WAKE; i++) {
        const s = Math.max(0, Math.min(1, u + sign * (1.2 - (i / WAKE) * 9.5) / length)); route.getPointAt(s, p); route.getTangentAt(s, d);
        for (const e of [-1, 1]) at.setXYZ(i * 2 + (e + 1) / 2, p.x - d.z * e * 1.7, -0.1, p.z + d.x * e * 1.7);
      }
      at.needsUpdate = true;
    },
    dispose() { g.dispose(); m.dispose(); }
  };
}
