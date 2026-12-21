// Shared shader code. golden() and dusk() match sky() and dusk() in scene/build.py, which lit the bakes.
// uNight runs from 0 (golden hour) to 1 (after dark).
export const common = /* glsl */ `
uniform vec3 uSun;
uniform float uTime, uNight;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
vec3 dusk(vec3 d) {
  float h = max(d.y, 0.);
  float a = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz)); a *= a * a;
  vec3 c = mix(vec3(.15, .14, .31), vec3(.95, .36, .20), a);
  c = mix(c, mix(vec3(.065, .075, .22), vec3(.30, .15, .27), a), smoothstep(0., .2, h));
  return mix(c, vec3(.012, .022, .075), smoothstep(.08, .75, h));
}
vec3 golden(vec3 d) {
  float h = max(d.y, 0.);
  float a = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz)); a *= a;
  vec3 c = mix(vec3(.80, .50, .47), vec3(1.25, .56, .22), a);
  c = mix(c, mix(vec3(.50, .44, .62), vec3(.86, .50, .40), a), smoothstep(0., .2, h));
  c = mix(c, vec3(.17, .28, .55), smoothstep(.08, .8, h));
  return c + vec3(.62, .27, .06) * pow(max(dot(d, uSun), 0.), 14.) * .8;
}
vec3 sky(vec3 d) { return uNight < .002 ? golden(d) : uNight > .998 ? dusk(d) : mix(golden(d), dusk(d), uNight); }
float sunlight() { return 1. - smoothstep(.0, .75, uNight); }
vec3 haze(vec3 col, vec3 toFrag) {
  float dist = length(toFrag); vec3 d = toFrag / dist; d.y = .015;
  return mix(col, sky(normalize(d)), 1. - exp(-pow(dist / 520., 1.3)));
}
`;

export const bakedVertex = /* glsl */ `
attribute vec4 color; attribute vec2 uv1;
flat varying vec3 vCol; flat varying float vStyle; varying vec3 vPos, vNor; varying vec2 vWin, vLight;
void main() {
  vCol = pow(color.rgb, vec3(2.2)); vStyle = floor(color.a * 15. + .5); vWin = uv; vLight = uv1;
  vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const bakedFragment = /* glsl */ `
${common}
uniform sampler2D uLight, uLamps, uGrain; uniform float uRange, uLampRange;
flat varying vec3 vCol; flat varying float vStyle; varying vec3 vPos, vNor; varying vec2 vWin, vLight;
void main() {
  vec3 e = texture2D(uLight, vLight).rgb; vec3 light = e * e * uRange;
  if (uNight > .002) {
    vec3 l = texture2D(uLamps, vLight).rgb;
    // The sun reddens on its way out while the lamps come up.
    light = light * pow(vec3(1. - uNight), vec3(1., 1.25, 1.35)) + l * l * uLampRange * smoothstep(.05, .7, uNight);
  }
  int style = int(vStyle + .5);
  vec2 aa = max(fwidth(vWin), 1e-4);
  vec3 base = vCol, up = normalize(vNor);
  // Surface texture. The grain map has mipmaps, so it fades out by itself in the distance.
  vec2 q = abs(up.y) > .5 ? vPos.xz : vec2(dot(vPos.xz, vec2(up.z, -up.x)), vPos.y);
  vec4 fine = texture2D(uGrain, q * .55), broad = texture2D(uGrain, q * .047);
  if (style == 7) { base *= (.62 + .76 * broad.g) * (.74 + .52 * fine.r); base = mix(base, base * vec3(1.3, 1.08, .7), smoothstep(.45, .8, broad.r) * .55); }
  else if (style == 8) { float rip = texture2D(uGrain, vec2(q.x * .16 + q.y * .05, q.y * .5)).b; base *= (.84 + .32 * fine.r) * (.86 + .28 * rip) * (.9 + .2 * broad.g); }
  else if (style == 9) base *= (.76 + .3 * broad.g + .18 * fine.r) * (.9 + .2 * texture2D(uGrain, q * vec2(.02, .3)).b);
  else if (style == 10) { float line = texture2D(uGrain, q.yx * vec2(.07, 1.1)).b; base *= .7 + .6 * line; base = mix(base, base * vec3(.8, .82, .88), broad.g * .5); }
  else if (style == 11) {
    float fall = max(length(up.xz), .05), v = vPos.y / fall / .085, u = dot(vPos.xz, vec2(up.z, -up.x) / fall) / .062, soft = 1. - smoothstep(.25, .8, max(fwidth(u), fwidth(v)));
    float row = fract(v), curve = abs(fract(u + .5 * floor(v)) - .5) * 2.;
    base *= mix(1., (.62 + .5 * smoothstep(0., .4, row)) * (1.12 - .42 * curve * curve) * (.86 + .28 * hash(vec2(floor(u + .5 * floor(v)), floor(v)))), soft) * (.86 + .28 * broad.g);
  }
  else if (style == 12) { vec2 g = abs(fract(q / .42) - .5), w = fwidth(q / .42); float seam = max(smoothstep(.5 - w.x * 1.5 - .02, .5, g.x), smoothstep(.5 - w.y * 1.5 - .02, .5, g.y)) * (1. - smoothstep(.2, .7, max(w.x, w.y))); base *= (1. - .3 * seam) * (.86 + .28 * broad.g) * (.92 + .16 * fine.r) * (1. - .08 * hash(floor(q / .42))); }
  else if (style != 1 && style != 6) base *= .9 + .13 * fine.r + .1 * broad.g;
  vec3 col = base * light;
  if (style == 6) col = vCol * mix(light, vec3(1.), smoothstep(.1, .5, uNight)) * (1. + 1.7 * smoothstep(.1, .7, uNight));
  else if (style > 0 && style < 6) {
    vec4 r = style == 1 ? vec4(.045, .07, .955, .95) : style == 2 ? vec4(.2, .22, .8, .82)
           : style == 3 ? vec4(-1., .32, 2., .88) : style == 4 ? vec4(.08, .2, .92, .9) : vec4(.3, .32, .7, .74);
    vec2 f = fract(vWin), id = floor(vWin);
    vec2 m2 = clamp((f - r.xy) / aa + .5, 0., 1.) * clamp((r.zw - f) / aa + .5, 0., 1.);
    float far = smoothstep(.35, 1.1, max(aa.x, aa.y));
    vec2 area = vec2(min(r.z, 1.) - max(r.x, 0.), r.w - r.y);
    float m = mix(m2.x * m2.y, area.x * area.y, far);
    vec3 V = normalize(vPos - cameraPosition), n = normalize(vNor);
    float seed = hash(id + floor(vCol.rg * 91.));
    n = normalize(n + (vec3(seed, hash(id + 7.1), hash(id + 3.7)) - .5) * .045 * (1. - far));
    vec3 R = reflect(V, n);
    vec3 s = R.y > 0. ? sky(R) : mix(sky(vec3(R.x, .03, R.z)), vec3(.10, .12, .18), .55);
    s += vec3(3.2, 1.5, .5) * pow(max(dot(R, uSun), 0.), 90.) * sunlight();
    float open = mix(smoothstep(.12, 1.1, dot(light, vec3(.33))), .7, uNight);
    float F = mix(style == 1 ? .34 : .16, 1., pow(1. - max(dot(-V, n), 0.), 4.));
    vec3 glass = vec3(.035, .045, .055) * light + s * F * mix(.4, 1., open);
    if (style == 1) glass = mix(glass, glass * (vCol * 1.9 + .25), .6);
    // Blinds pulled part way down, a frame round the pane and shade under the lintel.
    vec2 pane = (f - max(r.xy, vec2(0.))) / (min(r.zw, vec2(1.)) - max(r.xy, vec2(0.))); float near = 1. - far;
    float drop = hash(id * 3.1 + 2.7), blind = step(style == 1 ? .82 : .5, hash(id * 1.3 + 9.2)) * smoothstep(0., aa.y * 2. + .01, pane.y - 1. + drop * .75);
    glass = mix(glass, mix(vec3(.62, .57, .5), vec3(.5, .46, .42), seed) * light * .62 + s * F * .25, blind * near * .85);
    if (style != 1 && style != 3) { float bar = 1. - clamp((abs(pane.x - .5) - .035) / (aa.x * 1.6) + .5, 0., 1.); glass = mix(glass, base * light * .8, bar * near * .8); }
    if (style != 1) glass *= 1. - .5 * near * smoothstep(.72, 1., pane.y);
    else col *= .8;
    // Windows come on one at a time as it gets dark; far away they blend into an even glow.
    float want = mix(.055, style == 1 ? .27 : style == 5 ? .6 : .34, uNight), h1 = hash(id * 1.7 + vCol.b * 37.), h2 = hash(id * 2.3 + 5.1);
    float lit = mix(step(1. - want, h1) * (.45 + .75 * h2), want * .7 * uNight, far);
    glass += (1. - .45 * blind * near) * mix(vec3(1.05, .56, .2), mix(vec3(1.05, .6, .26), vec3(.8, .86, 1.), step(.82, h2) * (1. - far)), uNight) * lit * mix(.8, 1.25, uNight);
    if (style == 4) col *= mix(1., .72, clamp((.2 - f.y) / aa.y + .5, 0., 1.) * (1. - far));
    col = mix(col, glass, m);
  }
  col = haze(col, vPos - cameraPosition);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Instanced props: simple sun + sky light, scaled by how much sun Blender found at that spot.
export const propVertex = /* glsl */ `
attribute vec4 color; attribute vec4 aTint; attribute float aLamp;
uniform float uTime, uSway, uWalk;
varying vec3 vCol, vPos, vNor; varying float vSun, vGlow, vLamp;
void main() {
  vLamp = aLamp; vCol = pow(color.rgb, vec3(2.2));
  vGlow = step(.98, color.r) * step(color.b, .9);
  if (min(color.r, min(color.g, color.b)) > .99) vCol = aTint.rgb;
  vSun = aTint.a;
  vec3 at = position;
  if (uWalk > .5) { // opposite arm and leg swing together
    float step_ = sin(uTime * 7.5 + float(gl_InstanceID) * 1.7), hip = position.y < .089 ? .088 : .146;
    if (abs(position.z) > .032 || position.y < .089) { float dir = (position.z > 0. ? 1. : -1.) * (position.y < .089 && abs(position.z) < .032 ? 1. : -1.); at.x += (hip - position.y) * step_ * dir * .55; }
    at.y += abs(step_) * .003;
  }
  vec4 w = modelMatrix * instanceMatrix * vec4(at, 1.);
  float k = position.y * position.y * uSway;
  w.x += k * (sin(uTime * .9 + w.z * .35) * .5 + sin(uTime * 2.3 + w.x) * .16); w.z += k * cos(uTime * .7 + w.x * .3) * .3;
  vPos = w.xyz; vNor = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const propFragment = /* glsl */ `
${common}
uniform float uWrap;
varying vec3 vCol, vPos, vNor; varying float vSun, vGlow, vLamp;
void main() {
  vec3 n = normalize(vNor); if (!gl_FrontFacing) n = -n;
  float d = max((dot(n, uSun) + uWrap) / (1. + uWrap), 0.);
  vec3 light = vec3(3.6, 2.15, 1.05) * d * vSun * sunlight() + mix(mix(vec3(.24, .2, .2), vec3(.5, .46, .56), n.y * .5 + .5), vec3(.07, .08, .16) * (1.2 + n.y * .5), uNight);
  light += vec3(1., .62, .32) * vLamp * uNight * (.75 - .35 * n.y);
  vec3 col = mix(vCol * light, vCol * (2.6 + 4. * uNight), vGlow);
  gl_FragColor = vec4(haze(col, vPos - cameraPosition), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const skyFragment = /* glsl */ `
${common}
varying vec3 vPos;
void main() {
  vec3 d = normalize(vPos); vec3 c = sky(d);
  // thin high clouds, lit from below by the sun
  vec2 q = d.xz / (max(d.y, 0.) + .16); q.x += uTime * .003;
  float n = noise(q * vec2(.9, 2.6)) * .55 + noise(q * vec2(2.1, 6.) + 4.) * .3 + noise(q * vec2(5., 14.) + 9.) * .15;
  float a = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz));
  float cl = smoothstep(.5, .86, n) * smoothstep(.015, .16, d.y) * (1. - smoothstep(.45, .95, d.y));
  c = mix(c, mix(mix(vec3(1.02, .62, .56), vec3(1.7, .95, .5), a * a), mix(vec3(.11, .10, .24), vec3(.62, .24, .22), a * a), uNight), cl * .55);
  float s = dot(d, uSun);
  c += (vec3(9., 5.4, 2.2) * smoothstep(.99972, .99984, s) + vec3(.9, .42, .12) * pow(max(s, 0.), 900.)) * (1. - smoothstep(.12, .4, uNight));
  if (uNight > .3 && d.y > .03) {
    vec3 g = d * 170., i = floor(g); float r = hash(i.xy + i.z * 7.3); vec3 o = fract(g) - .5 - (vec3(hash(i.yz), hash(i.zx), r) - .5) * .5;
    float star = step(.985, r) * smoothstep(.16, .02, length(o)) * (.55 + .45 * sin(uTime * 2. * r + r * 900.));
    c += vec3(.85, .9, 1.) * star * smoothstep(.3, 1., uNight) * smoothstep(.03, .4, d.y) * (1. - cl) * 1.3;
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const waterVertex = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vRef; varying vec3 vPos;
void main() { vRef = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const waterFragment = /* glsl */ `
${common}
uniform sampler2D tDiffuse; varying vec4 vRef; varying vec3 vPos;
vec2 slope(vec2 p) {
  vec2 e = vec2(.07, 0.); float t = uTime;
  #define H(q) (noise((q) * .55 + vec2(t * .16, t * .1)) * 1.1 + noise((q) * 1.7 - vec2(t * .22, -t * .17)) * .42 + noise((q) * 4.6 + vec2(t * .3, t * .42)) * .15)
  float h = H(p); return vec2(H(p + e.xy) - h, H(p + e.yx) - h) / e.x;
}
void main() {
  vec3 V = vPos - cameraPosition; float dist = length(V); V /= dist;
  vec2 s = slope(vPos.xz) * .055;
  float calm = 1. / (1. + dist * .018);
  vec3 n = normalize(vec3(-s.x * calm, 1., -s.y * calm));
  vec2 uv = vRef.xy / vRef.w + vec2(s.x * .32, s.y * .95) * mix(.28, 1., calm);
  vec3 refl = texture2D(tDiffuse, clamp(uv, .001, .999)).rgb;
  float F = .03 + .97 * pow(1. - max(dot(-V, n), 0.), 4.2);
  vec3 deep = vec3(.030, .075, .100) * (1. - .75 * uNight) + sky(vec3(0., 1., 0.)) * .06;
  vec3 col = mix(deep, refl * .94, clamp(F * 1.12, 0., 1.));
  vec3 R = reflect(V, normalize(vec3(-s.x * 2.4, 1., -s.y * 2.4)));
  col += vec3(7., 3.4, 1.2) * pow(max(dot(R, uSun), 0.), 420.) * .8 * (1. - smoothstep(.05, .5, uNight));
  gl_FragColor = vec4(haze(col, vPos - cameraPosition), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const gullVertex = /* glsl */ `
uniform float uTime; varying vec3 vPos, vNor;
void main() {
  float id = float(gl_InstanceID), a = uTime * (.22 + .03 * mod(id, 5.)) + id * 2.4, r = 3. + mod(id * 1.7, 4.), flap = sin(uTime * 7. + id * 1.9) * smoothstep(-.3, .5, sin(uTime * .5 + id));
  vec4 home = instanceMatrix * vec4(0., sin(uTime * .3 + id) * .6, 0., 1.);
  vec2 fwd = vec2(-sin(a), cos(a)), side = vec2(cos(a), sin(a));
  // Birds that drift too close to the camera shrink out of the way.
  float size = 1.05 * smoothstep(9., 17., distance(home.xyz + vec3(side.x, 0., side.y) * r, cameraPosition));
  vec3 p = position; p.y += abs(p.x) * (flap * .75 + .18) - max(abs(p.x) - .2, 0.) * flap * .6;
  float bank = .35; p.xy = vec2(p.x * cos(bank) - p.y * sin(bank), p.x * sin(bank) + p.y * cos(bank));
  p *= size;
  vec4 w = home; w.y += p.y; w.xz += side * (r + p.x) + fwd * p.z;
  vPos = w.xyz; vNor = vec3(0., 1., 0.); gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const gullFragment = /* glsl */ `
${common}
varying vec3 vPos, vNor;
void main() {
  vec3 light = mix(vec3(1.25, .95, .72), vec3(.16, .17, .28), uNight);
  gl_FragColor = vec4(haze(light * (gl_FrontFacing ? .92 : .6), vPos - cameraPosition), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Surf: lines of foam rolling up the beach. uv.x runs along the shore, uv.y from the sand out to sea.
export const surfVertex = /* glsl */ `
varying vec2 vUv; varying vec3 vPos;
void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const surfFragment = /* glsl */ `
${common}
uniform sampler2D uGrain; varying vec2 vUv; varying vec3 vPos;
void main() {
  float bend = (noise(vec2(vUv.x * .16, uTime * .05)) - .5) * .55 + (noise(vec2(vUv.x * .6, 3.)) - .5) * .12;
  float v = vUv.y + bend * vUv.y, lace = texture2D(uGrain, vPos.xz * .23 + vec2(0., uTime * .012)).r * .6 + texture2D(uGrain, vPos.xz * .09).g * .5, a = 0.;
  for (int i = 0; i < 3; i++) {
    float t = fract(uTime * .055 + float(i) / 3.), front = mix(.95, .04, t * (2. - t)), d = v - front;
    float crest = smoothstep(.0, .012, d) * smoothstep(.055, .012, d), trail = smoothstep(0., .02, d) * smoothstep(.26, .02, d) * smoothstep(.42, .72, lace);
    a = max(a, (crest * .95 + trail * .75) * smoothstep(0., .12, t) * (1. - smoothstep(.82, 1., t)));
  }
  a = max(a, smoothstep(.1, .0, abs(v - .06)) * smoothstep(.5, .8, lace) * .7);
  vec3 col = mix(vec3(1.15, .92, .78), vec3(.2, .22, .36), uNight);
  gl_FragColor = vec4(haze(col, vPos - cameraPosition), a * .9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The phone booth's window panes.
export const paneFragment = /* glsl */ `
${common}
varying vec2 vUv; varying vec3 vPos;
void main() {
  vec3 V = normalize(vPos - cameraPosition), n = normalize(cross(dFdx(vPos), dFdy(vPos))); if (dot(n, V) > 0.) n = -n;
  float F = .06 + .6 * pow(1. - max(dot(-V, n), 0.), 3.), streak = smoothstep(.02, .0, abs(fract((vUv.x + vUv.y * .55) * 1.4) - .4) - .07) * .05;
  gl_FragColor = vec4(sky(reflect(V, n)) * (F + streak) + vec3(1., .8, .5) * uNight * .02, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// FLEX figures: every frame of the rep is a row in a texture, blended in the vertex shader.
export const figureVertex = /* glsl */ `
uniform highp sampler2D uFrames; uniform vec2 uFrame; uniform float uMix, uScale, uFlat, uGround; uniform vec3 uSunAt;
attribute vec3 color;
varying vec3 vCol, vPos, vNor;
vec3 unpack(float w) { vec2 o = vec2(floor(w / 256.), mod(w, 256.)) / 255. * 2. - 1.; vec3 n = vec3(o, 1. - abs(o.x) - abs(o.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
void main() {
  vec4 a = texelFetch(uFrames, ivec2(gl_VertexID, int(uFrame.x)), 0), b = texelFetch(uFrames, ivec2(gl_VertexID, int(uFrame.y)), 0);
  vCol = pow(color, vec3(2.2));
  vec4 w = modelMatrix * vec4(mix(a.xyz, b.xyz, uMix) * uScale, 1.);
  vNor = normalize(mat3(modelMatrix) * mix(unpack(a.w), unpack(b.w), uMix));
  // For the shadow, slide every point along the sun's rays down to the deck.
  if (uFlat > .5) { w.xyz -= uSunAt * (w.y - uGround) / uSunAt.y; }
  vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const figureFragment = /* glsl */ `
${common}
uniform float uFlat, uLamp;
varying vec3 vCol, vPos, vNor;
void main() {
  if (uFlat > .5) { gl_FragColor = vec4(.10, .055, .05, .62 * sunlight()); return; }
  vec3 n = normalize(vNor), V = normalize(cameraPosition - vPos);
  float key = max((dot(n, uSun) + .22) / 1.22, 0.), rim = pow(1. - max(dot(n, V), 0.), 2.6);
  vec3 light = vec3(1.95, 1.12, .54) * key * sunlight() + mix(mix(vec3(.30, .19, .15), vec3(.30, .28, .37), n.y * .5 + .5), vec3(.08, .09, .19) * (1.2 + n.y * .5), uNight);
  light += vec3(1.15, .7, .36) * uLamp * uNight * (.7 + .3 * n.x);
  vec3 col = vCol * light + (vCol * .6 + .1) * vec3(1.3, .72, .46) * rim * mix(.34, .1, uNight);
  gl_FragColor = vec4(haze(col, vPos - cameraPosition), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Lamps, bulbs and fireworks: soft round sprites that keep a sensible size at any distance.
export const glowVertex = /* glsl */ `
uniform float uNight, uTime, uPixels; attribute vec4 aGlow; attribute float aSize; varying vec4 vGlow;
void main() {
  vec4 v = viewMatrix * modelMatrix * vec4(position, 1.);
  float on = smoothstep(.0, .3, uNight * 1.5 - .1 - aGlow.a * .5); // each lamp has its own moment to switch on
  vGlow = vec4(aGlow.rgb, on); gl_Position = projectionMatrix * v;
  gl_PointSize = on < .01 ? 0. : clamp(aSize * uPixels / -v.z, 1.6, 90.);
  float px = aSize * uPixels / -v.z; vGlow.a *= min(1., .35 + px * .4);
}`;
export const glowFragment = /* glsl */ `
varying vec4 vGlow;
void main() {
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
  float k = exp(-r * r * 26.) * 2.4 + pow(1. - r, 2.6) * .42;
  gl_FragColor = vec4(vGlow.rgb * k * vGlow.a, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Miniature look: blur away from a focus band, plus a light vignette.
export const lensFragment = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uFocus, uAmount; varying vec2 vUv;
void main() {
  float k = smoothstep(.16, .62, abs(vUv.y - uFocus)) * uAmount; vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (k > .01) {
    float w = 1.;
    for (int i = 1; i < 20; i++) {
      float a = float(i) * 2.39996, r = sqrt(float(i) / 20.) * k * uRes.y * .0105;
      c += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r / uRes).rgb; w += 1.;
    }
    c /= w;
  }
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .3;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
