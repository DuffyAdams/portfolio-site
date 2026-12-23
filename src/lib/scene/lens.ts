import {
  DepthTexture, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget
} from 'three';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { blurFragment, lensFragment, shrinkFragment } from './glsl';

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/**
 * A real camera lens: whatever is at the focus distance is sharp, and things soften the further they are from it,
 * in front or behind. The blur itself runs at half size, so it costs less than blurring the full picture.
 */
export function createLens(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, small: boolean) {
  const picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(1, 1, UnsignedIntType) });
  const target = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  const half = target(), soft = target(), bloom = small ? undefined : new UnrealBloomPass(new Vector2(1, 1), 0.18, 0.5, 1.35);
  const shared = { tColor: { value: picture.texture }, tDepth: { value: picture.depthTexture }, uNear: { value: camera.near }, uFar: { value: camera.far }, uFocus: { value: 30 }, uZone: { value: 0.4 }, uAmount: { value: 1 }, uSize: { value: new Vector2(1, 1) } };
  const pass = (fragmentShader: string, extra = {}, defines = {}) => new ShaderMaterial({ vertexShader, fragmentShader, defines, uniforms: { ...shared, ...extra }, depthTest: false, depthWrite: false });
  const shrink = pass(shrinkFragment), blur = pass(blurFragment, { tHalf: { value: half.texture } }, { TAPS: small ? 28 : 44 }), finish = pass(lensFragment, { tSoft: { value: soft.texture }, tHalf: { value: half.texture } }, small ? {} : { VIGNETTE: 1 });
  const quad = new Mesh(new PlaneGeometry(2, 2), shrink), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
  const draw = (material: ShaderMaterial, to: WebGLRenderTarget | null) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(quad, flat); };
  let blurry = true;
  return {
    /** Turns the blur off for devices that can't keep up. */
    sharpen() { blurry = false; finish.defines.SHARP = 1; finish.needsUpdate = true; },
    /** Focus distance, how far around it stays sharp (as a share of that distance), and how strong the blur gets. */
    focus(distance: number, zone: number, amount: number) { shared.uFocus.value = distance; shared.uZone.value = zone; shared.uAmount.value = amount; },
    resize(width: number, height: number) {
      const w = Math.max(2, Math.round(width)), h = Math.max(2, Math.round(height));
      picture.setSize(w, h); half.setSize(w >> 1, h >> 1); soft.setSize(w >> 1, h >> 1); bloom?.setSize(w, h); shared.uSize.value.set(w, h);
    },
    render() {
      const auto = renderer.info.autoReset;
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      bloom?.render(renderer, picture, picture, 0, false);
      renderer.info.autoReset = false;
      if (blurry) { draw(shrink, half); draw(blur, soft); } draw(finish, null);
      renderer.info.autoReset = auto;
    },
    dispose() { [picture, half, soft, bloom, shrink, blur, finish, quad.geometry].forEach((x) => x?.dispose()); picture.depthTexture?.dispose(); }
  };
}
