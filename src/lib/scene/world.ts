import {
  AdditiveBlending, BackSide, BufferGeometry, CanvasTexture, Color, DataTexture, DoubleSide, Float32BufferAttribute, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, NoColorSpace, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, VideoTexture, WebGLRenderer, WebGLRenderTarget
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createCrowd, createGulls, createWalkers, DETAIL, MIRROR, tiles } from './crowd';
import { bakedFragment, bakedVertex, gullFragment, gullVertex, lensFragment, paneFragment, propFragment, propVertex, skyFragment, surfFragment, surfVertex, waterFragment, waterVertex } from './glsl';
import { createGrain } from './grain';
import { loadFigures } from './figures';
import { createFireworks, createLamps } from './glow';
import { loadCity } from './load';
import { createScreen } from './screen';
import { createSignals } from './signals';
import { createTraffic } from './traffic';

type Shot = { at: [number, number, number]; look: [number, number, number]; fov: number; shift: [x: number, y: number]; tall: [x: number, y: number]; focus: number; blur: number; night?: number; hop?: number };

// Camera stops. Coordinates are three.js space: +x right, +y up, -z toward downtown.
// night runs 0 to 1 across the evening; hop lifts the camera over whatever sits between this stop and the next.
export const shots: Shot[] = [
  { at: [-2.6, 4.3, 49], look: [1.4, 4.5, 0], fov: 32, shift: [0.1, 0.13], tall: [-0.16, 0.16], focus: 0.32, blur: 0.8 },
  { at: [-5, 8.5, -6], look: [-1, 6.4, -60], fov: 32, shift: [0.17, 0], tall: [0, -0.12], focus: 0.42, blur: 0.9 },
  { at: [50, 1.5, 17], look: [45, 4.6, -12], fov: 32, shift: [-0.12, 0], tall: [0, -0.1], focus: 0.5, blur: 0.6 },
  { at: [54.5, 9.2, 6], look: [41, 5.2, -18], fov: 30, shift: [-0.12, 0], tall: [0, -0.12], focus: 0.45, blur: 1 },
  { at: [75, 11.5, -20], look: [-20, 11, 40], fov: 33, shift: [0.02, 0.09], tall: [0, 0.05], focus: 0.4, blur: 0.6, night: 0.04 },
  // FLEX on Coronado Beach, then in close
  { at: [14.5, 5, 99], look: [20, 5, 58], fov: 35, shift: [0.13, 0], tall: [-0.04, -0.12], focus: 0.4, blur: 0.7, night: 0.07 },
  { at: [26.5, 3.4, 84], look: [28.4, 3.9, 61], fov: 31, shift: [0.15, 0], tall: [-0.06, -0.14], focus: 0.45, blur: 0.8, night: 0.16, hop: 9 },
  // the DialDev phone booth
  { at: [-33, 2.2, 45], look: [-25, 4.9, 20], fov: 31, shift: [-0.13, 0], tall: [0, -0.13], focus: 0.5, blur: 0.5, night: 0.66, hop: 7 },
  // SDSU, over downtown, Chula Vista
  { at: [-102, 3.3, -71], look: [-76, 4, -73.4], fov: 33, shift: [0.12, 0], tall: [-0.12, -0.13], focus: 0.45, blur: 0.6, night: 0.86 },
  { at: [6, 24, 22], look: [-1, 7, -62], fov: 34, shift: [0, 0], tall: [0, 0], focus: 0.45, blur: 0.8, night: 0.96 },
  { at: [113.4, 2.1, -33.1], look: [95, 3.9, -38.4], fov: 35, shift: [-0.13, 0], tall: [0, -0.12], focus: 0.5, blur: 0.5, night: 1 },
  // the end of the pier
  { at: [-10, 4.4, 111], look: [-13, 7.4, 50], fov: 31, shift: [0.09, 0.02], tall: [0.02, -0.12], focus: 0.36, blur: 0.5, night: 1 }
];
const FLEX = 5, CALL = 7, PIER = 11;
const close: Shot = { at: [2.42, 2.75, 35.0], look: [3.5, 1.9, 27.6], fov: 34, shift: [0.175, 0], tall: [0, 0.2], focus: 0.5, blur: 0.25 };

export type World = { loaded: Promise<unknown>; setProgress(p: number): void; setVisible(v: boolean): void; dispose(): void; debug(p: number, time?: number): { triangles: number; calls: number } };

export async function createWorld(canvas: HTMLCanvasElement, options: { small: boolean; reduced: boolean; onReady(): void }): Promise<World> {
  const { small, reduced } = options;
  const renderer = new WebGLRenderer({ canvas, antialias: small, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 0.86;
  const maxRatio = small ? 1.6 : 1.75;
  let ratio = Math.min(window.devicePixelRatio, maxRatio);

  const loader = new TextureLoader();
  const light = async (name: string): Promise<Texture> => {
    const t = await loader.loadAsync(`/scene/${name}${small ? '-m' : ''}.webp`);
    t.colorSpace = NoColorSpace; t.generateMipmaps = false; t.minFilter = LinearFilter;
    return t;
  };
  // Everything the opening needs. The later stops and the night lighting load once this is on screen.
  const names = ['city', 'fore', 'laptop', 'bridge'], later = ['beach', 'campus'];
  const [{ meta, chunks, props }, ...lights] = await Promise.all([
    loadCity('/scene/city.bin'), ...names.map(light), document.fonts.load('400 20px Overpass').then(() => null as unknown as Texture)
  ]);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.25, 1500); camera.layers.enable(DETAIL);
  const uSun = { value: new Vector3(...meta.sun) }, uTime = { value: 0 }, uNight = { value: 0 }, uPixels = { value: 1000 };
  const sky = { uSun, uTime, uNight };
  const track: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { track.push(x); return x; };

  const black = keep(new DataTexture(new Uint8Array(4), 1, 1)); black.needsUpdate = true;
  const grain = { value: keep(createGrain(small ? 2 : 4)) }, baked: Record<string, ShaderMaterial> = {};
  const addChunk = (name: string, geometry: BufferGeometry, lightmap: Texture) => {
    const material = keep(new ShaderMaterial({ vertexShader: bakedVertex, fragmentShader: bakedFragment, uniforms: { ...sky, uGrain: grain, uLight: { value: lightmap }, uRange: { value: meta.range }, uLamps: { value: black as Texture }, uLampRange: { value: meta.nightRange } } }));
    for (const tile of tiles(geometry, name === 'city' || name === 'fore' ? 90 : 150)) scene.add(new Mesh(keep(tile), material));
    baked[name] = material;
  };
  names.forEach((name, i) => addChunk(name, chunks[name], keep(lights[i])));

  // ---- props
  const propMaterial = (sway = 0, wrap = 0.1, walk = 0) => keep(new ShaderMaterial({ vertexShader: propVertex, fragmentShader: propFragment, side: DoubleSide, uniforms: { ...sky, uSway: { value: sway }, uWalk: { value: walk }, uWrap: { value: wrap } } }));
  const dummy = new Object3D();
  const instances = (geometry: BufferGeometry, rows: number[][], material: ShaderMaterial, tints: string[], spin = false) => {
    const g = geometry.clone(), mesh = new InstancedMesh(keep(g), material, rows.length), tint = new Float32Array(rows.length * 4), lamp = new Float32Array(rows.length), color = new Color();
    rows.forEach((r, i) => {
      dummy.position.set(r[0], r[1], r[2]); dummy.scale.setScalar(r[3]); dummy.rotation.set(0, spin ? r[0] * 7 : r[5] ?? 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      color.set(tints[i % tints.length]); tint.set([color.r, color.g, color.b, r[4] ?? 1], i * 4); lamp[i] = r[6] ?? 0;
    });
    g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4)); g.setAttribute('aLamp', new InstancedBufferAttribute(lamp, 1)); mesh.frustumCulled = false; scene.add(mesh); return mesh;
  };
  const near = small ? 26 : 44, mid = small ? 60 : 100, flat = propMaterial(0, 0.15);
  const crowds = [
    createCrowd(scene, [{ geometry: props.palm2, until: near }, { geometry: props.palm, until: mid }, { geometry: props.palm0, until: Infinity }], meta.palms, propMaterial(0.028, 0.35), { tints: ['#fff'], spin: true, radius: 2.4, mirror: props.palm0 }),
    createCrowd(scene, [{ geometry: props.tree2, until: near }, { geometry: props.tree, until: mid }, { geometry: props.tree0, until: Infinity }], meta.trees, propMaterial(0, 0.3), { tints: ['#fff'], spin: true, radius: 1.6, mirror: props.tree0 }),
    createCrowd(scene, [{ geometry: props.person, until: 80 }], meta.people, propMaterial(), { tints: ['#e0703c', '#f3ead9', '#4c7a94', '#d9a441', '#8b2d27'], radius: 0.4 }),
    createCrowd(scene, [{ geometry: props.car, until: 100 }], meta.cars, flat, { tints: ['#f3f1ec', '#d8d9db', '#2d3036', '#9ea3a8', '#8b2d27', '#f3f1ec', '#2c4a6d', '#5f7160'], radius: 0.5 })
  ];
  const walkers = createWalkers(scene, props.person, propMaterial(0, 0.1, 1), meta.walks); track.push(walkers, ...crowds);
  instances(props.boat, meta.boats, propMaterial(), ['#f4f1ea']);
  const sailing = Array.from({ length: 11 }, (_, i) => [[-24, 4], [-9, -20], [12, 6], [21, -14], [-44, -8], [-16, 15], [6, -26], [29, 9], [-58, 8], [62, 18], [74, -6]][i]);
  const hulls = instances(props.boat, sailing.map(([x, z]) => [x, 0, z, 1.35, 1]), flat, ['#f4f1ea']);
  const sails = instances(props.sail, sailing.map(([x, z]) => [x, 0, z, 1.35, 1]), propMaterial(0, 0.7), ['#fffaf0', '#fffaf0', '#e8a07a', '#fffaf0', '#8fb3c4']);
  const jet = instances(props.plane, [[0, -50, 0, 1, 1]], flat, ['#fff']);
  keep(props.car);
  const traffic = createTraffic(props.car, flat, meta.bridge); traffic.mesh.layers.set(DETAIL); jet.layers.set(DETAIL); scene.add(traffic.mesh);

  const gulls = keep(createGulls(keep(new ShaderMaterial({ vertexShader: gullVertex, fragmentShader: gullFragment, side: DoubleSide, uniforms: sky })))); gulls.mesh.layers.set(DETAIL); scene.add(gulls.mesh);

  // surf along Coronado Beach, a strip that follows the sand down and then rides on the water
  {
    const [shore, sea] = meta.surf, rows = [0, 0.06, 0.125, 0.3, 0.6, 1], at: number[] = [], uv: number[] = [], idx: number[] = []; let along = 0, n = 0;
    for (let i = 0; i < shore.length - 1; i++) for (let k = 0; k < 8 || (k === 8 && i === shore.length - 2); k++, n++) {
      const t = k / 8, s = [0, 1].map((c) => shore[i][c] + (shore[i + 1][c] - shore[i][c]) * t), o = [0, 1].map((c) => sea[i][c] + (sea[i + 1][c] - sea[i][c]) * t);
      for (const v of rows) { at.push(s[0] + (o[0] - s[0]) * v, v < 0.125 ? -0.028 - 0.6 * v : -0.103, s[1] + (o[1] - s[1]) * v); uv.push(along, v); }
      if (n) for (let r = 0; r < rows.length - 1; r++) { const b = n * rows.length + r, a = b - rows.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      along += Math.hypot(shore[i + 1][0] - shore[i][0], shore[i + 1][1] - shore[i][1]) / 8;
    }
    const g = keep(new BufferGeometry()); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const foam = new Mesh(g, keep(new ShaderMaterial({ vertexShader: surfVertex, fragmentShader: surfFragment, uniforms: { ...sky, uGrain: grain }, side: DoubleSide, transparent: true, depthWrite: false }))); foam.layers.set(DETAIL); scene.add(foam);
  }
  // phone booth windows
  const panes = keep(new BufferGeometry());
  panes.setAttribute('position', new Float32BufferAttribute(meta.glass.flat(2), 3)); panes.setAttribute('uv', new Float32BufferAttribute(meta.glass.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2)); panes.setIndex(meta.glass.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
  const paneMesh = new Mesh(panes, keep(new ShaderMaterial({ vertexShader: surfVertex, fragmentShader: paneFragment, uniforms: sky, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending }))); paneMesh.layers.set(DETAIL); paneMesh.visible = false; scene.add(paneMesh);

  // hazard and patrol lights at the breakdown
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const dc = dot.getContext('2d')!, dg = dc.createRadialGradient(32, 32, 0, 32, 32, 32);
  dg.addColorStop(0, 'rgba(255,255,255,1)'); dg.addColorStop(0.25, 'rgba(255,255,255,.55)'); dg.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = dg; dc.fillRect(0, 0, 64, 64);
  const dotTexture = keep(new CanvasTexture(dot));
  const flashers = [['#ff3018', -0.1], ['#2f6bff', 0.1]].map(([color, off]) => {
    const s = new Sprite(keep(new SpriteMaterial({ map: dotTexture, color, blending: AdditiveBlending, depthWrite: false, transparent: true })));
    s.position.copy(traffic.beacon).add(new Vector3(off as number, 0.24, off as number)); s.scale.setScalar(1.1); scene.add(s); return s;
  });

  const lamps = keep(createLamps(meta.lamps, { ...sky, uPixels })); scene.add(lamps.mesh);
  const fireworks = keep(createFireworks({ ...sky, uPixels })); scene.add(fireworks.mesh);
  const signals = keep(createSignals(meta.wires)); scene.add(signals.group); signals.group.traverse((o) => o.layers.set(DETAIL));

  // ---- distant hills, sky and water
  const hills = keep(new BufferGeometry()), hv: number[] = [], hi: number[] = [];
  [[210, 9, 1], [290, 17, 2], [400, 30, 3]].forEach(([r, h, k]) => {
    const base = hv.length / 3, n = 130;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (-0.08 + 1.16 * (i / n)), x = Math.cos(a) * r, z = -Math.sin(a) * r - 40;
      const y = h * (0.34 + 0.3 * Math.sin(i * 0.17 * k + k) + 0.2 * Math.sin(i * 0.41 + k * 2) + 0.07 * Math.sin(i * 1.3 + k)) * Math.min(1, Math.sin(Math.max(0, a)) * 2.5);
      hv.push(x, -0.5, z, x, Math.max(0, y), z);
      if (i < n) { const b = base + i * 2; hi.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
  });
  hills.setAttribute('position', new Float32BufferAttribute(hv, 3)); hills.setIndex(hi);
  const hillMaterial = keep(new ShaderMaterial({
    uniforms: sky, side: DoubleSide,
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: skyFragment.slice(0, skyFragment.indexOf('varying')) + `varying vec3 vPos; void main(){ vec3 c = haze(mix(vec3(.34,.24,.27), vec3(.40,.27,.26), clamp(vPos.y / 24., 0., 1.)) * mix(vec3(1.), vec3(.14, .17, .36), uNight), vPos - cameraPosition); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  const hillMesh = new Mesh(hills, hillMaterial); hillMesh.frustumCulled = false; hillMesh.renderOrder = 1; scene.add(hillMesh);

  const dome = new Mesh(keep(new SphereGeometry(1000, 48, 24)), keep(new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: sky, fragmentShader: skyFragment,
    vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }'
  })));
  dome.frustumCulled = false; dome.renderOrder = 3; // after the city, so hidden sky costs nothing
  scene.add(dome);

  const mirror = small ? [384, 512] : [1024, 640]; // the waves hide the lower height
  const water = new Reflector(keep(new PlaneGeometry(2400, 2400)), {
    textureWidth: mirror[0], textureHeight: mirror[1], clipBias: 0.002, multisample: small ? 0 : 4,
    shader: { name: 'Bay', uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, ...sky }, vertexShader: waterVertex, fragmentShader: waterFragment }
  });
  // Reflector clones its uniforms, so point the shared ones back at ours.
  Object.assign((water.material as ShaderMaterial).uniforms, sky);
  water.rotation.x = -Math.PI / 2; water.position.y = -0.12; water.renderOrder = 2; scene.add(water);
  const mirrorLayers = (water as unknown as { getReflectionCamera(c: PerspectiveCamera): PerspectiveCamera }).getReflectionCamera(camera).layers; mirrorLayers.set(0); mirrorLayers.enable(MIRROR);
  // Draw the reflection before the main picture instead of in the middle of it.
  const reflect = water.onBeforeRender as unknown as (r: WebGLRenderer, s: Scene, c: PerspectiveCamera) => void; water.onBeforeRender = () => {};
  track.push(water);

  // ---- laptop screen
  const screen = createScreen('/scene/preview.webp', Math.min(8, renderer.capabilities.getMaxAnisotropy())); keep(screen.texture);
  const screenGeometry = keep(new PlaneGeometry(1, 1)), corners = meta.screen, order = [3, 2, 0, 1];
  order.forEach((k, i) => screenGeometry.attributes.position.setXYZ(i, corners[k][0], corners[k][1], corners[k][2]));
  const glass = new Mesh(screenGeometry, keep(new MeshBasicMaterial({ map: screen.texture, color: new Color(1.5, 1.5, 1.5) }))); glass.frustumCulled = false; scene.add(glass);

  // ---- the giant phone: FLEX's own tour video
  const video = document.createElement('video'); Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'none' }); video.setAttribute('playsinline', '');
  const phoneMaterial = keep(new MeshBasicMaterial({ color: new Color(1.12, 1.12, 1.12) })), phoneGeometry = keep(new BufferGeometry());
  {
    const [bl, br, , tl] = meta.phone.map((c) => new Vector3(c[0], c[1], c[2])), across = br.clone().sub(bl), upward = tl.clone().sub(bl), ratio = across.length() / upward.length(), r = 0.13;
    const at: number[] = [], uv: number[] = [], idx: number[] = [], add = (u: number, v: number) => { const p = bl.clone().addScaledVector(across, u).addScaledVector(upward, v); at.push(p.x, p.y, p.z); uv.push(u, v); };
    add(0.5, 0.5);
    [[1 - r, r, -90], [1 - r, 1, 0], [r, 1, 90], [r, r, 180]].forEach(([cx, cy, a0]) => { for (let i = 0; i <= 8; i++) { const a = ((a0 + (90 * i) / 8) * Math.PI) / 180; add(cx + r * Math.cos(a), (cy === 1 ? 1 - r * ratio : r * ratio) + r * ratio * Math.sin(a)); } });
    for (let i = 1; i <= 36; i++) idx.push(0, i, (i % 36) + 1);
    phoneGeometry.setAttribute('position', new Float32BufferAttribute(at, 3)); phoneGeometry.setAttribute('uv', new Float32BufferAttribute(uv, 2)); phoneGeometry.setIndex(idx);
  }
  const phone = new Mesh(phoneGeometry, phoneMaterial); phone.frustumCulled = false; phone.visible = false; scene.add(phone);
  let filming = false;
  const film = (on: boolean) => { if (reduced || on === filming || !video.src) return; filming = on; if (on) video.play().catch(() => (filming = false)); else video.pause(); };
  let figures: Awaited<ReturnType<typeof loadFigures>> | undefined;

  // ---- output
  const size = new Vector2();
  let composer: EffectComposer | undefined, lens: ShaderPass | undefined;
  if (!small) {
    composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.18, 0.5, 1.35));
    lens = new ShaderPass(new ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uRes: { value: new Vector2(1, 1) }, uFocus: { value: 0.4 }, uAmount: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: lensFragment }));
    composer.addPass(lens); track.push(composer);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    size.set(w, h); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer?.setPixelRatio(ratio); composer?.setSize(w, h); lens?.uniforms.uRes.value.set(w * ratio, h * ratio);
  }
  resize();
  const observer = new ResizeObserver(resize); observer.observe(canvas);

  // ---- camera
  let target = 0, progress = 0, intro = reduced ? 1 : 0, clock = 0, visible = true, stopped = false, frame = 0, previous = 0;
  const pointer = new Vector2(), eased = new Vector2();
  const onPointer = (e: PointerEvent) => { if (e.pointerType === 'mouse') pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5); };
  if (!reduced) addEventListener('pointermove', onPointer, { passive: true });

  // Smooth curve through the stops that never overshoots one, so the camera can't dip below ground.
  const spline = (get: (s: Shot) => number, p: number) => {
    const i = Math.max(0, Math.min(shots.length - 2, Math.floor(p))), t = p - i;
    const v = (k: number) => get(shots[Math.max(0, Math.min(shots.length - 1, k))]);
    const slope = (k: number) => { const d0 = v(k) - v(k - 1), d1 = v(k + 1) - v(k); return d0 * d1 <= 0 ? 0 : Math.sign(d0) * Math.min(Math.abs(d0 + d1) / 2, 2 * Math.abs(d0), 2 * Math.abs(d1)); };
    const a = v(i), b = v(i + 1), m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t;
    return a * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + b * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
  };
  // The night lighting may still be loading when someone scrolls fast, so it fades in once it's ready.
  let lamplight = 0, lamplit = false;
  const pos = new Vector3(), look = new Vector3();
  function aim() {
    const k = intro * intro * intro * (intro * (intro * 6 - 15) + 10), from = (get: (s: Shot) => number) => { const v = spline(get, progress); return k >= 1 ? v : get(close) + (v - get(close)) * k; };
    pos.set(from((s) => s.at[0]), from((s) => s.at[1]), from((s) => s.at[2]));
    look.set(from((s) => s.look[0]), from((s) => s.look[1]), from((s) => s.look[2]));
    // Rise above the laptop while pulling back so the skyline opens up behind it.
    pos.y += Math.sin(Math.PI * k) * 1.1;
    const leg = Math.min(shots.length - 2, Math.floor(progress)), hop = shots[leg].hop ?? 0;
    if (hop) pos.y += hop * Math.sin(Math.PI * (progress - leg)) ** 2;
    uNight.value = spline((s) => s.night ?? 0, progress) * lamplight;
    const reach = pos.distanceTo(look);
    pos.x += eased.x * reach * 0.03; pos.y -= eased.y * reach * 0.018;
    camera.position.copy(pos); camera.lookAt(look);
    const aspect = size.x / size.y, tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.6));
    const half = Math.tan((from((s) => s.fov) * Math.PI) / 360), wide = half * 1.78;
    camera.fov = (Math.atan(Math.max(half, (wide * (k < 1 ? 0.62 - 0.1 * k : 0.52)) / aspect)) * 360) / Math.PI;
    camera.aspect = aspect;
    // On narrower windows, slide the laptop further right so it stays clear of the text.
    const room = Math.max(0, 430 / size.x - 0.34) * (1 - tall) * (1 - k);
    const sx = room + from((s) => s.shift[0]) * (1 - tall) + from((s) => s.tall[0]) * tall, sy = from((s) => s.shift[1]) * (1 - tall) + from((s) => s.tall[1]) * tall;
    camera.setViewOffset(size.x, size.y, -sx * size.x, -sy * size.y, size.x, size.y);
    uPixels.value = (size.y * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.updateMatrixWorld(); for (const c of crowds) c.update(camera); walkers.update(clock, camera.position);
    if (lens) { lens.uniforms.uFocus.value = from((s) => s.focus); lens.uniforms.uAmount.value = from((s) => s.blur); }
  }

  const q = new Quaternion(), m = new Matrix4(), v1 = new Vector3(), v2 = new Vector3();
  function animate(dt: number) {
    uTime.value = clock; gulls.mesh.visible = uNight.value < 0.5;
    traffic.update(Math.min(dt, 0.05));
    sailing.forEach(([x, z], i) => {
      const a = clock * 0.014 * (1 + (i % 3) * 0.4) + i * 2.1, heading = a + Math.PI / 2;
      v1.set(x + Math.cos(a) * 4.5, -0.03 + Math.sin(clock * 0.9 + i) * 0.02, z + Math.sin(a) * 3);
      dummy.rotation.set(Math.sin(clock * 0.6 + i) * 0.03 + 0.07, -heading, 0, 'YXZ'); q.setFromEuler(dummy.rotation);
      m.compose(v1, q, v2.setScalar(1.35)); hulls.setMatrixAt(i, m); sails.setMatrixAt(i, m);
    });
    hulls.instanceMatrix.needsUpdate = sails.instanceMatrix.needsUpdate = true;
    // Arrivals into San Diego really do come in low over downtown.
    const f = ((clock + 9) % 44) / 44; v1.set(110 - f * 230, 25 - f * 17, -92 + f * 8);
    dummy.rotation.set(0, Math.PI, -0.05, 'YXZ'); dummy.position.copy(v1); dummy.scale.setScalar(1.15); dummy.updateMatrix(); jet.setMatrixAt(0, dummy.matrix); jet.instanceMatrix.needsUpdate = true;
    if (figures) { figures.group.visible = progress > 3.6 && progress < 6.9 || progress > 10.4; if (figures.group.visible) figures.update(clock); }
    film(progress > FLEX - 0.7 && progress < 6.7);
    signals.update(clock, Math.max(0, Math.min(1, 1.6 - Math.abs(progress - CALL) * 2.4)));
    fireworks.update(clock, !reduced && progress > PIER - 0.4 && lamplight > 0.9);
    const beat = (clock * 2.4) % 1; flashers[0].material.opacity = beat < 0.45 ? 1 : 0.05; flashers[1].material.opacity = beat >= 0.5 && beat < 0.95 ? 1 : 0.05;
  }
  const render = () => { reflect.call(water, renderer, scene, camera); if (composer) composer.render(); else renderer.render(scene, camera); };

  let slow = 0;
  function tick(now: number) {
    frame = 0;
    if (stopped || !visible || document.hidden) return;
    // Real elapsed time, so the opening takes the same few seconds on a slow device.
    const dt = Math.min((now - previous) / 1000, 0.6); previous = now;
    clock += reduced ? 0 : dt;
    // Drop resolution once if this device can't keep up.
    slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 50 && ratio > 1) { ratio = Math.max(0.85, ratio * 0.75); slow = 0; resize(); }
    if (!reduced && intro < 1 && clock > 2.5) intro = Math.min(1, intro + dt / (target > 0.05 ? 0.9 : 3.4));
    if (target > 0.05 && clock < 2.5) clock = 2.5;
    if (lamplit) lamplight = reduced ? 1 : Math.min(1, lamplight + dt / 1.2);
    progress += (target - progress) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
    eased.lerp(pointer, 1 - Math.exp(-dt * 3));
    if (intro < 1 || progress < 0.7) screen.draw(reduced ? 9 : clock * 1.65);
    animate(dt); aim(); render();
    schedule();
  }
  // With reduced motion the scene only redraws when the page scrolls.
  const schedule = () => { if (!frame && !stopped && (!reduced || Math.abs(target - progress) > 0.001)) frame = requestAnimationFrame(tick); };
  const wake = () => { if (!frame && !stopped && visible && !document.hidden) { previous = performance.now(); frame = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', wake);
  if (reduced) { screen.draw(9); addEventListener('resize', wake); }
  // ---- the rest of the evening
  const picture = async (url: string) => { const t = await loader.loadAsync(url); await (t.image as HTMLImageElement).decode?.().catch(() => {}); if (stopped) t.dispose(); return t; };
  const settle = (t: Texture) => { t.colorSpace = NoColorSpace; t.generateMipmaps = false; t.minFilter = LinearFilter; renderer.initTexture(t); return keep(t); };
  // One upload per frame keeps scrolling smooth while these arrive.
  const breathe = () => new Promise((done) => setTimeout(done, 60));
  async function loadRest() {
    const rest = await loadCity('/scene/stops.bin'); if (stopped) return;
    for (const name of later) {
      const t = settle(await picture(`/scene/${name}${small ? '-m' : ''}.webp`)); if (stopped) return;
      addChunk(name, rest.chunks[name], t); wake(); await breathe();
    }
    paneMesh.visible = true;
    const poster = await picture('/scene/flex-tour.webp'); if (stopped) return;
    poster.colorSpace = SRGBColorSpace; phoneMaterial.map = keep(poster); phoneMaterial.needsUpdate = true; phone.visible = true;
    figures = keep(await loadFigures('/scene/flex.bin', meta.stands, sky)); if (stopped) { figures.dispose(); return; }
    scene.add(figures.group); wake();
    for (const name of [...later, ...names]) {
      const t = settle(await picture(`/scene/${name}-n.webp`)); if (stopped) return;
      baked[name].uniforms.uLamps.value = t; await breathe();
    }
    lamplit = true; wake();
    if (reduced) return;
    video.src = '/scene/flex-tour.mp4';
    video.addEventListener('playing', () => { if (stopped || phoneMaterial.map !== poster) return; const t = new VideoTexture(video); t.colorSpace = SRGBColorSpace; phoneMaterial.map = keep(t); phoneMaterial.needsUpdate = true; }, { once: true });
  }

  // Compile every shader and draw once before showing anything.
  animate(0); aim(); render();
  previous = performance.now(); frame = requestAnimationFrame(tick); options.onReady();
  const loaded = loadRest().catch((error) => console.error(error));

  return {
    loaded,
    setProgress(p) { target = Math.max(0, Math.min(shots.length - 1, p)); if (reduced) wake(); },
    setVisible(v) {
      if (v === visible) return; visible = v;
      // Coming back from behind the page, start at the right stop instead of flying across town.
      if (v) { if (Math.abs(target - progress) > 0.6) progress = target; wake(); } else film(false);
    },
    debug(p, time = 12) { stopped = true; cancelAnimationFrame(frame); intro = p < 0 ? 1 + p : 1; progress = target = Math.max(0, p); clock = time; lamplight = lamplit ? 1 : 0; screen.draw(time * 1.65); animate(0.03); aim();
      renderer.info.autoReset = false; renderer.info.reset(); render(); return { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls };
    },
    dispose() {
      stopped = true; cancelAnimationFrame(frame); observer.disconnect(); removeEventListener('pointermove', onPointer); removeEventListener('resize', wake); document.removeEventListener('visibilitychange', wake);
      video.pause(); video.removeAttribute('src'); track.forEach((x) => x.dispose()); renderer.dispose();
    }
  };
}
