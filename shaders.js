'use strict';
/* All GLSL. COMMON goes in front of every program, LIGHT in front of every fragment shader that lights something. */

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define SIZE 360.
#define TEX 768.
uniform sampler2D uH, uM, uN, uF;
uniform mat4 uVP, uLVP;
uniform vec3 uCam, uL, uSun, uAmb, uGnd, uTop, uHor;
uniform vec4 uSeason;                 // spring, autumn, snow lying, bare branches
uniform float uT, uNight, uMist, uWet, uClip;
uniform vec4 uLamps[16];
float sat(float x){ return clamp(x, 0., 1.); }
vec4 tx(vec2 u){ return textureLod(uN, u, 0.); }
float nf(vec2 u){ return textureLod(uF, u + .5 / 512., 0.).r; }
float ns(vec2 u){ return textureLod(uF, u + .5 / 512., 0.).g; }
float H(vec2 p){ return textureLod(uH, p / SIZE + .5, 0.).r; }
vec3 landN(vec2 p){ float e = SIZE / TEX; return normalize(vec3(H(p - vec2(e,0)) - H(p + vec2(e,0)), 2. * e, H(p - vec2(0,e)) - H(p + vec2(0,e)))); }
float farLand(vec2 p){
  float r = length(p), a = ns(p * .0013 + vec2(.13, .57)) + (nf(p * .0021) - .5) * .09, b = nf(p * .00061 + vec2(.71, .22)), ridge = clamp(1. - abs(a - .5) * 5.2, 0., 1.);
  return 9. + (nf(p * .006) - .5) * 16. + smoothstep(175., 560., r) * (14. + 125. * smoothstep(.36, .62, b) * pow(ridge, 1.4) + 48. * ridge);
}
vec3 meadow(vec2 p){                  // one grass colour for the ground and the blades on it
  float dab = tx((p + (tx(p * .035).rg - .5) * 3.) * .052).r, big = tx(p * .0065).r, mid = tx(p * .013 + .4).r;
  vec3 g = mix(vec3(.31, .47, .17), vec3(.50, .60, .22), smoothstep(.42, .66, dab)); g = mix(g, vec3(.20, .36, .17), smoothstep(.50, .32, mid) * .7); g = mix(g, vec3(.61, .60, .29), smoothstep(.6, .78, big) * .5);
  g = mix(g, g * vec3(.95, 1.16, .86) + vec3(.0, .03, .0), uSeason.x);
  vec3 a = mix(vec3(.62, .52, .24), vec3(.70, .47, .20), smoothstep(.4, .65, dab)); a = mix(a, vec3(.45, .45, .20), smoothstep(.52, .36, mid) * .75); return mix(g, a, uSeason.y * .85);
}
// Snow settles patch by patch, first on flat ground.
float snowAt(vec2 p, float up){ float n = tx(p * .017).r * .6 + tx(p * .083).r * .4; return smoothstep(.0, .14, uSeason.z * 1.25 - .12 - n * .72 - (1. - up) * .75 * (1.4 - uSeason.z)) * step(.001, uSeason.z); }
`;

const LIGHT = `
uniform highp sampler2DShadow uShadow; uniform float uShR;
float cloud(vec2 p){ return 1. - .36 * smoothstep(.5, .68, tx(p * .0017 + vec2(uT * .0012, uT * .0005)).r) * (1. - uNight); }
float shadowAt(vec3 p){
  vec3 s = (uLVP * vec4(p, 1.)).xyz * .5 + .5; vec2 e = abs(s.xy - .5); float edge = smoothstep(.5, .44, max(e.x, e.y)); if (edge <= 0. || s.z > 1.) return 1.;
  s.z -= .0002 + uShR * .0000065; float o = 1.4 / 3072., v = texture(uShadow, s);
  v += texture(uShadow, s + vec3(-o, -o * .4, 0)) + texture(uShadow, s + vec3(o * .4, -o, 0)) + texture(uShadow, s + vec3(o, o * .4, 0)) + texture(uShadow, s + vec3(-o * .4, o, 0));
  return mix(1., v * .2, edge);
}
vec3 lamps(vec3 p, vec3 n){
  vec3 c = vec3(0); if (uNight <= .01) return c;
  for (int i = 0; i < 16; i++){ if (uLamps[i].w <= 0.) continue; vec3 d = uLamps[i].xyz - p; float r = dot(d, d); if (r > 330.) continue; c += vec3(1., .50, .17) * uLamps[i].w * (.35 + .65 * sat(dot(n, d) / sqrt(r + .01))) / (1. + r * .13) * smoothstep(330., 60., r); }
  return c * uNight;
}
vec3 lit(vec3 alb, vec3 n, vec3 p, float sh, float dab){
  float d = dot(n, uL), k = smoothstep(-.02, .46, d + (dab - .5) * .34) * (.72 + .28 * sat(d)) * sh;
  return alb * (mix(uGnd, uAmb, n.y * .5 + .5) * (.9 + .25 * dab) + uSun * k + lamps(p, n));
}
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.); vec3 c = mix(uHor, uTop, pow(sat(y * 1.45), .55)); float s = sat(dot(d, uL)); return c + uSun * (.10 * pow(s, 6.) + .22 * pow(s, 60.));
}
vec3 haze(vec3 c, vec3 p){
  vec3 v = p - uCam; float d = length(v); vec3 air = mix(uHor * .9, uTop * .5 + uHor * .42, .35) + uSun * .10 * pow(sat(dot(v / d, uL)), 5.);
  c = mix(c, air, (1. - exp(-pow(d * .00125, 1.25))) * .94);
  float low = exp(-max(p.y, 0.) * .13) * (.6 + .8 * tx(p.xz * .006 + vec2(uT * .0016, 0)).r); return mix(c, uHor * .93 + uSun * .05, (1. - exp(-d * .011 * uMist * low)) * .85);
}
vec3 snowy(vec3 alb, float s, float dab){ return mix(alb, mix(vec3(.84, .88, .96), vec3(.97, .97, .98), smoothstep(.35, .65, dab)), s); }
void clip3(vec3 p){ if (uClip > .5 && p.y < -.02) discard; }
`;

const SH = {};
const LANDFS = `
  vec3 rockCol(vec3 p, vec3 n, float dab, float fine, float near, out vec3 bend){
    float warp = (tx(p.xz * .013).r - .5) * 5. + (tx(vec2(p.x + p.z, p.y) * .05).r - .5) * 1.4, lay = p.y * .8 + warp + p.x * .22 - p.z * .1;
    vec2 side = abs(n.x) > abs(n.z) ? p.zy : p.xy; side += (tx(side * .045).rg - .5) * 2.6;
    float s1 = tx(vec2(lay * .05, .31)).r, face = tx(vec2(side.x * .034, side.y * .02)).r, crack = tx(vec2(side.x * .05, side.y * .021)).a;
    vec3 c = mix(vec3(.43, .41, .44), vec3(.72, .67, .60), smoothstep(.34, .64, face * .6 + s1 * .4)); c = mix(c, vec3(.58, .47, .41), smoothstep(.55, .7, s1) * .5);
    c *= mix(1., .62, smoothstep(.06, 0., crack) * smoothstep(.42, .58, tx(side * .021 + .2).r) * mix(.4, .85, near)); c *= .86 + .28 * fine;
    bend = vec3(face - .5, (dab - .5) * .4, crack * .4 - .2); return c;
  }`;
SH.land = {
  vs: `out vec3 vP; void main(){ ivec2 i = ivec2(gl_VertexID % 384, gl_VertexID / 384) * 2; float h = texelFetch(uH, i, 0).r; vP = vec3((float(i.x) + .5) / TEX * SIZE - SIZE * .5, h, (float(i.y) + .5) / TEX * SIZE - SIZE * .5);
  #ifdef DEPTH
    gl_Position = uLVP * vec4(vP, 1.);
  #else
    gl_Position = uVP * vec4(vP, 1.);
  #endif
  }`,
  fs: `in vec3 vP; out vec4 o; uniform vec4 uPort[2];` + LANDFS + `
  void main(){
    vec3 p = vP; clip3(p);
    for (int i = 0; i < 2; i++) { vec2 d = p.xz - uPort[i].xz; float c = cos(uPort[i].w), s = sin(uPort[i].w), a = d.x * c + d.y * s, b = -d.x * s + d.y * c; if (a > -.95 && a < 17. && abs(b) < 2.02 && p.y < uPort[i].y + 4.3 && p.y > uPort[i].y - .37) discard; }
    vec3 n = landN(p.xz); vec4 m = textureLod(uM, p.xz / SIZE + .5, 0.); float dist = length(uCam - p), near = smoothstep(70., 12., dist);
    float dab = tx((p.xz + (tx(p.xz * .035).rg - .5) * 3.) * .052).r, fine = tx(p.xz * .23).r, big = tx(p.xz * .0065).r, e = tx(p.xz * .09).r - .5;
    vec3 bend, grass = meadow(p.xz) * (.9 + .2 * fine), rock = rockCol(p, n, dab, fine, near, bend);
    vec3 shore = mix(vec3(.60, .52, .42), vec3(.78, .69, .54), dab); float peb = smoothstep(.16, .06, tx(p.xz * .21).b); shore = mix(shore, vec3(.50, .47, .46), peb * near * .7); shore = mix(shore, shore * .62, smoothstep(.22, .02, p.y));
    float wr = smoothstep(.80, .68, n.y + e * .22 + (big - .5) * .1), ws = smoothstep(.95, .35, p.y + e * 1.3); vec3 alb = mix(mix(grass, shore, ws), rock, wr);
    // Crop rows, dirt paths, ballast
    float row = sin((p.x * .343 - p.z * .939) * 5.2 + tx(p.xz * .02).r * 2.) * .5 + .5; vec3 crop = mix(mix(vec3(.80, .62, .26), vec3(.93, .78, .40), row), mix(vec3(.38, .28, .19), vec3(.42, .60, .22), row), uSeason.x); crop = mix(crop, mix(vec3(.40, .29, .20), vec3(.66, .51, .30), row), uSeason.y * .75); alb = mix(alb, crop * (.88 + .24 * fine), smoothstep(.35, .6, m.b + e * .2));
    float path = smoothstep(.35, .6, m.g + e * .5); alb = mix(alb, mix(vec3(.62, .49, .35), vec3(.76, .63, .46), dab) * (.92 + .16 * fine), path);
    float bal = smoothstep(.3, .62, m.r + e * .5), st = tx(p.xz * .34).b, st2 = tx(p.xz * .34 + .5).r; vec3 gravel = mix(vec3(.40, .37, .36), vec3(.66, .61, .56), smoothstep(.3, .7, st2)) * mix(1.1, .66, smoothstep(.2, .6, st) * near); alb = mix(alb, gravel, bal);
    float grassy = (1. - wr) * (1. - ws) * (1. - path) * (1. - bal);
    float fallen = uSeason.y * smoothstep(.13, .07, tx(p.xz * .19 + tx(p.xz * .06).rg * .4).b) * smoothstep(.44, .56, tx(p.xz * .0072 + vec2(.33, .9)).r) * near; alb = mix(alb, mix(vec3(.80, .36, .13), vec3(.90, .62, .18), fine), fallen * .8);
    alb = mix(alb, alb * vec3(.66, .64, .66), uWet * .6);
    float s = snowAt(p.xz, n.y) * (1. - .55 * bal * smoothstep(.25, .45, st)) * smoothstep(.0, .3, p.y); alb = snowy(alb, s, dab);
    vec3 nn = normalize(n + bend * wr * .9 * (1. - s * .7) + vec3(dab - .5, 0, fine - .5) * mix(.22, .10, s) * grassy);
    float sh = shadowAt(p + n * (.05 + uShR * .0011)) * cloud(p.xz); vec3 c = lit(alb * alb, nn, p, sh, dab);
    c += uSun * s * sh * smoothstep(.93, 1., tx(p.xz * 1.9).g + .28 * step(.93, tx(p.xz * 3.7).r)) * .5 * near;
    if (p.y < .05) { float d = -p.y; c = mix(c * exp(-d * vec3(.62, .22, .20)), vec3(.03, .15, .16) * (uAmb + uSun * .35), 1. - exp(-d * .42)); }
    o = vec4(haze(c, p), 1.);
  }`,
};
// Mountains beyond the map, on a ring grid that widens with distance.
SH.far = {
  vs: `out vec3 vP; void main(){ int a = gl_VertexID % 385, r = gl_VertexID / 385; float t = float(a) / 384. * 6.28318, k = float(r) / 95.; vec2 d = vec2(cos(t), sin(t)); float sq = 1. / max(abs(d.x), abs(d.y));
    vec2 p = d * (sq * 176. + pow(k, 1.9) * 1900.); float h = farLand(p) - 1.2 * smoothstep(196., 178., max(abs(p.x), abs(p.y))); vP = vec3(p.x, h, p.y); gl_Position = uVP * vec4(vP, 1.); }`,
  fs: `in vec3 vP; out vec4 o;` + LANDFS + `
  void main(){
    vec3 p = vP; clip3(p); float e = 5.; vec3 n = normalize(vec3(farLand(p.xz - vec2(e, 0)) - farLand(p.xz + vec2(e, 0)), 2. * e, farLand(p.xz - vec2(0, e)) - farLand(p.xz + vec2(0, e)))); n = normalize(n + vec3(tx(p.xz * .008).r - .5, 0, tx(p.xz * .008 + .4).r - .5) * .9);
    float dab = tx(p.xz * .02).r, fine = tx(p.xz * .06).r, w = tx(p.xz * .0072 + vec2(.33, .9)).r; vec3 bend, rock = rockCol(p * vec3(.4), n, dab, fine, 0., bend);
    vec3 wood = mix(vec3(.17, .31, .18), vec3(.30, .44, .20), smoothstep(.35, .65, fine)); wood = mix(wood, mix(vec3(.72, .40, .16), vec3(.55, .30, .16), smoothstep(.4, .6, dab)), uSeason.y * smoothstep(.42, .55, dab) * .85); wood = mix(wood, vec3(.33, .28, .27), uSeason.w * .6);
    vec3 alb = mix(meadow(p.xz * .5), wood, smoothstep(.40, .5, w + (fine - .5) * .3) * smoothstep(125., 80., p.y)); alb = mix(alb, rock, smoothstep(.80, .60, n.y + (fine - .5) * .3 - smoothstep(60., 150., p.y) * .12));
    float cap = smoothstep(105., 135., p.y + (dab - .5) * 50.) * smoothstep(.35, .7, n.y); alb = snowy(alb, max(cap, snowAt(p.xz * .4, n.y) * mix(1., .72, smoothstep(.44, .56, w))), dab);
    o = vec4(haze(lit(alb * alb, normalize(n + bend * .3), p, cloud(p.xz), dab), p), 1.);
  }`,
};

SH.thing = {
  vs: `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec3 aC; layout(location=4) in vec2 aK;
  layout(location=5) in vec4 iA; layout(location=6) in vec4 iB;   // position+scale | yaw, tint seed, pitch or spin, -
  out vec3 vP, vN, vC, vO; out vec2 vU; flat out float vK; flat out float vSeed;
  void main(){
    float c = cos(iB.x), s = sin(iB.x), cp = cos(iB.z), sp = sin(iB.z); mat2 R = mat2(c, s, -s, c), Q = mat2(cp, sp, -sp, cp); vec3 p = aP * iA.w, n = aN; vO = aP; p.xy = Q * p.xy; n.xy = Q * n.xy; p.xz = R * p.xz; n.xz = R * n.xz;
    if (aK.x > 0.) { vec2 wp = iA.xz; float gust = tx(wp * .006 - vec2(uT * .018, uT * .007)).r, ph = uT * 1.7 + wp.x * .3 + wp.y * .2 + aP.y * .4; p.xz += aK.x * iA.w * (vec2(.16, .07) * gust * 1.5 + vec2(sin(ph), cos(ph * .8)) * (.02 + .05 * gust)); if (aK.y < 2.5) p.y += aK.x * sin(ph * 2.3 + aP.x * 3. + aP.z * 2.) * .02; }
    p += iA.xyz; vP = p; vN = n; vC = aC; vU = aU; vK = aK.y; vSeed = iB.y;
  #ifdef DEPTH
    gl_Position = uLVP * vec4(p, 1.);
  #else
    gl_Position = uVP * vec4(p, 1.);
  #endif
  }`,
  cut: `
  void cut(vec2 u, float k, vec3 col, float seed, float dist){
    if (k > .5 && k < 1.5) { if (fract(col.g * 97.3 + col.r * 41.7) < uSeason.w * 1.02) discard; float a = atan(u.y, u.x) * 1.1141 + seed * 3., leaf = 1. - abs(fract(a) - .5) * 2.; if (length(u) > mix(.34, 1., pow(leaf, .75)) + smoothstep(40., 160., dist) * .25) discard; }
    else if (k > 1.5 && k < 2.5) { float x = abs(u.x), t = fract(x * 4.5 + seed * 7.); if (u.y > .80 + .2 * (1. - abs(t - .5) * 2.) - x * .16) discard; }
  }`,
  fs: `in vec3 vP, vN, vC, vO; in vec2 vU; flat in float vK; flat in float vSeed; out vec4 o;
  void main(){
    clip3(vP); float dist = length(uCam - vP); cut(vU, vK, vC, vSeed, dist); int k = int(vK + .5);
    vec3 n = normalize(vN), alb = vC, p = vP, v = (uCam - vP) / dist; float dab = tx(p.xz * .06 + p.y * .043).r, fine = tx(p.xz * .21 + p.y * .17).r, bias = .1, emit = 0., gloss = 0., snow = 1.;
    if (k == 1) {
      vec3 g = mix(alb, alb * vec3(1.3, 1.12, .8), smoothstep(.35, 1., vSeed)); g = mix(g, alb * vec3(.72, .92, 1.05), smoothstep(.35, 0., vSeed) * .8);
      float pick = fract(vSeed * 7.31); vec3 sp = pick < .34 ? mix(vec3(.96, .66, .74), vec3(.99, .87, .89), fract(vC.r * 57.)) : g * vec3(1.22, 1.3, .9); g = mix(g, sp, uSeason.x);
      vec3 au = pick < .3 ? vec3(.80, .27, .12) : pick < .62 ? vec3(.90, .50, .13) : pick < .88 ? vec3(.93, .71, .20) : vec3(.55, .52, .18); g = mix(g, au * (.82 + .36 * fract(vC.r * 57.)), uSeason.y);
      float r = length(vU), a = fract(atan(vU.y, vU.x) * 1.1141 + vSeed * 3.); alb = g * (.86 + .3 * fine) * (.74 + .38 * r) * (a > .5 ? 1.07 : .93); bias = .7; snow = .55;
    } else if (k == 2) { alb *= .7 + .55 * vU.y; alb *= .85 + .3 * fine; alb = mix(alb, alb * vec3(1.15, 1.12, .85), vSeed); bias = .45; snow = .95 * smoothstep(.15, .9, vU.y + (fine - .5) * .8); }
    else if (k == 3) { vec3 b = abs(n); float t = (tx(p.xz * .06 + p.y * .02).r * b.y + tx(p.zy * .06).r * b.x + tx(p.xy * .06).r * b.z) / (b.x + b.y + b.z); alb = mix(vec3(.42, .40, .42), vec3(.74, .69, .61), smoothstep(.34, .64, t)); alb = mix(alb, vec3(.40, .46, .24), smoothstep(.55, .95, n.y + (dab - .5) * 1.1) * .7); alb = mix(alb, alb * .5, smoothstep(.3, .0, p.y)); n = normalize(n + vec3(t - .5, fine - .5, 0) * .7); }
    else if (k == 4) { emit = 1.; gloss = .6; alb = mix(vec3(.20, .28, .32), alb, uNight); snow = 0.; }
    else if (k == 5) { alb *= .76 + .5 * tx(vec2(vU.x * .13, p.y * .03 + vSeed)).r; alb *= 1. - .28 * smoothstep(.12, .02, tx(vec2(vU.x * .25, p.y * .05)).a); snow = .7; }
    else if (k == 6) { vec2 q = vec2(vU.x * 2.6 + .5 * step(.5, fract(vU.y * 1.6)), vU.y * 3.2); vec2 f = fract(q); float id = tx(floor(q) * .137).r; alb *= .74 + .5 * id; alb *= mix(1., .62, smoothstep(.22, .0, f.y)) * mix(1., .8, smoothstep(.08, .0, min(f.x, 1. - f.x))); alb = mix(alb, vec3(.42, .45, .24), smoothstep(.6, .75, dab) * .45); }
    else if (k == 7) { vec2 q = vec2(abs(n.x) > abs(n.z) ? p.z : p.x, p.y) * vec2(1.15, 2.1); if (n.y > .7) q = p.xz * 1.5; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q); float id = tx(floor(q) * .173).r, j = min(min(f.x, 1. - f.x) * 1.7, min(f.y, 1. - f.y)); alb *= .78 + .44 * id; alb = mix(alb, alb * vec3(1.05, .95, .86), step(.55, id)); alb *= mix(.66, 1., smoothstep(.02, .10, j)); alb = mix(alb, alb * vec3(.55, .56, .5), smoothstep(2.4, .0, p.y) * .8); alb = mix(alb, vec3(.38, .43, .22), smoothstep(.6, .74, dab + n.y * .12) * .5); snow = .9; }
    else if (k == 8) { gloss = 1.; alb *= .93 + .14 * fine; snow = .35; }
    else if (k == 9) { alb *= .8 + .4 * fine; snow = .1; }
    else { alb *= .88 + .24 * tx(vec2((p.x + p.z) * .06, p.y * .11)).r; }
    alb = mix(alb, alb * .72, uWet * .5); float s = uSeason.z * snow * smoothstep(.30, .62, n.y + (fine - .5) * .5 + uSeason.z * .15 - .15); alb = snowy(alb, sat(s), dab);
    float leafy = step(.5, vK) * step(vK, 2.5), sh = shadowAt(p + n * (.05 + uShR * .0009) + uL * bias) * cloud(p.xz); vec3 c = lit(alb * alb, n, p, sh, k == 8 ? .5 : mix(dab, fine, .4));
    if (leafy > .5) c += alb * alb * uSun * vec3(.55, .6, .2) * pow(sat(-dot(v, uL)), 3.) * sh * 1.2;
    if (gloss > 0.) { vec3 r = reflect(-v, n); float f = .05 + .6 * pow(1. - sat(dot(n, v)), 4.); c = mix(c, skyCol(r) * (r.y > 0. ? 1. : .4), f * gloss); c += uSun * pow(sat(dot(r, uL)), 48.) * 1.3 * gloss * sh; }
    if (emit > 0.) c = mix(c, (alb.g > .8 ? vec3(4.5, 3.4, 1.9) : vec3(3., 1.6, .55)) * (.8 + .4 * fine), smoothstep(.12, .5, uNight));
    if (uClip < .5 && p.y < 0.) c = mix(c * exp(p.y * vec3(.62, .22, .20)), vec3(.03, .15, .16) * (uAmb + uSun * .35), 1. - exp(p.y * .42));
    o = vec4(haze(c, p), 1.);
  }`,
  depth: `in vec3 vP, vN, vC, vO; in vec2 vU; flat in float vK; flat in float vSeed; void main(){ cut(vU, vK, vC, vSeed, 0.); }`,
};

SH.grass = {
  vs: `uniform vec3 uPatch; uniform vec4 uGrid; out vec3 vC, vP; out vec2 vU; out float vY; flat out float vF;
  void main(){
    int n = int(uGrid.y), id = gl_InstanceID; vec2 cell = vec2(id % n, id / n) - float(n) * .5 + floor(uPatch.xy / uGrid.x);
    vec4 r = fract(tx((cell + .5) * vec2(37., 71.) / 512.) * vec4(7.3, 9.1, 5.7, 11.3)), r2 = fract(tx((cell + .5) * vec2(113., 53.) / 512. + .37) * vec4(8.7, 6.1, 9.9, 7.7)); vec2 p = (cell + r.xy) * uGrid.x;
    gl_Position = vec4(2., 2., 2., 1.); vC = vP = vec3(0); vU = vec2(0); vY = vF = 0.; vec4 cp = uVP * vec4(p.x, uPatch.z, p.y, 1.); if (abs(cp.x) > cp.w * 1.25 + 3. || cp.w < -2.) return;
    float d = distance(p, uPatch.xy), R = n > 200 ? float(n) * uGrid.x * .49 : 29., fade = smoothstep(R, R * .6, d); float h = H(p); vec4 m = textureLod(uM, p / SIZE + .5, 0.); vec3 ln = landN(p); bool fl = uGrid.z > .5;
    float crop = smoothstep(.4, .7, m.b), grow = fade * smoothstep(.76, .84, ln.y) * smoothstep(.75, 1.2, h) * (1. - smoothstep(.1, .4, m.r + m.g)) * (1. - .8 * snowAt(p, ln.y)); if (fl) grow *= smoothstep(.53, .62, tx(p * .011 + .6).r) * (1. - uSeason.y * .85) * (1. - uSeason.z) * (1. - crop) * step(.3, r2.z);
    if (grow < .08) return; float gust = tx(p * .006 - vec2(uT * .018, uT * .007)).r; vec2 wind = vec2(.9, .4) * (gust - .3) * .5 + vec2(sin(uT * 2.3 + p.x), cos(uT * 1.9 + p.y)) * .05; vec3 q = vec3(p.x, h - .03, p.y); int v = gl_VertexID;
    if (fl) { vec2 c[6] = vec2[6](vec2(-1,-1), vec2(1,-1), vec2(1,1), vec2(-1,-1), vec2(1,1), vec2(-1,1)); vU = c[v]; vF = 1. + floor(r2.x * 3.99); float s = (.06 + .05 * r.z) * grow, ht = (.26 + .24 * r2.y) * grow; vec3 to = normalize(uCam - q), up = normalize(vec3(0, 1, 0) + to * .8), a = normalize(cross(up, vec3(.3, 0, 1))), b = cross(a, up); q += vec3(wind.x * ht, ht, wind.y * ht) + (a * vU.x + b * vU.y) * s; vY = 1.; }
    else { int b = v / 3, k = v % 3; float a = (r.z + float(b) * .37) * 6.283, ht = (.2 + .3 * r2.x * r2.x + .1 * float(b == 1) + crop * .35) * grow; vec2 dir = vec2(cos(a), sin(a)), sd = vec2(-dir.y, dir.x); float wd = .02 + .014 * r2.w + d * .0006; q.xz += dir * .07; if (k == 2) { q.y += ht; q.xz += dir * ht * .45 * (1. - crop * .6) + wind * ht; vY = 1.; } else q.xz += sd * wd * (k == 0 ? -1. : 1.); }
    vP = q; vec3 g = meadow(p); g = mix(g, mix(mix(vec3(.88, .71, .33), vec3(.40, .58, .20), uSeason.x), vec3(.74, .57, .30), uSeason.y), crop); vC = g * (.8 + .4 * r2.y); gl_Position = uVP * vec4(q, 1.);
  }`,
  fs: `in vec3 vC, vP; in vec2 vU; in float vY; flat in float vF; out vec4 o;
  void main(){
    clip3(vP); vec3 alb = vC * mix(.72, 1.28, vY), n = vec3(0, 1, 0);
    if (vF > .5) { float r = length(vU), a = atan(vU.y, vU.x), k = vF < 2.5 ? 8. : 5.; if (r > .62 + .36 * abs(cos(a * k * .5))) discard; vec3 pet = vF < 1.5 ? vec3(.98, .96, .9) : vF < 2.5 ? vec3(.99, .76, .22) : vF < 3.5 ? vec3(.60, .52, .93) : vec3(.93, .32, .27); alb = r < .3 ? vec3(.95, .66, .16) : pet * (.78 + .25 * r); }
    alb = snowy(alb, uSeason.z * .8 * vY, .5); o = vec4(haze(lit(alb * alb, n, vP, shadowAt(vP + uL * .1) * cloud(vP.xz), .55), vP), 1.);
  }`,
};

SH.lake = {
  vs: `out vec3 vP; void main(){ vec2 c[6] = vec2[6](vec2(-60, -45), vec2(150, -45), vec2(150, 135), vec2(-60, -45), vec2(150, 135), vec2(-60, 135)); vec2 p = c[gl_VertexID]; vP = vec3(p.x, 0., p.y); gl_Position = uVP * vec4(vP, 1.); }`,
  fs: `in vec3 vP; out vec4 o; uniform sampler2D uScene, uRefl; uniform vec2 uRes;
  void main(){
    vec2 p = vP.xz, uv = gl_FragCoord.xy / uRes; float depth = -H(p); if (depth < -.05) discard; vec3 v = uCam - vP; float dist = length(v); v /= dist;
    float e = .35; vec2 q1 = p * .024 + vec2(uT * .007, uT * .003), q2 = p.yx * .07 - vec2(uT * .010, uT * .006);
    vec2 g = vec2(tx(q1 + vec2(e * .024, 0)).r - tx(q1 - vec2(e * .024, 0)).r, tx(q1 + vec2(0, e * .024)).r - tx(q1 - vec2(0, e * .024)).r) + vec2(tx(q2 + vec2(0, e * .07)).r - tx(q2 - vec2(0, e * .07)).r, tx(q2 + vec2(e * .07, 0)).r - tx(q2 - vec2(e * .07, 0)).r) * .7;
    float breeze = smoothstep(.42, .62, tx(p * .007 + vec2(uT * .004, 0)).r), calm = mix(.35, 1.15, breeze); float ice = smoothstep(.62, .85, uSeason.z + (tx(p * .02).r - .5) * .35 + smoothstep(2.5, 0., depth) * .12);
    vec3 n = normalize(vec3(-g.x * calm, 1., -g.y * calm)); n = normalize(mix(n, vec3(0, 1, 0), max(ice * .94, smoothstep(60., 260., dist) * .5)));
    vec3 c = textureLod(uScene, clamp(uv + n.xz * sat(depth) * .35 / (1. + dist * .02), .001, .999), 0.).rgb;
    vec2 ruv = clamp(uv + vec2(n.x, n.z * 1.6 - abs(n.z) * .5) * .16, .002, .998); vec3 r = textureLod(uRefl, ruv, 0.).rgb;
    if (ice > .01) { r = r * .4; for (int i = 0; i < 4; i++) r += textureLod(uRefl, clamp(ruv + vec2(float(i % 2) - .5, float(i / 2) - .5) * .012, .002, .998), 0.).rgb * .15; }
    float fr = .05 + .80 * pow(1. - sat(dot(n, v)), 2.6); c = mix(c, r, fr * smoothstep(0., .25, depth));
    float strokes = tx(vec2(p.x * .012 + p.y * .006, p.y * .05) + uT * .0012).r; c *= .93 + .16 * smoothstep(.4, .62, strokes) * (1. - ice);
    float sh = shadowAt(vP) * cloud(p); vec3 hv = normalize(v + uL); float gl = pow(sat(dot(normalize(n + vec3(g.x, 0, g.y) * -1.1), hv)), 260.); c += uSun * smoothstep(.25, .7, gl) * 1.2 * sh * (1. - ice);
    if (uWet > .01) { vec2 q = p * 1.3; vec2 id = floor(q); vec4 rr = tx(id * .137); float t = fract(uT * (.8 + rr.r) + rr.g * 5.), d = length(fract(q) - .5); c += uAmb * .35 * uWet * smoothstep(.05, .0, abs(d - t * .45)) * (1. - t) * smoothstep(60., 10., dist) * (1. - ice); }
    float rim = smoothstep(.10, .0, depth + (tx(p * .11 + uT * .006).r - .5) * .12); c = mix(c, (uAmb + uSun * .5 * sh) * vec3(.92, .95, .96), rim * .5 * (1. - ice));
    if (ice > .01) { float cr = tx(p * .021 + (tx(p * .05).rg - .5) * .04).a, drift = smoothstep(.50, .60, tx(p * .014 + .3).r + smoothstep(1.4, 0., depth) * .16), dab = tx(p * .06).r; vec3 sheet = mix(vec3(.38, .55, .64), vec3(.60, .74, .80), dab); sheet = mix(sheet, vec3(.86, .93, .97), smoothstep(.05, .0, cr) * .7); sheet = lit(sheet * sheet, vec3(0, 1, 0), vP, sh, dab); sheet = mix(sheet, r, .16 + .5 * fr); vec3 sn = lit(snowy(vec3(1), 1., dab) * .95, vec3(0, 1, 0), vP, sh, dab); c = mix(c, mix(sheet, sn, drift), ice); }
    c += lamps(vP, vec3(0, 1, 0)) * .05; o = vec4(haze(c, vP), smoothstep(-.02, .05, depth));
  }`,
};

SH.sky = {
  vs: `out vec2 vU; void main(){ vU = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(vU, .99999, 1.); }`,
  fs: `in vec2 vU; out vec4 o; uniform mat4 uInv; uniform float uOver;
  void main(){
    vec4 a = uInv * vec4(vU, 1., 1.); vec3 d = normalize(a.xyz / a.w - uCam); if (uClip > .5) d = normalize(a.xyz / a.w - vec3(uCam.x, -uCam.y, uCam.z)); vec3 c = skyCol(d);
    if (d.y > 0.) {
      vec2 q = d.xz / (d.y + .17), w = (tx(q * .09).rg - .5) * .5; float t = uT * .0009, n = tx((q + w) * .05 + vec2(t, 0)).r * .62 + tx((q + w) * .13 + .3 + vec2(t * 1.6, 0)).r * .38, th = mix(.53, .40, uOver);
      float cl = smoothstep(th, th + .07, n) * smoothstep(0., .10, d.y), thick = smoothstep(th + .03, th + .2, n), toSun = tx((q + w) * .05 + vec2(t, 0) + uL.xz * .012).r - tx((q + w) * .05 + vec2(t, 0)).r;
      vec3 bright = uHor * .58 + uSun * .46, dark = uHor * .38 + uAmb * .34 + uSun * .13, cc = mix(bright, dark, sat(thick * .75 + toSun * 5.)); cc = mix(cc, uAmb * .8 + uHor * .25, uOver * .7); c = mix(c, cc, cl * mix(.92, .4, uNight));
      vec4 s = tx(q * .9); float star = smoothstep(.08, .02, s.b) * step(.50, tx(q * .23 + .5).r); c += vec3(.9, .95, 1.) * star * uNight * (1. - cl) * (.6 + .4 * sin(uT * 2. + s.r * 90.)) * smoothstep(0., .2, d.y) * (1. - uOver);
    }
    float s = dot(d, uL); vec3 disc = mix(vec3(4., 3.1, 1.9), vec3(1.7, 1.8, 2.), uNight); c = mix(c, disc, smoothstep(mix(.9991, .9986, uNight), .9995, s) * (1. - uOver * .9)); o = vec4(c, 1.);
  }`,
};

// Steam and chimney smoke: round, cloud-like puffs with painted light.
SH.puff = {
  vs: `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; out vec2 vU; out vec3 vP; flat out vec4 vB; flat out float vR;
  void main(){ vec2 c[6] = vec2[6](vec2(-1,-1), vec2(1,-1), vec2(1,1), vec2(-1,-1), vec2(1,1), vec2(-1,1)); vU = c[gl_VertexID]; vec3 z = normalize(uCam - iA.xyz), x = normalize(cross(vec3(0,1,0), z)), y = cross(z, x); vP = iA.xyz + (x * vU.x + y * vU.y) * iA.w; vB = iB; vR = iA.w; gl_Position = uVP * vec4(vP, 1.); }`,
  fs: `in vec2 vU; in vec3 vP; flat in vec4 vB; flat in float vR; out vec4 o;       // vB: age 0-1, seed, soot, strength
  void main(){
    clip3(vP); float a = vB.y * 6.283, r = length(vU); vec2 u = mat2(cos(a), sin(a), -sin(a), cos(a)) * vU; float n = tx(u * .10 + vB.y * 3. + vB.x * .05).r * .65 + tx(u * .27 + vB.y).r * .35, edge = r + (n - .5) * 1.0; float k = smoothstep(.86, .62 - vB.x * .35, edge) * (1. - smoothstep(.35, 1., vB.x)) * vB.w; if (k < .01) discard;
    vec3 z = normalize(uCam - vP), x = normalize(cross(vec3(0,1,0), z)), y = cross(z, x), nn = normalize(x * vU.x + y * vU.y + z * sqrt(max(0., 1. - r * r)) + (n - .5) * 1.4);
    float l = smoothstep(-.25, .5, dot(nn, uL)); vec3 alb = mix(vec3(.97), vec3(.40, .37, .38), vB.z); vec3 c = alb * (uAmb * (1.0 + .3 * nn.y) + uHor * .30 + uSun * l * .68 * shadowAt(vP + uL) + lamps(vP, vec3(0,-1,0)) * .8); o = vec4(haze(c, vP), k * .9);
  }`,
};

// Things in the air: petals, seeds and fireflies, leaves, snow, rain. One box of them follows the camera.
SH.air = {
  vs: `uniform int uKind; uniform float uAmount, uLapse; out vec2 vU; flat out vec4 vR; out vec3 vP;
  void main(){
    float f = float(gl_InstanceID); vec4 r = vec4(fract(sin(f * 12.9898) * 43758.5453), fract(sin(f * 78.233) * 24634.6345), fract(sin(f * 39.425) * 56445.2345), fract(sin(f * 93.989) * 35454.345)); vR = r;
    vec2 c[6] = vec2[6](vec2(-1,-1), vec2(1,-1), vec2(1,1), vec2(-1,-1), vec2(1,1), vec2(-1,1)); vU = c[gl_VertexID]; vP = vec3(0); gl_Position = vec4(2., 2., 2., 1.); if (r.w > uAmount) return;
    vec3 vel = uKind == 0 ? vec3(1.1, -.55, .5) : uKind == 1 ? vec3(.2, .02, .1) : uKind == 2 ? vec3(1.5, -.95, .7) : uKind == 3 ? vec3(1., -1.5, .5) : vec3(1.6, -17., .8), box = uKind == 4 ? vec3(26., 16., 26.) : vec3(40., 22., 40.);
    vec3 p = r.xyz * box + vel * uLapse * (.7 + .6 * r.w); if (uKind != 4) p += vec3(sin(uLapse * (.7 + r.x) + f), .4 * sin(uLapse * 1.1 + f * 2.), cos(uLapse * (.6 + r.y) + f)) * (uKind == 1 ? 1.5 : .7);
    p = mod(p - uCam + box * .5, box) - box * .5 + uCam; vec3 z = normalize(uCam - p), x = normalize(cross(vec3(0,1,0), z)), y = cross(z, x); float g = abs(p.x) < 178. && abs(p.z) < 178. ? max(H(p.xz), 0.) : 9.; if (p.y < g) return; float d = length(uCam - p); if (d < (uKind == 4 ? 1.2 : 5.)) return;
    float s = uKind == 0 ? .055 : uKind == 1 ? .10 + .002 * d : uKind == 2 ? .07 : uKind == 3 ? .035 + .035 * r.x : .008;
    if (uKind == 4) p += x * vU.x * s * (1. + d * .05) + vec3(.09, -1., .05) * vU.y * .42; else if (uKind == 1) p += (x * vU.x + y * vU.y) * s; else { float a = uLapse * (1. + r.x * 2.) + f; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * vec2(vU.x, vU.y * (uKind == 3 ? 1. : .35 + .55 * abs(sin(a * 1.3)))); p += (x * q.x + y * q.y) * s; }
    vP = p; gl_Position = uVP * vec4(p, 1.);
  }`,
  fs: `uniform int uKind; in vec2 vU; flat in vec4 vR; in vec3 vP; out vec4 o;
  void main(){
    float r = length(vU); vec3 l = uAmb + uSun * .8 + lamps(vP, vec3(0,1,0)); if (uKind == 4) { o = vec4(l * .75, .30 * (1. - abs(vU.x))); return; } if (r > 1.) discard;
    if (uKind == 1) { float k = pow(1. - r, 2.5) * (.4 + .6 * sin(uT * 1.6 + vR.x * 40.)); o = vec4(vec3(1.7, 1.5, .4) * max(k, 0.) * uNight, 0.); return; }
    vec3 a = uKind == 0 ? mix(vec3(.96, .62, .72), vec3(1., .88, .90), vR.x) : uKind == 2 ? (vR.x < .4 ? vec3(.82, .28, .12) : vR.x < .75 ? vec3(.92, .55, .14) : vec3(.93, .74, .22)) : vec3(1.); if (uKind == 2 && r > .6 + .4 * abs(cos(atan(vU.y, vU.x) * 1.5))) discard; o = vec4(haze(a * a * l, vP), uKind == 3 ? smoothstep(1., .5, r) * .9 : 1.);
  }`,
};
SH.beam = {
  vs: `uniform vec4 uFrom, uAim; out vec2 vU; out float vW; void main(){ vec2 c[6] = vec2[6](vec2(0,-1), vec2(1,-1), vec2(1,1), vec2(0,-1), vec2(1,1), vec2(0,1)); vec2 q = c[gl_VertexID]; vec3 s = normalize(cross(uAim.xyz, uCam - uFrom.xyz)); vW = .2 + q.x * 3.; vU = vec2(q.x, q.y * vW); gl_Position = uVP * vec4(uFrom.xyz + uAim.xyz * q.x * 24. + s * vU.y, 1.); }`,
  fs: `in vec2 vU; in float vW; out vec4 o; void main(){ o = vec4(vec3(1., .78, .45) * pow(sat(1. - abs(vU.y) / vW), 2.) * pow(sat(1. - vU.x), 1.8) * .5 * uNight, 0.); }`,
};

SH.glow = { vs: SH.sky.vs, fs: `in vec2 vU; out vec4 o; uniform sampler2D uScene; uniform vec2 uStep; uniform float uFirst;
  void main(){ vec2 uv = vU * .5 + .5; vec3 c = vec3(0); if (uFirst > .5) { for (int i = 0; i < 4; i++) { vec3 s = min(textureLod(uScene, uv + (vec2(float(i % 2), float(i / 2)) - .5) * uStep * 2., 0.).rgb, 6.); float l = max(s.r, max(s.g, s.b)); c += s * smoothstep(1.35, 2.6, l) * .25; } }
    else { float w[5] = float[5](.227, .1945, .1216, .054, .0162); c = textureLod(uScene, uv, 0.).rgb * w[0]; for (int i = 1; i < 5; i++) c += (textureLod(uScene, uv + uStep * float(i) * 1.6, 0.).rgb + textureLod(uScene, uv - uStep * float(i) * 1.6, 0.).rgb) * w[i]; } o = vec4(c, 1.); }` };
SH.tone = { vs: SH.sky.vs, fs: `in vec2 vU; out vec4 o; uniform sampler2D uScene, uGlow;
  void main(){ vec3 c = max(texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb, 0.) + textureLod(uGlow, vU * .5 + .5, 0.).rgb * (.35 + .55 * uNight); c = c * (1. + c * .12) / (1. + c * .62); o = vec4(pow(c * 1.22, vec3(.48)), 1.); }` };
SH.post = {
  vs: SH.sky.vs,
  fs: `in vec2 vU; out vec4 o; uniform sampler2D uScene; uniform vec2 uRes; uniform float uDab;
  void main(){
    vec2 px = uDab / uRes, u0 = vU * .5 + .5, uv = u0 + (tx(u0 * uRes / uDab / 260.).rg - .5) * px * 1.6; vec3 m[4]; vec3 s[4]; for (int k = 0; k < 4; k++) { m[k] = vec3(0); s[k] = vec3(0); }
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec3 c = textureLod(uScene, uv + vec2(i, j) * px * 1.45, 0.).rgb, q = c * c; if (i <= 0 && j <= 0) { m[0] += c; s[0] += q; } if (i >= 0 && j <= 0) { m[1] += c; s[1] += q; } if (i >= 0 && j >= 0) { m[2] += c; s[2] += q; } if (i <= 0 && j >= 0) { m[3] += c; s[3] += q; } }
    vec3 c = vec3(0); float w = 0.; for (int k = 0; k < 4; k++) { vec3 a = m[k] / 9.; float v = dot(abs(s[k] / 9. - a * a), vec3(1.)), q = 1. / (1e-5 + v * v * 4e4 + v * .02); c += a * q; w += q; }
    c = mix(c / w, textureLod(uScene, u0, 0.).rgb, .42); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.18); c = mix(c, c * c * (3. - 2. * c), .40);
    c *= 1. + (tx(u0 * uRes / uDab / 410.).r - .5) * .035; vec2 q = u0 - .5; c *= 1. - dot(q, q) * .30; o = vec4(c, 1.);
  }`,
};
