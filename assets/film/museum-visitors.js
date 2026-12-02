/*! Museum Visitors — scroll-driven three.js scene. (AI Art Lab copy: embed() added, Light paper #f0f0f0, the page background left alone, rests off screen, draws once when made; the original is museum-visitors.original.js)
 *  Museum Visitors — scroll-driven three.js scene. Requires three.js r147 (global THREE) loaded first.
 * Usage: <script src="https://unpkg.com/three@0.147.0/build/three.min.js"></script>
 *        <script src="museum-visitors.js"></script>            (auto-mounts on <body>)
 *   or   <script src="museum-visitors.js" data-manual></script> then MuseumVisitors.mount(el, { theme: 'Dark' })
 */
(function () {
'use strict';
// Museum visitors → city crowds. One point field, keyed to T.
// A dotted museum extrudes, point-cloud visitors walk its galleries; then every dot lifts off and re-forms as a city with crowds.
// Drawn to a canvas; paused / exported frames are baked to an <img>.
const W = 1920, H = 1080, DEG = Math.PI / 180, TAU = Math.PI * 2;
const THEMES = {
  Dark: { bg: '#000000', arch: '#a7a9ae', art: '#ffffff', acc: { Ink: '#ffffff', Violet: '#b9a6ff', Amber: '#f2b441' } },
  Light: { bg: '#f0f0f0', arch: '#5f6269', art: '#16171a', acc: { Ink: '#16171a', Violet: '#2b029b', Amber: '#c2620c' } },
};

function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t, D = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const e = X(t) - x, d = D(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t = Math.min(1, Math.max(0, t - e / d)); }
    if (Math.abs(X(t) - x) > 1e-4) { let lo = 0, hi = 1; for (let i = 0; i < 28; i++) { t = (lo + hi) / 2; if (X(t) < x) lo = t; else hi = t; } }
    return Y(t);
  };
}
// Three curves only: enter (fast arrival, long settle), move (deliberate travel), draw (sweeps).
const MOTION = { enter: bezier(0.16, 1, 0.3, 1), move: bezier(0.66, 0, 0.18, 1), draw: bezier(0.4, 0, 0.1, 1) };
const lin = (x) => x;
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (T, s, e, ease = MOTION.move) => (T <= s ? 0 : T >= e ? 1 : ease((T - s) / (e - s)));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAng = (a, b, k) => { const d = ((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI; return a + d * k; };
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hil(x, y) {
  const n = 1024; let X = Math.floor(c01(x) * (n - 1)), Y = Math.floor(c01(y) * (n - 1)), d = 0;
  for (let s = n >> 1; s > 0; s >>= 1) {
    const rx = (X & s) > 0 ? 1 : 0, ry = (Y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) { if (rx === 1) { X = n - 1 - X; Y = n - 1 - Y; } const t = X; X = Y; Y = t; }
  }
  return d;
}
const fibDir = (i, n) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; };

// ───────────────────────── museum (metres; y up; entrance faces +z) ─────────────────────────
// Structures are sampled as points (so they can fly in the transition) and drawn as thin lines between neighbours.
const HO = 4.2, HI = 3.6, HR = 4.8, RC = [0, -4], RRAD = 5;
const MU = [], mkey = new Map(), MSEGS = new Set(), MWALLS = [], CBOX = [];
const rN = (x, z) => Math.min(1, Math.hypot(x / 20, z / 13) / 1.42);
function mp(x, y, z, o) { const k = Math.round(x * 30) + ',' + Math.round(y * 30) + ',' + Math.round(z * 30), e = mkey.get(k); if (e !== undefined) return e;
  mkey.set(k, MU.length); MU.push(Object.assign({ x, y, z, g: -1, bm: 0, col: 0, cat: 1, ox: x, oy: y, oz: z }, o)); return MU.length - 1; }
function chainTo(set, ids, closed) { const n = ids.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = ids[i], b = ids[(i + 1) % n]; if (a !== b) set.add(a < b ? a * 65536 + b : b * 65536 + a); } }
const mchain = (ids, closed) => chainTo(MSEGS, ids, closed);
function wallF([f, L], h, ends = true) {
  const top = Math.max(1, Math.round(L / 0.15)), bot = Math.max(1, Math.round(L / 0.3)), cols = Math.max(1, Math.round(L / 0.4)), rows = Math.max(2, Math.round(h / 0.6));
  const at = (u, y, a) => { const [x, z] = f(u); return mp(x, y, z, { a, rb: 1.05, bm: 1, bt: 0.7 + 1.5 * rN(x, z) + 0.12 * y / h }); };
  const run = (n, y, a) => { const ids = []; for (let i = 0; i <= n; i++) ids.push(at(i / n, y, a)); mchain(ids); return ids; };
  const topIds = run(top, h, 0.8); run(bot, 0, 0.42);
  if (ends) for (const u of [0, 1]) { const ids = [at(u, 0, 0.62)]; for (let y = 0.15; y < h - 0.07; y += 0.15) ids.push(at(u, y, 0.62)); ids.push(at(u, h, 0.62)); mchain(ids); }
  return topIds;
}
const line2 = (x1, z1, x2, z2) => [(u) => [lerp(x1, x2, u), lerp(z1, z2, u)], Math.hypot(x2 - x1, z2 - z1)];
const arc2 = (cx, cz, r, a0, a1) => [(u) => { const a = lerp(a0, a1, u); return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; }, r * Math.abs(a1 - a0)];
[
  [-20, -13, 20, -13, HO], [-20, 13, -2.2, 13, HO], [2.2, 13, 20, 13, HO], [-20, -13, -20, 13, HO], [20, -13, 20, 13, HO],
  [-8, -13, -8, -7, HI], [-8, -4.5, -8, 6, HI], [-8, 8.5, -8, 13, HI], [8, -13, 8, -7, HI], [8, -4.5, 8, 6, HI], [8, 8.5, 8, 13, HI],
  [-20, 0, -15.5, 0, HI], [-12.5, 0, -8, 0, HI], [20, 0, 15.5, 0, HI], [12.5, 0, 8, 0, HI],
  [-8, 5, -2.5, 5, HI], [2.5, 5, 8, 5, HI],
].forEach(([x1, z1, x2, z2, h]) => { const ids = wallF(line2(x1, z1, x2, z2), h); MWALLS.push([x1, z1, x2, z2, h, ids]); });
[[0.25, Math.PI / 2 - 0.25], [Math.PI / 2 + 0.25, Math.PI - 0.25], [Math.PI + 0.25, TAU - 0.25]].forEach(([a0, a1]) => { const ids = wallF(arc2(RC[0], RC[1], RRAD, a0, a1), HR);
  for (let k = 0; k < 8; k++) { const p = lerp(a0, a1, k / 8), q = lerp(a0, a1, (k + 1) / 8); MWALLS.push([RC[0] + RRAD * Math.cos(p), RC[1] + RRAD * Math.sin(p), RC[0] + RRAD * Math.cos(q), RC[1] + RRAD * Math.sin(q), HR, ids.slice(Math.floor(k * ids.length / 8), Math.ceil((k + 1) * ids.length / 8) + 1)]); } });
// dome over the rotunda: rings + meridians
[30, 62].forEach((e, ei) => { const rr = RRAD * Math.cos(e * DEG), y = HR + 2.6 * Math.sin(e * DEG), n = Math.round(TAU * rr / 0.45), ids = [];
  for (let k = 0; k < n; k++) { const a = k / n * TAU; ids.push(mp(RC[0] + rr * Math.cos(a), y, RC[1] + rr * Math.sin(a), { a: 0.34, rb: 1.0, bt: 3.1 + ei * 0.16 + 0.5 * k / n })); } mchain(ids, true); });
for (let m = 0; m < 6; m++) { const a = m / 6 * TAU, ids = []; for (let e = 0; e <= 85; e += 5) { const rr = RRAD * Math.cos(e * DEG); ids.push(mp(RC[0] + rr * Math.cos(a), HR + 2.6 * Math.sin(e * DEG), RC[1] + rr * Math.sin(a), { a: 0.28, rb: 0.95, bt: 3.0 + 0.7 * e / 90 })); } mchain(ids); }
// artworks: [id, cx, cz, nx, nz, w, h, pattern] — outline + hatching
const ARTS = [
  ['w1n1', -17, -13, 0, 1, 2.2, 1.5, 'bands'], ['w1n2', -11, -13, 0, 1, 1.6, 2.0, 'disc'], ['w1w', -20, -6.5, 1, 0, 3.0, 1.8, 'stripes'],
  ['w2w1', -20, 4, 1, 0, 1.8, 1.3, 'diag'], ['w2w2', -20, 9.5, 1, 0, 2.0, 1.6, 'disc'], ['w2s', -14, 13, 0, -1, 2.4, 1.6, 'bands'], ['w2d', -18, 0, 0, 1, 1.6, 1.2, 'field'],
  ['e1n1', 11, -13, 0, 1, 1.8, 1.8, 'disc'], ['e1n2', 17, -13, 0, 1, 2.4, 1.4, 'stripes'], ['e1e', 20, -6.5, -1, 0, 2.0, 2.2, 'bands'],
  ['e2e1', 20, 4, -1, 0, 2.6, 1.6, 'field'], ['e2e2', 20, 9.5, -1, 0, 1.6, 1.6, 'diag'], ['e2s', 14, 13, 0, -1, 1.8, 1.4, 'disc'], ['e2d', 18, 0, 0, 1, 1.6, 1.2, 'stripes'],
  ['hw', -8, 10.75, 1, 0, 1.8, 1.3, 'disc'], ['he', 8, 10.75, -1, 0, 1.8, 1.3, 'bands'], ['hn1', -5.2, 5, 0, 1, 1.6, 1.2, 'stripes'], ['hn2', 5.2, 5, 0, 1, 1.6, 1.2, 'diag'],
  ['rn', 0, -8.85, 0, 1, 2.2, 1.6, 'field'], ['rnw', -3.43, -7.43, 0.7071, 0.7071, 1.6, 1.3, 'disc'], ['rne', 3.43, -7.43, -0.7071, 0.7071, 1.6, 1.3, 'stripes'],
  ['cn1', -4, -13, 0, 1, 2.0, 1.4, 'bands'], ['cn2', 4, -13, 0, 1, 2.0, 1.4, 'disc'],
];
const ARTI = {}; ARTS.forEach((a, i) => { ARTI[a[0]] = i; });
const PAT = {
  bands: (u, v) => (v > 0.42 ? 0.7 : 0.22), disc: (u, v) => (Math.hypot(u - 0.5, (v - 0.52) * 0.8) < 0.26 ? 0.8 : 0.16),
  stripes: (u) => (Math.floor(u * 6) % 2 ? 0.68 : 0.12), diag: (u, v) => (((u + v) * 3) % 1 < 0.5 ? 0.62 : 0.14), field: () => 0.38,
};
ARTS.forEach(([id, cx, cz, nx, nz, w, h, pat], ai) => {
  const tx = -nz, tz = nx, ox = cx + nx * 0.08, oz = cz + nz * 0.08, cy = 1.2 + h / 2, bt = 2.7 + mulberry(ai * 31 + 7)() * 0.9;
  const P = (a, b, al) => mp(ox + tx * a, cy + b, oz + tz * a, { a: al, rb: 1.05, col: 1, bm: 2, bt, g: ai, ox, oy: cy, oz });
  const per = 2 * (w + h), n = Math.round(per / 0.1), ol = [];
  for (let k = 0; k < n; k++) { let d = k / n * per, a, b;
    if (d < w) { a = -w / 2 + d; b = -h / 2; } else if ((d -= w) < h) { a = w / 2; b = -h / 2 + d; } else if ((d -= h) < w) { a = w / 2 - d; b = h / 2; } else { d -= w; a = -w / 2; b = h / 2 - d; }
    ol.push(P(a, b, 0.95)); }
  mchain(ol, true);
});
// sculptures on plinths
const SCULPT = [[0, -4, 'sphere'], [-14, 6.5, 'torus'], [14, -6.5, 'stack']];
function boxEdges(cx, cz, hx, hz, y0, y1, pitch, o, rotA = 0) {
  const cs = Math.cos(rotA), sn = Math.sin(rotA), P = (x, y, z) => mp(cx + x * cs - z * sn, y, cz + x * sn + z * cs, o);
  const C = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
  for (let i = 0; i < 4; i++) { const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / pitch)), lo = [], hi = [], v = [];
    for (let k = 0; k <= n; k++) { lo.push(P(lerp(ax, bx, k / n), y0, lerp(az, bz, k / n))); hi.push(P(lerp(ax, bx, k / n), y1, lerp(az, bz, k / n))); }
    const nv = Math.max(1, Math.round((y1 - y0) / pitch)); for (let k = 0; k <= nv; k++) v.push(P(ax, lerp(y0, y1, k / nv), az));
    mchain(lo); mchain(hi); mchain(v); }
}
SCULPT.forEach(([sx, sz, kind], si) => {
  const bt = 2.9 + si * 0.2, g = ARTS.length + si;
  boxEdges(sx, sz, 0.45, 0.45, 0, 1.0, 0.1, { a: 0.6, rb: 1.05, bm: 1, bt, g });
  const so = { a: 0.78, rb: 1.05, col: 1, bm: 1, bt: bt + 0.35, g };
  if (kind === 'sphere') {
    [0].forEach((e) => { const ids = [], rr = 0.5 * Math.cos(e * DEG); for (let k = 0; k < 20; k++) ids.push(mp(sx + rr * Math.cos(k / 20 * TAU), 1.55 + 0.5 * Math.sin(e * DEG), sz + rr * Math.sin(k / 20 * TAU), so)); mchain(ids, true); });
    for (let m = 0; m < 2; m++) { const ids = [], a = m / 2 * Math.PI; for (let k = 0; k < 24; k++) { const b = k / 24 * TAU; ids.push(mp(sx + 0.5 * Math.cos(b) * Math.cos(a), 1.55 + 0.5 * Math.sin(b), sz + 0.5 * Math.cos(b) * Math.sin(a), so)); } mchain(ids, true); }
  } else if (kind === 'torus') {
    for (let j = 0; j < 2; j++) { const ids = [], b = j / 2 * TAU; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, rr = 0.42 + 0.13 * Math.cos(b); ids.push(mp(sx + rr * Math.cos(a), 1.62 + rr * Math.sin(a), sz + 0.13 * Math.sin(b), so)); } mchain(ids, true); }
  } else { boxEdges(sx, sz, 0.3, 0.3, 1.0, 1.6, 0.09, so, 0.4); boxEdges(sx, sz, 0.18, 0.18, 1.6, 2.2, 0.09, so, 1.1); }
});
// floor grid, plaza grid, entrance path (ground)
[-2.2, 2.2].forEach((x) => { const ids = []; for (let z = 13; z <= 30; z += 0.5) ids.push(mp(x, 0, z, { a: 0.36 * (1 - (z - 13) / 18), rb: 1.0, cat: 0, bt: 0.6 + (z - 13) * 0.05 })); mchain(ids); });
const NM = MU.length;
const MX = new Float32Array(NM), MY = new Float32Array(NM), MZ = new Float32Array(NM), MA = new Float32Array(NM), MRB = new Float32Array(NM), MBT = new Float32Array(NM);
const MOX = new Float32Array(NM), MOY = new Float32Array(NM), MOZ = new Float32Array(NM), MCOL = new Uint8Array(NM), MBM = new Uint8Array(NM), MG = new Int16Array(NM);
MU.forEach((p, i) => { MX[i] = p.x; MY[i] = p.y; MZ[i] = p.z; MA[i] = p.a; MRB[i] = p.rb; MBT[i] = p.bt; MOX[i] = p.ox; MOY[i] = p.oy; MOZ[i] = p.oz; MCOL[i] = p.col; MBM[i] = p.bm; MG[i] = p.g; });
const segArr = (set) => { const out = new Int32Array(set.size * 2); let k = 0; set.forEach((v) => { out[k++] = Math.floor(v / 65536); out[k++] = v % 65536; }); return out; };
const MSEG = segArr(MSEGS);

// ───────────────────────── city (blocks 26 m, streets 12 m) ─────────────────────────
const EXT = 95, STREETS = [-57, -19, 19, 57], BLK = [-76, -38, 0, 38, 76];
const CI = [], ckey = new Map(), CSEGS = new Set();
const edgeA = (x, z) => c01((EXT - Math.max(Math.abs(x), Math.abs(z))) / 22 + 0.15);
function cp(x, y, z, a, rb, col = 0, cat = 1) { const k = Math.round(x * 20) + ',' + Math.round(y * 20) + ',' + Math.round(z * 20), e = ckey.get(k); if (e !== undefined) return e;
  ckey.set(k, CI.length); CI.push({ x, y, z, a: a * edgeA(x, z), rb, col, cat }); return CI.length - 1; }
const cchain = (ids, closed) => chainTo(CSEGS, ids, closed);
function rect(x0, z0, x1, z1, y, pitch, a, rb, col, cat) {
  const C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], ids = [];
  for (let i = 0; i < 4; i++) { const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / pitch));
    for (let k = 0; k < n; k++) ids.push(cp(lerp(ax, bx, k / n), y, lerp(az, bz, k / n), a, rb, col, cat)); }
  cchain(ids, true);
}
function building(x0, z0, x1, z1, h) {
  CBOX.push([x0, z0, x1, z1, h]);
  rect(x0, z0, x1, z1, 0, 1.0, 0.5, 1.1);
  rect(x0, z0, x1, z1, h, 0.5, 0.88, 1.2);
  [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z]) => { const ids = [cp(x, 0, z, 0.7, 1.1)]; for (let y = 0.5; y < h - 0.2; y += 0.5) ids.push(cp(x, y, z, 0.7, 1.1)); ids.push(cp(x, h, z, 0.7, 1.1)); cchain(ids); });
}
for (const c of STREETS) for (const o of [-6, 6]) { let ra = [], rb = [];
  for (let s = -EXT; s <= EXT + 0.01; s += 1.2) {
    if (STREETS.some((c2) => Math.abs(s - c2) < 6)) { cchain(ra); cchain(rb); ra = []; rb = []; continue; }
    ra.push(cp(s, 0, c + o, 0.4, 1.0, 0, 0)); rb.push(cp(c + o, 0, s, 0.4, 1.0, 0, 0));
  } cchain(ra); cchain(rb); }
BLK.forEach((bx, ix) => BLK.forEach((bz, iz) => {
  if (bx === 0 && bz === 0) { // the museum, now one building in the city
    building(-10, -7, 10, 7, 7);
    [40].forEach((e) => { const rr = 5.5 * Math.cos(e * DEG), y = 7 + 3.2 * Math.sin(e * DEG), n = Math.round(TAU * rr / 0.8), ids = [];
      for (let k = 0; k < n; k++) ids.push(cp(rr * Math.cos(k / n * TAU), y, rr * Math.sin(k / n * TAU), 0.5, 1.05, 1)); cchain(ids, true); });
    for (let m = 0; m < 4; m++) { const a = m / 4 * TAU, ids = []; for (let e = 0; e <= 80; e += 10) { const rr = 5.5 * Math.cos(e * DEG); ids.push(cp(rr * Math.cos(a), 7 + 3.2 * Math.sin(e * DEG), rr * Math.sin(a), 0.4, 1.0, 1)); } cchain(ids); }
    return;
  }
  const R = mulberry(ix * 97 + iz * 13 + 3), inner = Math.max(Math.abs(bx), Math.abs(bz)) <= 38, mode = R();
  const lots = mode < 0.42 ? [[-13, -13, 0, 0], [0, -13, 13, 0], [-13, 0, 0, 13], [0, 0, 13, 13]] : mode < 0.8 ? (R() < 0.5 ? [[-13, -13, 13, 0], [-13, 0, 13, 13]] : [[-13, -13, 0, 13], [0, -13, 13, 13]]) : [[-13, -13, 13, 13]];
  lots.forEach(([a, b, c, d]) => {
    const x0 = bx + a + 1.4, z0 = bz + b + 1.4, x1 = bx + c - 1.4, z1 = bz + d - 1.4;
    if (R() < 0.16) { // park: line trees inside a lawn outline
      rect(x0, z0, x1, z1, 0, 1.2, 0.22, 0.95, 0, 0);
      const nt = Math.max(2, Math.round((x1 - x0) * (z1 - z0) / 40));
      for (let t = 0; t < nt; t++) { const tx = lerp(x0 + 1.5, x1 - 1.5, R()), tz = lerp(z0 + 1.5, z1 - 1.5, R()), cr = 1.1 + R() * 0.8, tr = [];
        for (let y = 0; y <= 2.41; y += 0.6) tr.push(cp(tx, y, tz, 0.5, 1.0)); cchain(tr);
        [0].forEach((rot) => { const ids = []; for (let k = 0; k < 12; k++) { const q = k / 12 * TAU; ids.push(cp(tx + Math.cos(q) * cr * Math.cos(rot), 3.2 + Math.sin(q) * cr * 0.85, tz + Math.cos(q) * cr * Math.sin(rot), 0.42, 1.0)); } cchain(ids, true); });
      }
      return;
    }
    const big = (c - a) * (d - b) > 300, hmax = inner ? (big ? 16 : 36) : (big ? 10 : 20), hmin = inner ? 9 : 5;
    building(x0, z0, x1, z1, Math.round((hmin + R() * (hmax - hmin)) / 3.5) * 3.5);
  });
}));
const NC = CI.length;
const CX = new Float32Array(NC), CY = new Float32Array(NC), CZ = new Float32Array(NC), CA = new Float32Array(NC), CRB = new Float32Array(NC), CCOL = new Uint8Array(NC);
CI.forEach((p, i) => { CX[i] = p.x; CY[i] = p.y; CZ[i] = p.z; CA[i] = p.a; CRB[i] = p.rb; CCOL[i] = p.col; });
const CSEG = segArr(CSEGS);

// Every museum point becomes a city point: ground to ground, structure to structure, matched along a Hilbert curve so neighbours stay neighbours.
const FL = [];
[0, 1].forEach((cat) => {
  const R = mulberry(41 + cat), ms = [], cs = [];
  MU.forEach((p, i) => { if (p.cat === cat) ms.push([i, cat ? hil((p.x + 20) / 40, (p.z + 13) / 26) : hil((p.x + 34) / 68, (p.z + 28) / 58)]); });
  CI.forEach((p, i) => { if (p.cat === cat) cs.push([i, hil((p.x + EXT) / (2 * EXT), (p.z + EXT) / (2 * EXT))]); });
  ms.sort((a, b) => a[1] - b[1]); cs.sort((a, b) => a[1] - b[1]);
  const nm = ms.length, nc = cs.length, N = Math.max(nm, nc);
  for (let k = 0; k < N; k++) {
    const si = Math.floor(k * nm / N), ti = Math.floor(k * nc / N), s = ms[si][0], m = MU[s];
    const rn = cat ? rN(m.x, m.z) : Math.min(1, Math.hypot(m.x / 34, m.z / 30));
    FL.push([s, cs[ti][0], k === 0 || Math.floor((k - 1) * nm / N) !== si ? 1 : 0, k === 0 || Math.floor((k - 1) * nc / N) !== ti ? 1 : 0,
      0.25 + 0.9 * rn + 0.5 * R() + (cat ? 0 : 0.8), 2.7 + 0.5 * R(), cat ? 4 + 9 * R() : 2 + 4 * R(), 0.45 + 0.25 * R()]);
  }
});
const NF = FL.length;
const FS = new Int32Array(NF), FT = new Int32Array(NF), FSP = new Uint8Array(NF), FTP = new Uint8Array(NF), FD = new Float32Array(NF), FU = new Float32Array(NF), FLI = new Float32Array(NF), FW = new Float32Array(NF);
FL.forEach((f, k) => { FS[k] = f[0]; FT[k] = f[1]; FSP[k] = f[2]; FTP[k] = f[3]; FD[k] = f[4]; FU[k] = f[5]; FLI[k] = f[6]; FW[k] = f[7]; });
// each point's own flight (for fading its lines out on departure / in on arrival)
const MK = new Int32Array(NM), CK = new Int32Array(NC);
for (let k = 0; k < NF; k++) { if (FSP[k]) MK[FS[k]] = k; if (FTP[k]) CK[FT[k]] = k; }
MWALLS.forEach((w) => { const d = w[5].map((i) => FD[MK[i]]).sort((a, b) => a - b); w[6] = d[Math.floor(d.length * 0.4)] || 0; });
const MBOX = SCULPT.map(([x, z], si) => [x - 0.45, z - 0.45, x + 0.45, z + 0.45, 1.0, 2.9 + si * 0.2]);

// ───────────────────────── bodies ─────────────────────────
// bones: 0 torso+head, 1 arm L, 2 arm R, 3 thigh L, 4 shin L, 5 thigh R, 6 shin R, 7 ground shadow
function makeBody(full) {
  const o = [], ring = (b, x, y, z, rx, rz, n, rot, a) => { for (let k = 0; k < n; k++) { const t = rot + k / n * TAU; o.push([b, x + rx * Math.cos(t), y, z + rz * Math.sin(t), a]); } };
  const fib = (b, c, rx, ry, n, a) => { for (let i = 0; i < n; i++) { const d = fibDir(i, n); o.push([b, c[0] + d[0] * rx, c[1] + d[1] * ry, c[2] + d[2] * rx, a]); } };
  if (full) {
    [[0.9, 0.155, 0.098], [0.99, 0.15, 0.094], [1.08, 0.142, 0.09], [1.17, 0.148, 0.098], [1.26, 0.165, 0.108], [1.35, 0.185, 0.112], [1.43, 0.19, 0.1]]
      .forEach(([y, rx, rz], i) => ring(0, 0, y, 0, rx, rz, 12, i * 0.26, 0.95));
    ring(0, 0, 1.475, 0, 0.12, 0.065, 6, 0, 0.95); ring(0, 0, 1.52, 0, 0.045, 0.045, 4, 0.4, 0.95);
    fib(0, [0, 1.645, 0.01], 0.105, 0.122, 40, 0.95);
    [-1, 1].forEach((sd, si) => {
      for (let j = 0; j < 7; j++) { const l = 0.05 + j * 0.09; ring(1 + si, 0.012 * sd * j, -l, l > 0.3 ? (l - 0.3) * 0.22 : 0, 0.042, 0.042, 3, j * 0.9, 0.95); }
      for (let j = 0; j < 5; j++) { const r = 0.074 - j * 0.004; ring(3 + si * 2, 0, -(0.03 + j * 0.1), 0, r, r, 4, j * 0.7, 0.95); }
      for (let j = 0; j < 5; j++) { const r = 0.054 - j * 0.003; ring(4 + si * 2, 0, -(0.04 + j * 0.095), 0, r, r, 3, j * 0.9, 0.95); }
      [[-0.45, -0.02], [-0.46, 0.05], [-0.46, 0.12], [-0.44, 0.17]].forEach(([y, z]) => o.push([4 + si * 2, 0, y, z, 0.95]));
    });
    ring(7, 0, 0.01, 0, 0.32, 0.32, 14, 0, 0.2);
  } else {
    [[0.92, 0.15, 0.095], [1.04, 0.14, 0.09], [1.16, 0.148, 0.096], [1.28, 0.17, 0.106], [1.4, 0.186, 0.105]].forEach(([y, rx, rz], i) => ring(0, 0, y, 0, rx, rz, 7, i * 0.45, 0.95));
    ring(0, 0, 1.5, 0, 0.05, 0.05, 2, 0, 0.95);
    fib(0, [0, 1.645, 0.01], 0.105, 0.12, 18, 0.95);
    [-1, 1].forEach((sd, si) => {
      [0.08, 0.18, 0.28, 0.38, 0.48, 0.58].forEach((l) => o.push([1 + si, 0.13 * sd * l, -l, l > 0.3 ? (l - 0.3) * 0.22 : 0, 0.95]));
      [0.06, 0.18, 0.3, 0.42].forEach((l, j) => ring(3 + si * 2, 0, -l, 0, 0.065, 0.065, 2, j * 0.8 + 0.4, 0.95));
      [0.08, 0.2, 0.32, 0.42].forEach((l, j) => ring(4 + si * 2, 0, -l, 0, 0.048, 0.048, 2, j * 0.8, 0.95));
      o.push([4 + si * 2, 0, -0.46, 0.06, 0.95], [4 + si * 2, 0, -0.45, 0.15, 0.95]);
    });
  }
  return { n: o.length, b: Int8Array.from(o.map((p) => p[0])), x: Float32Array.from(o.map((p) => p[1])), y: Float32Array.from(o.map((p) => p[2])), z: Float32Array.from(o.map((p) => p[3])), a: Float32Array.from(o.map((p) => p[4])) };
}
const BF = makeBody(true), BL = makeBody(false);
const STRIDE = 1.35, SPEED = 1.3, TA = 0.6;
const BP = new Float32Array(8 * 4);
// st: {x, z, h, ph, amp, sway}; writes x,y,z,a into buf at off (stride 4)
function pose(tpl, st, buf, off, aMul) {
  const A = st.amp, s = Math.sin(st.ph), c = Math.cos(st.ph), lt = 0.42 * A * s, rt = -lt;
  const lk = 0.06 + 0.75 * A * Math.pow(Math.max(0, c), 1.5), rk = 0.06 + 0.75 * A * Math.pow(Math.max(0, -c), 1.5);
  const set = (b, px, py, pz, a) => { BP[b * 4] = px; BP[b * 4 + 1] = py; BP[b * 4 + 2] = pz; BP[b * 4 + 3] = a; };
  set(0, 0, 0, 0, 0); set(7, 0, 0, 0, 0);
  set(1, -0.2, 1.41, 0, 0.7 * lt * -1 + 0.04); set(2, 0.2, 1.41, 0, 0.7 * lt + 0.04);
  set(3, -0.095, 0.92, 0, lt); set(5, 0.095, 0.92, 0, rt);
  set(4, -0.095, 0.92 - 0.46 * Math.cos(lt), 0.46 * Math.sin(lt), lt - lk); set(6, 0.095, 0.92 - 0.46 * Math.cos(rt), 0.46 * Math.sin(rt), rt - rk);
  const bob = 0.022 * A * Math.cos(2 * st.ph), ch = Math.cos(st.h), sh = Math.sin(st.h), sw = st.sway || 0;
  for (let i = 0; i < tpl.n; i++) {
    const b = tpl.b[i], o4 = b * 4, an = BP[o4 + 3], ca = Math.cos(an), sa = Math.sin(an), py = tpl.y[i], pz = tpl.z[i];
    let lx = BP[o4] + tpl.x[i], ly = BP[o4 + 1] + py * ca + pz * sa, lz = BP[o4 + 2] - py * sa + pz * ca;
    if (b !== 7) { ly += bob; lx += sw * ly / 1.7; }
    const j = off + i * 4;
    buf[j] = st.x + lx * ch + lz * sh; buf[j + 1] = ly; buf[j + 2] = st.z - lx * sh + lz * ch; buf[j + 3] = tpl.a[i] * aMul;
  }
}

// ───────────────────────── visitor routes ─────────────────────────
const artSpot = (id) => { const a = ARTS[ARTI[id]]; return { p: [a[1] + a[3] * 1.75, a[2] + a[4] * 1.75], look: [a[1], a[2]], g: ARTI[id] }; };
const sculptSpot = (si, deg) => { const s = SCULPT[si]; return { p: [s[0] + 1.7 * Math.cos(deg * DEG), s[1] + 1.7 * Math.sin(deg * DEG)], look: [s[0], s[1]], g: ARTS.length + si }; };
const stepSpot = (st) => (st[0] === 'a' ? artSpot(st[1]) : st[0] === 's' ? sculptSpot(st[1], st[2]) : { p: [st[1], st[2]], look: null, g: -1 });
const VISITORS = [
  { t: 2.6, from: ['a', 'w2w2'], steps: [['d', 5.6], ['a', 'w2s'], ['d', 3.4], ['s', 1, 100], ['d', 20]] },
  { t: 2.8, from: ['s', 1, 0], steps: [['d', 6.0], ['w', -13.2, 4.6], ['a', 'w2w1'], ['d', 20]] },
  { t: 3.0, from: ['a', 'w1w'], steps: [['d', 4.2], ['a', 'w1n1'], ['d', 3.2], ['w', -14, -3], ['w', -14, 1.8], ['a', 'w2d'], ['d', 20]] },
  { t: 3.2, from: ['a', 'rn'], steps: [['d', 3.6], ['a', 'rnw'], ['d', 3.0], ['w', -3.9, -4.2], ['w', -6.4, -5.2], ['w', -9.5, -5.9], ['a', 'w1n2'], ['d', 20]] },
  { t: 3.4, from: ['s', 0, 90], steps: [['d', 4.2], ['w', 1.9, -4.6], ['a', 'rne'], ['d', 3.2], ['w', 3.8, -4], ['w', 6.5, -4.2], ['w', 6.6, -10.4], ['a', 'cn2'], ['d', 20]] },
  { t: 3.6, from: ['a', 'e1e'], steps: [['d', 3.4], ['w', 15.6, -8.6], ['s', 2, 180], ['d', 3.6], ['a', 'e1n1'], ['d', 20]] },
  { t: 3.8, from: ['a', 'e2e2'], steps: [['d', 4.6], ['a', 'e2s'], ['d', 3.4], ['a', 'e2e1'], ['d', 20]] },
  { t: 4.0, from: ['a', 'w2d'], steps: [['d', 5.6], ['w', -16.6, 3.6], ['s', 1, 250], ['d', 20]] },
  { t: 4.2, from: ['a', 'e2d'], steps: [['d', 4.0], ['w', 15, 2.2], ['w', 11.5, 3.4], ['s', 2, 90], ['d', 20]] },
  { t: 2.2, from: ['w', 0.9, 17.2], h0: Math.PI, steps: [['d', 0.2], ['w', 0.9, 12.6], ['w', 1.4, 9.6], ['a', 'he'], ['d', 20]] },
  { t: 2.9, from: ['w', -0.9, 17.6], h0: Math.PI, steps: [['w', -0.8, 12.6], ['w', -1.4, 9.8], ['a', 'hw'], ['d', 20]] },
  { t: 4.4, from: ['w', 0.3, 18], h0: Math.PI, steps: [['w', 0.3, 12.6], ['w', 0.2, 7.5], ['w', 0, 3], ['w', -0.4, 0.6], ['s', 0, 135], ['d', 20]] },
  { t: 5.6, from: ['w', -0.5, 18.2], h0: Math.PI, steps: [['w', -0.4, 12.6], ['w', -2.2, 9.2], ['a', 'hn1'], ['d', 20]] },
  { t: 7.0, from: ['w', 0.6, 18.4], h0: Math.PI, steps: [['w', 0.5, 12.6], ['w', 2.4, 9.2], ['a', 'hn2'], ['d', 20]] },
];
function chaikin(pts) { for (let it = 0; it < 2; it++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(pts[pts.length - 1]); pts = o; } return pts; }
function polyPath(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, L, len: L[L.length - 1] }; }
function along(P, d) { d = Math.max(0, Math.min(P.len, d)); let i = 1; while (i < P.L.length - 1 && P.L[i] < d) i++; const t = (d - P.L[i - 1]) / ((P.L[i] - P.L[i - 1]) || 1); return [lerp(P.pts[i - 1][0], P.pts[i][0], t), lerp(P.pts[i - 1][1], P.pts[i][1], t)]; }
const trapDur = (L) => (L >= SPEED * TA ? L / SPEED + TA : 2 * Math.sqrt(L * TA / SPEED));
function trap(L, t) { // distance + speed on a trapezoid velocity profile
  const a = SPEED / TA;
  if (L < SPEED * TA) { const tp = Math.sqrt(L / a); if (t <= tp) return [0.5 * a * t * t, a * t]; const te = Math.max(0, 2 * tp - t); return [L - 0.5 * a * te * te, a * te]; }
  const Tw = L / SPEED + TA; if (t <= TA) return [0.5 * a * t * t, a * t]; if (t < Tw - TA) return [0.5 * SPEED * TA + SPEED * (t - TA), SPEED]; const te = Math.max(0, Tw - t); return [L - 0.5 * a * te * te, a * te];
}
const faceTo = (p, look) => Math.atan2(look[0] - p[0], look[1] - p[1]);
function plan(v) {
  const f = stepSpot(v.from); let pos = f.p, face = f.look ? faceTo(pos, f.look) : v.h0, t = v.t + 0.9, sAcc = 0, way = [pos], look = f.look, g = f.g;
  const ph = [{ d: 1, x: pos[0], z: pos[1], h: face, hArr: null, t0: -1e9, t1: t, g: f.look ? g : -1, s: 0 }];
  const flush = () => {
    if (way.length < 2) return;
    const P = polyPath(chaikin(way)), dur = trapDur(P.len), last = P.pts[P.pts.length - 1], prev = along(P, P.len - 0.3);
    ph.push({ d: 0, P, t0: t, t1: t + dur, s: sAcc, hPrev: face });
    sAcc += P.len; t += dur; pos = last; face = Math.atan2(last[0] - prev[0], last[1] - prev[1]); way = [pos];
  };
  v.steps.forEach((st) => {
    if (st[0] === 'd') { const arrive = face; flush(); const hArr = face; if (look) face = faceTo(pos, look);
      ph.push({ d: 1, x: pos[0], z: pos[1], h: face, hArr, t0: t, t1: t + st[1], g: look ? g : -1, s: sAcc }); t += st[1]; look = null; g = -1; }
    else { const sp = stepSpot(st); way.push(sp.p); look = sp.look; g = sp.g; }
  });
  flush();
  return { v, ph, seed: VISITORS.indexOf(v) * 1.7 };
}
const PLANS = VISITORS.map(plan);
function stateAt(pl, t) {
  const ph = pl.ph; let k = 0; while (k < ph.length - 1 && t >= ph[k].t1) k++;
  const p = ph[k];
  if (p.d) {
    const h = p.hArr == null ? p.h : lerpAng(p.hArr, p.h, seg(t, p.t0, p.t0 + 1.0, MOTION.enter));
    const lk = p.g >= 0 ? seg(t, p.t0 + 0.2, p.t0 + 1.2, lin) * (1 - seg(t, p.t1 - 0.6, p.t1, lin)) : 0;
    return { x: p.x, z: p.z, h, ph: TAU * p.s / STRIDE, amp: 0, sway: 0.018 * Math.sin(t * 1.1 + pl.seed), g: p.g, look: lk };
  }
  const tt = Math.max(0, t - p.t0), [s, sp] = trap(p.P.len, tt), q = along(p.P, s), a = along(p.P, s - 0.35), b = along(p.P, s + 0.35);
  let h = Math.atan2(b[0] - a[0], b[1] - a[1]); if (p.hPrev != null) h = lerpAng(p.hPrev, h, seg(tt, 0, 0.8, MOTION.move));
  return { x: q[0], z: q[1], h, ph: TAU * (p.s + s) / STRIDE, amp: sp / SPEED, sway: 0, g: -1, look: 0 };
}

// ───────────────────────── city people ─────────────────────────
const PEOPLE = [];
(() => { const R = mulberry(777), lane = (ax, c, n) => { for (let i = 0; i < n; i++) PEOPLE.push({ ax, c, n, s0: -EXT + R() * 2 * EXT, dir: R() < 0.5 ? -1 : 1, sp: 1.1 + R() * 0.45, lat: (R() - 0.5) * 1.2, ph0: R() * TAU }); };
  STREETS.forEach((c) => [-4.6, 4.6].forEach((o) => { const n = Math.abs(c) < 30 ? 12 : 2; lane(0, c + o, n); lane(1, c + o, n); }));
  lane(0, 0, 3); lane(1, 0, 3); lane(0, 38, 1); lane(0, -38, 1); lane(1, 38, 1); lane(1, -38, 1); })();
const wrapS = (v) => ((((v + EXT) % (2 * EXT)) + 2 * EXT) % (2 * EXT)) - EXT;
function cityState(p, T, R0) {
  const d = p.sp * (T - R0), s = wrapS(p.s0 + p.dir * d), fade = c01((EXT - Math.abs(s)) / 14);
  return p.ax === 0 ? { x: s, z: p.c + p.lat, h: p.dir > 0 ? Math.PI / 2 : -Math.PI / 2, ph: p.ph0 + TAU * d / STRIDE, amp: 1, fade }
    : { x: p.c + p.lat, z: s, h: p.dir > 0 ? 0 : Math.PI, ph: p.ph0 + TAU * d / STRIDE, amp: 1, fade };
}
let PFL = null, PFL_R = null;
function peopleFlights(R0) { // each visitor's dots split across ~5 city walkers
  if (PFL && PFL_R === R0) return PFL;
  const R = mulberry(909), nv = PLANS.length, np = PEOPLE.length;
  const vs = PLANS.map((pl, v) => { const st = stateAt(pl, R0 + 1); return [v, hil((st.x + 20) / 40, (st.z + 13) / 26)]; }).sort((a, b) => a[1] - b[1]);
  const ps = PEOPLE.map((p, q) => { const st = cityState(p, R0 + 4, R0); return [q, hil((st.x + EXT) / (2 * EXT), (st.z + EXT) / (2 * EXT))]; }).sort((a, b) => a[1] - b[1]);
  const grp = PLANS.map(() => []); ps.forEach(([q], r) => grp[vs[Math.floor(r * nv / np)][0]].push(q));
  const out = [];
  vs.forEach(([v], vr) => { const G = grp[v], slots = G.length * BL.n, N = Math.max(BF.n, slots);
    for (let k = 0; k < N; k++) { const si = Math.floor(k * BF.n / N), ti = Math.floor(k * slots / N);
      out.push([v * BF.n + si, G[Math.floor(ti / BL.n)] * BL.n + (ti % BL.n), k === 0 || Math.floor((k - 1) * BF.n / N) !== si ? 1 : 0, k === 0 || Math.floor((k - 1) * slots / N) !== ti ? 1 : 0,
        0.9 + 0.7 * (1 - c01(BF.y[si] / 1.75)) + 0.5 * R() + vr * 0.03, 2.3 + 0.5 * R(), 2 + 5 * R(), 0.4 + 0.25 * R()]); } });
  PFL = out; PFL_R = R0; return out;
}
const VB = new Float32Array(PLANS.length * BF.n * 4), PB = new Float32Array(PEOPLE.length * BL.n * 4);
// Solid figures: an articulated body with gait (pelvis sway + twist, counter-rotating shoulders, knee + heel roll),
// idle stances (contrapposto, hands behind back, hand to chin, arms folded), drawn as tapered volumes, far limbs in a lighter tone.
function mkPar(seed, vis) { const R = mulberry(seed * 7 + 3), kid = !vis && R() < 0.08, fem = R() < 0.5, skirt = fem && R() < 0.55, coat = !skirt && R() < 0.22;
  return { kid, fem, skirt, coat, hair: fem ? (R() < 0.5 ? 1 : 2) : 0, sleeve: R() < 0.35, top: [0.04, 0.22, 0.38, 0.12, 0.3][Math.floor(R() * 5)], bot: [0, 0.1, 0.26, 0.05][Math.floor(R() * 4)], hairK: R() < 0.7 ? 0 : 0.2, sc: 0.92 + R() * 0.16, wd: 0.88 + R() * 0.24, tone: R() * 0.18, idle: vis ? Math.floor(R() * 4) : 0, side: R() < 0.5 ? -1 : 1, seed: R() * 10, lean: R() * 0.05 }; }
const VPAR = PLANS.map((_, v) => mkPar(500 + v * 3, true)), CPAR = PEOPLE.map((_, q) => mkPar(q, false));
CPAR.forEach((p) => { if (p.kid) { p.sc = 0.6 + (p.sc - 0.92) * 0.5; p.wd *= 1.05; } });
const FTW = [0, 0];
VPAR.forEach((p, v) => { p.idle = [1, 0, 2, 3, 1, 0, 3, 2, 0, 0, 1, 2, 3, 0][v] ?? p.idle; });
const J = new Float32Array(19 * 3), JW = new Float32Array(19 * 3), JP = new Float32Array(19 * 3);
const setJ = (i, x, y, z) => { J[i * 3] = x; J[i * 3 + 1] = y; J[i * 3 + 2] = z; };
function ik(si, ei, hi, tx, ty, tz, l1, l2, px, py, pz) { // two-bone IK: shoulder si -> elbow ei -> hand hi
  const sx = J[si * 3], sy = J[si * 3 + 1], sz = J[si * 3 + 2]; let dx = tx - sx, dy = ty - sy, dz = tz - sz; let d = Math.hypot(dx, dy, dz) || 1e-4;
  const dd = Math.min(d, (l1 + l2) * 0.999); dx /= d; dy /= d; dz /= d;
  const al = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - al * al));
  const pd = px * dx + py * dy + pz * dz; let ox = px - dx * pd, oy = py - dy * pd, oz = pz - dz * pd; const on = Math.hypot(ox, oy, oz) || 1; ox /= on; oy /= on; oz /= on;
  setJ(ei, sx + dx * al + ox * h, sy + dy * al + oy * h, sz + dz * al + oz * h); setJ(hi, sx + dx * dd, sy + dy * dd, sz + dz * dd);
}
// joints: 0 pelvis 1 waist 2 chest 3 neck 4 head 5 shL 6 elL 7 haL 8 shR 9 elR 10 haR 11 hipL 12 knL 13 anL 14 toL 15 hipR 16 knR 17 anR 18 toR
function figure(st, P, T, ys) {
  const A = st.amp, I = 1 - A, ph = st.ph, s = Math.sin(ph), c = Math.cos(ph), sc = P.sc, wd = P.wd * sc, sd = P.side;
  const sw = 0.34 * A * s, bob = 0.024 * A * Math.cos(2 * ph) - I * 0.012 * sc;
  const kL = A * (0.72 * Math.pow(Math.max(0, c), 1.4) + 0.08) + I * (sd < 0 ? 0.3 : 0.03), kR = A * (0.72 * Math.pow(Math.max(0, -c), 1.4) + 0.08) + I * (sd > 0 ? 0.3 : 0.03);
  const tL = sw + I * (sd < 0 ? 0.12 : -0.015), tR = -sw + I * (sd > 0 ? 0.12 : -0.015);
  const breathe = 0.004 * Math.sin(T * 1.7 + P.seed);
  const latX = 0.03 * A * c - I * 0.035 * sd + I * 0.006 * Math.sin(T * 0.45 + P.seed);
  const pTw = 0.15 * A * s, cTw = -0.5 * pTw + I * 0.06 * Math.sin(T * 0.3 + P.seed); FTW[0] = pTw; FTW[1] = cTw; const lean = 0.07 * A + P.lean + (P.idle === 2 ? 0.04 : 0) * I;
  const py0 = 0.93 * sc + bob, sl = Math.sin(lean), cl = Math.cos(lean);
  const up = (dy, dz = 0) => [latX, py0 + dy * cl - dz * sl, dy * sl + dz * cl];
  const yawP = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
  setJ(0, latX, py0, 0);
  let q = up(0.17 * sc); setJ(1, q[0], q[1], q[2]);
  q = up(0.37 * sc + breathe); setJ(2, q[0], q[1], q[2]);
  q = up(0.54 * sc, 0.01); setJ(3, q[0], q[1], q[2]);
  const look = I * (P.idle === 2 ? 0.06 : -0.03);
  q = up(0.69 * sc, 0.035 + look * 0.4); setJ(4, q[0] + I * 0.012 * Math.sin(T * 0.5 + P.seed), q[1] + look * 0.2, q[2]);
  const shC = up(0.5 * sc);
  [[5, -1], [8, 1]].forEach(([i, sg]) => { const [x, z] = yawP(sg * 0.185 * wd, 0, cTw); setJ(i, shC[0] + x, shC[1] - 0.01 + (sg === sd ? -0.012 : 0.006) * I, shC[2] + z); });
  [[11, -1, tL, kL, 12, 13, 14], [15, 1, tR, kR, 16, 17, 18]].forEach(([hi, sg, ta, kb, ki, ai, ti]) => {
    const [x, z] = yawP(sg * 0.092 * wd, 0, pTw), hy = py0 - 0.03 - (sg === sd ? 0.025 : 0) * I;
    setJ(hi, latX + x, hy, z);
    const lt = 0.46 * sc, ls = 0.44 * sc, kx = latX + x * 1.05, ky = hy - lt * Math.cos(ta), kz = z + lt * Math.sin(ta), aS = ta - kb;
    setJ(ki, kx, ky, kz);
    let ay = ky - ls * Math.cos(aS); const az = kz + ls * Math.sin(aS), drop = 0.035 + 0.06 * Math.max(0, -aS - 0.05) * A;
    ay = Math.max(0.07 * sc, ay); setJ(ai, kx, ay, az); setJ(ti, kx + sg * 0.012, Math.max(0.012, ay - drop - 0.03), az + 0.15 * sc * Math.cos(Math.max(0, -aS) * 0.8 * A));
  });
  // arms: walking FK, blended toward an idle stance (IK)
  const l1 = 0.29 * sc, l2 = 0.27 * sc;
  const wArm = (si, ei, hi, sg, swing) => { const ax = J[si * 3], ay = J[si * 3 + 1], az = J[si * 3 + 2], e = 0.14 + 0.5 * Math.max(0, swing) + 0.08 * I;
    const ex = ax + sg * 0.035, ey = ay - l1 * Math.cos(swing), ez = az + l1 * Math.sin(swing); setJ(ei, ex, ey, ez);
    setJ(hi, ex + sg * 0.012, ey - l2 * Math.cos(swing + e), ez + l2 * Math.sin(swing + e)); };
  const swL = -0.5 * sw, swR = 0.5 * sw;
  wArm(5, 6, 7, -1, swL); wArm(8, 9, 10, 1, swR);
  if (I > 0.01 && P.idle) {
    const W0 = [6, 7, 9, 10].map((i) => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]]), pc = [J[0], J[1], J[2]];
    if (P.idle === 1) { ik(5, 6, 7, pc[0] - 0.05, pc[1] + 0.06, pc[2] - 0.17, l1, l2, -1, -0.2, -0.8); ik(8, 9, 10, pc[0] + 0.05, pc[1] + 0.07, pc[2] - 0.18, l1, l2, 1, -0.2, -0.8); }
    else if (P.idle === 2) { const ch = [J[6], J[7], J[8]]; ik(8, 9, 10, J[12] + 0.01, J[13] - 0.1 * sc, J[14] + 0.12, l1, l2, 0.5, -1, 0.1); ik(5, 6, 7, J[27] + 0.03, J[28] - 0.02, J[29] + 0.05, l1, l2, -0.8, -1, 0.3); }
    else { ik(5, 6, 7, pc[0] + 0.1 * wd, pc[1] + 0.3 * sc, pc[2] + 0.16, l1, l2, -1, -0.6, 0.15); ik(8, 9, 10, pc[0] - 0.1 * wd, pc[1] + 0.31 * sc, pc[2] + 0.17, l1, l2, 1, -0.6, 0.15); }
    const k = MOTION.move(I);
    [6, 7, 9, 10].forEach((i, n) => { for (let d = 0; d < 3; d++) J[i * 3 + d] = lerp(W0[n][d], J[i * 3 + d], k); });
  }
  const ch = Math.cos(st.h), sh = Math.sin(st.h);
  for (let i = 0; i < 19; i++) { const lx = J[i * 3], ly = J[i * 3 + 1] * ys, lz = J[i * 3 + 2]; JW[i * 3] = st.x + lx * ch + lz * sh; JW[i * 3 + 1] = ly; JW[i * 3 + 2] = st.z - lx * sh + lz * ch; }
}
function proj(x, y, z, out, o) { const dx = x - CAM.x, dy = y - CAM.y, dz = z - CAM.z, zf = dx * CAM.fx + dy * CAM.fy + dz * CAM.fz; if (zf < 0.5) return false;
  const inv = CAM.F / zf; out[o] = W / 2 + (dx * CAM.rx + dz * CAM.rz) * inv; out[o + 1] = H / 2 - (dx * CAM.ux + dy * CAM.uy + dz * CAM.uz) * inv; out[o + 2] = zf; return true; }
const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TONES = { key: '', c: [] };
function tone(fg, bg, k) { const key = fg + bg; if (TONES.key !== key) { TONES.key = key; const A = hexRGB(fg), B = hexRGB(bg); TONES.c = Array.from({ length: 33 }, (_, i) => 'rgb(' + A.map((v, j) => Math.round(lerp(v, B[j], i / 32))).join(',') + ')'); }
  return TONES.c[Math.max(0, Math.min(32, Math.round(k * 32)))]; }
// occluders (walls / building faces) projected once per frame; a figure is clipped by every face whose plane separates it from the camera
const OCC = [];
function occPoly(pts) { const o = { p: new Float32Array(pts.length * 2), bb: [1e9, 1e9, -1e9, -1e9] }, tmp = new Float32Array(3);
  for (let i = 0; i < pts.length; i++) { if (!proj(pts[i][0], pts[i][1], pts[i][2], tmp, 0)) return null; o.p[i * 2] = tmp[0]; o.p[i * 2 + 1] = tmp[1];
    o.bb[0] = Math.min(o.bb[0], tmp[0]); o.bb[1] = Math.min(o.bb[1], tmp[1]); o.bb[2] = Math.max(o.bb[2], tmp[0]); o.bb[3] = Math.max(o.bb[3], tmp[1]); }
  return o; }
function buildOcc(t, T, R0) {
  OCC.length = 0;
  if (T < R0 + 3) { const tr = T - R0;
    MWALLS.forEach(([x1, z1, x2, z2, h, , dep]) => { const bt = 0.82 + 1.5 * rN((x1 + x2) / 2, (z1 + z2) / 2), hk = h * seg(t, bt, bt + 1.1, MOTION.move) * (1 - c01((tr - dep) / 0.35)); if (hk < 0.05) return;
      const o = occPoly([[x1, 0, z1], [x2, 0, z2], [x2, hk, z2], [x1, hk, z1]]); if (!o) return;
      o.w = [x1, z1, x2 - x1, z2 - z1]; o.cs = Math.sign((x2 - x1) * (CAM.z - z1) - (z2 - z1) * (CAM.x - x1)); OCC.push(o); });
    if (T < R0 + 0.6) MBOX.forEach(([x0, z0, x1, z1, h0, bt]) => { const h = h0 * seg(t, bt, bt + 1.1, MOTION.move); if (h > 0.05) boxOcc(x0, z0, x1, z1, h); }); }
  if (T > R0 + 2.4) { const k = seg(T - R0, 2.4, 5.2, MOTION.move);
    CBOX.forEach(([x0, z0, x1, z1, h0]) => { const h = h0 * k; if (h >= 0.3) boxOcc(x0, z0, x1, z1, h); }); }
}
function boxOcc(x0, z0, x1, z1, h) {
      const faces = [[0, x0, -1, [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]]], [0, x1, 1, [[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]]],
        [2, z0, -1, [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]]], [2, z1, 1, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]]], [1, h, 1, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]]]];
      faces.forEach(([ax, cv, sg, pts]) => { const cam = ax === 0 ? CAM.x : ax === 1 ? CAM.y : CAM.z; if ((cam - cv) * sg <= 0) return; const o = occPoly(pts); if (!o) return; o.f = [ax, cv, sg]; o.box = [x0, z0, x1, z1]; OCC.push(o); });
}
// Each body part is a run of 3D cross-section ellipses; consecutive sections are projected and joined by their 2D convex hull,
// so limbs and torso keep true volume and foreshortening from any camera angle.
const SPTS = new Float32Array(80 * 24), SECD = new Float32Array(80), TP = new Float32Array(3);
let NSEC = 0, NSP = 12, SFAIL = false;
function sec(cx, cy, cz, ax, ay, az, bx, by, bz, ra, rb) {
  const s = NSEC++, o = s * 24; let d = 0;
  for (let k = 0; k < NSP; k++) { const t = k / NSP * TAU, c = Math.cos(t) * ra, sn = Math.sin(t) * rb;
    if (!proj(cx + c * ax + sn * bx, cy + c * ay + sn * by, cz + c * az + sn * bz, TP, 0)) SFAIL = true;
    SPTS[o + k * 2] = TP[0]; SPTS[o + k * 2 + 1] = TP[1]; d += TP[2]; }
  SECD[s] = d / NSP; return s;
}
const HX = new Float32Array(64), HY = new Float32Array(64), HS = new Int32Array(130), HIDX = new Array(64);
function hull(ctx, s0, s1) {
  let n = 0; for (let s = s0; s <= s1; s++) { const o = s * 24; for (let k = 0; k < NSP; k++) { HX[n] = SPTS[o + k * 2]; HY[n] = SPTS[o + k * 2 + 1]; n++; } }
  const idx = HIDX; idx.length = n; for (let i = 0; i < n; i++) idx[i] = i; idx.sort((p, q) => HX[p] - HX[q] || HY[p] - HY[q]);
  const cr = (o, p, q) => (HX[p] - HX[o]) * (HY[q] - HY[o]) - (HY[p] - HY[o]) * (HX[q] - HX[o]);
  let k = 0; for (let j = 0; j < n; j++) { const i = idx[j]; while (k >= 2 && cr(HS[k - 2], HS[k - 1], i) <= 0) k--; HS[k++] = i; }
  for (let j = n - 2, t = k + 1; j >= 0; j--) { const i = idx[j]; while (k >= t && cr(HS[k - 2], HS[k - 1], i) <= 0) k--; HS[k++] = i; }
  ctx.moveTo(HX[HS[0]], HY[HS[0]]); for (let j = 1; j < k - 1; j++) ctx.lineTo(HX[HS[j]], HY[HS[j]]); ctx.closePath();
}
const PCS = []; // {s0, s1, k, d, blob}
const V3 = (i) => [JW[i * 3], JW[i * 3 + 1], JW[i * 3 + 2]];
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function tube(pts, rs, k, side) { // pts: world centres, rs: radii; sections perpendicular to the path
  const s0 = NSEC;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)];
    const d = nrm([q[0] - r[0], q[1] - r[1], q[2] - r[2]]); let A = crs(d, side); if (Math.hypot(A[0], A[1], A[2]) < 0.2) A = crs(d, [0, 1, 0]); A = nrm(A); const B = nrm(crs(d, A));
    sec(p[0], p[1], p[2], A[0], A[1], A[2], B[0], B[1], B[2], rs[i], rs[i]); }
  PCS.push({ s0, s1: NSEC - 1, k, blob: false });
}
function hsecs(list, k) { // horizontal ellipses [c, rx, rz, yaw]
  const s0 = NSEC;
  list.forEach(([c, rx, rz, h]) => { const ch = Math.cos(h), sh = Math.sin(h); sec(c[0], c[1], c[2], ch, 0, -sh, sh, 0, ch, rx, rz); });
  PCS.push({ s0, s1: NSEC - 1, k, blob: false });
}
function blob(c, rx, ry, rz, h, k, bias = 0) { // ellipsoid: 3 principal ellipses, one hull
  const s0 = NSEC, ch = Math.cos(h), sh = Math.sin(h);
  sec(c[0], c[1], c[2], ch, 0, -sh, sh, 0, ch, rx, rz); sec(c[0], c[1], c[2], ch, 0, -sh, 0, 1, 0, rx, ry); sec(c[0], c[1], c[2], sh, 0, ch, 0, 1, 0, rz, ry);
  PCS.push({ s0, s1: NSEC - 1, k, blob: true, bias });
}
const lp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add3 = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];
function buildBody(P, st) {
  NSEC = 0; PCS.length = 0; SFAIL = false;
  const sc = P.sc, wd = P.wd * sc, h = st.h, F = [Math.sin(h), 0, Math.cos(h)], S = [Math.cos(h), 0, -Math.sin(h)], pT = h + FTW[0], cT = h + FTW[1];
  const pel = V3(0), wai = V3(1), che = V3(2), nec = V3(3), hed = V3(4), shL = V3(5), shR = V3(8), shC = lp3(shL, shR, 0.5);
  const farL = JP[5 * 3 + 2] > JP[8 * 3 + 2], kL = farL ? 0.13 : 0, kR = farL ? 0 : 0.13, skin = 0.44, shoe = 0;
  const legK = P.skirt ? skin - 0.06 : P.bot, armK = P.top, foreK = P.sleeve ? skin : P.top;
  // legs + feet
  [[11, 12, 13, 14, kL], [15, 16, 17, 18, kR]].forEach(([hi, ki, ai, ti, fk]) => {
    const H0 = V3(hi), K = V3(ki), A = V3(ai), T0 = V3(ti);
    tube([add3(H0, 0, 0.03, 0), lp3(H0, K, 0.45), K, lp3(K, A, 0.3), A], [0.09 * wd, 0.075 * wd, 0.054 * sc, 0.055 * sc, 0.033 * sc], legK + fk, S);
    tube([add3(A, 0, -0.035 * sc, 0), lp3(add3(A, 0, -0.035 * sc, 0), T0, 0.6), T0], [0.04 * sc, 0.038 * sc, 0.028 * sc], shoe + fk * 0.5, S);
  });
  // lower torso / skirt / coat
  if (P.skirt) { const hem = 0.5 * sc + (pel[1] - 0.93 * sc) * 0.5;
    hsecs([[add3(wai, 0, 0, 0), 0.14 * wd, 0.095 * sc, pT], [add3(pel, 0, -0.05 * sc, 0), 0.18 * wd, 0.13 * sc, pT], [[pel[0] + F[0] * 0.02, hem, pel[2] + F[2] * 0.02], 0.235 * wd, 0.2 * sc, pT]], P.bot);
  } else hsecs([[add3(pel, 0, -0.06 * sc, 0), 0.16 * wd, 0.1 * sc, pT], [pel, 0.168 * wd, 0.105 * sc, pT], [wai, 0.15 * wd, 0.095 * sc, pT]], P.bot);
  // upper torso (shirt or coat)
  const up = [[wai, 0.148 * wd, 0.094 * sc, pT], [lp3(wai, che, 0.55), (P.fem ? 0.148 : 0.158) * wd, 0.102 * sc, cT], [che, (P.fem ? 0.162 : 0.175) * wd, 0.115 * sc, cT],
    [add3(shC, 0, -0.035 * sc, 0), (P.fem ? 0.172 : 0.195) * wd, 0.1 * sc, cT], [add3(shC, 0, 0.02 * sc, 0), (P.fem ? 0.12 : 0.135) * wd, 0.078 * sc, cT]];
  if (P.coat) { const hem = 0.6 * sc; up.unshift([[pel[0], hem, pel[2]], 0.215 * wd, 0.17 * sc, pT], [add3(pel, 0, -0.04, 0), 0.19 * wd, 0.135 * sc, pT]); }
  hsecs(up, P.top);
  // arms + hands
  [[5, 6, 7, kL], [8, 9, 10, kR]].forEach(([si, ei, wi, fk]) => {
    const Sh = V3(si), E = V3(ei), Wr = V3(wi), d = nrm([Wr[0] - E[0], Wr[1] - E[1], Wr[2] - E[2]]);
    tube([lp3(Sh, shC, 0.12), lp3(Sh, E, 0.5), E], [0.052 * sc, 0.046 * sc, 0.04 * sc], armK + fk, S);
    tube([E, lp3(E, Wr, 0.45), Wr], [0.04 * sc, 0.037 * sc, 0.028 * sc], foreK + fk, S);
    tube([Wr, add3(Wr, d[0] * 0.09 * sc, d[1] * 0.09 * sc, d[2] * 0.09 * sc)], [0.03 * sc, 0.024 * sc], skin + fk, S);
  });
  // neck, head, hair
  tube([add3(shC, 0, 0.0, 0), add3(lp3(nec, hed, 0.35), 0, 0, 0)], [0.047 * sc, 0.043 * sc], skin, S);
  const hs = P.kid ? 1.18 : 1, hr = (v) => v * sc * hs;
  blob(hed, hr(0.074), hr(0.108), hr(0.09), h, skin, 0.01);
  const hk = P.hairK;
  blob([hed[0] - F[0] * hr(0.014), hed[1] + hr(0.03), hed[2] - F[2] * hr(0.014)], hr(0.079), hr(0.086), hr(0.094), h, hk, 0.02);
  if (P.hair === 1) tube([[hed[0] - F[0] * hr(0.05), hed[1] + hr(0.02), hed[2] - F[2] * hr(0.05)], [nec[0] - F[0] * hr(0.075), nec[1] - hr(0.06), nec[2] - F[2] * hr(0.075)]], [hr(0.07), hr(0.06)], hk, S);
  if (P.hair === 2) blob([hed[0] - F[0] * hr(0.07), hed[1] + hr(0.07), hed[2] - F[2] * hr(0.07)], hr(0.04), hr(0.04), hr(0.04), h, hk, 0.025);
  PCS.forEach((p) => { let d = 0; for (let s = p.s0; s <= p.s1; s++) d += SECD[s]; p.d = d / (p.s1 - p.s0 + 1) - (p.bias || 0); });
  PCS.sort((p, q) => q.d - p.d);
}
const SOLIDS = [];
function drawSolids(ctx, fg, bg, shade) {
  SOLIDS.forEach((e) => { const dx = e.st.x - CAM.x, dz = e.st.z - CAM.z; e.d = dx * CAM.fx - CAM.y * CAM.fy + dz * CAM.fz; });
  SOLIDS.sort((a, b) => b.d - a.d);
  for (const e of SOLIDS) {
    const al = e.a * CAM.fade * (1 - 0.3 * c01((e.d - CAM.dn) / CAM.dr)); if (al < 0.02) continue;
    figure(e.st, e.par, e.T, e.ys);
    let ok = true, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 19; i++) { if (!proj(JW[i * 3], JW[i * 3 + 1], JW[i * 3 + 2], JP, i * 3)) { ok = false; break; } x0 = Math.min(x0, JP[i * 3]); x1 = Math.max(x1, JP[i * 3]); y0 = Math.min(y0, JP[i * 3 + 1]); y1 = Math.max(y1, JP[i * 3 + 1]); }
    if (!ok || x1 < -40 || x0 > W + 40 || y1 < -40 || y0 > H + 40) continue;
    const pxm = CAM.F / JP[2], pad = 0.4 * pxm + 2, hpx = 1.75 * pxm; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    NSP = hpx > 70 ? 12 : hpx > 30 ? 9 : 6;
    let clips = 0;
    for (const o of OCC) {
      if (o.bb[2] < x0 || o.bb[0] > x1 || o.bb[3] < y0 || o.bb[1] > y1) continue;
      if (o.w) { const sp = Math.sign(o.w[2] * (e.st.z - o.w[1]) - o.w[3] * (e.st.x - o.w[0])); if (sp === 0 || sp === o.cs) continue; }
      else { const [ax, cv, sg] = o.f; if (ax !== 1) { const pv = ax === 0 ? e.st.x : e.st.z; if ((pv - cv) * sg >= 0) continue; }
        else { const [bx0, bz0, bx1, bz1] = o.box, inside = e.st.x > bx0 && e.st.x < bx1 && e.st.z > bz0 && e.st.z < bz1;
          if (!inside && Math.hypot(e.st.x - CAM.x, e.st.z - CAM.z) < Math.hypot((bx0 + bx1) / 2 - CAM.x, (bz0 + bz1) / 2 - CAM.z)) continue; } }
      if (!clips) ctx.save();
      ctx.beginPath(); ctx.rect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
      ctx.moveTo(o.p[0], o.p[1]); for (let k = 2; k < o.p.length; k += 2) ctx.lineTo(o.p[k], o.p[k + 1]); ctx.closePath();
      ctx.clip('evenodd'); clips++;
    }
    const tmp = SHD; if (proj(e.st.x, 0, e.st.z, tmp, 0)) { ctx.globalAlpha = 0.1 * al; ctx.fillStyle = shade; ctx.beginPath();
      for (let k = 0; k <= 16; k++) { const qa = k / 16 * TAU; proj(e.st.x + Math.cos(qa) * 0.3 * e.par.sc, 0, e.st.z + Math.sin(qa) * 0.24 * e.par.sc, tmp, 0); k ? ctx.lineTo(tmp[0], tmp[1]) : ctx.moveTo(tmp[0], tmp[1]); }
      ctx.fill(); }
    buildBody(e.par, e.st);
    if (!SFAIL) { ctx.globalAlpha = al;
      for (const p of PCS) { ctx.fillStyle = tone(fg, bg, p.k); ctx.beginPath();
        if (p.blob) hull(ctx, p.s0, p.s1); else for (let s = p.s0; s < p.s1; s++) hull(ctx, s, s + 1);
        ctx.fill(); } }
    if (clips) ctx.restore();
  }
  ctx.globalAlpha = 1;
}
const SHD = new Float32Array(3);

// ───────────────────────── projection + batched dot drawing ─────────────────────────
const MAXP = 60000, PX = new Float32Array(MAXP), PY = new Float32Array(MAXP), PR = new Float32Array(MAXP), PK = new Uint8Array(MAXP), ORDR = new Int32Array(MAXP);
let NP = 0;
const CAM = { x: 0, y: 0, z: 0, rx: 0, rz: 0, ux: 0, uy: 0, uz: 0, fx: 0, fy: 0, fz: 0, d: 1, F: 1, dn: 0, dr: 1, dot: 1, fade: 1, flat: false };
function setCam(tx, tz, d, pitch, yaw) {
  const p = pitch * DEG, y = yaw * DEG, cp_ = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
  CAM.x = tx + d * cp_ * sy; CAM.y = d * sp; CAM.z = tz + d * cp_ * cy;
  CAM.fx = -cp_ * sy; CAM.fy = -sp; CAM.fz = -cp_ * cy; CAM.rx = cy; CAM.rz = -sy; CAM.ux = -sy * sp; CAM.uy = cp_; CAM.uz = -cy * sp;
  CAM.d = d; CAM.F = (H / 2) / Math.tan(19 * DEG); CAM.dn = d * 0.7; CAM.dr = d * 0.85;
}
function emit(x, y, z, a, rb, col) {
  if (NP >= MAXP) return;
  const dx = x - CAM.x, dy = y - CAM.y, dz = z - CAM.z, zf = dx * CAM.fx + dy * CAM.fy + dz * CAM.fz;
  if (zf < 0.5) return;
  const inv = CAM.F / zf, sx = W / 2 + (dx * CAM.rx + dz * CAM.rz) * inv, sy = H / 2 - (dx * CAM.ux + dy * CAM.uy + dz * CAM.uz) * inv;
  if (sx < -8 || sx > W + 8 || sy < -8 || sy > H + 8) return;
  const al = a * CAM.fade * (1 - 0.55 * c01((zf - CAM.dn) / CAM.dr));
  if (al < 0.02) return;
  let r = rb * CAM.dot * Math.pow(CAM.d / zf, 0.8); if (r > 3.8) r = 3.8;
  PX[NP] = sx; PY[NP] = sy; PR[NP] = r; PK[NP] = col * 32 + Math.min(31, Math.round(al * 31)); NP++;
}
const MAXL = 60000, LX1 = new Float32Array(MAXL), LY1 = new Float32Array(MAXL), LX2 = new Float32Array(MAXL), LY2 = new Float32Array(MAXL), LK = new Uint8Array(MAXL), LORD = new Int32Array(MAXL);
let NL = 0;
function emitLine(x1, y1, z1, x2, y2, z2, a, col) {
  if (NL >= MAXL || a < 0.015) return;
  let za = (x1 - CAM.x) * CAM.fx + (y1 - CAM.y) * CAM.fy + (z1 - CAM.z) * CAM.fz, zb = (x2 - CAM.x) * CAM.fx + (y2 - CAM.y) * CAM.fy + (z2 - CAM.z) * CAM.fz;
  if (za < 0.5 && zb < 0.5) return;
  if (za < 0.5) { const k = (0.5 - za) / (zb - za); x1 = lerp(x1, x2, k); y1 = lerp(y1, y2, k); z1 = lerp(z1, z2, k); za = 0.5; }
  else if (zb < 0.5) { const k = (0.5 - zb) / (za - zb); x2 = lerp(x2, x1, k); y2 = lerp(y2, y1, k); z2 = lerp(z2, z1, k); zb = 0.5; }
  let inv = CAM.F / za; const ax = W / 2 + ((x1 - CAM.x) * CAM.rx + (z1 - CAM.z) * CAM.rz) * inv, ay = H / 2 - ((x1 - CAM.x) * CAM.ux + (y1 - CAM.y) * CAM.uy + (z1 - CAM.z) * CAM.uz) * inv;
  inv = CAM.F / zb; const bx = W / 2 + ((x2 - CAM.x) * CAM.rx + (z2 - CAM.z) * CAM.rz) * inv, by = H / 2 - ((x2 - CAM.x) * CAM.ux + (y2 - CAM.y) * CAM.uy + (z2 - CAM.z) * CAM.uz) * inv;
  if ((ax < -4 && bx < -4) || (ax > W + 4 && bx > W + 4) || (ay < -4 && by < -4) || (ay > H + 4 && by > H + 4)) return;
  const al = CAM.flat ? Math.min(1, a) * 0.62 * CAM.fade : a * CAM.fade * (1 - 0.55 * c01(((za + zb) / 2 - CAM.dn) / CAM.dr));
  if (al < 0.015) return;
  LX1[NL] = ax; LY1[NL] = ay; LX2[NL] = bx; LY2[NL] = by; LK[NL] = col * 32 + Math.min(31, Math.max(1, Math.round(al * 31))); NL++;
}
function flushLines(ctx, colors, lw) {
  const cnt = new Int32Array(97);
  for (let i = 0; i < NL; i++) cnt[LK[i] + 1]++;
  for (let b = 1; b < 97; b++) cnt[b] += cnt[b - 1];
  const pos = cnt.slice(0, 96);
  for (let i = 0; i < NL; i++) LORD[pos[LK[i]]++] = i;
  ctx.lineWidth = lw; ctx.lineCap = 'round';
  for (let b = 0; b < 96; b++) {
    const s = cnt[b], e = cnt[b + 1]; if (e <= s) continue;
    ctx.globalAlpha = (b & 31) / 31; ctx.strokeStyle = colors[b >> 5]; ctx.beginPath();
    for (let j = s; j < e; j++) { const i = LORD[j]; ctx.moveTo(LX1[i], LY1[i]); ctx.lineTo(LX2[i], LY2[i]); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function flush(ctx, colors) {
  const cnt = new Int32Array(97);
  for (let i = 0; i < NP; i++) cnt[PK[i] + 1]++;
  for (let b = 1; b < 97; b++) cnt[b] += cnt[b - 1];
  const pos = cnt.slice(0, 96);
  for (let i = 0; i < NP; i++) ORDR[pos[PK[i]]++] = i;
  for (let b = 0; b < 96; b++) {
    const s = cnt[b], e = cnt[b + 1]; if (e <= s) continue;
    ctx.globalAlpha = (b & 31) / 31; ctx.fillStyle = colors[b >> 5]; ctx.beginPath();
    for (let j = s; j < e; j++) { const i = ORDR[j], r = PR[i], x = PX[i], y = PY[i];
      if (r < 1.15) ctx.rect(x - r, y - r, r * 2, r * 2); else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ───────────────────────── one frame ─────────────────────────
const LOOK = new Float32Array(ARTS.length + SCULPT.length);
const SX = new Float32Array(NM), SY = new Float32Array(NM), SZ = new Float32Array(NM), SA = new Float32Array(NM);
function camKeys(C, END) {
  const M = MOTION.move;
  return [
    [C.Build, 0, 2, 92, 72, -48, M], [C.Visit + 0.2, 0, 1, 58, 55, -24, lin], [C.Visit + 1.4, 0, 1, 56, 54, -20, M],
    [C.Visit + 4.2, 0, 5, 27, 46, -6, lin], [C.Visit + 5.8, -1, 4, 25, 45, 2, M], [C.Visit + 8.2, -13, 6.5, 19, 42, 18, lin],
    [C.Reunite + 0.3, -13.5, 6.5, 18, 41, 24, M], [C.Reunite + 5.0, 0, 0, 150, 63, 44, lin], [C.City + 0.2, 0, 0, 146, 62, 48, M],
    [C.City + 5.0, -6, 16, 58, 48, 80, lin], [C.Close - 0.1, -20, 16, 52, 46, 94, M], [END, -6, 6, 125, 60, 112, lin],
  ];
}
function drawFrame(ctx, T, C, END, pal, accent, dot, lw) {
  const KEYS = camKeys(C, END);
  let ki = 0; while (ki < KEYS.length - 2 && T >= KEYS[ki + 1][0]) ki++;
  const k0 = KEYS[ki], k1 = KEYS[ki + 1], ku = seg(T, k0[0], k1[0], k0[6]);
  setCam(lerp(k0[1], k1[1], ku), lerp(k0[2], k1[2], ku), k0[3] * Math.pow(k1[3] / k0[3], ku), lerp(k0[4], k1[4], ku), lerp(k0[5], k1[5], ku));
  CAM.dot = dot * 1.3; CAM.fade = 1 - seg(T, END - 1.6, END - 0.1, MOTION.move);
  NP = 0; NL = 0; CAM.flat = !!pal.flat;
  const t = T - C.Build, R0 = C.Reunite, vr = 0.6 + 0.4 * c01((60 - CAM.d) / 40);
  // visitors (posed every frame while they exist)
  SOLIDS.length = 0;
  const VST = [];
  if (T < R0 + 6) PLANS.forEach((pl, v) => { const st = stateAt(pl, t); VST[v] = st; pose(BF, st, VB, v * BF.n * 4, 1); });
  if (T < R0) {
    LOOK.fill(0);
    const lookFade = 1 - seg(T, R0 - 0.8, R0, lin);
    PLANS.forEach((pl) => { const st = stateAt(pl, t); if (st.g >= 0) LOOK[st.g] = Math.max(LOOK[st.g], st.look * lookFade); });
    for (let i = 0; i < NM; i++) {
      const bt = MBT[i]; if (t < bt) { SA[i] = 0; continue; }
      let x = MX[i], y = MY[i], z = MZ[i], a = MA[i], rb = MRB[i];
      const bm = MBM[i];
      if (bm === 0) a *= seg(t, bt, bt + 0.7, MOTION.enter);
      else if (bm === 1) { y *= seg(t, bt, bt + 1.1, MOTION.move); a *= c01((t - bt) / 0.35); }
      else { const k = seg(t, bt, bt + 0.9, MOTION.enter); x = lerp(MOX[i], x, k); y = lerp(MOY[i], y, k); z = lerp(MOZ[i], z, k); a *= c01(k * 2.5); }
      const g = MG[i]; if (g >= 0 && LOOK[g] > 0) a *= 1 + 0.7 * LOOK[g];
      SX[i] = x; SY[i] = y; SZ[i] = z; SA[i] = Math.min(1, a);
    }
    for (let q = 0; q < MSEG.length; q += 2) { const i = MSEG[q], j = MSEG[q + 1], a = Math.min(SA[i], SA[j]); if (a > 0.015) emitLine(SX[i], SY[i], SZ[i], SX[j], SY[j], SZ[j], a, MCOL[i]); }
    PLANS.forEach((pl, v) => { const ft = pl.v.t; if (t < ft) return; const fk = seg(t, ft, ft + 1.1, MOTION.enter);
      SOLIDS.push({ st: VST[v], a: c01(fk * 3), ys: Math.max(0.03, fk), par: VPAR[v], T }); });
  } else {
    const tr = T - R0;
    // museum lines fade as their points lift off; city lines fade in as theirs land
    for (let q = 0; q < MSEG.length; q += 2) { const i = MSEG[q], j = MSEG[q + 1], f = 1 - c01((tr - Math.min(FD[MK[i]], FD[MK[j]])) / 0.35);
      if (f > 0) emitLine(MX[i], MY[i], MZ[i], MX[j], MY[j], MZ[j], Math.min(MA[i], MA[j]) * f, MCOL[i]); }
    for (let q = 0; q < CSEG.length; q += 2) { const i = CSEG[q], j = CSEG[q + 1], ki = CK[i], kj = CK[j], f = c01((tr - Math.max(FD[ki] + FU[ki], FD[kj] + FU[kj]) + 0.25) / 0.5);
      if (f > 0) emitLine(CX[i], CY[i], CZ[i], CX[j], CY[j], CZ[j], Math.min(CA[i], CA[j]) * f, CCOL[i]); }
    for (let k = 0; k < NF; k++) {
      const u = (tr - FD[k]) / FU[k];
      if (u <= 0 || u >= 1) continue;
      const i = FS[k], j = FT[k], e = MOTION.move(u), sn = Math.sin(Math.PI * u), ang = FW[k] * sn, ca = Math.cos(ang), sa = Math.sin(ang);
      const hx = lerp(MX[i], CX[j], e), hz = lerp(MZ[i], CZ[j], e);
      const a = Math.max(lerp(FSP[k] ? MA[i] : 0, FTP[k] ? CA[j] : 0, e), 0.3 * sn) * c01(u * 5) * c01((1 - u) * 6);
      emit(hx * ca - hz * sa, lerp(MY[i], CY[j], e) + FLI[k] * sn, hx * sa + hz * ca, a, lerp(MRB[i], CRB[j], e), e < 0.5 ? MCOL[i] : CCOL[j]);
    }
    const CST = PEOPLE.map((p, q) => { const st = cityState(p, T, R0); pose(BL, st, PB, q * BL.n * 4, st.fade); return st; });
    const vGone = new Float32Array(PLANS.length), vTot = new Float32Array(PLANS.length), pLand = new Float32Array(PEOPLE.length), pTot = new Float32Array(PEOPLE.length);
    const PF = peopleFlights(R0), prb = 1.05 * (0.85 + 0.15 * c01((60 - CAM.d) / 40));
    for (let k = 0; k < PF.length; k++) {
      const f = PF[k], u = (tr - f[4]) / f[5], a4 = f[0] * 4, b4 = f[1] * 4;
      const vi = (f[0] / BF.n) | 0, pi = (f[1] / BL.n) | 0; vTot[vi]++; pTot[pi]++; if (u > 0) vGone[vi]++; if (u >= 1) pLand[pi]++;
      if (u <= 0 || u >= 1) continue;
      const e = MOTION.move(u), sn = Math.sin(Math.PI * u), ang = f[7] * sn, ca = Math.cos(ang), sa = Math.sin(ang);
      const hx = lerp(VB[a4], PB[b4], e), hz = lerp(VB[a4 + 2], PB[b4 + 2], e);
      emit(hx * ca - hz * sa, lerp(VB[a4 + 1], PB[b4 + 1], e) + f[6] * sn, hx * sa + hz * ca, 0.9 * Math.min(1, (1 - u) * 4) * (VB[a4 + 3] > 0.5 ? 1 : 0.4), lerp(1.15 * vr, prb, e), 2);
    }
    PLANS.forEach((pl, v) => { const a = 1 - (vTot[v] ? vGone[v] / vTot[v] : 1); if (a > 0.01 && VST[v]) SOLIDS.push({ st: VST[v], a: MOTION.move(a), ys: 1, par: VPAR[v], T }); });
    PEOPLE.forEach((p, q) => { const a = pTot[q] ? pLand[q] / pTot[q] : 0; if (a > 0.01) SOLIDS.push({ st: CST[q], a: MOTION.enter(a) * CST[q].fade, ys: 1, par: CPAR[q], T }); });
  }
  ctx.globalAlpha = 1; ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  flushLines(ctx, [pal.arch, pal.art, accent], lw);
  flush(ctx, [pal.arch, pal.art, accent]);
  buildOcc(t, T, R0);
  drawSolids(ctx, accent, pal.bg, pal.art);
}

// shared with the scroll-driven three.js page
window.VF = { THEMES, MOTION, seg, lerp, c01, rN, EXT, MX, MY, MZ, MA, MRB, MBT, MBM, MOX, MOY, MOZ, MCOL, MG, MSEG, NM, CX, CY, CZ, CA, CRB, CCOL, CSEG, NC,
  NF, FS, FT, FSP, FTP, FD, FU, FLI, FW, MK, CK, MWALLS, MBOX, CBOX, ARTS, SCULPT, PLANS, stateAt, PEOPLE, cityState, peopleFlights, pose, BF, BL, figure, VPAR, CPAR, JW, FTW, camKeys };

{
const SCN = [['Build', 5], ['Visit', 10], ['Reunite', 6], ['City', 11], ['Close', 3], ['Dissolve', 5.5]];
const C = {}; let acc = 0; SCN.forEach(([n, d]) => { C[n] = acc; acc += d; });
const END = acc, T0 = 1.2, DEG = Math.PI / 180, LIN = (x) => x;
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const EASE = `float eEnter(float x){x=clamp(x,0.,1.);return 1.-pow(1.-x,4.);}
float eMove(float x){x=clamp(x,0.,1.);return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)/2.;}
`;
const FOG = `float fogK(float z){return 1.-.55*clamp((z-uFn)/uFr,0.,1.);}
`;
const LINE_FS = `varying float vA; varying vec3 vC; void main(){ if (vA < .01) discard; gl_FragColor = vec4(vC, vA); }`;
const DOT_FS = `varying float vA; varying vec3 vC; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); if (d > .5 || vA < .01) discard; gl_FragColor = vec4(vC, vA * (1. - smoothstep(.36, .5, d))); }`;
const MUSEUM_VS = `uniform float uT, uTr, uFn, uFr, uBoost; uniform float uLook[32]; uniform vec3 uC0, uC1;
attribute float aBt, aBm, aA, aDep, aG, aCol; attribute vec3 aOrig; varying float vA; varying vec3 vC;
${EASE}${FOG}
void main(){ vec3 p = position; float a = aA;
 if (aBm < .5) a *= eEnter((uT - aBt) / .7);
 else if (aBm < 1.5) { p.y *= eMove((uT - aBt) / 1.1); a *= clamp((uT - aBt) / .35, 0., 1.); }
 else { float k = eEnter((uT - aBt) / .9); p = mix(aOrig, position, k); a *= clamp(k * 2.5, 0., 1.); }
 if (uT < aBt) a = 0.;
 if (aG > -.5) a *= 1. + .7 * uLook[int(aG + .5)];
 a *= 1. - clamp((uTr - aDep) / .35, 0., 1.);
 vec4 mv = modelViewMatrix * vec4(p, 1.); a *= fogK(-mv.z);
 vA = min(a * uBoost, 1.); vC = mix(uC0, uC1, aCol); gl_Position = projectionMatrix * mv; }`;
const CITY_VS = `uniform float uTr, uFn, uFr, uBoost; uniform vec3 uC0, uC1; attribute float aA, aArr, aCol; varying float vA; varying vec3 vC; varying vec3 vW;
${FOG}
void main(){ float a = aA * clamp((uTr - aArr) / .5, 0., 1.); vec4 mv = modelViewMatrix * vec4(position, 1.); a *= fogK(-mv.z);
 vA = min(a * uBoost, 1.); vC = mix(uC0, uC1, aCol); vW = position; gl_Position = projectionMatrix * mv; }`;
const NZ = `float nz(vec2 p){return .5*(sin(p.x*.21+p.y*.13)+cos(p.y*.19-p.x*.07));}
`;
const CITY_FS = `uniform float uLev; varying float vA; varying vec3 vC; varying vec3 vW;
${NZ}void main(){ if (vA < .01 || vW.y > uLev + 3. * nz(vW.xz)) discard; gl_FragColor = vec4(vC, vA); }`;
const OUT_VS = `uniform float uOut, uFn, uFr, uDot, uPR, uCamD; uniform vec3 uC0, uC1;
attribute float aA, aR, aCol, aSp; attribute vec3 aDr; varying float vA; varying vec3 vC;
${EASE}${FOG}
void main(){ float u = (uOut - aSp) / 1.7;
 if (u <= 0. || u >= 1.) { vA = 0.; vC = uC0; gl_PointSize = 0.; gl_Position = vec4(0., 0., -2., 1.); return; }
 vec3 p = position + aDr * eEnter(u);
 float a = aA * clamp(u * 10., 0., 1.) * pow(1. - u, 1.6);
 vec4 mv = modelViewMatrix * vec4(p, 1.); float z = -mv.z; a *= fogK(z);
 vA = min(a * 1.4, 1.); vC = mix(uC0, uC1, aCol);
 gl_PointSize = max(1., 2. * aR * (1. - .5 * u) * uDot * pow(uCamD / z, .8) * uPR); gl_Position = projectionMatrix * mv; }`;
const FLY_VS = `uniform float uTr, uFn, uFr, uDot, uPR, uCamD; uniform vec3 uC0, uC1;
attribute vec3 aSrc, aTgt; attribute float aDep, aDur, aLift, aSw, aSA, aTA, aRS, aRT, aCS, aCT; varying float vA; varying vec3 vC;
${EASE}${FOG}
void main(){ float u = (uTr - aDep) / aDur;
 if (u <= 0. || u >= 1.) { vA = 0.; vC = uC0; gl_PointSize = 0.; gl_Position = vec4(0., 0., -2., 1.); return; }
 float e = eMove(u), sn = sin(3.14159265 * u), ang = aSw * sn, ca = cos(ang), sa = sin(ang);
 vec2 h = mix(aSrc.xz, aTgt.xz, e);
 vec3 p = vec3(h.x * ca - h.y * sa, mix(aSrc.y, aTgt.y, e) + aLift * sn, h.x * sa + h.y * ca);
 float a = max(mix(aSA, aTA, e), .3 * sn) * clamp(u * 5., 0., 1.) * clamp((1. - u) * 6., 0., 1.);
 vec4 mv = modelViewMatrix * vec4(p, 1.); float z = -mv.z; a *= fogK(z);
 vA = min(a, 1.); vC = mix(uC0, uC1, e < .5 ? aCS : aCT);
 gl_PointSize = max(1., 2. * mix(aRS, aRT, e) * uDot * pow(uCamD / z, .8) * uPR); gl_Position = projectionMatrix * mv; }`;
const PDOT_VS = `uniform float uFn, uFr, uDot, uPR, uCamD; uniform vec3 uCP; attribute float aA, aR; varying float vA; varying vec3 vC;
${FOG}
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); float z = -mv.z; vA = aA * fogK(z); vC = uCP;
 gl_PointSize = aA > .005 ? max(1., 2. * aR * uDot * pow(uCamD / z, .8) * uPR) : 0.; gl_Position = projectionMatrix * mv; }`;

const PEL_M = [[0.001, 0], [0.11, 0.02], [0.158, 0.18], [0.168, 0.45], [0.16, 0.75], [0.15, 1]];
const PEL_F = [[0.001, 0], [0.12, 0.02], [0.175, 0.22], [0.182, 0.5], [0.158, 0.8], [0.14, 1]];
const CH_M = [[0.15, 0], [0.152, 0.25], [0.168, 0.55], [0.188, 0.78], [0.178, 0.9], [0.12, 0.97], [0.05, 1], [0.001, 1]];
const CH_F = [[0.142, 0], [0.14, 0.25], [0.152, 0.52], [0.165, 0.75], [0.155, 0.88], [0.11, 0.96], [0.045, 1], [0.001, 1]];
const NTP = 10, NSP = 17;

// project cards: [show from, hide at] in authored seconds — museum card over the museum, opinion card over the city crowds
const CARD_WIN = [[5.6, 14.6], [23.5, C.Dissolve + 0.9]];
function createApp(el, getOpts, hintEl, onFrame) {
  const V = window.VF, TH = window.THREE;
  const renderer = new TH.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const PR = Math.min(2, window.devicePixelRatio || 1); renderer.setPixelRatio(PR); renderer.autoClear = false;
  renderer.domElement.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;';
  el.appendChild(renderer.domElement);
  const cam = new TH.PerspectiveCamera(38, 1, 0.3, 5000);
  const sOcc = new TH.Scene(), sPpl = new TH.Scene(), sLin = new TH.Scene();
  const U = { uT: { value: 0 }, uTr: { value: -99 }, uFn: { value: 40 }, uFr: { value: 40 }, uBoost: { value: PR > 1.5 ? 1.35 : 1.1 }, uLook: { value: new Float32Array(32) },
    uC0: { value: new TH.Color() }, uC1: { value: new TH.Color() }, uCP: { value: new TH.Color() }, uDot: { value: 1 }, uPR: { value: 1 }, uCamD: { value: 50 }, uOut: { value: -99 }, uLev: { value: 1e5 } };
  const shader = (vs, fs) => new TH.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, transparent: true, depthTest: true, depthWrite: false });
  const attr = (g, n, arr, k) => g.setAttribute(n, new TH.BufferAttribute(arr, k));

  // ── museum lines ──
  { const ms = V.MSEG, n = ms.length / 2, P = new Float32Array(n * 6), O = new Float32Array(n * 6), BT = new Float32Array(n * 2), BM = new Float32Array(n * 2), A = new Float32Array(n * 2), DP = new Float32Array(n * 2), G = new Float32Array(n * 2), CO = new Float32Array(n * 2);
    for (let q = 0; q < n; q++) { const i = ms[2 * q], j = ms[2 * q + 1], a = Math.min(V.MA[i], V.MA[j]), dep = Math.min(V.FD[V.MK[i]], V.FD[V.MK[j]]);
      [i, j].forEach((e, k) => { const v = 2 * q + k; P[v * 3] = V.MX[e]; P[v * 3 + 1] = V.MY[e]; P[v * 3 + 2] = V.MZ[e]; O[v * 3] = V.MOX[e]; O[v * 3 + 1] = V.MOY[e]; O[v * 3 + 2] = V.MOZ[e];
        BT[v] = V.MBT[e]; BM[v] = V.MBM[e]; A[v] = a; DP[v] = dep; G[v] = V.MG[e]; CO[v] = V.MCOL[i]; }); }
    const g = new TH.BufferGeometry(); attr(g, 'position', P, 3); attr(g, 'aOrig', O, 3); attr(g, 'aBt', BT, 1); attr(g, 'aBm', BM, 1); attr(g, 'aA', A, 1); attr(g, 'aDep', DP, 1); attr(g, 'aG', G, 1); attr(g, 'aCol', CO, 1);
    const L = new TH.LineSegments(g, shader(MUSEUM_VS, LINE_FS)); L.frustumCulled = false; sLin.add(L); }
  // ── city lines ──
  { const cs = V.CSEG, n = cs.length / 2, P = new Float32Array(n * 6), A = new Float32Array(n * 2), AR = new Float32Array(n * 2), CO = new Float32Array(n * 2);
    for (let q = 0; q < n; q++) { const i = cs[2 * q], j = cs[2 * q + 1], ki = V.CK[i], kj = V.CK[j], a = Math.min(V.CA[i], V.CA[j]), arr = Math.max(V.FD[ki] + V.FU[ki], V.FD[kj] + V.FU[kj]) - 0.25;
      [i, j].forEach((e, k) => { const v = 2 * q + k; P[v * 3] = V.CX[e]; P[v * 3 + 1] = V.CY[e]; P[v * 3 + 2] = V.CZ[e]; A[v] = a; AR[v] = arr; CO[v] = V.CCOL[i]; }); }
    const g = new TH.BufferGeometry(); attr(g, 'position', P, 3); attr(g, 'aA', A, 1); attr(g, 'aArr', AR, 1); attr(g, 'aCol', CO, 1);
    const L = new TH.LineSegments(g, shader(CITY_VS, CITY_FS)); L.frustumCulled = false; sLin.add(L); }
  // ── end: a sweep eats the city from the top down, each point drifting up as a dot and fading ──
  let TOPL = 0; for (let k = 0; k < V.NC; k++) TOPL = Math.max(TOPL, V.CY[k]);
  const ODUR = 3.2, NZJ = (x, z) => 0.5 * (Math.sin(x * 0.21 + z * 0.13) + Math.cos(z * 0.19 - x * 0.07));
  { const n = V.NC, P = new Float32Array(n * 3), DV = new Float32Array(n * 3), A = new Float32Array(n), R = new Float32Array(n), CO = new Float32Array(n), SP = new Float32Array(n);
    for (let k = 0; k < n; k++) { const x = V.CX[k], y = V.CY[k], z = V.CZ[k]; P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z;
      const an = V.rN(z + 1.9, x - 0.7 * y) * Math.PI * 2, hd = 0.5 + 1.6 * V.rN(x + 0.37 * y, z - 0.61 * y);
      DV[k * 3] = Math.cos(an) * hd; DV[k * 3 + 1] = 2.4 + 4 * V.rN(y + x * 0.13, z * 0.17); DV[k * 3 + 2] = Math.sin(an) * hd;
      A[k] = V.CA[k]; R[k] = V.CRB[k]; CO[k] = V.CCOL[k]; SP[k] = Math.max(0, (TOPL + 3.2 + 3 * NZJ(x, z) - y) / (TOPL + 6.6) * ODUR); }
    const g = new TH.BufferGeometry(); attr(g, 'position', P, 3); attr(g, 'aDr', DV, 3); attr(g, 'aA', A, 1); attr(g, 'aR', R, 1); attr(g, 'aCol', CO, 1); attr(g, 'aSp', SP, 1);
    const Pt = new TH.Points(g, shader(OUT_VS, DOT_FS)); Pt.frustumCulled = false; sLin.add(Pt); }
  // ── structure dots in flight ──
  { const n = V.NF, S = new Float32Array(n * 3), Tg = new Float32Array(n * 3), f = (k) => new Float32Array(n), D = f(), DU = f(), LI = f(), SW = f(), SA = f(), TA = f(), RS = f(), RT = f(), CS = f(), CT = f();
    for (let k = 0; k < n; k++) { const i = V.FS[k], j = V.FT[k]; S[k * 3] = V.MX[i]; S[k * 3 + 1] = V.MY[i]; S[k * 3 + 2] = V.MZ[i]; Tg[k * 3] = V.CX[j]; Tg[k * 3 + 1] = V.CY[j]; Tg[k * 3 + 2] = V.CZ[j];
      D[k] = V.FD[k]; DU[k] = V.FU[k]; LI[k] = V.FLI[k]; SW[k] = V.FW[k]; SA[k] = V.FSP[k] ? V.MA[i] : 0; TA[k] = V.FTP[k] ? V.CA[j] : 0; RS[k] = V.MRB[i]; RT[k] = V.CRB[j]; CS[k] = V.MCOL[i]; CT[k] = V.CCOL[j]; }
    const g = new TH.BufferGeometry(); attr(g, 'position', Tg.slice(), 3); attr(g, 'aSrc', S, 3); attr(g, 'aTgt', Tg, 3);
    [['aDep', D], ['aDur', DU], ['aLift', LI], ['aSw', SW], ['aSA', SA], ['aTA', TA], ['aRS', RS], ['aRT', RT], ['aCS', CS], ['aCT', CT]].forEach(([nm, a]) => attr(g, nm, a, 1));
    const Pt = new TH.Points(g, shader(FLY_VS, DOT_FS)); Pt.frustumCulled = false; sLin.add(Pt); }
  // ── people dots (visitors dissolving, walkers re-forming) ──
  const PF = V.peopleFlights(C.Reunite), NPF = PF.length;
  const DPp = new Float32Array(NPF * 3), DA = new Float32Array(NPF), DR = new Float32Array(NPF);
  const pdg = new TH.BufferGeometry(); attr(pdg, 'position', DPp, 3); attr(pdg, 'aA', DA, 1); attr(pdg, 'aR', DR, 1);
  ['position', 'aA', 'aR'].forEach((n) => pdg.attributes[n].setUsage(TH.DynamicDrawUsage));
  const pdots = new TH.Points(pdg, shader(PDOT_VS, DOT_FS)); pdots.frustumCulled = false; sLin.add(pdots);
  // ── end: city walkers break into dots ──
  const NB = V.BL.n, NCq = V.PEOPLE.length, NO = NCq * NB, ODP = new Float32Array(NO * 3), ODA = new Float32Array(NO), ODR = new Float32Array(NO), ODJ = new Float32Array(NO), ODV = new Float32Array(NO * 3), PSP = new Float32Array(NCq);
  for (let q = 0; q < NCq; q++) { PSP[q] = 0.2 + 2.4 * V.rN(q * 1.37, 4.1);
    for (let b = 0; b < NB; b++) { const i = q * NB + b, an = V.rN(b * 0.71 + q, q * 0.33 + 2.2) * Math.PI * 2, hd = 0.3 + 0.8 * V.rN(q * 0.29 - b, b * 0.53);
      ODJ[i] = 0.4 * V.rN(b * 0.47 + 3.1, q * 0.91); ODV[i * 3] = Math.cos(an) * hd; ODV[i * 3 + 1] = 1.2 + 2.2 * V.rN(q + b * 0.19, 7.7 - b); ODV[i * 3 + 2] = Math.sin(an) * hd; } }
  const odg = new TH.BufferGeometry(); attr(odg, 'position', ODP, 3); attr(odg, 'aA', ODA, 1); attr(odg, 'aR', ODR, 1);
  ['position', 'aA', 'aR'].forEach((n) => odg.attributes[n].setUsage(TH.DynamicDrawUsage));
  const odots = new TH.Points(odg, shader(PDOT_VS, DOT_FS)); odots.frustumCulled = false; sLin.add(odots);

  // ── occluders: depth only, pushed back so lines lying on their faces still pass ──
  const occMat = new TH.MeshBasicMaterial({ colorWrite: false, side: TH.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
  const WALLS = new TH.InstancedMesh(new TH.PlaneGeometry(1, 1).translate(0, 0.5, 0), occMat, V.MWALLS.length);
  const BOXES = new TH.InstancedMesh(new TH.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), occMat, V.CBOX.length + V.MBOX.length);
  [WALLS, BOXES].forEach((m) => { m.instanceMatrix.setUsage(TH.DynamicDrawUsage); m.frustumCulled = false; sOcc.add(m); });

  // ── people: instanced volumes with screen-door (dither) fade so they dissolve without sorting ──
  const ditherPatch = (mat) => { mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float iAlpha;\nvarying float vIA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvIA = iAlpha;');
    sh.fragmentShader = 'varying float vIA;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vIA < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;\n#include <clipping_planes_fragment>'); }; };
  const mat = new TH.MeshLambertMaterial({ color: 0xffffff }), matDS = new TH.MeshLambertMaterial({ color: 0xffffff, side: TH.DoubleSide }); ditherPatch(mat); ditherPatch(matDS);
  const NV = V.PLANS.length, NCp = V.PEOPLE.length, N = NV + NCp, PERS = [...V.VPAR, ...V.CPAR];
  const inst = (geo, n, m, sc = sPpl) => { geo.setAttribute('iAlpha', new TH.InstancedBufferAttribute(new Float32Array(n), 1)); const im = new TH.InstancedMesh(geo, m, n);
    im.instanceMatrix.setUsage(TH.DynamicDrawUsage); im.instanceColor = new TH.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.frustumCulled = false; sc.add(im); return im; };
  const lathe = (pts) => new TH.LatheGeometry(pts.map(([r, y]) => new TH.Vector2(r, y)), 18);
  const TAP = inst(new TH.CylinderGeometry(1, 0.7, 1, 10, 1, false), N * NTP, mat), SPH = inst(new TH.SphereGeometry(1, 12, 9), N * NSP, mat);
  const PELM = inst(lathe(PEL_M), N, mat), PELF = inst(lathe(PEL_F), N, mat), CHM = inst(lathe(CH_M), N, mat), CHF = inst(lathe(CH_F), N, mat);
  const SKT = inst(new TH.CylinderGeometry(0.62, 1, 1, 20, 1, true), N, matDS);
  const shdMat = new TH.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.1, depthWrite: false });
  const SHD = new TH.InstancedMesh(new TH.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shdMat, N); SHD.instanceMatrix.setUsage(TH.DynamicDrawUsage); SHD.frustumCulled = false; sPpl.add(SHD);
  const MESHES = [TAP, SPH, PELM, PELF, CHM, CHF, SKT];
  sPpl.add(new TH.HemisphereLight(0xffffff, 0x9a9a9a, 0.78)); const dl = new TH.DirectionalLight(0xffffff, 0.5); dl.position.set(-0.6, 1, 0.5); sPpl.add(dl);

  const _m = new TH.Matrix4(), ZERO = new TH.Matrix4().makeScale(0, 0, 0), UP = [0, 1, 0];
  const put = (im, i, px, py, pz, X, Y, Z, sx, sy, sz) => { const e = _m.elements;
    e[0] = X[0] * sx; e[1] = X[1] * sx; e[2] = X[2] * sx; e[3] = 0; e[4] = Y[0] * sy; e[5] = Y[1] * sy; e[6] = Y[2] * sy; e[7] = 0;
    e[8] = Z[0] * sz; e[9] = Z[1] * sz; e[10] = Z[2] * sz; e[11] = 0; e[12] = px; e[13] = py; e[14] = pz; e[15] = 1; im.setMatrixAt(i, _m); };
  const hide = (im, i) => im.setMatrixAt(i, ZERO);
  const frameOf = (Y, side) => { let x = side[0], y = side[1], z = side[2]; const d = x * Y[0] + y * Y[1] + z * Y[2]; x -= Y[0] * d; y -= Y[1] * d; z -= Y[2] * d;
    let n = Math.hypot(x, y, z); if (n < 1e-4) { x = 1 - Y[0] * Y[0]; y = -Y[1] * Y[0]; z = -Y[2] * Y[0]; n = Math.hypot(x, y, z) || 1; }
    const X = [x / n, y / n, z / n]; return [X, [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]]; };
  const dirOf = (A, B) => { const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2], L = Math.hypot(dx, dy, dz) || 1e-4; return [[dx / L, dy / L, dz / L], L]; };
  const limb = (im, i, A, B, r, side) => { const [Y, L] = dirOf(A, B), [X, Z] = frameOf(Y, side); put(im, i, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, X, Y, Z, r, L, r); };
  const ball = (i, P, r) => put(SPH, i, P[0], P[1], P[2], [1, 0, 0], UP, [0, 0, 1], r, r, r);
  const ell = (im, i, P, X, Y, Z, a, b, c) => put(im, i, P[0], P[1], P[2], X, Y, Z, a, b, c);
  const off = (P, D, k, up = 0) => [P[0] + D[0] * k, P[1] + D[1] * k + up, P[2] + D[2] * k];
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const torso = (on, offm, pi, B, A, side, wd) => { const [Y, L] = dirOf(A, B), [X, Z] = frameOf(Y, side); put(on, pi, B[0], B[1], B[2], X, Y, Z, wd, L, wd * 0.62); hide(offm, pi); };
  const setA = (pi, a) => { const ta = TAP.geometry.attributes.iAlpha.array, sa = SPH.geometry.attributes.iAlpha.array;
    for (let j = 0; j < NTP; j++) ta[pi * NTP + j] = a; for (let j = 0; j < NSP; j++) sa[pi * NSP + j] = a;
    [PELM, PELF, CHM, CHF, SKT].forEach((m) => { m.geometry.attributes.iAlpha.array[pi] = a; }); };
  const hidePerson = (pi) => { for (let j = 0; j < NTP; j++) hide(TAP, pi * NTP + j); for (let j = 0; j < NSP; j++) hide(SPH, pi * NSP + j); [PELM, PELF, CHM, CHF, SKT, SHD].forEach((m) => hide(m, pi)); };
  for (let pi = 0; pi < N; pi++) hidePerson(pi);

  function body(pi, st, P, a, ys, amb) {
    V.figure(st, P, amb, ys);
    const J = V.JW, FT = V.FTW, sc = P.sc, wd = P.wd * sc, h = st.h, g = (i) => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]];
    const F = [Math.sin(h), 0, Math.cos(h)], S = [Math.cos(h), 0, -Math.sin(h)];
    const hp = h + FT[0], hc = h + FT[1], Sp = [Math.cos(hp), 0, -Math.sin(hp)], Fp = [Math.sin(hp), 0, Math.cos(hp)], Sc = [Math.cos(hc), 0, -Math.sin(hc)];
    const ti = pi * NTP, si = pi * NSP;
    const H1 = g(11), K1 = g(12), A1 = g(13), O1 = g(14), H2 = g(15), K2 = g(16), A2 = g(17), O2 = g(18);
    limb(TAP, ti, H1, K1, 0.085 * wd, S); limb(TAP, ti + 1, K1, A1, 0.057 * sc, S); limb(TAP, ti + 2, H2, K2, 0.085 * wd, S); limb(TAP, ti + 3, K2, A2, 0.057 * sc, S);
    ball(si + 3, K1, 0.058 * sc); ball(si + 4, K2, 0.058 * sc); ball(si + 5, A1, 0.04 * sc); ball(si + 6, A2, 0.04 * sc); ball(si + 15, H1, 0.085 * wd); ball(si + 16, H2, 0.085 * wd);
    [[si + 7, A1, O1], [si + 8, A2, O2]].forEach(([i, A, O]) => { const A_ = [A[0], A[1] - 0.035 * sc, A[2]], [Y, L] = dirOf(O, A_), [X, Z] = frameOf(Y, S);
      ell(SPH, i, lerp3(A_, O, 0.5), X, Y, Z, 0.042 * sc, L / 2 + 0.03 * sc, 0.034 * sc); });
    const S1 = g(5), E1 = g(6), W1 = g(7), S2 = g(8), E2 = g(9), W2 = g(10);
    limb(TAP, ti + 4, S1, E1, 0.052 * sc, S); limb(TAP, ti + 5, E1, W1, 0.04 * sc, S); limb(TAP, ti + 6, S2, E2, 0.052 * sc, S); limb(TAP, ti + 7, E2, W2, 0.04 * sc, S);
    ball(si + 9, E1, 0.037 * sc); ball(si + 10, E2, 0.037 * sc); ball(si + 13, S1, 0.056 * sc); ball(si + 14, S2, 0.056 * sc);
    [[si + 11, E1, W1], [si + 12, E2, W2]].forEach(([i, E, Wr]) => { const [Y] = dirOf(Wr, E), [X, Z] = frameOf(Y, S); ell(SPH, i, off(Wr, Y, 0.05 * sc), X, Y, Z, 0.02 * sc, 0.055 * sc, 0.036 * sc); });
    const pel = g(0), wai = g(1), nec = g(3), hed = g(4), shC = lerp3(S1, S2, 0.5), [up] = dirOf(shC, pel);
    torso(P.fem ? PELF : PELM, P.fem ? PELM : PELF, pi, off(pel, up, -0.1 * sc), wai, Sp, wd);
    torso(P.fem ? CHF : CHM, P.fem ? CHM : CHF, pi, wai, off(shC, up, 0.035 * sc), Sc, wd);
    limb(TAP, ti + 8, shC, lerp3(nec, hed, 0.35), 0.05 * sc, S);
    const hs = P.kid ? 1.18 : 1, hr = (v) => v * sc * hs;
    ell(SPH, si, hed, S, UP, F, hr(0.074), hr(0.108), hr(0.09));
    ell(SPH, si + 1, off(hed, F, -hr(0.014), hr(0.03)), S, UP, F, hr(0.079), hr(0.086), hr(0.094));
    if (P.hair === 2) ell(SPH, si + 2, off(hed, F, -hr(0.07), hr(0.07)), S, UP, F, hr(0.04), hr(0.04), hr(0.04)); else hide(SPH, si + 2);
    if (P.hair === 1) limb(TAP, ti + 9, off(hed, F, -hr(0.05), hr(0.02)), off(nec, F, -hr(0.075), -hr(0.06)), hr(0.07), S); else hide(TAP, ti + 9);
    if (P.skirt) { const top = wai[1] + 0.02 * sc, hem = (0.5 * sc + (pel[1] / Math.max(ys, 0.03) - 0.93 * sc) * 0.5) * ys;
      ell(SKT, pi, [pel[0] + Fp[0] * 0.02, (top + hem) / 2, pel[2] + Fp[2] * 0.02], Sp, UP, Fp, 0.235 * wd, Math.max(0.01, top - hem), 0.2 * sc); }
    else if (P.coat) { const top = wai[1] + 0.12 * sc * ys, hem = 0.58 * sc * ys; ell(SKT, pi, [pel[0], (top + hem) / 2, pel[2]], Sp, UP, Fp, 0.22 * wd, Math.max(0.01, top - hem), 0.17 * sc); }
    else hide(SKT, pi);
    put(SHD, pi, st.x, 0.01, st.z, S, UP, F, 0.3 * sc * a, 1, 0.24 * sc * a);
    setA(pi, a);
  }

  function applyTheme(o) {
    const pal = V.THEMES[o.theme] || V.THEMES.Light, fg = pal.acc[o.people] || pal.acc.Ink;
    renderer.setClearColor(pal.bg, 1); U.uC0.value.set(pal.arch); U.uC1.value.set(pal.art); U.uCP.value.set(fg); shdMat.color.set(pal.art);
    if (!o.inSection) document.body.style.background = pal.bg;
    const A = new TH.Color(fg), B = new TH.Color(pal.bg), c = new TH.Color(), tone = (k) => c.copy(A).lerp(B, cl(k));
    PERS.forEach((P, pi) => {
      const skin = 0.44, leg = P.skirt ? skin - 0.06 : P.bot, top = P.top, fore = P.sleeve ? skin : top, hair = P.hairK, elb = P.sleeve ? skin : top;
      [leg, leg, leg, leg, top, fore, top, fore, skin, hair].forEach((k, j) => TAP.setColorAt(pi * NTP + j, tone(k)));
      [skin, hair, hair, leg, leg, leg, leg, 0, 0, elb, elb, skin, skin, top, top, P.bot, P.bot].forEach((k, j) => SPH.setColorAt(pi * NSP + j, tone(k)));
      PELM.setColorAt(pi, tone(P.bot)); PELF.setColorAt(pi, tone(P.bot)); CHM.setColorAt(pi, tone(top)); CHF.setColorAt(pi, tone(top)); SKT.setColorAt(pi, tone(P.skirt ? P.bot : top));
    });
    MESHES.forEach((m) => { m.instanceColor.needsUpdate = true; });
  }

  const VB = new Float32Array(NV * V.BF.n * 4), PB = new Float32Array(NCp * V.BL.n * 4), KEYS = V.camKeys(C, C.Dissolve).concat([[END, -4, 4, 145, 62, 122, LIN]]);
  const aV = new Float32Array(NV), yV = new Float32Array(NV), aC = new Float32Array(NCp), vG = new Float32Array(NV), vT = new Float32Array(NV), pL = new Float32Array(NCp), pT = new Float32Array(NCp);
  function frame(T, amb) {
    const R0 = C.Reunite, t = T - C.Build, tr = T - R0;
    let ki = 0; while (ki < KEYS.length - 2 && T >= KEYS[ki + 1][0]) ki++;
    const k0 = KEYS[ki], k1 = KEYS[ki + 1], ku = V.seg(T, k0[0], k1[0], k0[6]);
    const tx = V.lerp(k0[1], k1[1], ku), tz = V.lerp(k0[2], k1[2], ku), pitch = V.lerp(k0[4], k1[4], ku) * DEG, yaw = V.lerp(k0[5], k1[5], ku) * DEG;
    const d0 = k0[3] * Math.pow(k1[3] / k0[3], ku), d = d0 * Math.max(1, Math.pow((16 / 9) / cam.aspect, 0.75));
    cam.position.set(tx + d * Math.cos(pitch) * Math.sin(yaw), d * Math.sin(pitch), tz + d * Math.cos(pitch) * Math.cos(yaw)); cam.lookAt(tx, 0, tz);
    const D = T - C.Dissolve; U.uOut.value = D; U.uLev.value = D <= 0 ? 1e5 : TOPL + 3.2 - (TOPL + 6.6) * D / ODUR;
    U.uT.value = t; U.uTr.value = tr; U.uFn.value = d * 0.7; U.uFr.value = d * 0.85; U.uCamD.value = d;
    // occluders
    V.MWALLS.forEach(([x1, z1, x2, z2, h, , dep], i) => { const bt = 0.82 + 1.5 * V.rN((x1 + x2) / 2, (z1 + z2) / 2), hk = h * V.seg(t, bt, bt + 1.1, V.MOTION.move) * (1 - cl((tr - dep) / 0.35));
      if (hk < 0.03) { hide(WALLS, i); return; } const L = Math.hypot(x2 - x1, z2 - z1), X = [(x2 - x1) / L, 0, (z2 - z1) / L];
      put(WALLS, i, (x1 + x2) / 2, 0, (z1 + z2) / 2, X, UP, [-X[2], 0, X[0]], L, hk, 1); });
    const ck = V.seg(tr, 2.4, 5.2, V.MOTION.move);
    V.CBOX.forEach(([x0, z0, x1, z1, h0], i) => { const h = Math.min(h0 * ck, U.uLev.value + 3 * NZJ((x0 + x1) / 2, (z0 + z1) / 2)); if (h < 0.3) hide(BOXES, i); else put(BOXES, i, (x0 + x1) / 2, 0, (z0 + z1) / 2, [1, 0, 0], UP, [0, 0, 1], x1 - x0, h, z1 - z0); });
    V.MBOX.forEach(([x0, z0, x1, z1, h0, bt], i) => { const h = h0 * V.seg(t, bt, bt + 1.1, V.MOTION.move); const j = V.CBOX.length + i;
      if (h < 0.03 || tr > 0.6) hide(BOXES, j); else put(BOXES, j, (x0 + x1) / 2, 0, (z0 + z1) / 2, [1, 0, 0], UP, [0, 0, 1], x1 - x0, h, z1 - z0); });
    WALLS.instanceMatrix.needsUpdate = true; BOXES.instanceMatrix.needsUpdate = true;
    // people
    const VST = []; if (T < R0 + 6.2) for (let v = 0; v < NV; v++) VST[v] = V.stateAt(V.PLANS[v], t);
    const LK = U.uLook.value; LK.fill(0); aV.fill(0); yV.fill(1); aC.fill(0);
    let CST = null, ndots = 0, nod = 0;
    if (T < R0) {
      const lf = 1 - V.seg(T, R0 - 0.8, R0, LIN);
      for (let v = 0; v < NV; v++) { const st = VST[v], ft = V.PLANS[v].v.t; if (st.g >= 0) LK[st.g] = Math.max(LK[st.g], st.look * lf);
        if (t >= ft) { const fk = V.seg(t, ft, ft + 1.1, V.MOTION.enter); aV[v] = cl(fk * 3); yV[v] = Math.max(0.03, fk); } }
    } else {
      CST = V.PEOPLE.map((p) => V.cityState(p, T, R0));
      if (tr < 6.2) {
        for (let v = 0; v < NV; v++) V.pose(V.BF, VST[v], VB, v * V.BF.n * 4, 1);
        for (let q = 0; q < NCp; q++) V.pose(V.BL, CST[q], PB, q * V.BL.n * 4, CST[q].fade);
        vG.fill(0); vT.fill(0); pL.fill(0); pT.fill(0);
        const vr = 0.6 + 0.4 * cl((60 - d0) / 40), prb = 1.05 * (0.85 + 0.15 * cl((60 - d0) / 40)), BFn = V.BF.n, BLn = V.BL.n;
        for (let k = 0; k < NPF; k++) { const f = PF[k], u = (tr - f[4]) / f[5], a4 = f[0] * 4, b4 = f[1] * 4, vi = (f[0] / BFn) | 0, qi = (f[1] / BLn) | 0;
          vT[vi]++; pT[qi]++; if (u > 0) vG[vi]++; if (u >= 1) pL[qi]++;
          if (u <= 0 || u >= 1) { DA[k] = 0; continue; }
          const e = V.MOTION.move(u), sn = Math.sin(Math.PI * u), ang = f[7] * sn, ca = Math.cos(ang), sa = Math.sin(ang);
          const hx = V.lerp(VB[a4], PB[b4], e), hz = V.lerp(VB[a4 + 2], PB[b4 + 2], e);
          DPp[k * 3] = hx * ca - hz * sa; DPp[k * 3 + 1] = V.lerp(VB[a4 + 1], PB[b4 + 1], e) + f[6] * sn; DPp[k * 3 + 2] = hx * sa + hz * ca;
          DA[k] = 0.9 * Math.min(1, (1 - u) * 4) * (VB[a4 + 3] > 0.5 ? 1 : 0.4); DR[k] = V.lerp(1.15 * vr, prb, e); }
        ndots = NPF;
        for (let v = 0; v < NV; v++) aV[v] = vT[v] ? V.MOTION.move(1 - vG[v] / vT[v]) : 0;
        for (let q = 0; q < NCp; q++) aC[q] = (pT[q] ? V.MOTION.enter(pL[q] / pT[q]) : 0) * CST[q].fade;
      } else { const prb = 1.05 * (0.85 + 0.15 * cl((60 - d0) / 40));
        for (let q = 0; q < NCp; q++) { const st = CST[q], ps = PSP[q]; let a = st.fade;
          if (D > ps) { a *= 1 - cl((D - ps) / 0.45);
            if (D < ps + 1.9 && st.fade > 0.02) { V.pose(V.BL, st, PB, q * NB * 4, st.fade);
              for (let b = 0; b < NB; b++) { const i = q * NB + b, u = (D - ps - ODJ[i]) / 1.4; if (u <= 0 || u >= 1) continue; const e = V.MOTION.enter(u), p4 = i * 4;
                ODP[nod * 3] = PB[p4] + ODV[i * 3] * e; ODP[nod * 3 + 1] = PB[p4 + 1] + ODV[i * 3 + 1] * e; ODP[nod * 3 + 2] = PB[p4 + 2] + ODV[i * 3 + 2] * e;
                ODA[nod] = 0.9 * Math.pow(1 - u, 1.4) * Math.min(1, u * 8) * (PB[p4 + 3] > 0.5 ? 1 : 0.4) * st.fade; ODR[nod] = prb; nod++; } } }
          aC[q] = a; } }
    }
    odg.setDrawRange(0, nod); if (nod) ['position', 'aA', 'aR'].forEach((n) => { odg.attributes[n].needsUpdate = true; });
    pdg.setDrawRange(0, ndots); if (ndots) ['position', 'aA', 'aR'].forEach((n) => { pdg.attributes[n].needsUpdate = true; });
    for (let v = 0; v < NV; v++) { if (aV[v] > 0.02 && VST[v]) body(v, VST[v], PERS[v], aV[v], yV[v], amb); else hidePerson(v); }
    for (let q = 0; q < NCp; q++) { if (CST && aC[q] > 0.02) body(NV + q, CST[q], PERS[NV + q], aC[q], 1, amb); else hidePerson(NV + q); }
    MESHES.forEach((m) => { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iAlpha.needsUpdate = true; }); SHD.instanceMatrix.needsUpdate = true;
  }

  let cw = 0, ch = 0;
  const resize = () => { const w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight; if (!w || !h || (w === cw && h === ch)) return;
    cw = w; ch = h; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); U.uPR.value = PR * h / 1080; };
  window.addEventListener('resize', resize); const ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(el); resize();
  let Td = null, last = performance.now(), raf = 0, key = '';
  const draw = () => {
    resize(); if (!cw || !ch) return;
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const o = getOpts(), k = o.theme + '|' + o.people; if (k !== key) { key = k; applyTheme(o); }
    U.uDot.value = (+o.dotSize || 1) * 2.1;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight), Tt = T0 + (o.progress ? o.progress() : cl(window.scrollY / max)) * (END - T0);
    if (Td === null) Td = Tt; Td += (Tt - Td) * (1 - Math.exp(-dt * 3.5)); if (Math.abs(Tt - Td) < 1e-4) Td = Tt;
    try { frame(Td, now / 1000); } catch (err) { if (!window.__VSerr) { window.__VSerr = String(err && err.stack || err); console.error(err); } }
    if (hintEl) hintEl.style.opacity = String(1 - cl((Td - T0) / 0.8));
    if (onFrame) onFrame(Td);
    renderer.clear(); renderer.render(sOcc, cam); renderer.render(sPpl, cam); renderer.render(sLin, cam);
  };
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (getOpts().active && !getOpts().active()) return;   // embedded: rests while its section is off screen
    draw();
  };
  if (getOpts().active) draw();   // AAL: embedded, one picture is drawn at once while still off screen, so the graphics card builds its programs here and not in the first frame the visitor sees
  loop();
  return { dispose() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); if (ro) ro.disconnect(); renderer.dispose(); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); } };
}

// ───────────────────────── vanilla mount ─────────────────────────
// MuseumVisitors.mount(container?, { theme: 'Light' | 'Dark', people: 'Ink' | 'Violet' | 'Amber', dotSize, scrollLength: 'Short' | 'Medium' | 'Long' })
const CARDS = [
  { n: '01', tag: 'In development', title: '', body: 'Our team is building new ways to visit a museum. Visitors communicate with the space and the artworks around them, and looking becomes taking part.' },
  { n: '02', tag: 'In development', title: '', body: 'Our developers and researchers are building social infrastructure that easily brings people from different backgrounds and communities into one conversation to improve everyday life.' },
];
function mount(root, options) {
  root = root || document.body;
  const o = Object.assign({ theme: 'Light', people: 'Ink', dotSize: 0.75, scrollLength: 'Medium' }, options || {});
  const dark = o.theme === 'Dark', ink = dark ? '#f0f0f0' : '#16171a', mute = dark ? '#a7a9ae' : '#63666d', rule = dark ? 'rgba(255,255,255,0.16)' : 'rgba(22,23,26,0.14)';
  const mk = (tag, css, txt) => { const e = document.createElement(tag); e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
  const host = mk('div', 'position:fixed;left:0;top:0;width:100vw;height:100vh;background:' + (dark ? '#000' : '#fff') + ';');
  const hint = mk('div', 'position:fixed;left:0;right:0;bottom:32px;text-align:center;pointer-events:none;font-size:13px;letter-spacing:0.04em;color:' + mute + ';' + font, 'Scroll');
  const cards = CARDS.map((c) => {
    const el = mk('div', 'position:fixed;left:clamp(20px,4vw,56px);bottom:clamp(20px,5vh,56px);width:min(440px,calc(100vw - 40px));box-sizing:border-box;padding:28px 28px 30px;' +
      'background:' + (dark ? 'rgba(12,12,12,0.84)' : 'rgba(255,255,255,0.86)') + ';backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid ' + rule + ';color:' + ink + ';' + font +
      'display:flex;flex-direction:column;gap:18px;opacity:0;visibility:hidden;will-change:transform,opacity;');
    const meta = mk('div', 'display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding-bottom:14px;border-bottom:1px solid ' + rule + ';font-size:13px;letter-spacing:0.02em;color:' + mute + ';');
    meta.append(mk('span', '', c.n), mk('span', '', c.tag));
    el.append(meta); if (c.title) el.append(mk('h2', 'margin:0;font-size:30px;line-height:1.08;font-weight:500;letter-spacing:-0.02em;text-wrap:balance;', c.title));
    el.append(mk('p', c.title ? 'margin:0;font-size:17px;line-height:1.45;text-wrap:pretty;' : 'margin:0;font-size:21px;line-height:1.32;letter-spacing:-0.01em;text-wrap:pretty;', c.body));
    return el;
  });
  const spacer = mk('div', 'position:relative;height:' + ({ Short: 580, Medium: 1040, Long: 1600 }[o.scrollLength] || 900) + 'vh;');
  root.append(host, hint, ...cards, spacer);
  const onFrame = (T) => CARD_WIN.forEach(([a, b], i) => { const c = cards[i]; const k = cl((T - a) / 0.9) * (1 - cl((T - (b - 0.9)) / 0.9)), e = 1 - Math.pow(1 - k, 3);
    c.style.opacity = k.toFixed(3); c.style.transform = 'translateY(' + ((1 - e) * 28).toFixed(1) + 'px)'; c.style.visibility = k > 0.002 ? 'visible' : 'hidden'; });
  const app = createApp(host, () => o, hint, onFrame);
  return { destroy() { app.dispose(); [host, hint, ...cards, spacer].forEach((e) => e.remove()); } };
}
// ── embedded in a section of a page (AI Art Lab): the scene fills `stage`, a screen held inside `section`, and the
// scroll through that section drives it; the cards sit inside the stage in the page's own type
function embed(section, stage, options) {
  const o = Object.assign({ theme: 'Light', people: 'Ink', dotSize: 0.75, inSection: true }, options || {});
  const dark = o.theme === 'Dark', ink = dark ? '#f0f0f0' : '#16171a', mute = dark ? '#a7a9ae' : '#63666d', rule = dark ? 'rgba(255,255,255,0.16)' : 'rgba(22,23,26,0.14)';
  const mk = (tag, css, txt) => { const e = document.createElement(tag); e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  const host = mk('div', 'position:absolute;inset:0;');
  const cards = CARDS.map((c) => {
    const el = mk('div', 'position:absolute;left:clamp(20px,4vw,56px);bottom:clamp(20px,5vh,56px);width:min(440px,calc(100% - 40px));box-sizing:border-box;padding:clamp(16px,4vw,28px) clamp(16px,4vw,28px) clamp(18px,4.4vw,30px);' +
      'background:' + (dark ? 'rgba(12,12,12,0.84)' : 'rgba(240,240,240,0.5)') + ';backdrop-filter:blur(16px) saturate(140%);-webkit-backdrop-filter:blur(16px) saturate(140%);border:1px solid ' + rule + ';' +
      (dark ? '' : 'box-shadow:inset 0 1px 0 rgba(255,255,255,0.75),inset 0 0 0 1px rgba(255,255,255,0.3);') + 'color:' + ink + ';font-family:inherit;' +   // AAL: a little glassy (user, 1 Dec)
      'display:flex;flex-direction:column;gap:clamp(10px,3vw,18px);opacity:0;visibility:hidden;will-change:transform,opacity;z-index:2;');   // AAL: smaller on phones (user, 1 Dec)
    const meta = mk('div', 'display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding-bottom:clamp(8px,2.4vw,14px);border-bottom:1px solid ' + rule + ';font-size:clamp(11px,3vw,13px);letter-spacing:0.02em;color:' + mute + ';');
    meta.append(mk('span', '', c.n), mk('span', '', c.tag));
    el.append(meta); if (c.title) el.append(mk('h2', 'margin:0;font-size:clamp(20px,5.6vw,30px);line-height:1.08;font-weight:500;letter-spacing:-0.02em;text-wrap:balance;', c.title));
    el.append(mk('p', c.title ? 'margin:0;font-size:clamp(13px,3.6vw,17px);line-height:1.45;text-wrap:pretty;' : 'margin:0;font-size:clamp(15px,4.3vw,21px);line-height:1.32;letter-spacing:-0.01em;text-wrap:pretty;', c.body));   // AAL: a card without a name carries its sentence a size larger (user, 1 Dec)
    return el;
  });
  stage.prepend(host); cards.forEach((c) => stage.appendChild(c));
  o.progress = () => { const r = section.getBoundingClientRect(), span = r.height - window.innerHeight; return span > 0 ? cl(-r.top / span) : 0; };
  let seen = false; new IntersectionObserver((es) => es.forEach((e) => { seen = e.isIntersecting; })).observe(section); o.active = () => seen;
  const onFrame = (T) => CARD_WIN.forEach(([a, b], i) => { const c = cards[i]; const k = cl((T - a) / 0.9) * (1 - cl((T - (b - 0.9)) / 0.9)), e = 1 - Math.pow(1 - k, 3);
    c.style.opacity = k.toFixed(3); c.style.transform = 'translateY(' + ((1 - e) * 28).toFixed(1) + 'px)'; c.style.visibility = k > 0.002 ? 'visible' : 'hidden'; });
  const app = createApp(host, () => o, null, onFrame);
  return { destroy() { app.dispose(); [host, ...cards].forEach((e) => e.remove()); } };
}
window.MuseumVisitors = { mount, embed };
if (!document.currentScript || document.currentScript.dataset.manual === undefined) {
  const go = () => mount(document.body);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
}

}
})();
