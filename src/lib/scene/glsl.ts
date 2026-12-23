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
  // Same colours as sky() a hair above the horizon, minus the steps that come to nothing down there.
  float dist = length(toFrag); vec2 d = normalize(toFrag.xz), s = normalize(uSun.xz); float a = .5 + .5 * dot(d, s), g = a * a; vec3 low = vec3(0.);
  if (uNight < .998) low = mix(mix(vec3(.80, .50, .47), vec3(1.25, .56, .22), g), mix(vec3(.50, .44, .62), vec3(.86, .50, .40), g), .0161) + vec3(.62, .27, .06) * pow(max(dot(vec3(d.x, .015, d.y), uSun), 0.), 14.) * .8;
  if (uNight > .002) { float k = a * a * a * a; low = mix(low, mix(mix(vec3(.15, .14, .31), vec3(.95, .36, .20), k), mix(vec3(.065, .075, .22), vec3(.30, .15, .27), k), .0161), uNight); }
  return mix(col, low, 1. - exp(-pow(dist / 520., 1.3)));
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
uniform sampler2D uLight, uLamps, uGrain; uniform float uRange, uLampRange, uFine; uniform vec3 uFlash, uFlashAt;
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
  if (uFlash.r + uFlash.g + uFlash.b > .003) { vec3 to = uFlashAt - vPos; float reach = length(to); light += uFlash * (.3 + .7 * max(dot(up, to / reach), 0.)) / (1. + reach * reach * .0004); } // fireworks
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
  else if (style == 14) base *= mix(.86, 1.2, smoothstep(.3, 3.8, vPos.y));
  else if (style != 1 && style != 6) base *= .9 + .13 * fine.r + .1 * broad.g;
  vec3 col = base * light;
  #ifdef CROWNS
  if (style == 13) col += (vCol * vCol * 1.3 + vCol * .35) * vec3(1.35, 1.15, .9) * smoothstep(.25, .75, uNight) * (.62 + .38 * dot(up, normalize(vec3(-.5, -.35, .8)))); // floodlit crowns and sails
  #endif
  #ifdef LETTERS
  if (style == 14) { // enamel letters: glossy by day, softly lit from inside at night
    vec3 V = normalize(vPos - cameraPosition), R = reflect(V, up); R.y = abs(R.y);
    col = mix(base * light, vCol * 1.15, smoothstep(.15, .7, uNight) * .8) + sky(R) * (.035 + .5 * pow(1. - max(dot(-V, up), 0.), 4.)) * mix(smoothstep(.05, .6, dot(light, vec3(.33))), .6, uNight);
  }
  #endif
  if (style == 6) col = vCol * mix(light, vec3(1.), smoothstep(.1, .5, uNight)) * (1. + .75 * smoothstep(.1, .7, uNight));
  else if (style > 0 && style < 6) {
    vec4 r = style == 1 ? vec4(.045, .07, .955, .95) : style == 2 ? vec4(.2, .22, .8, .82)
           : style == 3 ? vec4(-1., .32, 2., .88) : style == 4 ? vec4(.08, .2, .92, .9) : vec4(.3, .32, .7, .74);
    vec2 f = fract(vWin), id = floor(vWin);
    vec2 m2 = clamp((f - r.xy) / aa + .5, 0., 1.) * clamp((r.zw - f) / aa + .5, 0., 1.);
    float far = smoothstep(.35, 1.1, max(aa.x, aa.y));
    vec2 area = vec2(min(r.z, 1.) - max(r.x, 0.), r.w - r.y);
    float m = mix(m2.x * m2.y, area.x * area.y, far);
    if (style == 1) col *= .8;
    if (style == 4) col *= mix(1., .72, clamp((.2 - f.y) / aa.y + .5, 0., 1.) * (1. - far));
    if (m > .002) { // only where there is glass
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
    vec2 room = style == 3 ? vec2(floor((id.x + 2. * hash(id.yy)) / 4.), id.y) : id; // long ribbon windows share a blind every few bays
    float drop = hash(room * 3.1 + 2.7) * (style == 3 ? .55 : 1.), blind = step(style == 1 ? .82 : style == 3 ? .7 : .5, hash(room * 1.3 + 9.2)) * smoothstep(0., aa.y * 2. + .01, pane.y - 1. + drop * .75);
    glass = mix(glass, mix(vec3(.62, .57, .5), vec3(.5, .46, .42), seed) * light * .62 + s * F * .25, blind * near * (style == 3 ? .5 : .85));
#ifdef FINE
    if (uFine > .5 && style == 3) glass *= 1. - .55 * near * (1. - clamp((min(f.x, 1. - f.x) - .025) / aa.x + .5, 0., 1.)); // slim mullions
#endif
    if (style != 1 && style != 3) { float bar = 1. - clamp((abs(pane.x - .5) - .035) / (aa.x * 1.6) + .5, 0., 1.); glass = mix(glass, base * light * .8, bar * near * .8); }
    if (style != 1) glass *= 1. - .5 * near * smoothstep(.72, 1., pane.y);
    // Windows come on one at a time as it gets dark; far away they blend into an even glow.
    float want = mix(.055, style == 1 ? .27 : style == 5 ? .6 : .34, uNight), h1 = hash(id * 1.7 + vCol.b * 37.), h2 = hash(id * 2.3 + 5.1);
    float lit = mix(step(1. - want, h1) * (.45 + .75 * h2), want * .7 * uNight, far);
    #ifdef FINE
    if (uFine > .5 && lit > .01) lit *= mix(1., (.55 + .75 * pane.y) * (1. - .45 * step(pane.y, .18 + .4 * hash(floor(vec2(pane.x * 4., 1.)) + id * 5.3)) * step(style == 1 ? 1.1 : .35, h2)), near); // ceiling light above, furniture below
    #endif
    glass += (1. - .45 * blind * near) * mix(vec3(1.05, .56, .2), mix(vec3(1.05, .6, .26), vec3(.8, .86, 1.), step(style == 3 ? .93 : .82, h2) * (1. - far)), uNight) * lit * mix(.8, 1.25, uNight);
    col = mix(col, glass, m);
    }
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
uniform float uWrap, uLeaf; uniform sampler2D uGrain; uniform vec3 uFlash;
varying vec3 vCol, vPos, vNor; varying float vSun, vGlow, vLamp;
void main() {
  vec3 n = normalize(vNor); if (!gl_FrontFacing) n = -n;
  float d = max((dot(n, uSun) + uWrap) / (1. + uWrap), 0.);
  vec3 light = vec3(3.6, 2.15, 1.05) * d * vSun * sunlight() + mix(mix(vec3(.24, .2, .2), vec3(.5, .46, .56), n.y * .5 + .5), vec3(.07, .08, .16) * (1.2 + n.y * .5), uNight);
  light += vec3(1., .62, .32) * vLamp * uNight * (.75 - .35 * n.y);
  light += uFlash * .6;
  vec3 paint = vCol;
  if (uLeaf > 0.) { // dappled leaves, with low sun glowing through from behind
    vec4 leaf = texture2D(uGrain, vec2(vPos.x + vPos.z, vPos.y * 1.3 + vPos.z * .4) * 1.35); paint *= .62 + .76 * leaf.r;
    light += vec3(1.5, 1.25, .3) * pow(max(dot(normalize(vPos - cameraPosition), uSun), 0.), 3.) * vSun * sunlight() * uLeaf;
  }
  vec3 col = mix(paint * light, vCol * (2.6 + 4. * uNight), vGlow);
  gl_FragColor = vec4(haze(col, vPos - cameraPosition), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const skyFragment = /* glsl */ `
${common}
uniform sampler2D uClouds, uGrain; uniform vec3 uMoon, uFlash, uFlashAt, uShootA, uShootB; uniform float uShoot;
varying vec3 vPos;
float sea(vec2 p, vec2 at, float size) { return smoothstep(size, size * .45, length(p - at)); }
void main() {
  vec3 d = normalize(vPos); vec3 c = sky(d);
  // thin high clouds, lit from below by the sun
  vec2 q = d.xz / (max(d.y, 0.) + .16); q.x += uTime * .003;
  vec2 k = texture2D(uClouds, q / 8.).rg; float n = k.r * .92 + k.g * .1, a = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz));
  // compare with the cloud a little way toward the sun: thinner there means this side catches the light
  float rim = clamp((n - texture2D(uClouds, (q + normalize(uSun.xz) * .16) / 8.).r) * 5., -1., 1.);
  float cl = smoothstep(.47, .72, n) * smoothstep(.015, .16, d.y) * (1. - smoothstep(.45, .95, d.y));
  c = mix(c, mix(mix(vec3(1.02, .62, .56), vec3(1.7, .95, .5), a * a), mix(vec3(.11, .10, .24), vec3(.62, .24, .22), a * a), uNight) * (1. + .22 * rim), cl * .62);
  float s = dot(d, uSun);
  c += (vec3(9., 5.4, 2.2) * smoothstep(.99972, .99984, s) + vec3(.9, .42, .12) * pow(max(s, 0.), 900.)) * (1. - smoothstep(.12, .4, uNight));
  float m = dot(d, uMoon);
  if (uNight > .1 && m > .93) { // a full moon comes up in the east as the sun goes down in the west
    if (m > .9995) {
      // the dark seas you can pick out by eye, with a little grain for the highlands
      vec3 off = d - uMoon; vec2 p = vec2(off.z + off.x * .3, off.y) / .0292; vec3 grain = texture2D(uGrain, p * .34).rgb; vec2 e = p + (texture2D(uGrain, p * .16 + .4).rg - .5) * .5;
      float seas = sea(e, vec2(-.30, .42), .40) + sea(e, vec2(.24, .36), .25) + sea(e, vec2(.42, .06), .29) + sea(e, vec2(.70, .32), .13) + sea(e, vec2(-.62, .05), .36) + sea(e, vec2(-.22, -.38), .30) + sea(e, vec2(.52, -.24), .15);
      vec3 face = vec3(1.02, .93, .77) * (1.06 - .52 * min(seas, 1.)) * (.86 + .28 * grain.r) * (1. - .22 * dot(p, p));
      c = mix(c, face, smoothstep(.99955, .99961, m) * smoothstep(.15, .6, uNight) * (1. - cl * .5));
    }
    c += vec3(.20, .17, .15) * (pow(m, 700.) + .4 * pow(m, 60.)) * smoothstep(.15, .7, uNight);
  }
  if (uShoot > 0.) {
    vec3 line = uShootB - uShootA; float along = clamp(dot(d - uShootA, line) / dot(line, line), 0., 1.);
    c += vec3(1.1, 1.15, 1.3) * uShoot * along * along * smoothstep(.0016, .0002, length(d - uShootA - line * along));
  }
  if (uFlash.r + uFlash.g + uFlash.b > .003) c += uFlash * (.05 + .30 * cl) * exp(-4. * (1. - dot(d, normalize(uFlashAt - cameraPosition))) * 6.);
  if (uNight > .3 && d.y > .03) {
    vec3 g = d * 170., i = floor(g); float r = hash(i.xy + i.z * 7.3); vec3 o = fract(g) - .5 - (vec3(hash(i.yz), hash(i.zx), r) - .5) * .5;
    float star = step(.974, r) * smoothstep(.10 + .10 * fract(r * 517.), .02, length(o)) * (.35 + 1.1 * fract(r * 913.)) * (.55 + .45 * sin(uTime * 2. * r + r * 900.));
    c += vec3(.85, .9, 1.) * star * smoothstep(.3, 1., uNight) * smoothstep(.03, .4, d.y) * (1. - cl) * 1.3;
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(gl_FragCoord.xy * .37) - .5) / 255.; // keeps smooth skies from banding
}`;

export const waterVertex = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vRef; varying vec3 vPos;
void main() { vRef = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const waterFragment = /* glsl */ `
${common}
uniform sampler2D tDiffuse, uWaves, uGrain; varying vec4 vRef; varying vec3 vPos;
vec2 slope(vec2 p) { // two copies of the same choppy surface sliding over each other never look repeated
  vec2 a = texture2D(uWaves, p / 16. + uTime * vec2(.0085, .0055)).rg, b = texture2D(uWaves, vec2(p.y, -p.x) / 11.3 + uTime * vec2(-.010, .0075)).rg;
  return (a - .5) * 2.7 + vec2(.5 - b.y, b.x - .5) * 1.9;
}
void main() {
  vec3 V = vPos - cameraPosition; float dist = length(V); V /= dist;
  float gust = texture2D(uGrain, vPos.xz * .0062 + uTime * .0011).g; // patches of breeze darken and roughen the bay
  vec2 s = slope(vPos.xz) * .055 * mix(.62, 1.35, smoothstep(.3, .7, gust));
  float calm = 1. / (1. + dist * .018);
  vec3 n = normalize(vec3(-s.x * calm, 1., -s.y * calm));
  vec2 uv = vRef.xy / vRef.w + vec2(s.x * .32, s.y * .95) * mix(.28, 1., calm) * min(1., 130. / dist);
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

// The lens, in three steps: shrink to half size with the blur radius in alpha, blur, then mix with the sharp picture.
// Radius is signed (minus is in front of the focus) and 1 is the widest blur, REACH of the picture's height.
const lens = /* glsl */ `
#define REACH .0125
uniform sampler2D tColor, tDepth; uniform float uNear, uFar, uFocus, uZone, uAmount; uniform vec2 uSize; varying vec2 vUv;
float radius(vec2 uv) {
  float z = texture2D(tDepth, uv).r, d = uNear * uFar / (uFar - z * (uFar - uNear)), off = 1. - uFocus / d;
  off = off < 0. ? min(off + uZone, 0.) * .75 : max(off - uZone, 0.) / max(1. - uZone, .2);
  return clamp(off * uAmount, -1., 1.) * (z > .99999 ? .45 : 1.); // moon, stars and clouds stay a little clearer
}`;
export const shrinkFragment = /* glsl */ `
${lens}
void main() {
  vec2 o = .5 / uSize; vec4 r = vec4(radius(vUv + o * vec2(-1., -1.)), radius(vUv + o * vec2(1., -1.)), radius(vUv + o * vec2(-1., 1.)), radius(vUv + o * vec2(1., 1.)));
  float near = min(min(r.x, r.y), min(r.z, r.w)), far = max(max(r.x, r.y), max(r.z, r.w));
  gl_FragColor = vec4(min(texture2D(tColor, vUv).rgb, vec3(14.)), near < -.02 ? near : far);
}`;
export const blurFragment = /* glsl */ `
${lens}
uniform sampler2D tHalf;
void main() {
  vec4 mid = texture2D(tHalf, vUv); float own = abs(mid.a), reach = own;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832; // hides the sample pattern
  vec2 aspect = vec2(uSize.y / uSize.x, 1.) * REACH;
  // Look around for anything in front that is blurred enough to spill over this point, so every sample lands where it counts.
  for (int i = 0; i < 12; i++) { float r = i < 5 ? .3 : .8, a = float(i) * 2.39996 + turn, n = -texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * aspect).a; if (n > r * .8) reach = max(reach, n); }
  if (reach < .05) { gl_FragColor = vec4(mid.rgb, 0.); return; }
  vec3 sum = mid.rgb; float w = 1., front = 0., soft = max(1.2 / (REACH * uSize.y), reach * .12);
  for (int i = 1; i <= TAPS; i++) {
    float r = sqrt(float(i) / float(TAPS)) * reach, a = float(i) * 2.39996 + turn; vec4 s = texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * aspect);
    // Things behind this point can't blur over it more than it is blurred itself.
    float size = s.a > mid.a + .02 ? min(abs(s.a), own * 1.5) : abs(s.a), k = smoothstep(r - soft, r + soft, size);
    sum += mix(sum / w, s.rgb, k); w += 1.; if (s.a < -.02) front += k * min(1., reach * reach / (s.a * s.a));
  }
  gl_FragColor = vec4(sum / w, clamp(front / float(TAPS) * 2., 0., 1.));
}`;
export const lensFragment = /* glsl */ `
${lens}
uniform sampler2D tSoft, tHalf;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  #ifndef SHARP
  vec2 o = 1.5 / uSize; vec4 s = (texture2D(tSoft, vUv + o) + texture2D(tSoft, vUv - o) + texture2D(tSoft, vUv + vec2(o.x, -o.y)) + texture2D(tSoft, vUv + vec2(-o.x, o.y))) * .25; c = mix(c, s.rgb, max(smoothstep(.5, 2.4, max(abs(radius(vUv)), -texture2D(tHalf, vUv).a) * REACH * uSize.y), s.a));
  #endif
  #ifdef VIGNETTE
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .3;
  #endif
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
}`;

// Mountains, suburbs and coast around the city. See terrain.ts.
export const terrainVertex = /* glsl */ `
varying vec3 vPos, vNor; void main() { vPos = position; vNor = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const terrainFragment = /* glsl */ `
${common}
uniform sampler2D uGrain; uniform vec3 uFlash; varying vec3 vPos, vNor;
void main() {
  if (vPos.y < -.3) discard;
  vec3 broad = texture2D(uGrain, vPos.xz * .011).rgb, fine = texture2D(uGrain, vPos.xz * .058 + vPos.y * .03).rgb;
  vec3 n = normalize(vNor * vec3(1.7, 1., 1.7) + vec3(fine.r - .5, 0., fine.g - .5) * .6 * smoothstep(2., 12., vPos.y));
  float steep = smoothstep(.12, .5, 1. - n.y);
  vec3 col = mix(vec3(.23, .165, .125), vec3(.155, .135, .085), smoothstep(.2, .85, broad.g * .6 + fine.g * .4)); // dry grass and chaparral
  col = mix(col, vec3(.20, .145, .13), steep * .6) * (.8 + .4 * fine.r);
  // Suburbs: rooftops and trees in blocks, melting into an even colour with distance.
  float town = smoothstep(6.5, 2.2, vPos.y) * smoothstep(.12, .02, 1. - normalize(vNor).y) * smoothstep(.1, .6, vPos.y + .5);
  vec2 p = vPos.xz / 1.7, id = floor(p), f = fract(p); float r = hash(id), far = smoothstep(.35, 1.1, max(fwidth(p.x), fwidth(p.y)));
  vec3 roof = r < .3 ? vec3(.40, .33, .27) : r < .45 ? vec3(.33, .17, .12) : r < .68 ? vec3(.27, .24, .22) : vec3(.11, .14, .06);
  float gap = step(.16, f.x) * step(.16, f.y); roof = mix(vec3(.15, .15, .14), roof, gap);
  col = mix(col, mix(roof, vec3(.225, .185, .14), far), town * .8);
  float sun = max((dot(n, uSun) + .05) / 1.05, 0.);
  vec3 light = vec3(5., 2.7, 1.3) * sun * sun * sunlight() + mix(vec3(.40, .34, .46), vec3(.05, .06, .13), uNight) * (.75 + .5 * n.y) + uFlash * .15;
  col = haze(col * light, (vPos - cameraPosition) * 1.12); // the marine layer sits thicker inland
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Cars on the street grid. aRoad is where a street starts and which way it runs; aRide is start, block length, street length, and which half of the traffic light cycle is green.
const ride = /* glsl */ `
attribute vec4 aRoad, aRide;
vec3 ride(out float fade) {
  float t = uTime / 11. - aRide.w, go = clamp((fract(t) - .05 * fract(aRide.x * 3.7)) / .38, 0., 1.);
  float s = mod(aRide.x + aRide.y * (floor(t) + go * go * (3. - 2. * go)), aRide.z);
  fade = smoothstep(0., .5, s) * smoothstep(0., .5, aRide.z - s);
  return vec3(aRoad.x + aRoad.z * s, .014, aRoad.y + aRoad.w * s);
}`;
export const rideVertex = /* glsl */ `
attribute vec4 color, aTint; uniform float uTime;
varying vec3 vCol, vPos, vNor; varying float vSun, vGlow, vLamp;
${ride}
void main() {
  vCol = pow(color.rgb, vec3(2.2)); vGlow = step(.98, color.r) * step(color.b, .9); vLamp = .5; vSun = aTint.a;
  if (min(color.r, min(color.g, color.b)) > .99) vCol = aTint.rgb;
  float fade; vec3 at = ride(fade); vec2 d = aRoad.zw; mat3 turn = mat3(d.x, 0., d.y, 0., 1., 0., -d.y, 0., d.x);
  vPos = at + turn * (position * fade); vNor = turn * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
}`;

// Head and tail lights. Each only shows from the side it points at.
export const beamVertex = /* glsl */ `
uniform float uNight, uTime, uPixels; attribute float aEnd; varying vec4 vGlow;
#ifdef RIDE
${ride}
#else
attribute vec3 aDir;
#endif
void main() {
  #ifdef RIDE
  float fade; vec3 at = ride(fade), dir = vec3(aRoad.z, 0., aRoad.w);
  #else
  float fade = 1.; vec3 at = position, dir = aDir;
  #endif
  at += dir * aEnd * .24 + vec3(0., .1, 0.);
  vec4 v = viewMatrix * vec4(at, 1.); float seen = smoothstep(-.45, .6, dot(dir * aEnd, normalize(cameraPosition - at))), px = (aEnd > 0. ? 1.05 : .8) * uPixels / -v.z;
  vGlow = vec4(aEnd > 0. ? vec3(1., .86, .62) : vec3(1., .1, .04), fade * seen * smoothstep(.12, .5, uNight) * min(1., .4 + px * .35));
  gl_Position = projectionMatrix * v; gl_PointSize = vGlow.a < .01 ? 0. : clamp(px, 1.7, 40.);
}`;

// Fireworks: every spark is a short string of points, each a moment behind the one in front.
export const burstVertex = /* glsl */ `
uniform float uPixels, uTime; uniform vec4 uShell[SHELLS], uHot[SHELLS], uCool[SHELLS]; // where and how old, colour and size, second colour and kind
attribute vec4 aSpark; attribute float aShell, aTrail; varying vec4 vGlow;
void main() {
  int i = int(aShell + .5); vec4 shell = uShell[i], hot = uHot[i], cool = uCool[i];
  float kind = cool.w, rise = 1.25, t = shell.w, alpha = 0., size = 1.; vec3 p = vec3(shell.x, 0., shell.z), c = hot.rgb;
  if (t < rise) { // the rocket going up
    float u = max(0., t / rise - aTrail * .16); p.y = shell.y * (1. - (1. - u) * (1. - u)); p.x += sin(u * 9.) * .12 * aTrail;
    alpha = aSpark.w < .012 ? (1. - aTrail) * .8 : 0.; c = vec3(1., .72, .4); size = .8;
  } else {
    float willow = step(.5, kind) * step(kind, 1.5), ring = step(1.5, kind) * step(kind, 2.5), life = mix(2.5, 4.1, willow), u = t - rise - aTrail * mix(.26, .7, willow) * min(1., (t - rise) * 1.4);
    if (u > 0.) {
      vec3 d = aSpark.xyz * (.82 + .18 * fract(aSpark.w * 57.));
      if (ring > .5) { float a = aSpark.w * 6.2832; d = fract(aSpark.w * float(SPARKS) * .5) < .5 ? vec3(cos(a), sin(a) * .5, sin(a) * .8) : aSpark.xyz * .42; }
      p.y = shell.y; p += d * hot.w * (1. - exp(-u * mix(2.5, 1.5, willow))); p.y -= u * u * mix(.42, .78, willow);
      float age = (t - rise) / life; alpha = pow(max(0., 1. - age), 1.4) * pow(1. - aTrail, 1.6) * .8;
      c = mix(c, cool.rgb, smoothstep(.22, .5, age)); c = mix(vec3(1.6, 1.45, 1.2), c, smoothstep(0., .09, age));
      if (age > .45) alpha *= .55 + .45 * sin(uTime * 34. + aSpark.w * 400.);
      size = mix(1.15, .5, aTrail) * (1. + .5 * (1. - smoothstep(0., .12, age)));
    }
  }
  vec4 v = viewMatrix * vec4(p, 1.); vGlow = vec4(c * 1.5, alpha); gl_Position = projectionMatrix * v; gl_PointSize = alpha < .01 ? 0. : clamp(size * uPixels / -v.z, 1.5, 60.);
}`;

// Foam behind the ferry. uv.x runs back from the bow, uv.y across.
export const wakeFragment = /* glsl */ `
${common}
uniform sampler2D uGrain; uniform float uSpeed; varying vec2 vUv; varying vec3 vPos;
void main() {
  float back = vUv.x, side = abs(vUv.y - .5) * 2., lace = texture2D(uGrain, vPos.xz * .42).r * .6 + texture2D(uGrain, vPos.xz * .15 + uTime * .02).g * .5;
  float arm = smoothstep(.10, .0, abs(side - .16 - back * .78)) * (1. - back), wash = smoothstep(.22 + back * .12, .05, side) * smoothstep(.16, .3, back) * (1. - back);
  float a = (arm * .8 + wash) * smoothstep(.34, .72, lace) * uSpeed;
  gl_FragColor = vec4(haze(mix(vec3(1.15, .92, .78), vec3(.22, .24, .38), uNight), vPos - cameraPosition), a * .85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
