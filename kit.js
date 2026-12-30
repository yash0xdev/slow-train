'use strict';
/* The valley: noise, land, railway, planting and every generated mesh. No WebGL here. */

const N = 768, SIZE = 360, CELL = SIZE / N;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- Tileable noise texture, shared by the shaders and the generator ----------
   R: fractal noise   G: single soft noise   B: cell distance   A: distance to cell edge */
const NT = 512;
const noiseF = new Float32Array(NT * NT);        // the fractal channel at full precision, for the terrain
const noiseData = (() => {
  const out = new Uint8Array(NT * NT * 4), r = rng(77);
  const grads = new Float32Array(65536 * 2);
  for (let i = 0; i < 65536; i++) { const a = r() * 6.2832; grads[i * 2] = Math.cos(a); grads[i * 2 + 1] = Math.sin(a); }
  const g = (ix, iy, per, dx, dy) => { const k = ((iy % per) * per + ix % per + per * 13) & 65535; return grads[k * 2] * dx + grads[k * 2 + 1] * dy; };
  const perlin = (x, y, per) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return mix(mix(g(ix, iy, per, fx, fy), g(ix + 1, iy, per, fx - 1, fy), u), mix(g(ix, iy + 1, per, fx, fy - 1), g(ix + 1, iy + 1, per, fx - 1, fy - 1), u), v);
  };
  const C = 16, px = new Float32Array(C * C), py = new Float32Array(C * C);
  for (let i = 0; i < C * C; i++) { px[i] = .1 + r() * .8; py[i] = .1 + r() * .8; }
  for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) {
    const u = x / NT, v = y / NT; let f = 0, a = .5, p = 4;
    for (let o = 0; o < 6; o++) { f += a * perlin(u * p, v * p, p); a *= .5; p *= 2; }
    const cx = u * C, cy = v * C, ix = Math.floor(cx), iy = Math.floor(cy); let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const k = ((iy + j + C) % C) * C + (ix + i + C) % C, dx = ix + i + px[k] - cx, dy = iy + j + py[k] - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const k = (y * NT + x) * 4;
    noiseF[y * NT + x] = clamp(f * 1.15 + .5, 0, 1); out[k] = noiseF[y * NT + x] * 255; out[k + 1] = clamp(perlin(u * 8, v * 8, 8) * .75 + .5, 0, 1) * 255;
    out[k + 2] = clamp(d1, 0, 1) * 255; out[k + 3] = clamp((d2 - d1) * 1.4, 0, 1) * 255;
  }
  return out;
})();
// The same field with its fine grain averaged away, for mountains with clean ridges.
const noiseS = (() => { let a = noiseF; const R = 7; for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) { const o = new Float32Array(NT * NT); for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) { let s = 0; for (let k = -R; k <= R; k++) s += a[((y + k * dy + NT) % NT) * NT + (x + k * dx + NT) % NT]; o[y * NT + x] = s / (2 * R + 1); } a = o; } return a; })();
function noise(u, v, F = noiseF) {
  u = (u - Math.floor(u)) * NT; v = (v - Math.floor(v)) * NT;
  const x = u | 0, y = v | 0, fx = u - x, fy = v - y, x1 = (x + 1) % NT, y1 = (y + 1) % NT, X = x % NT, Y = y % NT;
  const s = (a, b) => F[b * NT + a];
  return mix(mix(s(X, Y), s(x1, Y), fx), mix(s(X, y1), s(x1, y1), fx), fy);
}


/* Mesh vertex: position 3, normal 3, uv 2, colour 3, sway 1, kind 1
   kind 0 plain, 1 leaves, 2 needles, 3 stone, 4 lamp or window, 5 bark, 6 roof, 7 masonry, 8 painted metal, 9 coal and iron */
const V3 = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
};
class Mesh {
  constructor() { this.v = []; this.i = []; this.n = 0; this.at = null; }   // at: optional [origin, xAxis, yAxis, zAxis] for the next parts
  vert(p, n, uv, c, sway = 0, kind = 0) { if (this.at) { const [o, X, Y, Z] = this.at, f = (q) => [0, 1, 2].map((k) => X[k] * q[0] + Y[k] * q[1] + Z[k] * q[2]); p = V3.add(o, f(p)); n = f(n); } this.v.push(...p, ...n, ...uv, ...c, sway, kind); return this.n++; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  tube(pts, rad, seg, col, kind, sway = () => 0) {
    let prev = null;
    pts.forEach((p, k) => {
      const t = V3.norm(V3.add(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)], -1)), s = V3.norm(V3.cross(t, Math.abs(t[1]) > .9 ? [1, 0, .01] : [0, 1, 0])), u = V3.cross(s, t), row = [];
      for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, d = V3.add(V3.add([0, 0, 0], s, Math.cos(a)), u, Math.sin(a)); row.push(this.vert(V3.add(p, d, rad[k]), d, [i / seg, k / (pts.length - 1)], col, sway(k / (pts.length - 1)), kind)); }
      if (prev) for (let i = 0; i < seg; i++) this.quad(prev[i], prev[i + 1], row[i + 1], row[i]);
      prev = row;
    });
  }
  // One leaf-cluster card facing along `face`, lit as if part of a round canopy (`n`).
  card(p, face, n, size, col, roll, sway) {
    const s0 = V3.norm(V3.cross(face, Math.abs(face[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), u0 = V3.cross(s0, face), c = Math.cos(roll), s = Math.sin(roll);
    const a = V3.add([s0[0] * c, s0[1] * c, s0[2] * c], u0, s), b = V3.add([u0[0] * c, u0[1] * c, u0[2] * c], s0, -s);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => this.vert(V3.add(V3.add(p, a, x * size), b, y * size), n, [x, y], col, sway, 1));
    this.quad(...q);
  }
  clump(c, R, n, size, col, r, crown, squash = .8) {
    for (let i = 0; i < n; i++) {
      const y = 1 - 1.75 * (i + .5) / n, a = i * 2.39996 + r() * .5, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q], k = R * (.82 + r() * .25);
      const p = [c[0] + d[0] * k, c[1] + d[1] * k * squash, c[2] + d[2] * k], out = V3.norm(V3.add(p, crown, -1));
      const face = V3.norm([d[0] + (r() - .5) * .9, d[1] + (r() - .5) * .9, d[2] + (r() - .5) * .9]), t = .86 + r() * .28;
      this.card(p, face, V3.norm(V3.add([d[0] * .55, d[1] * .55, d[2] * .55], out, .7)), size * (.8 + r() * .45), [col[0] * t, col[1] * t, col[2] * t * .95], r() * 6.28, .5);
    }
  }
  lathe(prof, seg, cols, kind = 0) {                                                       // neighbouring bands share a normal unless they meet at a hard edge
    const bands = prof.slice(1).map(([r1, y1], k) => { const [r0, y0] = prof[k], l = Math.hypot(r0 - r1, y1 - y0) || 1; return [(y1 - y0) / l, (r0 - r1) / l]; });
    const soft = (k, j) => { const a = bands[k], b = bands[j]; if (!b || a[0] * b[0] + a[1] * b[1] < .72) return a; const s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s); return [s[0] / l, s[1] / l]; };
    for (let k = 0; k < bands.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], n0 = soft(k, k - 1), n1 = soft(k, k + 1), c = cols[k]; let p = null;
      for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, x = Math.cos(a), z = Math.sin(a), A = this.vert([x * r0, y0, z * r0], [x * n0[0], n0[1], z * n0[0]], [i / seg * 8, y0], c.c || c, 0, c.k || kind), B = this.vert([x * r1, y1, z * r1], [x * n1[0], n1[1], z * n1[0]], [i / seg * 8, y1], c.c || c, 0, c.k || kind); if (p) this.quad(p[0], A, B, p[1]); p = [A, B]; }
    }
  }
  box(c, h, col, kind = 0) {
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, w = (ax + 2) % 3;
      this.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [...c]; p[ax] += s * h[ax]; p[u] += a * h[u]; p[w] += b * h[w]; return this.vert(p, n, [a, b], col, 0, kind); }));
    }
  }
  done() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
const stoneMesh = { stone(v) {
    const r = rng(400 + v * 5), P = [], I = [], key = new Map(), t = (1 + Math.sqrt(5)) / 2;
    [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].forEach((p) => P.push(V3.norm(p)));
    let T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (!key.has(k)) { key.set(k, P.length); P.push(V3.norm(V3.add(P[a], P[b]))); } return key.get(k); };
    for (let s = 0; s < 3; s++) { const Q = []; for (const [a, b, c] of T) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); Q.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } T = Q; }
    const cuts = Array.from({ length: 11 }, () => [V3.norm([r() - .5, (r() - .35) * .9, r() - .5]), .62 + r() * .26]);
    const W = P.map((p) => { let k = 1; for (const [n, d] of cuts) { const q = V3.dot(p, n); if (q > 0) k = Math.min(k, d / q); } k += (noise(p[0] * .13 + v * .3, p[1] * .13 + p[2] * .17) - .5) * .22; return [p[0] * k * 1.12, p[1] * k * .82 + .22, p[2] * k * .95]; });
    const nn = W.map(() => [0, 0, 0]);
    for (const [a, b, c] of T) { const n = V3.cross(V3.add(W[b], W[a], -1), V3.add(W[c], W[a], -1)); for (const q of [a, b, c]) nn[q] = V3.add(nn[q], n); I.push(a, b, c); }
    const m = new Mesh(); W.forEach((p, i) => m.vert(p, V3.norm(nn[i]), [0, 0], [.52, .49, .46], 0, 3)); m.i = I; return m.done();
  } }.stone;
