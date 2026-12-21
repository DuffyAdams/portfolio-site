import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

/** A small tiling noise texture behind every surface: r fine speckle, g soft patches, b streaks running along x. */
export function createGrain(anisotropy: number) {
  const N = 256, data = new Uint8Array(N * N * 4);
  const random = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); }, ease = (t: number) => t * t * (3 - 2 * t);
  const layer = (across: number, down: number, seed: number) => {
    const grid = Float32Array.from({ length: across * down }, (_, i) => random(i + seed * 977));
    return (x: number, y: number) => {
      const u = (x / N) * across, v = (y / N) * down, i = Math.floor(u), j = Math.floor(v), s = ease(u - i), t = ease(v - j), at = (a: number, b: number) => grid[(b % down) * across + (a % across)];
      return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
    };
  };
  const mix = (parts: [number, ReturnType<typeof layer>][], contrast: number) => (x: number, y: number) => Math.max(0, Math.min(255, (0.5 + (parts.reduce((s, [w, f]) => s + w * f(x, y), 0) - 0.5) * contrast) * 255));
  const channels = [
    mix([[0.25, layer(32, 32, 1)], [0.35, layer(64, 64, 2)], [0.4, layer(128, 128, 3)]], 1.9),
    mix([[0.45, layer(5, 5, 4)], [0.3, layer(11, 11, 5)], [0.25, layer(23, 23, 6)]], 1.9),
    mix([[0.4, layer(3, 24, 7)], [0.35, layer(6, 61, 8)], [0.25, layer(10, 128, 9)]], 1.8)
  ];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; channels.forEach((f, k) => (data[i + k] = f(x, y))); data[i + 3] = 255; }
  const t = new DataTexture(data, N, N); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}
