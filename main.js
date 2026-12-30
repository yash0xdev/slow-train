'use strict';
{
const $ = (id) => document.getElementById(id), canvas = $('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const fail = (m) => { $('fail').textContent = m; $('fail').hidden = false; };
if (!gl) { fail('Slow Train needs a browser with WebGL 2. Try a current version of Chrome, Safari, Edge or Firefox.'); throw new Error('no WebGL 2'); }
canvas.addEventListener('webglcontextlost', () => fail('The graphics card dropped the picture. Reload the page to carry on.'));
const HDR = !!gl.getExtension('EXT_color_buffer_float'), FLOATLIN = !!gl.getExtension('OES_texture_float_linear');

/* ---------- Small matrix kit (column major) ---------- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
const persp = (f, a, n, r) => { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); };
const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
const look = (e, t) => { const z = V3.norm(V3.add(e, t, -1)), x = V3.norm(V3.cross([0, 1, 0], z)), y = V3.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.dot(x, e), -V3.dot(y, e), -V3.dot(z, e), 1]); };
function invert(m) {
  const a = Array.from({ length: 4 }, (_, r) => [m[r], m[r + 4], m[r + 8], m[r + 12], +(r === 0), +(r === 1), +(r === 2), +(r === 3)]);
  for (let c = 0; c < 4; c++) { let p = c; for (let r = c; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; [a[c], a[p]] = [a[p], a[c]]; const d = a[c][c]; for (let k = 0; k < 8; k++) a[c][k] /= d; for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r][c]; for (let k = 0; k < 8; k++) a[r][k] -= f * a[c][k]; } }
  const o = new Float32Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
}

/* ---------- Programs: every uniform is looked up by name in G ---------- */
const G = {}, UNIT = { uH: 0, uM: 1, uF: 2, uN: 3, uShadow: 4, uScene: 5, uRefl: 6, uGlow: 7 };
function program(name, vs, fs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const m = gl.getShaderInfoLog(s); fail('A shader did not compile on this graphics card (' + name + ').'); throw new Error(name + ': ' + m); } gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { fail('A shader did not link on this graphics card (' + name + ').'); throw new Error(name + ': ' + gl.getProgramInfoLog(p)); }
  const u = []; gl.useProgram(p);
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''), l = gl.getUniformLocation(p, a.name); if (n in UNIT) gl.uniform1i(l, UNIT[n]); else u.push([n, l, a.type]); }
  return () => { gl.useProgram(p); for (const [n, l, t] of u) { const v = G[n]; if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else gl.uniformMatrix4fv(l, false, v); } };
}
const DEPTH = COMMON + '#define DEPTH\n', use = {
  landD: program('land shadow', DEPTH + SH.land.vs, COMMON + 'void main(){}'), thing: program('things', COMMON + SH.thing.vs, COMMON + LIGHT + SH.thing.cut + SH.thing.fs), thingD: program('thing shadow', DEPTH + SH.thing.vs, COMMON + SH.thing.cut + SH.thing.depth),
};
for (const k of ['land', 'far', 'grass', 'lake', 'sky', 'puff', 'air', 'beam', 'glow', 'tone', 'post']) use[k] = program(k, COMMON + SH[k].vs, COMMON + LIGHT + SH[k].fs);

/* ---------- Textures and targets ---------- */
function texture(unit, fmt, w, h, f, type, data, filt = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, f, type, data); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
texture(0, FLOATLIN ? gl.R32F : gl.R16F, N, N, gl.RED, gl.FLOAT, height); texture(1, gl.RGBA8, N, N, gl.RGBA, gl.UNSIGNED_BYTE, mask); { const two = new Float32Array(NT * NT * 2); for (let i = 0; i < NT * NT; i++) { two[i * 2] = noiseF[i]; two[i * 2 + 1] = noiseS[i]; } texture(2, FLOATLIN ? gl.RG32F : gl.RG16F, NT, NT, gl.RG, gl.FLOAT, two, gl.LINEAR, gl.REPEAT); } texture(3, gl.RGBA8, NT, NT, gl.RGBA, gl.UNSIGNED_BYTE, noiseData, gl.LINEAR, gl.REPEAT);
const SHN = 3072, texShadow = texture(4, gl.DEPTH_COMPONENT24, SHN, SHN, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
const fbShadow = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbShadow); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texShadow, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
let W = 0, Hh = 0, quality = 1, T = {};
function resize() {
  const d = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(2.05e6 / (innerWidth * innerHeight)))) * quality, w = Math.max(8, Math.round(innerWidth * d)), h = Math.max(8, Math.round(innerHeight * d)); if (w === W && h === Hh) return; W = canvas.width = w; Hh = canvas.height = h;
  for (const k in T) { gl.deleteFramebuffer(T[k].fb); gl.deleteTexture(T[k].tex); if (T[k].rb) gl.deleteRenderbuffer(T[k].rb); }
  const make = (s, depth, plain) => { const w = Math.ceil(W / s), h = Math.ceil(Hh / s), tex = HDR && !plain ? texture(5, gl.RGBA16F, w, h, gl.RGBA, gl.HALF_FLOAT, null) : texture(5, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, null), fb = gl.createFramebuffer(); let rb = null; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); } return { tex, fb, rb, w, h }; };
  T = { main: make(1, true), copy: make(1), flat: make(1, false, true), refl: make(2, true), g1: make(4), g2: make(4) }; G.uRes = [W, Hh]; G.uDab = Math.max(.7, Hh / 1500);
}

/* ---------- Geometry ---------- */
function gridVao(w, h) { const a = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0; for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const q = j * w + i; a.set([q, q + w, q + 1, q + 1, q + w, q + w + 1], k); k += 6; } const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindVertexArray(null); return { v, n: a.length }; }
const landGrid = gridVao(384, 384), farGrid = gridVao(385, 96), empty = gl.createVertexArray(), models = {}, FLOATS = 8;
const REACH = { tree: 5.5, pine: 9, bush: 1.8, stone: 1.6, house: 9, church: 20, station: 15, mill: 11, sails: 6, lamp: 3.4, pole: 6, boat: 2.2, sheep: 1.2, fence: 1.6, bale: 1, loco: 6, tender: 4, coach: 6, wheel: 1, rod: 2 };
const LEAFY = { tree: 48, bush: 34 };                                                         // beyond this many metres, draw the simpler version
for (const [k, far] of [...Object.keys(VARIANTS).map((k) => [k, 0]), ...Object.keys(LEAFY).map((k) => [k, 1])]) for (let v = 0; v < VARIANTS[k]; v++) {
  const g = model[k](v, far), vao = gl.createVertexArray(), inst = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, g.v, gl.STATIC_DRAW);
  [[3, 0], [3, 3], [2, 6], [3, 8], [2, 11]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (const i of [5, 6]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 5) * 16); gl.vertexAttribDivisor(i, 1); }
  models[k + v + (far ? 'far' : '')] = { plant: k === 'tree' || k === 'pine' || k === 'bush', split: LEAFY[k] || 0, far, vao, inst, n: g.i.length, count: 0, reach: REACH[k] || 0, still: [], buf: null };
}
gl.bindVertexArray(null);
for (const o of things) { const m = models[o.t + o.v]; if (!o.spin) m.still.push(o.x, o.y, o.z, o.s, o.r, o.c, 0, lakeDist(o.x, o.z) < 42 ? 1 : 0); }
for (const k in models) { const m = models[k]; if (m.far) m.still = models[k.slice(0, -3)].still; m.still = new Float32Array(m.still); m.buf = new Float32Array(m.still.length + 64 * FLOATS); m.moving = []; }
models.line0.still = new Float32Array([0, 0, 0, 1, 0, .5, 0, 1]); models.line0.buf = new Float32Array(FLOATS * 2);
const mill = things.find((o) => o.spin), PUFFS = 320, puffBuf = gl.createBuffer(), puffVao = gl.createVertexArray(), puffData = new Float32Array(PUFFS * 8);
gl.bindVertexArray(puffVao); gl.bindBuffer(gl.ARRAY_BUFFER, puffBuf); gl.bufferData(gl.ARRAY_BUFFER, puffData.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);

// Upload only what a view can see, then draw it. `lake` keeps the reflection to things near the water.
function drawThings(vp, spread, lake, shade) {
  for (const k in models) {
    const m = models[k], B = m.buf; let n = 0;
    for (const src of [m.still, m.moving]) for (let i = 0; i < src.length; i += FLOATS) {
      if (m.reach) { const x = src[i], y = src[i + 1], z = src[i + 2], r = m.reach * src[i + 3] * spread; if (lake && src === m.still && (!src[i + 7] || m.reach < 1.9)) continue; if (m.plant) { const d = Math.hypot(x - eye[0], y + r * .1 - eye[1], z - eye[2]); if (m.split && (d > (lake ? 0 : shade ? 14 : m.split)) !== !!m.far) continue; if (!shade && m.reach > 2 && Math.hypot(x - eye[0], z - eye[2]) < 3.4 * src[i + 3]) continue; } const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15] + r; if (w < 0 || Math.abs(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) > w || Math.abs(vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) > w) continue; }
      for (let q = 0; q < FLOATS; q++) B[n++] = src[i + q];
    }
    if (!n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, B, gl.STREAM_DRAW, 0, n); gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, n / FLOATS);
  }
}

/* ---------- Time, season, weather ---------- */
//  hour  sun                 sky light           bounce              zenith              horizon             night
const SKY = [
  [5,    [.30, .30, .46],    [.17, .21, .40],    [.10, .10, .17],    [.05, .08, .24],    [.40, .28, .42],    .75],
  [6.3,  [1.15, .62, .40],   [.34, .36, .54],    [.24, .20, .22],    [.18, .30, .58],    [1.0, .60, .46],    .12],
  [8,    [1.55, 1.18, .78],  [.36, .47, .66],    [.27, .25, .23],    [.10, .33, .74],    [.82, .82, .78],    0],
  [12,   [1.62, 1.44, 1.12], [.38, .51, .72],    [.29, .28, .26],    [.09, .33, .74],    [.58, .80, .94],    0],
  [16,   [1.62, 1.28, .82],  [.37, .47, .67],    [.29, .26, .23],    [.08, .30, .74],    [.70, .80, .86],    0],
  [18,   [1.65, .92, .42],   [.38, .38, .56],    [.29, .22, .20],    [.18, .28, .58],    [1.2, .68, .36],    .03],
  [19.3, [1.55, .50, .24],   [.33, .28, .52],    [.24, .15, .19],    [.13, .15, .48],    [1.25, .42, .24],   .35],
  [20.2, [.24, .20, .34],    [.20, .20, .42],    [.12, .10, .18],    [.07, .08, .30],    [.46, .26, .44],    .8],
  [21.3, [.21, .29, .47],    [.075, .11, .24],   [.04, .055, .11],    [.015, .03, .13],   [.09, .14, .30],    1],
  [23.5, [.20, .28, .46],    [.065, .10, .22],   [.04, .05, .10],    [.01, .02, .10],    [.07, .11, .26],    1],
];
let hour = 16.5, season = 2, flowing = false, wet = 0, wetTo = 0; const seasonNow = [0, 1, 0, 0]; G.uSeason = seasonNow;
function light() {
  const h = hour; let i = 0; while (i < SKY.length - 2 && h > SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), m = (k) => a[k].map((v, j) => mix(v, b[k][j], t));
  const cold = seasonNow[2], over = wet, grey = (c, k) => { const l = (c[0] + c[1] + c[2]) / 3; return c.map((v) => mix(v, l * .92, k)); };
  G.uSun = m(1).map((v) => v * (1 - .78 * over)); G.uAmb = grey(m(2), over * .6).map((v, k) => v * (1 + over * .12) * [1 - cold * .04, 1, 1 + cold * .06][k]); G.uGnd = m(3).map((v, k) => v + G.uAmb[k] * cold * .45); G.uTop = grey(m(4), over * .8); G.uHor = grey(m(5), over * .75).map((v) => v * (1 - over * .25)); G.uNight = mix(a[6], b[6], t); G.uOver = over;
  G.uMist = .10 + .55 * smooth(8.6, 5.6, h) + .30 * smooth(17.6, 19.6, h) + over * .5 + cold * .12;
  const q = clamp((h - 5.4) / 14.4, .035, .965) * Math.PI, sun = [Math.cos(q) * .92, Math.sin(q) * (.85 - .22 * cold) + .05, .46], moon = [-.55, .62, .52], f = smooth(19.75, 20.6, h) + smooth(5.3, 5, h); G.uL = V3.norm(sun.map((v, k) => mix(v, moon[k], f)));
}
const clock = () => { $('clock').textContent = String(Math.floor(hour)).padStart(2, '0') + ':' + String(Math.floor(hour % 1 * 60)).padStart(2, '0'); $('time').value = hour; };
function setSeason(s) { season = s; for (const b of $('seasons').children) b.setAttribute('aria-pressed', +b.dataset.s === s); $('wet').textContent = s === 3 ? 'Snowfall' : 'Rain'; }
function weather(dt) {
  if (flowing) { hour += dt * .2; if (hour > 23.5) { hour = 5; setSeason((season + 1) % 4); } clock(); }
  const to = [[1, 0, 0, 0], [0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 1]][season]; for (let k = 0; k < 4; k++) { const d = to[k] - seasonNow[k], r = dt * (k === 2 ? .24 : .34); seasonNow[k] += clamp(d, -r, r); }
  wet += clamp(wetTo - wet, -dt * .35, dt * .35); G.uWet = wet * (1 - seasonNow[2]); light();
}

/* ---------- The train ---------- */
const CARS = [['loco', 0, 2.2], ['tender', -5.85, 1.3], ...[0, 1, 2, 3].map((i) => ['coach', -12.8 - i * 9.75, 3.05])];
let along = 226, speed = 9, puffs = [], chuffs = 0, frames = [], blow = 0, smokeT = 0;
function carFrame(s, half) { const a = railAt(s - half), b = railAt(s + half), d = V3.norm(V3.add(b, a, -1)), side = V3.norm([-d[2], 0, d[0]]), up = V3.cross(side, d); if (up[1] < 0) up.forEach((v, i) => { up[i] = -v; }); return { o: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], d, side, up, yaw: Math.atan2(d[2], d[0]), pitch: Math.asin(d[1]) }; }
const onCar = (f, x, y, z) => [0, 1, 2].map((k) => f.o[k] + f.d[k] * x + f.up[k] * y + f.side[k] * z);
const inTunnel = (s) => spans.tunnel.some(([a, b]) => { const i = ((s / track.len % 1) + 1) % 1 * track.M; return i > a && i < b; });
function puff(p, v, size, grow, life, soot, str) { if (puffs.length < PUFFS) puffs.push({ p, v, size, grow, life, soot, str, age: 0, seed: Math.random() }); }
function runTrain(dt) {
  speed += clamp(+$('speed').value - speed, -dt * 3.5, dt * 2.2); along = (along + speed * dt) % track.len; frames = CARS.map(([, o, h]) => carFrame(along + o, h));
  for (const k of ['loco0', 'tender0', 'coach0', 'wheel0', 'wheel1', 'rod0', 'sails0']) models[k].moving = [];
  const add = (m, p, yaw, pitch) => models[m].moving.push(p[0], p[1], p[2], 1, yaw, .5, pitch, 1);
  CARS.forEach(([t], i) => {
    const f = frames[i]; add(t + '0', f.o, f.yaw, f.pitch);
    const axles = t === 'loco' ? [[3.15, .4]] : t === 'tender' ? [[-1.3, .4], [0, .4], [1.3, .4]] : [[-3.6, .4], [-2.5, .4], [2.5, .4], [3.6, .4]], turn = -(along + CARS[i][1]);
    for (const [x, r] of axles) for (const z of [-.6, .6]) add('wheel0', onCar(f, x, r, z), f.yaw, turn / r);
    if (t === 'loco') for (const s of [-1, 1]) { const a = -along / .74 + (s > 0 ? Math.PI / 2 : 0); for (const x of [-1.6, .05, 1.7]) add('wheel1', onCar(f, x, .74, s * .6), f.yaw, a); add('rod0', onCar(f, .05 + Math.cos(a) * .4, .74 + Math.sin(a) * .4, s * .8), f.yaw, f.pitch); }
  });
  models.sails0.moving = [mill.x, mill.y, mill.z, 1, mill.r - Math.PI / 2, .5, G.uT * .55, 0];
  // Four beats of steam to each turn of the driving wheels
  const f = frames[0], beat = Math.floor(along / (.74 * 6.283 / 4)), hid = inTunnel(along + 3), rnd = (a) => (Math.random() - .5) * a;
  if (beat !== chuffs) { chuffs = beat; if (speed > .5 && !hid) { const n = speed > 13 ? 1 : 2; for (let i = 0; i < n; i++) puff(onCar(f, 2.85 + rnd(.2), 3.85, rnd(.2)), [f.d[0] * speed * .42 + rnd(.5), 3.6 + rnd(1), f.d[2] * speed * .42 + rnd(.5)], .34, 1.15 + rnd(.5), 4.6 + rnd(1.6), .12 + rnd(.16), .92); if (Math.random() < .4) for (const s of [-1, 1]) puff(onCar(f, 3.1, .75, s * 1.2), [f.d[0] * speed * .5 + f.side[0] * s * 1.6, .3, f.d[2] * speed * .5 + f.side[2] * s * 1.6], .14, .7, 1.1, 0, .6); } if (speed > .5) chuffSound(); }
  if (blow > 0) { blow -= dt; if (Math.random() < .6 && !hid) puff(onCar(f, -.8, 3.4, 0), [f.d[0] * speed * .7 + rnd(.4), 4.5, f.d[2] * speed * .7 + rnd(.4)], .12, .8, 1.3, 0, .8); }
  smokeT -= dt; if (smokeT < 0) { smokeT = .34; const c = chimneys[Math.floor(Math.random() * chimneys.length)]; puff([c[0], c[1], c[2]], [.5 + rnd(.2), .85, .25 + rnd(.2)], .2, .26, 6.5, .22, .5 + .2 * seasonNow[2]); }
  puffs = puffs.filter((q) => { q.age += dt / q.life; if (q.age >= 1) return false; const drag = Math.exp(-dt * 1.3); q.v[0] = q.v[0] * drag + .9 * dt; q.v[1] = q.v[1] * drag + .55 * dt; q.v[2] = q.v[2] * drag + .4 * dt; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt; q.size += q.grow * dt * (1 - q.age * .6); return true; });
  // Nearest lamps to the camera, carriages first
  const L = new Float32Array(64); let n = 0; const lamp = (p, w) => { if (n < 16) L.set([p[0], p[1], p[2], w], n++ * 4); }; frames.slice(2).forEach((q) => { lamp(onCar(q, 0, 1.7, 0), 1.5); }); lamp(onCar(f, 7, 1.9, 0), 1.6); lamp(onCar(f, -2.4, 2.2, 0), .8);
  glows.sort((a, b) => Math.hypot(a[0] - eye[0], a[2] - eye[2]) - Math.hypot(b[0] - eye[0], b[2] - eye[2])).slice(0, 10).forEach((p) => lamp(p, p[3])); G.uLamps = L;
}
const glows = lampSpots.map((p) => [...p, 1.5]); for (const o of things) if (o.t === 'house') glows.push([o.x - Math.sin(o.r) * 3.6, o.y + 1.9, o.z + Math.cos(o.r) * 3.6, .8]); else if (o.t === 'mill') glows.push([o.x + 3, o.y + 2, o.z + 1, .8]);

/* ---------- Cameras ---------- */
let eye = [10, 3, 30], aim = [40, 10, 60], fov = .7, view = 'film', shot = null, shotT = 0, lift = 0, pull = 1, VP, INV; const orbit = { yaw: 2.35, pitch: .24, dist: 25 }, orbitTo = { ...orbit };
const BLOCKS = { tree: [2.1, 5.6], pine: [1.7, 8], house: [4, 7], station: [6.5, 7.2], church: [6, 11], mill: [3, 10] }, blockers = things.filter((o) => BLOCKS[o.t]);
const floorAt = (x, z) => Math.max(Math.abs(x) < 178 && Math.abs(z) < 178 ? heightAt(x, z) : farLand(x, z), 0), clearLine = (a, b) => { for (let i = 1; i < 12; i++) { const t = i / 12, x = mix(a[0], b[0], t), z = mix(a[2], b[2], t); if (floorAt(x, z) + 1.2 > mix(a[1], b[1], t)) return false; } const dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1; return !blockers.some((o) => { const t = clamp(((o.x - a[0]) * dx + (o.z - a[2]) * dz) / l, 0, .93), [r, h] = BLOCKS[o.t]; return Math.hypot(a[0] + dx * t - o.x, a[2] + dz * t - o.z) < r * o.s && mix(a[1], b[1], t) < o.y + h * o.s; }); };
const SPOTS = [[8, 2.2, 34], [44, 1.6, 30], [-6, 3, 52], [84, 2, 74], [-60, 24, 6], [-122, 11, 62], [-126, 12.5, 8], [30, 15, -30], [96, 20, 6], [-20, 14, -48], [-60, 13, 70], [120, 24, 40]];
const EXIT = (() => {                                                                     // the clearest place to watch the train burst out of the tunnel
  const p = portals[1], look = [p.x, p.y + 2.6, p.z]; let best = null;
  for (let a = 13; a < 40; a += 3) for (const b of [-13, -10, -7.5, -5.5, 5.5, 7.5, 10, 13]) { const x = p.x - Math.cos(p.yaw) * a - Math.sin(p.yaw) * b, z = p.z - Math.sin(p.yaw) * a + Math.cos(p.yaw) * b, e = [x, Math.max(floorAt(x, z) + 1.8, p.y + 1), z], out = railAt(p.s + 9), ok = clearLine(e, [out[0], out[1] + 2, out[2]]) && clearLine(e, [p.x - Math.cos(p.yaw) * 3, p.y + 3.5, p.z - Math.sin(p.yaw) * 3]), q = (ok ? 100 : 0) - Math.abs(a - 24) - Math.abs(e[1] - p.y - 2) * 2; if (!best || q > best.q) best = { q, eye: e, look }; }
  return best;
})(); let away = false;
function nextShot() {
  const v = Math.max(speed, 3), goingTo = railAt(along + v * 4 - 8), hidden = inTunnel(along + v * 2) || inTunnel(along) || inTunnel(along - 14); let best = null;
  const offer = (s, score) => { if (!best || score > best.score) { s.score = score; best = s; } };
  if (hidden) return { kind: 'fixed', eye: EXIT.eye, look: EXIT.look, fov: .7, score: 1, len: Math.max(6, (portals[1].s - along) / v + 5) };
  for (const p of SPOTS) { const e = [p[0], Math.max(p[1], floorAt(p[0], p[2]) + 1.6), p[2]], d = Math.hypot(e[0] - goingTo[0], e[2] - goingTo[2]); if (d > 12 && d < 95 && clearLine(e, V3.add(goingTo, [0, 2, 0]))) offer({ kind: 'fixed', eye: e, fov: clamp(24 / d, .3, .8), len: 11 }, 1.1 + Math.random() - Math.abs(d - 42) / 80 - (shot && shot.kind === 'fixed' ? .5 : 0)); }
  for (let i = 0; i < 12; i++) { const s = along + v * mix(3, 6, Math.random()), off = (Math.random() < .5 ? -1 : 1) * mix(6.5, 13, Math.random()), p = beside(s, off), g = floorAt(p[0], p[2]); p[1] = Math.max(g + mix(1.1, 3.4, Math.random()), .8); if (Math.abs(p[1] - railAt(s)[1]) < 5 && clearLine(p, railAt(along + v * 2)) && clearLine(p, railAt(along + v * 5 - 8))) offer({ kind: 'fixed', eye: p, fov: .74, len: 8.5 }, .8 + Math.random() - (shot && shot.near ? .6 : 0)), best && (best.near = best.eye === p || best.near); }
  for (const [y, p, d, w] of [[2.5, .16, 17, .06], [-2.45, .2, 19, -.06], [1.45, .3, 34, .05], [-1.5, .13, 21, .03], [.5, .34, 30, .03]]) { let good = 0; while (good < 11) { const s = along - 5.85 + v * good, o = railAt(s), a = railYaw(s) + y + w * good, e = [o[0] + Math.cos(a) * Math.cos(p) * d, o[1] + 2 + Math.sin(p) * d, o[2] + Math.sin(a) * Math.cos(p) * d]; if (inTunnel(s + 6) || floorAt(e[0], e[2]) > e[1] - 1 || !clearLine(e, V3.add(o, [0, 2, 0]))) break; good += .5; } if (good > 4) offer({ kind: 'ride', yaw: y, pitch: p, dist: d, drift: w, fov: .72, len: good }, .7 + good * .03 + Math.random() - (shot && shot.kind === 'ride' ? .5 : 0)); }
  return best || { kind: 'ride', any: true, yaw: 2.4, pitch: .7, dist: 32, drift: .04, fov: .72, len: 8, score: 0 };
}
let wasSlow = 0, tuned = false;
function cameras(dt) {
  for (const k in orbit) orbit[k] += (orbitTo[k] - orbit[k]) * (1 - Math.exp(-dt * 7)); let e, a, f = .72, cut = false; const ride = (y, p, d, car) => { const q = frames[car], w = q.yaw + y; a = [q.o[0], q.o[1] + 2, q.o[2]]; const from = (p) => [a[0] + Math.cos(w) * Math.cos(p) * d, a[1] + Math.sin(p) * d, a[2] + Math.sin(w) * Math.cos(p) * d]; const full = d; let up = 0, near = 1; if (full > 9) { search: for (const [n, most] of [[1, .4], [.7, .5], [.5, 1]]) for (up = 0, near = n; up <= most; up += .1) { d = full * n; if (clearLine(from(p + up), a)) break search; } } const k = cut ? 1 : 1 - Math.exp(-dt * (up > lift || near < pull ? 4 : .8)); lift += (up - lift) * k; pull += (near - pull) * k; d = full * pull; e = from(p + lift); e[1] = Math.max(e[1], floorAt(e[0], e[2]) + 1.3); };
  if (view === 'film') {
    shotT -= dt; if (shot && !shot.look && shotT < 1e8 && inTunnel(along + speed * .6) && inTunnel(along - 2)) shotT = -1; if (!shot || shotT < 0) { shot = nextShot(); shotT = shot.len; shot.t = 0; cut = true; } shot.t += dt;
    if (shot.kind === 'fixed') { const c = Math.hypot(shot.eye[0] - frames[0].o[0], shot.eye[2] - frames[0].o[2]) < 22 ? 1 : 0; const p = frames[c].o, q = shot.look && inTunnel(along) ? shot.look : [p[0], p[1] + 1.9, p[2]]; e = shot.eye; if (cut) shot.aim = q; const k = 1 - Math.exp(-dt * 2.6); shot.aim = shot.aim.map((v, i) => v + (q[i] - v) * k); a = shot.aim; f = shot.fov; if (shotT > .4 && shot.t > 4 && !shot.look && !clearLine(e, V3.add(frames[1].o, [0, 2.5, 0]))) shotT = .3; } else { ride(shot.yaw + shot.drift * shot.t, shot.pitch, shot.dist, 1); f = shot.fov; }
  } else if (view === 'follow') { const under = inTunnel(along) && inTunnel(along - 14); if (under !== away) { away = under; cut = true; } if (under) { e = EXIT.eye; a = EXIT.look; } else ride(orbit.yaw + Math.sin(G.uT * .05) * .12, orbit.pitch, orbit.dist, 1); }
  else if (view === 'driver') { const q = frames[0]; e = onCar(q, -1.2, 3.95, 0); const y = q.yaw + (orbit.yaw - 2.35), p = -.10 - (orbit.pitch - .24); a = [e[0] + Math.cos(y) * 10, e[1] + Math.sin(p) * 10, e[2] + Math.sin(y) * 10]; f = .95; }
  else { const q = frames[3], s = -1; e = onCar(q, -3.6, 2.72, s * 1.62); const y = q.yaw + s * (.62 + (2.35 - orbit.yaw) * .8), p = -.02 - (orbit.pitch - .24); a = [e[0] + Math.cos(y) * 10, e[1] + Math.sin(p) * 10, e[2] + Math.sin(y) * 10]; f = .92; }
  const k = cut || view !== 'follow' ? 1 : 1 - Math.exp(-dt * 6); eye = eye.map((v, i) => v + (e[i] - v) * k); aim = aim.map((v, i) => v + (a[i] - v) * k); fov = f;
  const tall = innerWidth < innerHeight ? 1.4 : 1; VP = mul(persp(Math.min(fov * tall, 1.4), W / Hh, view === 'driver' || view === 'window' ? .12 : .35, 3600), look(eye, aim)); INV = invert(VP);
  // The shadow map follows whatever the camera is looking at
  const d = Math.hypot(...V3.add(aim, eye, -1)), R = view === 'driver' || view === 'window' ? 75 : clamp(d * 1.35, 42, 135), dir = V3.norm([aim[0] - eye[0], 0, aim[2] - eye[2]]), c = V3.add(eye, dir, Math.min(d, R * .8)); c[1] = 9;
  const Lk = look(V3.add([0, 0, 0], G.uL, 1), [0, 0, 0]), st = 2 * R / SHN, x = Lk[0] * c[0] + Lk[4] * c[1] + Lk[8] * c[2], y = Lk[1] * c[0] + Lk[5] * c[1] + Lk[9] * c[2], z = Lk[2] * c[0] + Lk[6] * c[1] + Lk[10] * c[2]; Lk[12] = -Math.round(x / st) * st; Lk[13] = -Math.round(y / st) * st; Lk[14] = -z; G.uLVP = mul(ortho(R, -260, 260), Lk); G.uShR = R;
}

/* ---------- Drawing ---------- */
const grid = (g) => { gl.bindVertexArray(g.v); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); }, screen = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }, target = (t, clear) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : Hh); if (clear) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
G.uT = 0; G.uClip = 0; G.uLapse = 0; G.uPort = new Float32Array(portals.flatMap((p) => [p.x, p.y, p.z, p.yaw])); G.uLamps = new Float32Array(64); G.uFirst = 0; G.uStep = [0, 0];
function world(mirror) { use.land(); grid(landGrid); use.far(); grid(farGrid); use.thing(); drawThings(G.uVP, 2.6, mirror); }
function sortPuffs() { const q = puffs.map((p) => [p, (p.p[0] - eye[0]) ** 2 + (p.p[1] - eye[1]) ** 2 + (p.p[2] - eye[2]) ** 2]).sort((a, b) => b[1] - a[1]); q.forEach(([p], i) => puffData.set([...p.p, p.size, p.age, p.seed, p.soot, p.str], i * 8)); gl.bindBuffer(gl.ARRAY_BUFFER, puffBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, q.length * 8); return q.length; }
function render() {
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); G.uCam = eye; G.uClip = 0;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbShadow); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); use.landD(); grid(landGrid); use.thingD(); drawThings(G.uLVP, 10 / G.uShR * .1 + .012, false, true); gl.disable(gl.POLYGON_OFFSET_FILL);
  const nPuffs = sortPuffs(), steam = () => { if (!nPuffs) return; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); use.puff(); gl.bindVertexArray(puffVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nPuffs); gl.depthMask(true); gl.disable(gl.BLEND); };
  // The valley upside down, for the lake
  const wet = LAKE.some(([x, z, r]) => { const w = VP[3] * x + VP[11] * z + VP[15] + r + 12; return w > 0 && Math.abs(VP[0] * x + VP[8] * z + VP[12]) < w + r * 2.6; });       // is any water in view?
  if (wet) { const M = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); G.uVP = mul(VP, M); G.uInv = invert(G.uVP); G.uClip = 1; target(T.refl, true); world(true); use.sky(); screen(); steam(); }
  G.uVP = VP; G.uInv = INV; G.uClip = 0; target(T.main, true); world(false);
  if (eye[1] - floorAt(eye[0], eye[2]) < 34) {
    const d = V3.norm([aim[0] - eye[0], 0, aim[2] - eye[2]]), n = 320, cell = .2, off = 21; G.uPatch = [eye[0] + d[0] * off, eye[2] + d[2] * off, floorAt(eye[0] + d[0] * off, eye[2] + d[2] * off)]; gl.bindVertexArray(empty);
    G.uGrid = [cell, n, 0, 0]; use.grass(); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, n * n); G.uGrid = [.42, 138, 1, 0]; use.grass(); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 138 * 138);
  }
  use.sky(); screen();
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.main.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.copy.fb); gl.blitFramebuffer(0, 0, W, Hh, 0, 0, W, Hh, gl.COLOR_BUFFER_BIT, gl.NEAREST); target(T.main);
  bind(6, T.refl.tex); bind(5, T.copy.tex); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use.lake(); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 6); steam();
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); if (G.uNight > .1 && !inTunnel(along)) { G.uFrom = [...onCar(frames[0], 3.8, 3.02, 0), 0]; G.uAim = [...frames[0].d, 0]; use.beam(); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 6); }
  const S = seasonNow, air = (k, n) => { if (n < .01) return; G.uKind = k; G.uAmount = n; gl.blendFunc(k === 1 ? gl.ONE : gl.SRC_ALPHA, k === 1 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); use.air(); gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, k === 4 ? 2600 : 2200); };
  air(0, S[0] * .22 * (1 - wet)); air(1, (1 - S[2]) * (1 - S[1]) * G.uNight * .12 * (1 - wet)); air(2, S[1] * .20); air(3, S[2] * (.28 + .72 * wet)); air(4, G.uWet);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  bind(5, T.main.tex); target(T.g1); G.uFirst = 1; G.uStep = [1 / W, 1 / Hh]; use.glow(); screen(); G.uFirst = 0; for (let i = 0; i < 2; i++) { bind(5, T.g1.tex); target(T.g2); G.uStep = [(1 + i * 1.6) / T.g1.w, 0]; use.glow(); screen(); bind(5, T.g2.tex); target(T.g1); G.uStep = [0, (1 + i * 1.6) / T.g1.h]; use.glow(); screen(); }
  bind(7, T.g1.tex); bind(5, T.main.tex); target(T.flat); use.tone(); screen(); bind(5, T.flat.tex); target(null); use.post(); screen(); gl.depthMask(true);
}

/* ---------- Sound, made from noise and sine waves; silent until asked for ---------- */
let audio = null, soundOn = false, silent = null;
function setSound(on) {                                                                    // call from a tap: phones only let sound start there
  soundOn = on; $('sound').setAttribute('aria-pressed', on);
  if (on) {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';                  // iPhone: play even with the silent switch on
    else { silent = silent || quietClip(); silent.play().catch(() => {}); }                // older iPhones: a playing clip does the same job
    if (!audio) startAudio();
    audio.A.resume().catch(() => {});
  } else { if (silent) silent.pause(); if (audio) audio.A.suspend(); }
}
function quietClip() { const n = 4000, w = new DataView(new ArrayBuffer(44 + n)), str = (o, s) => [...s].forEach((c, i) => w.setUint8(o + i, c.charCodeAt(0))); str(0, 'RIFF'); w.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true); w.setUint32(24, 8000, true); w.setUint32(28, 8000, true); w.setUint16(32, 1, true); w.setUint16(34, 8, true); str(36, 'data'); w.setUint32(40, n, true); for (let i = 0; i < n; i++) w.setUint8(44 + i, 128); const a = new Audio(URL.createObjectURL(new Blob([w], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); return a; }
const wake = () => { if (soundOn && audio && audio.A.state !== 'running') audio.A.resume().catch(() => {}); };
for (const e of ['touchend', 'click']) addEventListener(e, wake);                           // a call or another app can pause sound; the next tap brings it back
document.addEventListener('visibilitychange', () => { if (!soundOn || !audio) return; if (document.hidden) { audio.A.suspend(); if (silent) silent.pause(); } else { wake(); if (silent) silent.play().catch(() => {}); } });
function startAudio() { const A = new (window.AudioContext || window.webkitAudioContext)(), press = A.createDynamicsCompressor(), out = A.createGain(), b = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; out.gain.value = 1.1; press.threshold.value = -14; press.ratio.value = 5; out.connect(press).connect(A.destination); const loop = (type, fr, g) => { const s = A.createBufferSource(), f = A.createBiquadFilter(), v = A.createGain(); s.buffer = b; s.loop = true; f.type = type; f.frequency.value = fr; v.gain.value = g; s.connect(f).connect(v).connect(out); s.start(); return v; }; audio = { A, out, b, rumble: loop('lowpass', 130, 0), roll: loop('bandpass', 480, 0), wind: loop('bandpass', 420, .02), rain: loop('highpass', 2600, 0) }; }
function chuffSound() { if (!audio || audio.A.state !== 'running') return; const { A, out, b } = audio, t = A.currentTime, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 520 + (chuffs % 4 ? 0 : 160); f.Q.value = .7; const v = inTunnel(along) ? .7 : 1.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + .2); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + .24); }
function whistle() { blow = 1.3; if (!soundOn) setSound(true); const { A, out } = audio, t = A.currentTime, g = A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .07); g.gain.setValueAtTime(.2, t + .95); g.gain.exponentialRampToValueAtTime(.001, t + 1.5); g.connect(out); for (const q of [622, 740, 932]) { const o = A.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(q * .94, t); o.frequency.linearRampToValueAtTime(q, t + .1); o.frequency.linearRampToValueAtTime(q * .95, t + 1.5); o.connect(g); o.start(t); o.stop(t + 1.55); } }
function hum() { if (audio) { const t = audio.A.currentTime; audio.rumble.gain.setTargetAtTime(speed * .018, t, .3); audio.roll.gain.setTargetAtTime(speed * .026, t, .3); audio.rain.gain.setTargetAtTime(G.uWet * .05, t, .5); } }

/* ---------- Controls ---------- */
const setView = (v) => { view = v; shot = null; for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.v === v); Object.assign(orbitTo, { yaw: 2.35, pitch: .24 }); Object.assign(orbit, orbitTo); };
$('seasons').onclick = (e) => { if (e.target.dataset.s) setSeason(+e.target.dataset.s); }; $('views').onclick = (e) => { if (e.target.dataset.v) setView(e.target.dataset.v); };
$('time').oninput = (e) => { hour = +e.target.value; clock(); }; $('flow').onclick = () => { flowing = !flowing; $('flow').setAttribute('aria-pressed', flowing); }; $('wet').onclick = () => { wetTo = wetTo ? 0 : 1; $('wet').setAttribute('aria-pressed', !!wetTo); };
$('whistle').onclick = whistle; $('sound').onclick = () => setSound(!soundOn);
const pts = new Map(); let pinch = 0; const zoom = (f) => { if (view === 'film') { setView('follow'); } orbitTo.dist = clamp(orbitTo.dist * f, 6, 110); };
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; canvas.classList.add('turning'); });
canvas.addEventListener('pointermove', (e) => { const w = pts.get(e.pointerId); if (!w) return; const dx = e.clientX - w[0], dy = e.clientY - w[1]; if (view === 'film') { if (Math.hypot(dx, dy) < 4) return; setView('follow'); } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / Math.max(d, 1)); pinch = d; return; } const inside = view === 'driver' || view === 'window'; orbitTo.yaw += dx * (inside ? -.003 : .005); orbitTo.pitch = clamp(orbitTo.pitch + dy * (inside ? -.003 : .004), inside ? -.4 : -.05, inside ? .8 : 1.35); if (inside) orbitTo.yaw = clamp(orbitTo.yaw, 1, 3.7); });
const up = (e) => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) canvas.classList.remove('turning'); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (view !== 'driver' && view !== 'window') zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * .002)); }, { passive: false });
addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'h') document.body.classList.toggle('bare'); else if (k === 'escape') document.body.classList.remove('bare'); else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); whistle(); } else if ('1234'.includes(k)) setSeason(+k - 1); });

/* ---------- Loop ---------- */
function step(dt) { resize(); G.uT += dt; G.uLapse += dt; weather(dt); runTrain(dt); cameras(dt); hum(); render(); }
let then = performance.now(), slow = 0, count = 0; const warm = then + 6000;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - then; then = now; if (now < warm) count = 0;
  if (raw > 120) count = 0; else { slow = count ? slow * .97 + raw * .03 : raw; if (++count > 150) { if (!tuned && slow > 23) { wasSlow = wasSlow || slow; if (quality > .76) quality *= .87; else { if (slow > wasSlow * .94) quality = 1; tuned = true; } } count = 0; } }   // a long, steady slowdown lowers the resolution, but only while that helps
  step(clamp(raw / 1000, .001, .05));
}
setSeason(2); clock(); setView('film'); shot = { kind: 'fixed', eye: [14, 2.1, 33], fov: .74, len: 11, t: 0, aim: [46, 9, 60] }; shotT = 11;
for (let i = 0; i < 60; i++) { G.uT += .05; light(); runTrain(.05); }   // arrive with steam already in the air
along = 236; requestAnimationFrame(frame);
window.slow = { sound: () => audio, G, step, setSeason, setView, seasonNow, set: (o) => { if (o.hour) { hour = o.hour; clock(); } if (o.along !== undefined) along = o.along; if (o.wet !== undefined) wet = wetTo = o.wet; if (o.season !== undefined) { setSeason(o.season); seasonNow.splice(0, 4, ...[[1, 0, 0, 0], [0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 1]][o.season]); } if (o.eye) { view = 'film'; shot = { kind: 'fixed', eye: o.eye, fov: o.fov || .74, len: 1e9, t: 0, aim: o.aim || o.eye }; shotT = 1e9; } if (o.orbit) Object.assign(orbit, o.orbit), Object.assign(orbitTo, o.orbit); }, stats: () => ({ W, H: Hh, quality, slow, puffs: puffs.length, along, err: gl.getError() }) };
}
