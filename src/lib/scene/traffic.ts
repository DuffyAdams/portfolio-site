import { CatmullRomCurve3, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Material } from 'three';

type Beams = { set(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number): void; flush(): void };

type Car = { s: number; v: number; want: number; stopped?: boolean };
type Lane = { curve: CatmullRomCurve3; length: number; offset: number; dir: 1 | -1; cars: Car[]; slow?: [from: number, to: number, speed: number]; blocked?: number };

const paint = ['#f3f1ec', '#f3f1ec', '#d8d9db', '#9ea3a8', '#2d3036', '#2d3036', '#8b2d27', '#2c4a6d', '#c08a3e', '#5f7160'];
const CAR = 0.46;

/** Real car-following traffic: a stalled car on the bridge causes the jam, nothing is faked. */
export function createTraffic(geometry: BufferGeometry, material: Material, bridge: number[][]) {
  const deck = new CatmullRomCurve3(bridge.map(([x, y, z]) => new Vector3(x, y, z)));
  deck.arcLengthDivisions = 600;
  const deckLength = deck.getLength();
  const drive = new CatmullRomCurve3([new Vector3(-100, 0.02, -47.4), new Vector3(-60, 0.02, -46.6), new Vector3(0, 0.02, -46.6), new Vector3(33, 0.02, -46.6)]);
  const driveLength = drive.getLength();
  const coast = new CatmullRomCurve3([-66, -20, 20, 56].map((x) => new Vector3(x, 0.035, 37.6))), coastLength = coast.getLength();
  const fill = (count: number, length: number, want: number) =>
    Array.from({ length: count }, (_, i): Car => ({ s: ((i + 0.6 * Math.random()) * length) / count, v: want, want: want * (0.85 + Math.random() * 0.3) }));

  const breakdown = deckLength * 0.73;
  const lanes: Lane[] = [
    { curve: deck, length: deckLength, offset: -0.24, dir: 1, cars: fill(17, deckLength, 3) },
    { curve: deck, length: deckLength, offset: -0.7, dir: 1, cars: fill(20, deckLength, 2.5) },
    { curve: deck, length: deckLength, offset: 0.24, dir: -1, cars: fill(58, deckLength, 2.6), slow: [deckLength * 0.36, breakdown + 1, 0.42] },
    { curve: deck, length: deckLength, offset: 0.7, dir: -1, cars: [], blocked: breakdown },
    { curve: coast, length: coastLength, offset: 0.4, dir: 1, cars: fill(13, coastLength, 1.7) },
    { curve: coast, length: coastLength, offset: -0.4, dir: -1, cars: fill(13, coastLength, 1.7) },
    { curve: drive, length: driveLength, offset: 0.2, dir: 1, cars: fill(15, driveLength, 1.8) },
    { curve: drive, length: driveLength, offset: -0.2, dir: -1, cars: fill(15, driveLength, 1.8) }
  ];
  // The blocked lane starts with its queue already formed behind the stalled car.
  const queue = lanes[3];
  for (let i = 0; i < 62; i++) queue.cars.push({ s: breakdown - i * 0.66, v: 0, want: 2.4, stopped: i < 2 });

  const total = lanes.reduce((n, l) => n + l.cars.length, 0);
  const mesh = new InstancedMesh(geometry, material, total);
  mesh.frustumCulled = false;
  const tint = new Float32Array(total * 4), color = new Color();
  for (let i = 0; i < total; i++) { color.set(paint[(i * 7 + (i >> 2)) % paint.length]); tint.set([color.r, color.g, color.b, 1], i * 4); }
  geometry.setAttribute('aTint', new InstancedBufferAttribute(tint, 4)); geometry.setAttribute('aLamp', new InstancedBufferAttribute(new Float32Array(total).fill(0.5), 1));

  const p = new Vector3(), d = new Vector3(), side = new Vector3(), up = new Vector3(0, 1, 0), m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1), basis = new Matrix4();
  const beacon = new Vector3();

  function step(dt: number) {
    for (const lane of lanes) {
      const { cars, length } = lane;
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        if (car.stopped) continue;
        const ahead = lane.blocked !== undefined ? cars[i - 1] : cars[(i + 1) % cars.length];
        let gap = ahead ? ahead.s - car.s : 99;
        if (lane.blocked === undefined && gap < 0) gap += length;
        let want = car.want;
        if (lane.slow && car.s > lane.slow[0] && car.s < lane.slow[1]) want = lane.slow[2];
        // Intelligent Driver Model
        const free = Math.max(0.02, gap - CAR);
        const desired = 0.16 + Math.max(0, car.v * 0.5 + (car.v * (car.v - (ahead?.v ?? car.v))) / 2.6);
        const a = 1.1 * (1 - (car.v / want) ** 4 - (desired / free) ** 2);
        car.v = Math.max(0, car.v + Math.max(-6, a) * dt);
        car.s += car.v * dt;
        if (lane.blocked === undefined) car.s %= length;
      }
    }
  }

  function write(beams?: Beams) {
    let n = 0;
    for (const lane of lanes) {
      for (const car of lane.cars) {
        const u = Math.max(0, Math.min(1, (lane.dir === 1 ? car.s : lane.length - car.s) / lane.length));
        lane.curve.getPointAt(u, p); lane.curve.getTangentAt(u, d);
        side.crossVectors(up, d).normalize();
        p.addScaledVector(side, lane.offset);
        if (car.s < 0) p.y = -50; // queue tail that hasn't reached the deck
        if (lane.dir === -1) d.negate();
        const s = new Vector3().crossVectors(d, up).normalize(), y = new Vector3().crossVectors(s, d);
        basis.makeBasis(d, y, s); q.setFromRotationMatrix(basis);
        mesh.setMatrixAt(n, m.compose(p, q, one)); beams?.set(n, p.x, p.y, p.z, d.x, d.y, d.z);
        if (car.stopped && car.s === breakdown) beacon.copy(p);
        n++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true; beams?.flush();
  }
  for (let i = 0; i < 400; i++) step(0.05);
  write();
  return { mesh, beacon, count: total, update(dt: number, beams?: Beams) { step(dt); write(beams); } };
}
