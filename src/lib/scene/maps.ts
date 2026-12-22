import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ShaderMaterial, UnsignedByteType, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Noise that repeats every `n` cells, so the pictures below tile.
const tiling = /* glsl */ `
varying vec2 vUv;
float rnd(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float cell(vec2 p, vec2 n, float seed) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define R(o) rnd(mod(i + o, n) + seed)
  return mix(mix(R(vec2(0)), R(vec2(1, 0)), f.x), mix(R(vec2(0, 1)), R(vec2(1)), f.x), f.y);
}
float fbm(vec2 uv, vec2 n, float seed, int octaves, float keep) {
  float a = 1., sum = 0., total = 0.;
  for (int i = 0; i < 7; i++) { if (i >= octaves) break; sum += a * cell(uv * n, n, seed + float(i) * 17.); total += a; a *= keep; n *= 2.; }
  return sum / total;
}`;
const vertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// r: how thick the high cloud is. g: the fine ripples that break it up.
const clouds = /* glsl */ `${tiling}
void main() {
  vec2 warp = vec2(fbm(vUv, vec2(5, 10), 3., 4, .5), fbm(vUv, vec2(5, 10), 71., 4, .5)) - .5;
  float streak = fbm(vUv + warp * vec2(.10, .035), vec2(7, 20), 11., 7, .52);
  float ripple = fbm(vUv + warp * .05, vec2(44, 90), 29., 3, .5);
  gl_FragColor = vec4(streak, ripple, 0., 1.);
}`;
// Slope of a choppy water surface, stored as slope / 4 + .5.
const waves = /* glsl */ `${tiling}
float height(vec2 p) { return fbm(p, vec2(9, 9), 5., 2, .4) * 1.5 + fbm(p, vec2(29, 29), 47., 2, .4) * .56 + fbm(p, vec2(83, 83), 90., 2, .5) * .2; }
void main() {
  float e = 1. / 512., h = height(vUv); vec2 s = vec2(height(vUv + vec2(e, 0.)) - h, height(vUv + vec2(0., e)) - h) / (e * 16.);
  gl_FragColor = vec4(s * .25 + .5, 0., 1.);
}`;

/** Draws the cloud and wave textures once on the graphics card, so neither has to be downloaded or worked out for every pixel of every frame. */
export function createMaps(renderer: WebGLRenderer, small: boolean) {
  const paint = (fragmentShader: string, size: number, anisotropy: number, fine: boolean) => {
    const target = new WebGLRenderTarget(size, size, { type: fine ? HalfFloatType : UnsignedByteType, depthBuffer: false, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy });
    const material = new ShaderMaterial({ vertexShader: vertex, fragmentShader, depthTest: false, depthWrite: false }), quad = new FullScreenQuad(material);
    renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(null); quad.dispose(); material.dispose();
    return target;
  };
  const cloud = paint(clouds, small ? 512 : 1024, 1, !small), wave = paint(waves, small ? 256 : 512, small ? 2 : 3, false);
  return { clouds: cloud.texture, waves: wave.texture, dispose() { cloud.dispose(); wave.dispose(); } };
}
