'use strict';
/* ---------- Land ---------- */
const height = new Float32Array(N * N), mask = new Uint8Array(N * N * 4);   // mask: ballast, path, field, shore
const nearTrack = new Float32Array(N * N).fill(99);
const gi = (x) => (x / SIZE + .5) * N - .5, pos = (i) => (i + .5) * CELL - SIZE / 2;
function heightAt(x, z) {
  const u = clamp(gi(x), 0, N - 1.001), v = clamp(gi(z), 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
  return mix(mix(height[k], height[k + 1], a), mix(height[k + N], height[k + N + 1], a), b);
}
const cellOf = (x, z) => clamp(Math.round(gi(z)), 0, N - 1) * N + clamp(Math.round(gi(x)), 0, N - 1);
const slopeAt = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;

// The far country. The shader repeats this exact formula beyond the map, so keep the two in step.
function farLand(x, z) {
  const r = Math.hypot(x, z), a = noise(x * .0013 + .13, z * .0013 + .57, noiseS) + (noise(x * .0021, z * .0021) - .5) * .09, b = noise(x * .00061 + .71, z * .00061 + .22);
  const ridge = clamp(1 - Math.abs(a - .5) * 5.2, 0, 1), mass = smooth(.36, .62, b);
  return 9 + (noise(x * .006, z * .006) - .5) * 16 + smooth(175, 560, r) * (14 + 125 * mass * Math.pow(ridge, 1.4) + 48 * ridge);
}
const LAKE = [[8, 16, 40], [40, 36, 30], [70, 62, 30], [103, 88, 24], [-14, 38, 24]];
function lakeDist(x, z) {
  const w = (noise(x * .009 + .4, z * .009 + .1) - .5) * 22; let d = 1e9;
  for (const [a, b, r] of LAKE) { const e = Math.hypot(x - a, z - b) - r; const h = clamp(.5 + (e - d) / 28, 0, 1); d = d > 1e8 ? e : mix(e, d, h) - 14 * h * (1 - h); }
  return d + w;
}
const bump = (x, z, a, b, r) => { const d = Math.hypot(x - a, z - b) / r; return d < 1 ? (1 - d * d) ** 2 : 0; };
function wildLand(x, z) {
  let h = 8.5 + (noise(x * .006, z * .006) - .5) * 16 + (noise(x * .02 + .3, z * .02) - .5) * 5;
  h += bump(x, z, -52, -4, 48) * 11;                                                        // windmill hill
  const mw = (noise(x * .012 + .2, z * .012 + .8) - .5) * 24, m = smooth(62, 6, Math.hypot((x - 46) * .85, z + 98) + mw);
  h += m * 40 + smooth(.25, .5, m) * 9 + bump(x, z, 146, -58, 46) * 24;                     // the mountain the tunnel runs through
  h = mix(h, 7, smooth(44, 24, Math.hypot(x + 140, (z - 32) * .8)));                        // level ground for the village
  const d = lakeDist(x, z);
  if (d < 34) h = d < 0 ? -.25 - 6.5 * smooth(0, 17, -d) : Math.min(h, mix(.045 * d, h, smooth(3, 34, d)));
  const e = Math.max(Math.abs(x), Math.abs(z)); return mix(h, farLand(x, z), smooth(138, 172, e));
}

/* ---------- Railway: a closed curve, resampled every half metre ---------- */
const PTS = [[-112, 6, 7.4], [-109, 48, 7.4], [-84, 90, 7.8], [-38, 106, 9], [8, 92, 10], [46, 62, 10.6], [82, 34, 10.8], [112, 2, 11.2], [120, -38, 12], [95, -78, 12.8], [50, -94, 13], [6, -84, 12.4], [-36, -70, 11], [-70, -58, 9.4], [-100, -34, 7.8]];
const track = (() => {
  const raw = [], n = PTS.length, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) for (let k = 0; k < 200; k++) { const p = [-1, 0, 1, 2].map((o) => PTS[(i + o + n) % n]); raw.push([0, 2, 1].map((c) => cr(p[0][c], p[1][c], p[2][c], p[3][c], k / 200))); }
  const L = [0]; for (let i = 1; i <= raw.length; i++) L.push(L[i - 1] + Math.hypot(raw[i % raw.length][0] - raw[i - 1][0], raw[i % raw.length][2] - raw[i - 1][2]));
  const len = L[raw.length], M = Math.round(len / .5), P = []; let k = 0;
  for (let i = 0; i < M; i++) { const s = i / M * len; while (L[k + 1] < s) k++; const t = (s - L[k]) / (L[k + 1] - L[k]), a = raw[k], b = raw[(k + 1) % raw.length]; P.push([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]); }
  return { P, M, len };
})();
function railAt(s) { const { P, M, len } = track, u = ((s / len) % 1 + 1) % 1 * M, i = Math.floor(u) % M, t = u - Math.floor(u), a = P[i], b = P[(i + 1) % M]; return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
function railDir(s) { const a = railAt(s - .8), b = railAt(s + .8); return V3.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); }
const beside = (s, off, up = 0) => { const p = railAt(s), d = railDir(s); return [p[0] - d[2] * off, p[1] + up, p[2] + d[0] * off]; };   // off > 0 is the right-hand side
const railYaw = (s) => { const d = railDir(s); return Math.atan2(d[2], d[0]); };

const spans = { viaduct: [], tunnel: [] };
(function shape() {
  const { P, M } = track, mode = new Uint8Array(M);
  for (let i = 0; i < M; i++) { const w = wildLand(P[i][0], P[i][2]); mode[i] = w < P[i][1] - 5 ? 1 : w > P[i][1] + 10.5 ? 2 : 0; }
  const runs = (m) => { const o = []; let st = -1, last = -99; for (let i = 0; i < M; i++) if (mode[i] === m) { if (st < 0) st = i; last = i; } else if (st >= 0 && i - last > 24) { if (last - st > 20) o.push([st, last]); st = -1; } return o; };
  spans.viaduct = runs(1); spans.tunnel = runs(2).slice(0, 1); mode.fill(0);
  for (const [a, b] of spans.viaduct) mode.fill(1, a, b); for (const [a, b] of spans.tunnel) mode.fill(2, a, b);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) height[j * N + i] = wildLand(pos(i), pos(j));
  const who = new Int32Array(N * N).fill(-1), R = Math.ceil(17 / CELL);
  for (let q = 0; q < M; q++) { const a = Math.round(gi(P[q][0])), b = Math.round(gi(P[q][2])); for (let j = Math.max(0, b - R); j <= Math.min(N - 1, b + R); j++) for (let i = Math.max(0, a - R); i <= Math.min(N - 1, a + R); i++) { const d = Math.hypot(pos(i) - P[q][0], pos(j) - P[q][2]), k = j * N + i; if (d < nearTrack[k] && d < 17) { nearTrack[k] = d; who[k] = q; } } }
  for (let k = 0; k < N * N; k++) if (who[k] >= 0) {
    const q = who[k], d = nearTrack[k], ty = P[q][1] - .42, h = height[k];
    if (mode[q] === 1) { if (h > ty - 1.6) height[k] = Math.min(h, mix(ty - 1.6, h, smooth(4, 16, d))); continue; }
    if (mode[q] === 2) continue;
    let w = 1; for (const [a, b] of spans.viaduct) w = Math.min(w, smooth(0, 30, Math.max(a - q, q - b)));                 // the bank tapers away under the ends of the viaduct
    const level = mix(Math.min(h, ty - 1.2), ty, w); height[k] = mix(level, h, smooth(2.7, 2.7 + clamp(Math.abs(h - ty) * 1.5, 3, 14), d)); mask[k * 4] = w > .97 ? smooth(2.75, 2.1, d) * 255 : 0;
  }
})();
const portals = spans.tunnel.flatMap(([a, b]) => [[a, 1], [b, -1]].map(([i, w]) => { const s = i / track.M * track.len, p = railAt(s), y = railYaw(s) + (w < 0 ? Math.PI : 0); return { x: p[0], y: p[1], z: p[2], yaw: y, s }; }));

function dab(x, z, R, ch, v = 255) { const a = Math.round(gi(x)), b = Math.round(gi(z)), q = Math.ceil(R / CELL) + 1; for (let j = b - q; j <= b + q; j++) for (let i = a - q; i <= a + q; i++) if (i >= 0 && j >= 0 && i < N && j < N) { const k = (j * N + i) * 4 + ch; mask[k] = Math.max(mask[k], v * smooth(R, R * .6, Math.hypot(pos(i) - x, pos(j) - z))); } }
function pad(x, z, R, y) { const a = Math.round(gi(x)), b = Math.round(gi(z)), q = Math.ceil(R / CELL); for (let j = b - q; j <= b + q; j++) for (let i = a - q; i <= a + q; i++) { const k = j * N + i; height[k] = mix(height[k], y, smooth(R, R * .55, Math.hypot(pos(i) - x, pos(j) - z))); } }

/* ---------- Things standing in the valley ---------- */
const things = [], lampSpots = [], chimneys = [], clear = [];
const VARIANTS = { tree: 2, pine: 2, bush: 1, stone: 2, house: 3, church: 1, station: 1, mill: 1, sails: 1, lamp: 1, pole: 1, boat: 1, sheep: 1, fence: 1, bale: 1, loco: 1, tender: 1, coach: 1, wheel: 2, rod: 1, sleeper: 1, line: 1 };
const put = (t, x, z, r, s = 1, v = 0, c = .5, y = heightAt(x, z)) => things.push({ t, x, y, z, r, s, v, c, p: 0 });
const STATION = 29;                                                                      // metres along the line
(function furnish() {
  const r = rng(11), side = 1;
  const yaw = railYaw(STATION), at = (ds, off) => { const p = beside(STATION, off * side), d = railDir(STATION); return [p[0] + d[0] * ds, p[2] + d[2] * ds]; };
  { const [x, z] = at(0, 5.2); pad(x, z, 15, 7.0); put('station', x, z, yaw, 1, 0, .5, 7.0); clear.push([x, z, 17]); for (const d of [-9, 9]) { const [a, b] = at(d, 3.4); lampSpots.push([a, 10.4, b]); put('lamp', a, b, yaw, 1, 0, .5, 7.75); } }
  for (let d = -46; d <= 40; d += 1.2) { const [x, z] = at(d, 21 + Math.sin(d * .06) * 2.4); dab(x, z, 1.9, 1); clear.push([x, z, 2.6]); }
  for (let o = 8; o < 21; o += 1) { const [x, z] = at(1, o); dab(x, z, 1.7, 1); }
  const rows = [[-38, 14.5], [-26, 13.5], [-14, 14], [15, 14], [27, 13.5], [38, 15.5], [-42, 29], [-31, 30], [-19, 28.5], [-7, 29.5], [20, 28.5], [32, 30]];
  rows.forEach(([d, o], i) => { const [x, z] = at(d + (r() - .5) * 2, o), h = heightAt(x, z); pad(x, z, 7, h); const turn = o > 21 ? Math.PI : 0, v = Math.floor(r() * 3), s = .92 + r() * .2; put('house', x, z, yaw + turn + (r() - .5) * .16, s, v, r(), h); clear.push([x, z, 6]); chimneys.push([x, h + 6.3 * s, z, i]); });
  { const [x, z] = at(6, 33), h = heightAt(x, z); pad(x, z, 12, h); put('church', x, z, yaw + Math.PI, 1, 0, .5, h); clear.push([x, z, 11]); }
  for (let d = -40; d <= 38; d += 13) { const [x, z] = at(d + 3, 18.4); put('lamp', x, z, yaw, 1, 0, .5); lampSpots.push([x, heightAt(x, z) + 2.7, z]); }
  { const x = -52, z = -6, h = heightAt(x, z); pad(x, z, 8, h); put('mill', x, z, 1.1, 1, 0, .5, h); things.push({ t: 'sails', x: x + Math.cos(1.1) * 2.5, y: h + 8.3, z: z + Math.sin(1.1) * 2.5, r: 1.1, s: 1, v: 0, c: .5, p: 0, spin: 1 }); clear.push([x, z, 9]); }
  // A striped field on the slope below the mill, with bales and a fence
  const F = [-72, 26, 21, 15, .35], fc = Math.cos(F[4]), fs = Math.sin(F[4]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = pos(i) - F[0], z = pos(j) - F[1], a = Math.abs(x * fc + z * fs), b = Math.abs(z * fc - x * fs); if (a < F[2] && b < F[3]) mask[(j * N + i) * 4 + 2] = 255 * smooth(0, 1, Math.min(F[2] - a, F[3] - b)); }
  for (let i = 0; i < 8; i++) { const a = (r() - .5) * 34, b = (r() - .5) * 22; put('bale', F[0] + a * fc - b * fs, F[1] + a * fs + b * fc, r() * 6, 1, 0, r()); }
  for (const [ux, uz, l, o] of [[1, 0, F[2], F[3] + .8], [1, 0, F[2], -F[3] - .8], [0, 1, F[3], F[2] + .8], [0, 1, F[3], -F[2] - .8]]) for (let d = -l; d < l; d += 2.4) { const a = ux ? d + 1.2 : o, b = ux ? o : d + 1.2; put('fence', F[0] + a * fc - b * fs, F[1] + a * fs + b * fc, F[4] + (uz ? Math.PI / 2 : 0)); }
  clear.push([F[0], F[1], 0]);
  for (let i = 0; i < 17; i++) { const x = -34 + (r() - .5) * 30, z = -36 + (r() - .5) * 16; if (nearTrack[cellOf(x, z)] > 6) put('sheep', x, z, r() * 6.3, .85 + r() * .3, 0, r()); }
  for (const [x, z, a] of [[-14, 14, .6], [22, 2, 2.4], [70, 74, 1.2]]) things.push({ t: 'boat', x, y: 0, z, r: a, s: 1, v: 0, c: r(), p: 0, float: 1 });
  // Telegraph poles beside the line
  for (let s = 0; s < track.len; s += 15) { const i = Math.round(s / track.len * track.M); if (Math.abs(s - STATION) < 20 || spans.viaduct.some(([a, b]) => i > a - 12 && i < b + 12) || spans.tunnel.some(([a, b]) => i > a - 12 && i < b + 12)) continue; const p = beside(s, -4.1); put('pole', p[0], p[2], railYaw(s)); }
  for (let s = 0; s < track.len - .3; s += .78) { const p = railAt(s); things.push({ t: 'sleeper', x: p[0], y: p[1] - .27, z: p[2], r: railYaw(s), s: 1, v: 0, c: r(), p: 0 }); }
  // Woods, copses and stones follow the lie of the land
  const G = 2.9, n = Math.floor(SIZE / G);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + r()) * G - SIZE / 2, z = (j + r()) * G - SIZE / 2, a = r(), b = r(), c = r(), d = r(), k = cellOf(x, z), h = height[k], sl = slopeAt(x, z), v = c > .5 ? 1 : 0;
    if (Math.max(Math.abs(x), Math.abs(z)) > 177 || nearTrack[k] < 5.4 || mask[k * 4 + 2] > 20 || clear.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2])) continue;
    if (h < .35) { if (h > -.9 && a < .05) put('stone', x, z, b * 6, .35 + c * .8, v, d); continue; }
    if (sl > 1.05) continue;
    const far = nearTrack[k] > 90 ? 1 : 0, wood = smooth(.49, .6, noise(x * .0072 + .33, z * .0072 + .9)), high = smooth(13, 24, h + (b - .5) * 8);
    if (sl > .75) { if (a < .22) put('pine', x, z, b * 6, .6 + c * .5, v, d); continue; }
    if (a < .62 * wood * (1 - .3 * far) + high * .22) put(d < high * .9 + .22 * wood ? 'pine' : 'tree', x, z, b * 6.28, .8 + c * .6, v, d);
    else if (a < .62 * wood + .16 * wood + .012) put('bush', x, z, b * 6.28, .5 + c * .6, 0, d);
    else if (a > .9965) put('tree', x, z, b * 6.28, 1.05 + c * .5, v, d);
    else if (a > .989) put('stone', x, z, b * 6.28, .3 + c * .7, v, d);
  }
})();
