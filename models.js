'use strict';
/* Every model, built from boxes, tubes, lathes and leaf cards. Vehicles face +x. */
const ALONG = (x, y, z = 0) => [[x, y, z], [0, 1, 0], [1, 0, 0], [0, 0, 1]];               // stand a lathe on its side, axis along +x
const ACROSS = (x, y, z) => [[x, y, z], [1, 0, 0], [0, 0, 1], [0, 1, 0]];                 // axis along +z
const GREEN = [.13, .33, .24], CREAM = [.93, .85, .66], MAROON = [.50, .13, .14], BRASS = [.86, .62, .24], IRON = [.12, .12, .14], STEEL = [.55, .56, .58], RED = [.72, .16, .12], GLOW = [1, .74, .36], WOODC = [.42, .28, .19];
function roof(m, L, W, y0, rise, over, col, kind = 6, cx = 0, cz = 0, thick = .16) {        // gable roof, ridge along x
  const l = L / 2 + over, w = W / 2 + over, k = rise / (W / 2), y1 = y0 - over * k, yr = y0 + rise, n = V3.norm([0, 1, k]);
  for (const s of [-1, 1]) {
    const N1 = [0, n[1], n[2] * s], A = [[cx - l, y1, cz + s * w], [cx + l, y1, cz + s * w], [cx + l, yr, cz], [cx - l, yr, cz]];
    m.quad(...A.map((p, i) => m.vert(V3.add(p, [0, thick, 0]), N1, [i === 1 || i === 2 ? L : 0, i > 1 ? W * .6 : 0], col, 0, kind)));
    m.quad(...A.map((p) => m.vert(p, [0, -1, 0], [0, 0], [.3, .22, .17], 0, 0)));
    m.quad(...[A[0], A[1], V3.add(A[1], [0, thick, 0]), V3.add(A[0], [0, thick, 0])].map((p) => m.vert(p, [0, 0, s], [0, 0], col, 0, 0)));
    for (const e of [0, 1]) m.quad(...[A[e ? 1 : 0], A[e ? 2 : 3], V3.add(A[e ? 2 : 3], [0, thick, 0]), V3.add(A[e ? 1 : 0], [0, thick, 0])].map((p) => m.vert(p, [e ? 1 : -1, 0, 0], [0, 0], [.9, .84, .72], 0, 0)));
  }
}
function gable(m, x, W, y0, rise, col, kind, dir, cz = 0) { m.i.push(...[[x, y0, cz - W / 2], [x, y0, cz + W / 2], [x, y0 + rise, cz]].map((p) => m.vert(p, [dir, 0, 0], [0, 0], col, 0, kind))); }
function windowBox(m, c, w, h, ax, dir, frame = [.95, .92, .84]) {                         // a glazed window with bars, set on a wall facing ax
  const put = (dx, dy, hw, hh, dep, col, k) => { const p = [...c], q = [hw, hh, dep]; p[1] += dy; if (ax === 2) { p[0] += dx; p[2] += dir * dep; m.box(p, q, col, k); } else { p[2] += dx; p[0] += dir * dep; m.box(p, [dep, hh, hw], col, k); } };
  put(0, 0, w, h, .035, GLOW, 4); for (const s of [-1, 1]) { put(s * w, 0, .045, h + .045, .07, frame, 0); put(0, s * h, w + .045, .045, .07, frame, 0); } put(0, 0, .025, h, .05, frame, 0); put(0, 0, w, .025, .05, frame, 0); put(0, -h - .08, w + .1, .035, .12, frame, 0);
}
const model = {
  stone: (v) => stoneMesh(v),
  tree(v, far) {                                                                            // far: fewer, larger leaves and no twigs
    const m = new Mesh(), r = rng(100 + v * 9), bark = [.36, .26, .2], ends = [], lean = [(r() - .5) * .6, 0, (r() - .5) * .6], top = [lean[0], 2.6, lean[2]];
    m.tube([[0, -.7, 0], [lean[0] * .1, .3, lean[2] * .1], [lean[0] * .3, 1.3, lean[2] * .5], top], [.44, .27, .21, .17], 8, bark, 5);
    const k = 6 + v;
    for (let i = 0; i < k; i++) {
      const a = i / k * 6.28 + r() * .7, L = 1.25 + r() * .7, e = [top[0] + Math.cos(a) * L, top[1] + .9 + r() * 1, top[2] + Math.sin(a) * L], mid = [mix(top[0], e[0], .5), top[1] + .25, mix(top[2], e[2], .5)];
      m.tube([V3.add(top, [0, 1, 0], -.4), mid, e], [.13, .085, .035], 5, bark, 5, (t) => t * .3);
      for (let q = 0; q < 3; q++) { const b = r() * 6.28; if (far && q) { r(); continue; } m.tube([V3.add(mid, V3.add(e, mid, -1), .3 + q * .25), V3.add(e, [Math.cos(b) * .75, .35 + r() * .7, Math.sin(b) * .75])], [.045, .012], 4, bark, 5, (t) => .3 + t * .2); }
      ends.push([e, 1.02 + r() * .35]);
    }
    m.tube([top, [top[0] * .8, top[1] + 1.5, top[2]], [top[0], top[1] + 2.9, top[2] * .7]], [.15, .08, .02], 5, bark, 5, (t) => t * .3);
    ends.push([[top[0], top[1] + 2.45, top[2]], 1.35], [[top[0] * .6, top[1] + 1.2, top[2]], 1.25]);
    for (const [e, R] of ends) m.clump(e, R, far ? 13 : 38, far ? .66 : .42, [.28, .45, .16], r, [top[0], top[1] + .5, top[2]]);
    return m.done();
  },
  bush(v, far) { const m = new Mesh(), r = rng(200); for (let i = 0; i < 4; i++) { const a = i * 1.9 + r(), q = i ? .75 : 0; m.clump([Math.cos(a) * q, .4 + r() * .25, Math.sin(a) * q], .72 + r() * .2, far ? 8 : 26, far ? .54 : .34, [.25, .42, .18], r, [0, -.1, 0], .85); } return m.done(); },
  pine(v) {
    const m = new Mesh(), r = rng(500 + v), H = v ? 8.2 : 6.8, tiers = v ? 15 : 13; m.tube([[0, -.6, 0], [0, H * .5, 0], [0, H * .97, 0]], [.26, .15, .03], 7, [.34, .24, .19], 5, (t) => t * .15);
    for (let t = 0; t < tiers; t++) {
      const q = t / (tiers - 1), y = mix(1.15, H * .93, q), R = mix(2.05, .3, Math.pow(q, .85)) * (.92 + r() * .16), n = Math.round(mix(15, 7, q)), o = r() * 6;
      for (let i = 0; i < n; i++) {
        const a = o + i / n * 6.283 + (r() - .5) * .2, d = [Math.cos(a), 0, Math.sin(a)], s = [-d[2], 0, d[0]], w = R * .34 + .1, L = R * (.88 + r() * .24), dr = L * (.52 + r() * .16) + .12, nn = V3.norm([d[0] * .75, .8, d[2] * .75]), k = .82 + r() * .36, c = [.13 * k, .30 * k, .2 * k], sw = .15 + q * .25;
        const A = m.vert([d[0] * .05 - s[0] * w * .3, y + .3, d[2] * .05 - s[2] * w * .3], nn, [-.3, 0], c, sw, 2), B = m.vert([d[0] * .05 + s[0] * w * .3, y + .3, d[2] * .05 + s[2] * w * .3], nn, [.3, 0], c, sw, 2);
        const C = m.vert([d[0] * L + s[0] * w, y - dr, d[2] * L + s[2] * w], nn, [1, 1], c, sw + .1, 2), D = m.vert([d[0] * L - s[0] * w, y - dr, d[2] * L - s[2] * w], nn, [-1, 1], c, sw + .1, 2); m.quad(A, B, C, D);
      }
    }
    return m.done();
  },
  house(v) {
    const m = new Mesh(), L = [6.2, 5.2, 6.8][v], W = [4.4, 4.6, 4.2][v], H = [2.7, 3.7, 2.6][v], wall = [[.92, .84, .70], [.80, .60, .47], [.78, .82, .78]][v], tile = [[.64, .30, .22], [.40, .36, .40], [.70, .42, .26]][v], R = [2.6, 2.3, 2.5][v], beam = [.35, .24, .18];
    m.box([0, .1, 0], [L / 2 + .08, .45, W / 2 + .08], [.56, .53, .5], 7); m.box([0, .5 + H / 2, 0], [L / 2, H / 2, W / 2], wall, v === 1 ? 7 : 0); const y = .5 + H;
    for (const s of [-1, 1]) gable(m, s * L / 2, W, y, R, wall, v === 1 ? 7 : 0, s); roof(m, L, W, y, R, .42, tile);
    if (v === 0) { for (const s of [-1, 1]) { for (const x of [-L / 2, -L / 6, L / 6, L / 2]) m.box([x, .5 + H / 2, s * W / 2], [.08, H / 2, .05], beam); for (const h of [.6, y - .08]) m.box([0, h, s * W / 2], [L / 2, .08, .05], beam); for (const z of [-W / 2, 0, W / 2]) m.box([s * L / 2, .5 + H / 2, z], [.05, H / 2, .08], beam); m.box([s * L / 2, y, 0], [.05, .08, W / 2], beam); m.box([s * L / 2, y + R * .45, 0], [.05, R * .45, .07], beam); } }
    const f = W / 2; m.box([.1, 1.42, f], [.46, .95, .07], [[.20, .36, .38], [.42, .18, .16], [.26, .32, .22]][v]); m.box([.1, 2.45, f + .05], [.62, .07, .16], beam); m.box([.1, .42, f + .35], [.6, .12, .35], [.6, .57, .53], 7); m.box([.42, 1.4, f + .09], [.035, .035, .04], BRASS, 8);
    for (const x of [-L * .31, L * .31]) { windowBox(m, [x, 1.8, f], .46, .5, 2, 1); windowBox(m, [x, 1.8, -f], .46, .5, 2, -1); for (const s of [-1, 1]) m.box([x + s * .68, 1.8, f + .05], [.17, .52, .035], [[.24, .42, .42], [.32, .42, .3], [.66, .32, .24]][v]); m.box([x, 1.12, f + .2], [.5, .11, .13], beam); for (let i = 0; i < 6; i++) m.box([x - .4 + i * .16, 1.27, f + .2 + (i % 2) * .05], [.065, .07, .065], [[.86, .3, .28], [.95, .75, .3], [.9, .55, .62]][i % 3]); }
    if (v === 1) for (const x of [-L * .31, .1, L * .31]) windowBox(m, [x, 3.35, f], .4, .42, 2, 1);
    for (const s of [-1, 1]) windowBox(m, [s * L / 2, y + R * .28, 0], .34, .38, 0, s);
    // Dormer and chimney
    if (v !== 1) { m.box([-L * .2, y + .75, f - .95], [.62, .6, .8], wall); m.at = [[-L * .2, 0, f - .85], [0, 0, 1], [0, 1, 0], [1, 0, 0]]; roof(m, 1.7, 1.3, y + 1.3, .6, .16, tile, 6, 0, 0, .1); gable(m, .75, 1.24, y + 1.3, .6, wall, 0, 1); m.at = null; windowBox(m, [-L * .2, y + .85, f - .15], .34, .34, 2, 1); }
    m.box([L * .28, y + R * .62, -.6], [.32, 1.35, .32], [.6, .38, .31], 7); m.box([L * .28, y + R * .62 + 1.35, -.6], [.4, .08, .4], [.5, .46, .44]); for (const s of [-1, 1]) m.box([L * .28 + s * .15, y + R * .62 + 1.55, -.6], [.09, .16, .09], [.66, .36, .26]);
    return m.done();
  },
  church() {
    const m = new Mesh(), w = [.84, .80, .72], t = [.36, .38, .44]; m.box([0, 2.6, 0], [5.2, 3, 2.7], w, 7); for (const s of [-1, 1]) gable(m, s * 5.2, 5.4, 5.6, 3.2, w, 7, s); roof(m, 10.4, 5.4, 5.6, 3.2, .3, t);
    m.box([-6, 4.8, 0], [1.6, 5.2, 1.6], w, 7); m.box([-6, 10.1, 0], [1.78, .16, 1.78], w); m.lathe([[2.4, 10.25], [1.5, 11.6], [.7, 14.2], [.03, 17.6]], 4, [t, t, t], 6); m.box([-6, 18, 0], [.045, .65, .045], BRASS, 8); m.box([-6, 18.15, 0], [.045, .05, .28], BRASS, 8);
    // The lathe above is centred on the origin, so move its points over the tower.
    for (let i = 0; i < m.v.length; i += 13) if (m.v[i + 12] === 6 && m.v[i + 1] > 10.2) m.v[i] -= 6;
    for (const z of [-1, 1]) { for (const x of [-3, 0, 3]) { windowBox(m, [x, 3.2, z * 2.7], .38, 1.05, 2, z); m.box([x + 1.5, 1.7, z * 2.85], [.22, 2.1, .25], w, 7); } windowBox(m, [-6, 8.4, z * 1.6], .5, .75, 2, z, [.4, .36, .34]); }
    for (const s of [-1, 1]) windowBox(m, [s > 0 ? 5.2 : -7.6, 4.5, 0], .6, .8, 0, s); m.box([-7.65, 1.3, 0], [.08, 1.3, .75], [.36, .22, .16]); return m.done();
  },
  station() {
    const m = new Mesh(), w = [.90, .80, .62], g = [.18, .36, .3], tile = [.46, .30, .27], z0 = -2.5;                          // the rails lie toward -z
    m.box([0, .1, -1.75], [13.5, .66, 1.75], [.66, .62, .57], 7); m.box([0, .76, -3.4], [13.5, .03, .12], [.95, .92, .82]); m.box([0, .3, 2], [5.4, .5, 2.4], [.6, .56, .52], 7);
    m.box([0, 2.55, 2], [5, 1.85, 2.1], w); for (const s of [-1, 1]) gable(m, s * 5, 4.2, 4.4, 2, w, 0, s, 2); roof(m, 10, 4.2, 4.4, 2, .45, tile, 6, 0, 2);
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-.1, 4.1]) m.box([x, 2.55, z], [.12, 1.9, .06], g); m.box([0, 4.3, -.1], [5, .1, .08], g);
    for (const x of [-3.4, 3.4]) { windowBox(m, [x, 2.5, -.1], .75, .75, 2, -1, g); windowBox(m, [x, 2.5, 4.1], .75, .75, 2, 1, g); } m.box([0, 1.85, -.12], [.75, 1.1, .06], g); m.box([0, 2.1, -.2], [.5, .6, .03], GLOW, 4); m.box([0, 1.85, 4.12], [.7, 1.1, .06], g);
    // Canopy on iron posts, with a scalloped valance
    m.quad(...[[-7.6, 3.55, -2.9], [7.6, 3.55, -2.9], [7.6, 4.15, 0], [-7.6, 4.15, 0]].map((p) => m.vert(p, [0, .98, -.2], [p[0], p[2]], tile, 0, 6))); m.quad(...[[-7.6, 3.5, -2.9], [7.6, 3.5, -2.9], [7.6, 4.1, 0], [-7.6, 4.1, 0]].map((p) => m.vert(p, [0, -1, 0], [0, 0], CREAM)));
    for (let i = 0; i < 51; i++) m.box([-7.5 + i * .3, 3.4 - (i % 2) * .05, -2.92], [.12, .16, .02], i % 2 ? CREAM : g);
    for (const x of [-7, -3.5, 0, 3.5, 7]) { m.box([x, 2.15, -2.65], [.06, 1.4, .06], g, 8); m.box([x, .85, -2.65], [.12, .1, .12], g, 8); for (const s of [-1, 1]) m.box([x + s * .22, 3.32, -2.65], [.2, .035, .035], g, 8); }
    for (const x of [-9.8, 9.8]) { m.box([x, 1.25, -1.2], [.95, .05, .24], WOODC); m.box([x, 1.6, -.98], [.95, .2, .04], WOODC); for (const s of [-1, 1]) m.box([x + s * .8, 1, -1.2], [.05, .25, .22], IRON, 8); }
    m.box([-11.8, 2.6, -1], [1.15, .28, .05], CREAM); m.box([-11.8, 2.6, -1.04], [1.05, .19, .03], g); for (const s of [-1, 1]) m.box([-11.8 + s * .9, 1.6, -1], [.05, .9, .05], g);
    for (const [x, z] of [[5.8, -.6], [6.35, -.5], [6, -.1]]) m.box([x, 1.05, z], [.28, .26, .22], [.5, .33, .2]); m.box([3.2, 6.1, 2.4], [.3, .85, .3], [.62, .4, .32], 7); m.box([0, 3.3, -2.7], [.3, .3, .06], CREAM); m.box([0, 3.3, -2.72], [.24, .24, .07], GLOW, 4);
    return m.done();
  },
  mill() {
    const m = new Mesh(), w = [.92, .87, .76], d = [.36, .26, .2]; m.lathe([[2.75, -1], [2.65, .8], [2.45, .85], [1.75, 7.1], [2, 7.2], [2, 7.45]], 14, [[.58, .54, .5], [.58, .54, .5], w, d, d], 0);
    m.lathe([[2.05, 7.45], [1.85, 8.3], [1.2, 9.2], [.4, 9.7], [0, 9.8]], 14, Array(4).fill([.58, .30, .23]), 6); m.at = ALONG(1.4, 8.3); m.lathe([[.2, 0], [.2, 1.25], [0, 1.3]], 8, [d, d]); m.at = null;
    for (const [a, y] of [[1.2, 3.1], [2.8, 4.8], [4.5, 3.4], [-.6, 5.6]]) { const R = mix(2.45, 1.75, y / 7.1); m.at = [[Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]; windowBox(m, [0, 0, 0], .28, .38, 0, 1, d); } m.at = [[Math.cos(.2) * 2.5, 1.4, Math.sin(.2) * 2.5], [Math.cos(.2), 0, Math.sin(.2)], [0, 1, 0], [-Math.sin(.2), 0, Math.cos(.2)]]; m.box([0, 0, 0], [.1, 1, .5], [.22, .38, .38]); return m.done();
  },
  sails() {                                                                                 // turn about x: stored turning about z, so face the hub that way
    const m = new Mesh(), d = [.42, .3, .22], c = [.94, .9, .8]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; m.at = [[0, 0, 0], [Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]]; m.box([2.9, 0, 0], [2.9, .07, .07], d); for (let k = 0; k < 9; k++) m.box([1.4 + k * .52, .42, .03], [.03, .48, .025], d); m.box([3.5, .92, .03], [2.15, .03, .025], d); m.box([3.5, .45, .0], [2.1, .43, .012], c); } m.at = ACROSS(0, 0, -.1); m.lathe([[.32, 0], [.32, .3], [0, .4]], 10, [d, d]); m.at = null; return m.done();
  },
  lamp() { const m = new Mesh(), g = [.16, .24, .22]; m.lathe([[.17, 0], [.12, .25], [.05, .35], [.045, 2.45], [.14, 2.5], [.1, 2.52]], 8, [g, g, g, g, g], 8); m.lathe([[.1, 2.52], [.17, 2.95]], 6, [GLOW], 4); m.lathe([[.24, 2.95], [.1, 3.12], [.02, 3.25]], 6, [g, g], 8); return m.done(); },
  pole() { const m = new Mesh(), d = [.38, .28, .21]; m.tube([[0, -.6, 0], [0, 5.9, 0]], [.11, .07], 7, d, 5); for (const y of [5.5, 5.05]) { m.box([0, y, 0], [.05, .05, .75], d); for (const z of [-.65, -.3, .3, .65]) m.box([0, y + .11, z], [.035, .07, .035], [.85, .9, .88], 8); } return m.done(); },
  boat() { const m = new Mesh(), S = 9, c = [.62, .24, .2], i2 = [.66, .48, .32], rows = []; for (let i = 0; i <= S; i++) { const t = i / S * 2 - 1, w = .72 * Math.pow(1 - Math.abs(t) ** 2.6, .7), y = .38 + .2 * t * t, x = t * 1.9; rows.push([[x, y, -w], [x * .93, -.18 + .1 * t * t, -w * .55], [x * .93, -.18 + .1 * t * t, w * .55], [x, y, w]]); } for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) { const q = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]], n = k === 1 ? [0, 1, 0] : [0, .3, k ? .95 : -.95]; m.quad(...q.map((p) => m.vert(p, n, [0, 0], k === 1 ? i2 : c))); } for (const x of [-.7, .3]) m.box([x, .22, 0], [.14, .03, .62], i2); for (const s of [-1, 1]) m.box([.1, .42, s * .55], [1.1, .025, .025], i2); return m.done(); },
  sheep() { const m = new Mesh(), w = [.93, .9, .83], d = [.2, .17, .17], ball = (x, y, z, r, c, sx = 1) => { m.at = [[x, y, z], [sx, 0, 0], [0, 1, 0], [0, 0, 1]]; m.lathe([[0, -r], [r * .7, -r * .7], [r, 0], [r * .7, r * .7], [0, r]], 9, [c, c, c, c]); m.at = null; }; ball(0, .62, 0, .34, w, 1.45); ball(-.25, .7, .05, .27, w); ball(.22, .72, -.04, .27, w); ball(.58, .74, 0, .15, d, 1.4); for (const x of [-.28, .28]) for (const z of [-.15, .15]) m.box([x, .18, z], [.045, .2, .045], d); return m.done(); },
  fence() { const m = new Mesh(), d = [.5, .38, .28]; m.box([-1.2, .45, 0], [.07, .6, .07], d); for (const y of [.42, .8]) m.box([0, y, 0], [1.2, .06, .03], d); return m.done(); },
  bale() { const m = new Mesh(), c = [.84, .66, .32]; m.at = ACROSS(0, .55, -.5); m.lathe([[0, 0], [.55, 0], [.6, .05], [.6, .95], [.55, 1], [0, 1]], 14, Array(5).fill(c), 6); m.at = null; return m.done(); },
  sleeper() { const m = new Mesh(); m.box([0, 0, 0], [.13, .08, 1.02], [.33, .25, .2]); return m.done(); },
  wheel(v) {                                                                                // 0 small, 1 driving wheel with spokes
    const m = new Mesh(), r = v ? .74 : .4, c = v ? RED : IRON; m.at = ACROSS(0, 0, -.06); m.lathe([[r - .1, 0], [r + .05, 0], [r + .05, .03], [r, .03], [r, .13], [r - .1, .13], [r - .1, 0]], 26, [STEEL, STEEL, STEEL, STEEL, STEEL, c], 8); m.lathe([[0, .02], [.12, .02], [.12, .17], [0, .17]], 10, [c, c, BRASS], 8); m.at = null;
    if (v) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; m.at = [[0, 0, 0], [Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]]; m.box([.37, 0, 0], [.29, .032, .035], c, 8); } m.at = null; m.box([-.42, 0, .0], [.16, .3, .045], c, 8); } else { m.at = ACROSS(0, 0, -.02); m.lathe([[.1, 0], [r - .08, 0]], 18, [IRON], 8); m.lathe([[r - .08, .05], [.1, .05]], 18, [IRON], 8); m.at = null; } return m.done();
  },
  rod() { const m = new Mesh(); m.box([0, 0, 0], [1.72, .055, .03], STEEL, 8); for (const x of [-1.65, 0, 1.65]) m.box([x, 0, 0], [.12, .11, .045], STEEL, 8); return m.done(); },
  loco() {
    const m = new Mesh(), K = 8, ring = (x, r, w, c) => { m.at = ALONG(x, 2.05); m.lathe([[r - .03, 0], [r, 0], [r, w], [r - .03, w]], 26, [c, c, c], K); m.at = null; };
    m.at = ALONG(-1.3, 2.05); m.lathe([[.80, 0], [.80, 3.6]], 28, [GREEN], K); m.at = ALONG(2.3, 2.05); m.lathe([[.84, 0], [.84, .95], [.78, 1.02], [.3, 1.1], [0, 1.12]], 28, [IRON, IRON, IRON, IRON], K); m.at = null;
    for (const x of [-1.25, -.2, .85, 1.9]) { ring(x, .815, .1, BRASS); ring(x - .05, .81, .03, CREAM); ring(x + .12, .81, .03, CREAM); }
    m.at = [[2.85, 2.8, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]; m.lathe([[.34, 0], [.24, .12], [.2, .2], [.23, .85], [.33, .92], [.33, 1.02], [.24, 1.04], [.2, .9]], 18, [IRON, IRON, IRON, BRASS, BRASS, IRON, IRON], K);
    m.at = [[1.25, 2.72, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]; m.lathe([[.44, 0], [.37, .06], [.34, .14], [.335, .36], [.31, .46], [.25, .55], [.15, .61], [0, .63]], 24, Array(7).fill(BRASS), K); m.at = [[.05, 2.75, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]; m.lathe([[.36, 0], [.29, .05], [.27, .12], [.265, .28], [.23, .38], [.15, .45], [0, .48]], 22, Array(6).fill(GREEN), K);
    m.at = [[-.8, 2.82, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]; m.lathe([[.06, 0], [.06, .3], [.09, .34], [.07, .5], [0, .52]], 8, Array(4).fill(BRASS), K); m.at = null;
    // Running plate, splashers, cab
    m.box([.35, 1.2, 0], [3.55, .045, 1.08], IRON, K); for (const s of [-1, 1]) { m.box([.35, 1.13, s * 1.06], [3.55, .1, .025], RED, K); m.box([.35, 1.235, s * 1.075], [3.55, .012, .02], CREAM, K); for (const x of [-1.6, .05, 1.7]) { m.box([x, 1.42, s * .9], [.62, .2, .13], GREEN, K); m.box([x, 1.63, s * .9], [.62, .02, .15], BRASS, K); } m.tube([[-1.4, 2.62, s * .8], [2.7, 2.62, s * .8]], [.022, .022], 6, BRASS, K); m.at = ALONG(2.3, .92, s * .95); m.lathe([[0, 0], [.27, 0], [.27, .85], [0, .85]], 16, [IRON, GREEN, BRASS], K); m.at = null; m.box([1.75, .92, s * 1.0], [.6, .03, .03], STEEL, K); }
    m.box([-1.25, 1.72, 0], [.55, .55, .72], GREEN, K); m.box([-2.35, 1.95, -1.05], [.85, .75, .03], GREEN, K); m.box([-2.35, 1.95, 1.05], [.85, .75, .03], GREEN, K); m.box([-1.52, 2.35, 0], [.03, 1.15, 1.05], GREEN, K);
    for (const s of [-1, 1]) { m.box([-2.35, 2.72, s * 1.055], [.85, .025, .03], BRASS, K); for (const [x, w] of [[-3.15, .05], [-1.6, .07]]) m.box([x, 3.05, s * 1.05], [w, .42, .03], GREEN, K); m.box([-2.35, 1.55, s * 1.09], [.6, .015, .008], CREAM, K); m.box([-2.35, 2.35, s * 1.09], [.6, .015, .008], CREAM, K); for (const x of [-2.95, -1.75]) m.box([x, 1.95, s * 1.09], [.015, .4, .008], CREAM, K); m.box([-2.35, 1.95, s * 1.095], [.32, .13, .01], BRASS, K); m.box([-1.5, 3, s * .62], [.045, .27, .22], GLOW, 4); }
    m.box([-3.1, 1.3, 0], [.08, .1, 1.05], IRON, K); m.box([-1.75, 2.1, 0], [.2, .55, .6], IRON, 9); m.box([-1.95, 1.95, 0], [.02, .16, .2], [1, .45, .14], 4);
    for (let i = 0; i < 8; i++) { const a0 = i / 8 * 2 - 1, a1 = (i + 1) / 8 * 2 - 1, y = (a) => 3.62 - .3 * a * a, q = [[-3.45, y(a0), a0 * 1.25], [-1.25, y(a0), a0 * 1.25], [-1.25, y(a1), a1 * 1.25], [-3.45, y(a1), a1 * 1.25]]; m.quad(...q.map((p) => m.vert(p, V3.norm([0, 1, p[2] * .5]), [0, 0], IRON, 0, K))); m.quad(...q.map((p) => m.vert(V3.add(p, [0, -.07, 0]), [0, -1, 0], [0, 0], CREAM, 0, K))); }
    // Front: buffer beam, buffers, lamp, smokebox door
    m.box([3.88, 1.02, 0], [.08, .22, 1.12], RED, K); for (const s of [-1, 1]) { m.at = ALONG(3.95, 1.02, s * .72); m.lathe([[.1, 0], [.08, .28], [.2, .3], [.2, .36], [0, .38]], 14, [IRON, STEEL, STEEL, STEEL], K); } m.at = ALONG(3.4, 2.05); m.lathe([[.6, 0], [.56, .06], [.1, .13], [0, .13]], 24, [IRON, IRON, BRASS], K); m.at = ALONG(3.45, 3.02); m.lathe([[0, 0], [.2, 0], [.22, .28], [.17, .28]], 14, [IRON, BRASS, BRASS], K); m.lathe([[.17, .26], [0, .27]], 14, [[1, .88, .6]], 4); m.at = null; m.box([3.5, 2.05, 0], [.06, .3, .025], STEEL, K); m.box([3.45, 2.85, 0], [.05, .1, .05], IRON, K); m.box([.2, .78, 0], [3.4, .14, .45], IRON, 9); m.box([3.3, .62, 0], [.3, .1, .5], IRON, 9);
    return m.done();
  },
  tender() {
    const m = new Mesh(), r = rng(9), K = 8; m.box([0, 1.12, 0], [2.05, .07, 1.05], IRON, K); m.box([0, .85, 0], [1.9, .2, .55], IRON, 9); m.box([0, 1.85, 0], [1.95, .68, 1.03], GREEN, K); for (const s of [-1, 1]) { m.box([0, 2.56, s * 1.03], [1.97, .035, .05], BRASS, K); for (const y of [1.35, 2.35]) m.box([0, y, s * 1.045], [1.72, .015, .01], CREAM, K); for (const x of [-1.72, 1.72]) m.box([x, 1.85, s * 1.045], [.015, .5, .01], CREAM, K); m.box([0, 1.13, s * 1.06], [2.05, .1, .02], RED, K); m.box([0, 1.85, s * 1.05], [.5, .16, .012], BRASS, K); m.box([0, .85, s * .72], [1.7, .12, .05], IRON, 9); }
    for (let i = 0; i < 80; i++) { const x = (r() - .5) * 3.4, z = (r() - .5) * 1.7, h = 2.5 + .5 * (1 - (x / 1.9) ** 2) * (1 - (z / 1.1) ** 2); const a = r() * 3; m.at = [[x, h, z], [Math.cos(a), .3, Math.sin(a)], [-.3, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]; m.box([0, 0, 0], [.13, .1, .12], [.09, .09, .11], 9); } m.at = null; return m.done();
  },
  coach() {
    const m = new Mesh(), K = 8, L = 4.55, W = 1.16; m.box([0, 1.02, 0], [L, .1, 1.02], IRON, K); m.box([0, 1.55, 0], [L, .46, W], MAROON, K); m.box([0, 2.98, 0], [L, .16, W], CREAM, K); m.box([0, 2.42, 0], [L - .05, .42, W - .1], [.42, .28, .2]);
    const nW = 9; for (const s of [-1, 1]) {
      for (let i = 0; i < nW; i++) { const x = (i - (nW - 1) / 2) * .92; m.box([x, 2.42, s * (W - .07)], [.36, .38, .03], GLOW, 4); m.box([x, 2.63, s * (W - .02)], [.36, .02, .015], CREAM, K); }
      for (let i = 0; i <= nW; i++) m.box([(i - nW / 2) * .92, 2.42, s * (W - .02)], [.1, .42, .04], CREAM, K); for (const e of [-1, 1]) m.box([e * (L - .12), 2.42, s * (W - .02)], [.13, .42, .04], CREAM, K);
      m.box([0, 2.03, s * (W + .005)], [L, .025, .02], BRASS, K); m.box([0, 1.13, s * (W + .005)], [L, .02, .02], BRASS, K); for (const x of [-3.68, 0, 3.68]) { for (const e of [-1, 1]) m.box([x + e * .4, 1.55, s * (W + .005)], [.012, .42, .012], BRASS, K); m.box([x + .3, 1.9, s * (W + .03)], [.07, .018, .025], BRASS, K); } m.box([0, .86, s * .98], [L * .55, .03, .12], WOODC); m.box([0, .8, s * .6], [1.3, .16, .25], IRON, 9);
    }
    for (const e of [-1, 1]) { m.box([e * L, 2, 0], [.03, 1.08, .9], MAROON, K); m.box([e * (L + .05), 1.95, 0], [.16, .95, .42], IRON, 9); for (const s of [-1, 1]) { m.at = ALONG(e > 0 ? L : -L - .3, 1.02, s * .7); m.lathe([[.08, 0], [.08, .3]], 10, [IRON], K); m.at = null; } m.box([e * 3.05, .62, 0], [.95, .1, .74], IRON, 9); }
    for (let i = 0; i < 12; i++) { const y = (a) => 3.52 - .42 * Math.pow(Math.abs(a), 2.4), a0 = i / 6 - 1, a1 = (i + 1) / 6 - 1, w = W + .1, q = [[-L - .12, y(a0), a0 * w], [L + .12, y(a0), a0 * w], [L + .12, y(a1), a1 * w], [-L - .12, y(a1), a1 * w]]; m.quad(...q.map((p) => { const a = p[2] / w; return m.vert(p, V3.norm([0, 1, Math.sign(a) * Math.pow(Math.abs(a), 1.4) * 1]), [0, 0], [.40, .40, .43], 0, K); })); for (const e of [0, 1]) m.quad(...[q[e], q[3 - e], [q[e][0], 3.1, q[3 - e][2]], [q[e][0], 3.1, q[e][2]]].map((p) => m.vert(p, [e ? 1 : -1, 0, 0], [0, 0], MAROON, 0, K))); }
    for (const x of [-3, -1, 1, 3]) m.box([x, 3.55, 0], [.16, .08, .16], IRON, K); return m.done();
  },
  // Rails, viaduct, wires and tunnel mouths, already in world space
  line() {
    const m = new Mesh(), { P, M, len } = track, idx = (s) => Math.round(((s % len) + len) % len / len * M) % M;
    for (const o of [-.6, .6]) for (const [w, y, c, face] of [[.055, 0, [.66, .66, .68], 1], [.06, -.03, [.36, .27, .23], 0]]) { let prev = null; for (let i = 0; i <= M; i += 2) { const s = i / M * len, d = railDir(s), n = [-d[2], 0, d[0]], p = beside(s, o), q = face ? [[-w, y], [w, y]] : [[-w, -.02], [-w, -.2], [w, -.2], [w, -.02]], row = q.map(([a, b], k) => m.vert(V3.add(V3.add(p, n, a), [0, 1, 0], b), face ? [0, 1, 0] : k < 2 ? V3.add([0, 0, 0], n, -1) : n, [0, 0], c, 0, 8)); if (prev) for (let k = 0; k < row.length - 1; k += face ? 1 : 2) m.quad(prev[k], prev[k + 1], row[k + 1], row[k]); prev = row; } }
    const stone = [.76, .66, .54], dark = [.62, .54, .47];
    for (const [a, b] of spans.viaduct) {
      const s0 = a / M * len - 14, s1 = b / M * len + 14, n = Math.max(1, Math.round((s1 - s0) / 9.2)), D = (s1 - s0) / n, HW = 1.75, S = 14;
      for (let q = 0; q < n; q++) for (let k = 0; k < S; k++) {                               // arches
        const f = (t) => { const s = s0 + (q + t) * D, u = clamp(Math.abs(t * 2 - 1) / .84, 0, 1), p = railAt(s), low = u >= 1 ? -16 : p[1] - 1.35 - 3.6 * (1 - Math.sqrt(1 - u * u)); return { p, s, low, u }; };
        const A = f(k / S), B = f((k + 1) / S), d = railDir(A.s), nn = [-d[2], 0, d[0]];
        for (const e of [-1, 1]) { const pa = beside(A.s, e * HW), pb = beside(B.s, e * HW), la = Math.max(A.low, -9), lb = Math.max(B.low, -9), nv = V3.add([0, 0, 0], nn, e); m.quad(m.vert([pa[0], la, pa[2]], nv, [A.s, la], stone, 0, 7), m.vert([pb[0], lb, pb[2]], nv, [B.s, lb], stone, 0, 7), m.vert([pb[0], pb[1] - .3, pb[2]], nv, [B.s, pb[1]], stone, 0, 7), m.vert([pa[0], pa[1] - .3, pa[2]], nv, [A.s, pa[1]], stone, 0, 7)); }
        if (A.u < 1 || B.u < 1) { const c = t => [beside(t.s, -HW), beside(t.s, HW)], [a0, a1] = c(A), [b0, b1] = c(B), la = Math.max(A.low, -9), lb = Math.max(B.low, -9), nv = V3.norm([d[0] * (k < S / 2 ? 1 : -1) * .7, -.7, d[2] * (k < S / 2 ? 1 : -1) * .7]); m.quad(m.vert([a0[0], la, a0[2]], nv, [0, 0], dark, 0, 7), m.vert([a1[0], la, a1[2]], nv, [0, 0], dark, 0, 7), m.vert([b1[0], lb, b1[2]], nv, [0, 0], dark, 0, 7), m.vert([b0[0], lb, b0[2]], nv, [0, 0], dark, 0, 7)); }
      }
      for (let q = 0; q <= n; q++) { const s = s0 + q * D, p = railAt(s), d = railDir(s); m.at = [[p[0], 0, p[2]], [d[0], 0, d[2]], [0, 1, 0], [-d[2], 0, d[0]]]; const top = p[1] - 4.7; m.box([0, (top - 9) / 2, 0], [.92, (top + 9) / 2, HW + .22], stone, 7); m.box([0, top, 0], [1.05, .16, HW + .36], dark, 7); m.box([0, .1, 0], [1.25, .9, HW + .6], dark, 7); for (const e of [-1, 1]) m.box([0, p[1] - 2.2, e * (HW + .1)], [.34, 2.4, .14], stone, 7); m.at = null; }
      for (let s = s0; s < s1; s += 1.5) { const p = railAt(s + .75), d = railDir(s + .75); m.at = [p, [d[0], 0, d[2]], [0, 1, 0], [-d[2], 0, d[0]]]; m.box([0, -.42, 0], [.78, .1, HW + .02], [.50, .46, .43], 9); for (const e of [-1, 1]) { m.box([0, .1, e * (HW + .06)], [.77, .45, .13], stone, 7); m.box([0, .58, e * (HW + .06)], [.77, .07, .2], dark, 7); m.box([0, -.38, e * (HW + .12)], [.77, .08, .2], dark, 7); } m.at = null; }
    }
    for (const o of portals) {
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw); m.at = [[o.x, o.y, o.z], [c, 0, s], [0, 1, 0], [-s, 0, c]]; const S = 16, R = 2.05, y0 = 2.2, arc = (i) => { const a = Math.PI * i / S; return [Math.cos(a) * R, y0 + Math.sin(a) * R]; };
      for (let i = 0; i < S; i++) { const [z0, h0] = arc(i), [z1, h1] = arc(i + 1); m.quad(...[[z0, h0], [z1, h1], [z1, 6.4], [z0, 6.4]].map(([z, h]) => m.vert([-1, h, z], [-1, 0, 0], [z, h], stone, 0, 7))); const k0 = 1.17, f = ([z, h]) => [z * k0, y0 + (h - y0) * k0]; const q0 = f([z0, h0]), q1 = f([z1, h1]), t = i % 2 ? 1 : .86; m.quad(...[[z0, h0], [z1, h1], q1, q0].map(([z, h]) => m.vert([-1.12, h, z], [-1, 0, 0], [0, 0], [.72 * t, .62 * t, .5 * t], 0, 0))); }
      for (const e of [-1, 1]) { m.box([-.6, 2.4, e * 3.6], [.5, 4, 1.55], stone, 7); m.box([-.9, 2.2, e * 4.6], [.6, 5, .5], stone, 7); } m.box([-.7, 6.55, 0], [.75, .22, 5.3], dark, 7); m.box([-.6, 7, 0], [.5, .3, 3], stone, 7); m.box([-1.15, 4.6, 0], [.12, .42, .3], CREAM); m.at = null;
    }
    if (portals.length) {                                                                   // the bore itself, following the curve all the way through
      const ring = (s) => { const p = railAt(s), d = railDir(s), q = [[-2.05, -.45]]; for (let i = 0; i <= 12; i++) { const a = Math.PI * (1 - i / 12); q.push([Math.cos(a) * 2.05, 2.2 + Math.sin(a) * 2.05]); } q.push([2.05, -.45], [-2.05, -.45]); return q.map(([z, y]) => [p[0] - d[2] * z, p[1] + y, p[2] + d[0] * z]); };
      let prev = null; for (let s = portals[0].s - 1.1; s < portals[1].s + 1.1; s += 1.6) { const s1 = Math.min(s, portals[1].s + 1.1), in0 = Math.min(s1 - portals[0].s, portals[1].s - s1), k = .035 + .15 * Math.exp(-Math.max(in0, 0) / 5), p = railAt(s1), row = ring(s1).map((q, i, all) => m.vert(q, i > 13 || i === 0 ? [0, 1, 0] : V3.norm([p[0] - q[0], p[1] + 1.6 - q[1], p[2] - q[2]]), [0, 0], [k * 1.1, k, k * .95], 0, 9)); if (prev) for (let i = 0; i < row.length - 1; i++) m.quad(prev[i], prev[i + 1], row[i + 1], row[i]); prev = row; }
    }
    const poles = things.filter((t) => t.t === 'pole'); poles.forEach((p, i) => { const q = poles[i + 1]; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 22) return; const e = (o, z, y) => [o.x - Math.sin(o.r) * z, o.y + y, o.z + Math.cos(o.r) * z]; for (const [z, y] of [[-.65, 5.7], [.65, 5.7], [-.65, 5.25], [.65, 5.25]]) { const a = e(p, z, y), b = e(q, z, y), pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([mix(a[0], b[0], t), mix(a[1], b[1], t) - .45 * 4 * t * (1 - t), mix(a[2], b[2], t)]); } m.tube(pts, Array(9).fill(.013), 3, [.18, .17, .18], 9); } });
    return m.done();
  },
};
