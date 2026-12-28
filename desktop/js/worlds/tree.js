// A tree on an island in a still lake. Grains of light climb it like sap, from the roots to every twig, then ride the wind.
// Each kick travels up the trunk and out along the branches, and the leaves flash as it reaches them.
import { SHARED } from '../core.js';
import { add, cross, norm, scale, len, mix3, slowly } from '../util.js';

const MOON = [0.36, 0.175, 0.91];                    // low over the lake
let made;
const grow = () => { if (!made) { const g = growing(); let r; do { r = g.next(); } while (!r.done); made ||= r.value; } return made; };
function* growing() {                               // one skeleton, shared by the bark, the leaves and the climbing grains. It stops for breath at every yield
  let s = 20261224; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, rr = (a, b) => a + rnd() * (b - a);
  const segs = [], tips = [], twigs = [];
  // from: the way the wood it grows out of was heading. A limb that carries on where another ends starts with the same ring of bark, so there is never an open end to look into
  const limb = (pts, radii, path0, level, band, trail, from) => {
    let path = path0; const T = pts.map((p, i) => norm([0, 1, 2].map(k => pts[Math.min(i + 1, pts.length - 1)][k] - pts[Math.max(i - 1, 0)][k]))), tr = [...trail], cut = cuts(level), dirs = from ? [from, ...T.slice(1)] : T;
    for (let i = 0; i < pts.length - 1; i++) { const l = len([0, 1, 2].map(k => pts[i + 1][k] - pts[i][k])), dice = level === 0 && i < pts.length - 27 ? 0.37 : rnd(), a = pts[i], b = pts[i + 1], m = dirs[i], n = dirs[i + 1];
      const at = u => { const v = u * u, w = v * u; return [0, 1, 2].map(k => (2 * w - 3 * v + 1) * a[k] + (w - 2 * v + u) * l * m[k] + (3 * v - 2 * w) * b[k] + (w - v) * l * n[k]); }, way = u => u <= 0 ? m : u >= 1 ? n : norm([0, 1, 2].map(k => (6 * u * u - 6 * u) * (a[k] - b[k]) / l + (3 * u * u - 4 * u + 1) * m[k] + (3 * u * u - 2 * u) * n[k])), thick = u => radii[i] + (radii[i + 1] - radii[i]) * u;       // wood bends, it has no elbows
      for (let c = 0; c < cut; c++) { const u = c / cut, v = (c + 1) / cut; segs.push([...at(u), thick(u), ...at(v), thick(v), ...way(u), path + l * u, ...way(v), path + l * v, band, level, dice, 0]); tr.push([...at(u), thick(u)]); }
      path += l; if (level >= 3) twigs.push({ p: pts[i + 1], d: T[i + 1], path, band, level }); }
    tr.push([...pts.at(-1), radii.at(-1)]); return { path, tr, T, at: i => trail.length + i * cut };
  }, cuts = level => level === 0 ? 2 : level < 3 ? 4 : level < 4 ? 2 : 1;
  const branch = (p, d, L, r, level, path, band, trail, from, r0) => {
    const n = level < 2 ? 7 : level < 4 ? 5 : 3, pts = [p], rad = [r0 || r * 1.25]; let q = p, dir = d;       // a side branch starts a little stouter, well inside the wood it comes from
    const bend = norm([rr(-1, 1), rr(-0.3, 1), rr(-1, 1)]);
    for (let i = 0; i < n; i++) { const up = level < 3 ? 0.16 : -0.05, wob = 0.30; dir = norm([dir[0] + bend[0] * 0.10 + rr(-wob, wob), dir[1] + up + bend[1] * 0.05 + rr(-wob, wob) * 0.8, dir[2] + bend[2] * 0.10 + rr(-wob, wob)]); q = add(q, scale(dir, L / n)); pts.push(q); rad.push(r * (1 - 0.48 * (i + 1) / n)); }
    const o = limb(pts, rad, path, level, band, trail, from); if (level >= 5) { tips.push(o.tr); return; }
    const kids = level === 0 ? 5 : level < 3 ? 4 : 3;
    for (let k = 0; k < kids; k++) { const at = k === kids - 1 ? n : Math.max(1, Math.round(n * rr(0.35, 0.95))), base = pts[at], along = o.T[at], side = norm(cross(along, [rr(-1, 1), rr(-1, 1), rr(-1, 1)])), sp = k === kids - 1 ? 0.35 : rr(0.7, 1.15); branch(base, norm(add(along, scale(side, sp))), L * rr(0.58, 0.76), rad[at] * (k === kids - 1 ? 0.92 : 0.66), level + 1, path + (o.path - path) * at / n, Math.min(1, Math.max(0, band + rr(-0.09, 0.09))), o.tr.slice(0, o.at(at) + 1), k === kids - 1 ? along : null, k === kids - 1 ? rad[at] : 0); }
  };
  const N = 7; for (let j = 0; j < N; j++) { yield;   // seven trunks wound round each other
    const a0 = j / N * 6.283 + rr(-0.2, 0.2), pts = [], rad = [], band = j / (N - 1), H = rr(0.62, 0.86), out = rr(0.55, 0.85);
    const us = [...Array(12).keys()].map(i => i * 0.0155); for (let i = 5; i <= 26; i++) us.push(i / 26);       // roots first, lying half in the sand, then up
    for (const u of us) { const root = u < 0.18, w = root ? out * (1 - u / 0.18) ** 1.3 + 0.115 : 0.115 - 0.045 * Math.sin((u - 0.18) / 0.82 * 3.14) + 0.10 * Math.max(0, (u - 0.75) / 0.25) ** 2, r = root ? 0.007 + 0.050 * (u / 0.18) ** 0.8 : 0.060 - 0.016 * u, y = root ? 0.150 * (1 - (w / 1.28) ** 2) + 0.05 * Math.exp(-w * w * 9) + r * 0.25 + 0.090 * (u / 0.18) ** 5 : 0.297 + (u - 0.18) / 0.82 * (H - 0.142), a = a0 + u * 3.6 + (root ? 1.5 * Math.sin(j * 3 + u * 34) * (0.18 - u) : 0); pts.push([Math.cos(a) * w, y, Math.sin(a) * w]); rad.push(r); }
    const o = limb(pts, rad, 0, 0, band, []), e = pts.at(-1), dir = norm([e[0] * 4.2, 0.62 + rr(0, 0.35), e[2] * 4.2]); branch(e, dir, rr(0.44, 0.56), 0.043, 1, o.path, band, o.tr, o.T.at(-1), rad.at(-1));
    if (j % 2 === 0) { const mi = pts.length - 7, m = pts[mi]; branch(m, norm([m[0] * 7, 0.55, m[2] * 7]), 0.40, 0.030, 2, o.path * 0.77, band, o.tr.slice(0, o.at(mi) + 1)); }
  }
  // 512 climbs from root to tip, each cut into 64 even steps
  const aux = new Float32Array(32768 * 4); for (let k = 0; k < 512; k++) { if (!(k & 31)) yield; const t = tips[Math.floor(k * tips.length / 512) % tips.length], cum = [0]; for (let i = 1; i < t.length; i++) cum.push(cum[i - 1] + Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2])); for (let j = 0; j < 64; j++) { const want = cum.at(-1) * j / 63; let i = 1; while (i < t.length - 1 && cum[i] < want) i++; const f = Math.min(1, Math.max(0, (want - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); aux.set([0, 1, 2, 3].map(c => t[i - 1][c] + (t[i][c] - t[i - 1][c]) * f), (k * 64 + j) * 4); } }
  const LN = 84000, leaves = new Float32Array(LN * 12); let far = 0; for (const t of twigs) far = Math.max(far, Math.hypot(t.p[0], t.p[2]));
  for (let i = 0; i < LN; i++) { if (!(i & 511)) yield; const t = twigs[Math.floor(rnd() * twigs.length)], o = [rr(-1, 1), rr(-0.8, 0.9), rr(-1, 1)], k = rr(0.006, 0.055), p = add(t.p, scale(o, k)), nn = norm(add(add(scale(norm(o), 0.8), scale(t.d, 0.6)), [0, rr(-0.5, 0.2), 0])); const depth = Math.hypot(p[0] / 1.25, (p[1] - 1.45) / 0.75, p[2] / 1.25); leaves.set([...p, rr(0.020, 0.036) * (rnd() < 0.08 ? 1.35 : 1), ...nn, t.band, t.path, Math.min(1, depth), rnd(), rnd()], i * 12); }
  // how much open sky and how much moon reaches each leaf through all the others: this is what gives the crown its depth
  const N3 = 56, S3 = N3 / 2.6, grid = new Float32Array(N3 * N3 * N3), cellOf = (x, y, z) => { const i = Math.floor((x + 1.3) * S3), j = Math.floor((y - 0.1) * S3), k = Math.floor((z + 1.3) * S3); return i < 0 || j < 0 || k < 0 || i >= N3 || j >= N3 || k >= N3 ? -1 : (k * N3 + j) * N3 + i; };
  for (let i = 0; i < LN; i++) { if (!(i & 511)) yield; const c = cellOf(leaves[i * 12], leaves[i * 12 + 1], leaves[i * 12 + 2]); if (c >= 0) grid[c]++; }
  const through = (x, y, z, d) => { let q = 0; for (let j = 1; j <= 9; j++) { const w = j * 0.062, c = cellOf(x + d[0] * w, y + d[1] * w, z + d[2] * w); if (c >= 0) q += grid[c]; } return Math.exp(-q * 0.020); }, moon = norm(MOON), up = [[0, 1, 0], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8], [0, 0.6, -0.8], [0.7, -0.1, 0.7], [-0.7, -0.1, 0.7], [0.7, -0.1, -0.7], [-0.7, -0.1, -0.7]];
  for (let i = 0; i < LN; i++) { if (!(i & 511)) yield; const x = leaves[i * 12], y = leaves[i * 12 + 1], z = leaves[i * 12 + 2]; let a = 0; for (const d of up) a += through(x, y, z, d); leaves[i * 12 + 9] = Math.floor(63 * Math.min(1, (a / up.length - 0.12) * 1.35)) + 0.98 * through(x, y, z, moon); }
  const bark = new Float32Array(segs.length * 20); segs.forEach((g, i) => bark.set(g, i * 20)); return { bark, leaves, aux, n: segs.length, LN };
}

const air = /* wgsl */`
fn gustAt(p: vec3f) -> f32 { let t = G.time.x; return (0.55 + 0.45 * sin(t * 0.9 - p.x * 1.1 + 0.6 * sin(t * 0.37 + p.z * 0.8))) * G.wA.x; }
fn sway(p: vec3f) -> vec3f {                        // one smooth bend of all space, so nothing ever comes apart
  let t = G.time.x; let h = smoothstep(0.25, 2.5, length(p)); let s = h * h; let g = gustAt(p); let out = vec3f(p.x, 0.35, p.z) / max(length(p.xz), 0.40);
  let q = 0.16 + length(p) * 0.186; let k = (kicked(q) + kicked(q + 0.03) + kicked(q + 0.06) + kicked(q + 0.09)) * 0.25;       // a puff that climbs with each beat: it swells for an instant, then lets go
  var d = vec3f(0.86, -0.22, 0.45) * g * 0.20 * s; d += vec3f(sin(t * 1.9 + p.y * 2.0 + p.z * 2.4), 0.5 * sin(t * 2.3 + p.x * 3.0), cos(t * 1.6 + p.x * 2.2)) * 0.018 * s * (0.5 + 1.6 * g); d += (out + vec3f(-p.z, 0.0, p.x) * 0.55) * k * 0.165 * smoothstep(0.55, 1.75, length(p)); return d;
}
fn climb(path: f32) -> f32 { return path * 0.20; }     // seconds a beat takes to get this far along the wood
fn coast(p: vec2f) -> f32 { return 0.20 * sin(p.x * 1.5 + p.y * 0.7 + 2.0) + 0.12 * sin(p.y * 2.4 - p.x * 1.3 + 0.3); }       // bays and headlands, one smooth line with no corners
fn landH(p: vec2f) -> f32 { let r = length(p); let n = coast(p); return 0.150 * (1.0 - pow(r / (1.28 + 0.30 * n), 2.0)) + 0.05 * exp(-r * r * 9.0) + 0.02 * n; }
`;
const map = /* wgsl */`${air}
var<private> lastQ: vec3f;                            // where the last ray had got to: tells the sky whether you look at it or at its reflection
fn map(p: vec3f) -> f32 { lastQ = p; let r = length(p.xz); let b = max(r - 2.3, p.y - 0.24); if (b > 0.12) { return b; } let h = landH(p.xz) + 0.0035 * sin(r * 88.0 - 5.0 * n3(p * 1.4).x) * smoothstep(0.1, 0.3, r) * smoothstep(1.22, 0.95, r) - 0.012 * smoothstep(1.15, 1.6, r) ; return (p.y - h) * 0.72; }
fn surf(p: vec3f, n: vec3f) -> Surf {
  var s: Surf; let v = n3(p * 26.0); s.n = normalize(n + (v.xyx - 0.5) * 0.10); let r = length(p.xz); let t = n3(p * 2.1).w; let k = kicked(r * 0.38); s.alb = mix(ramp(0.55 + 0.35 * t), vec3f(0.75), 0.25) * 0.42 * mix(0.45, 1.0, smoothstep(0.004, 0.05, p.y)) * mix(1.0, 0.60, smoothstep(0.35, 1.25, r)) * smoothstep(2.05, 1.30, r); s.metal = 0.0; s.rough = mix(0.10, 0.7, smoothstep(0.0, 0.03, p.y)); s.film = 0.0; s.glit = 1.5; s.sss = 0.3;
  s.glow = ramp(0.5) * (0.010 + 0.30 * k * k * k) * exp(-r * 1.6) * (0.25 + 0.75 * smoothstep(-0.2, 1.0, sin(r * 88.0 - 5.0 * n3(p * 1.4).x))); return s;
}
fn stars(d: vec3f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 2; k++) { let s = 90.0 + 110.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.4) * step(0.962, r.z) * smoothstep(0.11, 0.0, f) * (0.5 + 1.6 * r.x) * (0.6 + 0.4 * sin(G.time.x * (1.0 + 4.0 * r.x) + r.y * 40.0) + ear[u32(r.y * 47.0)]); } return c; }
fn sky(d: vec3f) -> vec3f {                         // black, with the moon and the little light it spills
  let L = G.L0.xyz; let m = max(dot(d, L), 0.0); let ang = acos(min(m, 1.0)); var c = G.bg0.rgb * 0.5 + ramp(0.30) * 0.016 * exp(-ang * 1.7) + ramp(0.50) * 0.024 * exp(-abs(d.y) * 13.0) * exp(-ang * 0.9) * (0.6 + 0.6 * G.hits.w);
  if (d.y > 0.0) { c += stars(d) * smoothstep(0.0, 0.2, d.y); }
  let R0 = 0.165; let look = lastQ - G.camPos.xyz; let straight = dot(lastQ, lastQ) == 0.0 || dot(look, d) > 0.99999 * length(look); let disc = select(0.85 * smoothstep(R0 * 1.5, R0 * 0.2, ang), smoothstep(R0, R0 - 0.0016, ang), straight); let sea = n3(d * 15.0 + 2.0); let fine = n3(d * 62.0).w; var mt = 0.40 + 0.57 * smoothstep(0.34, 0.66, sea.x * 0.75 + sea.w * 0.25) + 0.30 * (fine - 0.5) + 0.10 * smoothstep(0.30, 0.10, n3(d * 44.0).z);
  let limb_ = sqrt(max(0.0, 1.0 - pow(ang / R0, 2.0))); mt = mix(max(mt, 0.80), mt, smoothstep(0.05, 0.60, limb_)); c = mix(c, G.key.rgb * mt * (0.62 + 0.38 * limb_), disc); c += G.key.rgb * (0.12 * exp(-max(ang - R0, 0.0) * 12.0) * (1.0 - 0.85 * disc) + 0.012 * exp(-ang * 2.8)) * (0.6 + 0.8 * G.bands.x); return c;
}
`;
const step = /* wgsl */`
fn node(k: u32, s: f32) -> vec4f {                  // along the wood, round its bends and not across them
  let x = clamp(s, 0.0, 0.9999) * 63.0; let i = u32(x); let u = fract(x); let b = k * 64u; let P1 = aux[b + i]; let P2 = aux[b + i + 1u]; let P0 = aux[b + max(i, 1u) - 1u]; let P3 = aux[b + min(i + 2u, 63u)];
  return P1 + 0.5 * u * (P2 - P0 + u * (2.0 * P0 - 5.0 * P1 + 4.0 * P2 - P3 + u * (3.0 * (P1 - P2) + P3 - P0)));
}
fn veil(i: u32, al: f32) -> vec2f {                 // where grain i belongs in its veil, this far downwind: across, and up
  let t = G.time.x; let fl = f32(i % 7u); let off = (hf(i * 5u + 24u) + hf(i * 5u + 28u) - 1.0) * (0.24 + 0.10 * max(al, 0.0)); let tw = al * 1.5 - t * 0.55 + fl * 1.7; let fz = (hf(i * 5u + 25u) - 0.5) * 0.05;
  return vec2f((fl - 3.0) * 0.26 * (1.0 + 0.10 * al) + 0.17 * sin(al * 1.9 - t * 0.8 + fl * 2.4) + off * cos(tw), 0.95 + hf((i % 7u) * 31u + 5u) - 0.12 * max(al, 0.0) + 0.15 * sin(al * 1.6 - t * 0.65 + fl * 4.1) + off * sin(tw)) + fz;
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let u = hf(i * 5u + 21u); let pk = u32(hf(i * 5u + 22u) * 511.99); let h = hf(i * 5u + 23u); let gust = gustAt((*p).pos); let wind = vec3f(0.86, 0.05, 0.45) * (0.10 + 0.95 * gust); let kick = G.drive.y;
  let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec); let f = ear[min(47u, u32(k.h * 48.0))]; let beat = f * f; (*o).ct = 0.5 + (hf(i * 7u + 10u) - 0.5) * C.y;
  if (k.kind == 3u || u > 0.9972) {                 // fireflies, thickest near the tree
    let v = curl((*p).pos * 0.7 + f32(i % 7u), t * 0.12) * 0.10 + wind * 0.10; (*p).vel = mix((*p).vel, v, 1.0 - exp(-dt * 1.2)); (*p).pos += (*p).vel * dt; if (first || (*p).pos.y > 2.6 || (*p).pos.y < 0.0 || length((*p).pos.xz) > 2.6) { let a = R.x * TAU; let r = 2.5 * pow(R.z, 0.75); (*p).pos = vec3f(cos(a) * r, 0.04 + 2.3 * R.y * R.y, sin(a) * r); (*p).age = 0.0; } (*o).ct = 0.6 + 0.3 * h; let w = k.r / G.size.x; (*o).glow = (0.25 + 1.6 * pow(0.5 + 0.5 * sin(t * (0.5 + 0.9 * h) + h * 90.0), 6.0) + 3.0 * beat) * min(1.0, 2.0 / (w * w)); (*o).size = 1.2 * smoothstep(2.6, 1.6, length((*p).pos.xz)) * smoothstep(2.6, 2.0, (*p).pos.y); return;
  }
  if (u > 0.76) {                                   // sand and glitter lying on the island; every kick runs outward through it
    if (first || (*p).pos.y < -0.03 || length((*p).pos.xz) > 1.42 || (*p).age > 400.0) { let a = R.x * TAU; let r = 1.34 * pow(R.y, 0.62) * (0.97 + 0.06 * R.z + 0.234 * coast(vec2f(cos(a), sin(a)) * 1.28)); (*p).pos = vec3f(cos(a) * r, 0.0, sin(a) * r); (*p).pos.y = landH((*p).pos.xz) + 0.002; (*p).vel = vec3f(0.0); (*p).age = 0.0; }
    let land = landH((*p).pos.xz); let g = land + 0.0035 * sin(length((*p).pos.xz) * 88.0 - 5.0 * n3((*p).pos * 1.4).x) * smoothstep(1.22, 0.95, length((*p).pos.xz)) + k.r * 0.8; let r = length((*p).pos.xz); let kk = kicked(r * 0.38); if ((*p).pos.y <= g + 0.002 * min(G.clock.w * 60.0, 1.0)) { (*p).pos.y = g; (*p).vel *= exp(-dt * 14.0); if (kk > 0.35 && R.x < dt * 14.0 * kk) { (*p).vel = vec3f((*p).pos.x / (r + 0.05) * 0.18, 0.25 + 0.85 * R.y * R.y * kk, (*p).pos.z / (r + 0.05) * 0.18) + wind * 0.08; (*p).heat = kk; } } else { (*p).vel.y -= 2.4 * dt; (*p).vel += (wind * 0.5 - (*p).vel) * vec3f(1.0, 0.0, 1.0) * dt * 0.8; }
    (*p).pos += (*p).vel * dt; (*o).ct = mix(mix(0.60, 0.26, smoothstep(0.25, 1.25, r)), mix(0.80, 0.66, smoothstep(0.25, 1.25, r)), G.wB.z) + 0.26 * (h - 0.5) + 0.16 * (*p).heat; (*o).glow = B.y * 0.3 * beat + 0.9 * (*p).heat * (*p).heat; (*o).size = smoothstep(-0.014, 0.008 + 0.050 * hf(i * 5u + 27u), land); return;
  }
  if (first) { (*p).age = R.x * 26.0; if (R.y < 0.35) { (*p).age = 100.0 + 5.0 * R.z; let al = 3.4 * R2.x - 0.3; let q = veil(i, al); (*p).pos = vec3f(al * 0.886 - q.x * 0.464, q.y, al * 0.464 + q.x * 0.886) + D * 0.25 * R2.y * R2.y; (*p).vel = wind * 0.4; } }
  let rate = (0.035 + 0.055 * h) * (0.5 + 1.1 * G.hits.w);
  if ((*p).age < 100.0) {                           // climbing: wound round the branch, faster when the music is
    (*p).age += dt * 0.0; let s = (*p).age * (0.040 + 0.045 * h); if (s >= 1.0) { (*p).age = 100.0; (*p).vel = (wind * 0.5 + D * 0.10); }
    let n = node(pk, s); let n2 = node(pk, s + 0.02); let T = normalize(n2.xyz - n.xyz + 1e-5); let A = normalize(cross(T, vec3f(0.31, 0.12, 0.94))); let q = h * TAU * 5.0 + s * 34.0 * (0.4 + 0.6 * hf(i * 5u + 24u)) + t * 0.2; let kk = kicked(climb(s * 2.9));
    let rad = n.w * (1.0 + 0.16 * kk * kk) * (1.08 + 0.47 * hf(i * 5u + 25u) * hf(i * 5u + 25u)) + 0.002 + 0.030 * kk * kk * hf(i * 5u + 26u) + 0.004 * hf(i * 5u + 26u) + 0.13 * pow(1.0 - sat(s / 0.24), 2.0) * hf(i * 5u + 28u); let w = n.xyz + (A * cos(q) + cross(T, A) * sin(q)) * rad; let to = w + sway(w); let nv = (to - (*p).pos) / max(dt, 1e-3); if (first || length(nv) > 4.0) { (*p).pos = to; (*p).vel = vec3f(0.0); } else { (*p).vel = nv; (*p).pos = to; }
    let b = heard(f32(pk) / 511.0, climb(s * 2.9)); (*o).ct = 0.28 + 0.5 * s + (hf(i * 7u + 10u) - 0.5) * 0.3; (*o).glow = (0.3 + 0.6 * B.y) * (0.05 + 0.30 * big() + 0.6 * b * b + 2.2 * kk * kk * kk) * smoothstep(0.02, 0.24, s); (*o).glow *= mix(0.32, 1.0, smoothstep(1.50, 1.95, distance((*p).pos, G.camPos.xyz))); (*o).size = 0.8 + 0.5 * kk; (*o).size *= sat(s / 0.10); return;       // a beat never burns out the bark when the eye is close
  }
  // set loose: a long ribbon downwind
  let age = (*p).age - 100.0; let ground = max(landH((*p).pos.xz), 0.0); let hgt = (*p).pos.y - ground; var v = wind * (0.45 + 0.5 * smoothstep(0.0, 1.0, hgt)) + curl((*p).pos * vec3f(1.1, 1.6, 1.1) - wind * t * 0.3, t * 0.35) * (0.07 + 0.12 * G.hits.w);
  if (hf(i * 5u + 26u) < 0.78) {                    // most of it gathers into seven long veils that twist as they go
    let al = (*p).pos.x * 0.886 + (*p).pos.z * 0.464; let sd = (*p).pos.z * 0.886 - (*p).pos.x * 0.464; let to = veil(i, al); let g = 1.9 * smoothstep(0.0, 2.2, age);
    v += vec3f(-0.464, 0.0, 0.886) * (to.x - sd) * g + vec3f(0.0, (to.y - (*p).pos.y) * g, 0.0) + vec3f(0.886, 0.0, 0.464) * 0.10;
  } else { v.y -= 0.10 + 0.10 * h; }
  (*p).vel = mix((*p).vel, v, 1.0 - exp(-dt * 2.2)); if (big() > 0.02) { let q = (*p).pos.xz; let l = length(q) + 1e-3; let e = G.camPos.xyz; let el = length(e.xz) + 0.01; let steep = 0.62 * (1.0 - smoothstep(0.25, 0.75, abs(e.y - 1.2) / el)); let w = vec3f(-q.y, 0.0, q.x) / l * (1.6 + 0.6 * h) + vec3f(q.x, 0.0, q.y) / l * (1.05 + 0.6 * h + 1.2 * pow(hf(i * 5u + 28u), 4.0) - l) * 1.6 + vec3f(0.0, clamp((1.27 - steep * dot(q, e.xz) / (l * el) + 1.1 * (hf(i * 5u + 24u) + hf(i * 5u + 27u) - 1.0) * abs(hf(i * 5u + 24u) + hf(i * 5u + 27u) - 1.0) + 0.15 * sin(atan2(q.y, q.x) * 2.0 + t) - (*p).pos.y) * 3.0, -1.5, 1.5) + steep * (1.6 + 0.6 * h) / l * (q.y * e.x - q.x * e.z) / (l * el), 0.0); (*p).vel = mix((*p).vel, w, (1.0 - exp(-dt * vec3f(2.5, 6.0, 2.5))) * big()); } (*p).vel += normalize((*p).pos - vec3f(0.0, 1.2, 0.0)) * kick * 0.22 * R.x; if (G.drive.z > 0.0) { (*p).vel += (normalize((*p).pos - vec3f(0.0, 1.0, 0.0)) + D * 0.6) * G.drive.z * R.y; (*p).heat = 1.0; }
  (*p).pos += (*p).vel * dt; if (hgt < 0.004) { (*p).pos.y = ground + 0.004; (*p).vel *= exp(-dt * 5.0); } if (age > 7.0 + 6.0 * h || length((*p).pos.xz) > 3.4) { (*p).age = 0.0; }
  (*o).ct = 0.62 + (hf(i * 7u + 10u) - 0.5) * 0.4 + 0.15 * sin(age); (*o).glow = (0.12 + B.y) * (0.10 + 0.8 * beat + (*p).heat); (*o).size = 0.95 * (1.0 - smoothstep(5.0 + 6.0 * h, 7.0 + 6.0 * h, age)) * smoothstep(3.35, 1.9 + 0.7 * hf(i * 5u + 27u), length((*p).pos.xz));       // thins out with distance, so the cloud has no edge
}
`;
const head = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> S0: array<vec4f>;
@group(1) @binding(1) var<storage,read> S1: array<vec4f>;
override MIRROR = 0;
${air}
fn place(p: vec3f) -> vec4f { if (MIRROR == 1) { return G.mirrorProj * vec4f(p, 1.0); } return G.viewProj * vec4f(p, 1.0); }
fn eyeP() -> vec3f { var c = G.camPos.xyz; if (MIRROR == 1) { c.y = 2.0 * G.world.w - c.y; } return c; }
fn fogged(c: vec3f) -> vec3f { return c * G.world.z; }
`;
const bark = /* wgsl */`${head}
struct V { @builtin(position) p: vec4f, @location(0) n: vec3f, @location(1) w: vec3f, @location(2) a: vec4f, @location(3) u: vec3f, @location(4) t: vec3f };
const SIDES = 14u;
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let s = array<vec2u,6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u)); let q = s[vi % 6u]; let a = f32(vi / 6u + q.x) / f32(SIDES) * TAU; let b = ii * 5u + q.y; let P = S0[b]; let T = S0[ii * 5u + 2u + q.y]; let M = S0[ii * 5u + 4u];
  let A = normalize(cross(T.xyz, vec3f(0.31, 0.12, 0.94))); let n = A * cos(a) + cross(T.xyz, A) * sin(a); let ag = climb(T.w); let k = (kicked(ag) + kicked(ag + 0.035) + kicked(ag + 0.07) + kicked(ag + 0.105)) * 0.25; let ridge = 1.0 + 0.10 * sin(a * 3.0 + T.w * 9.0) * smoothstep(0.016, 0.034, P.w) + 0.16 * k * k; var o: V; let w0 = P.xyz + n * P.w * ridge; let w = w0 + sway(w0);
  o.p = place(w); if (MIRROR == 1 && w.y < G.world.w) { o.p = vec4f(2.0, 2.0, 2.0, 1.0); } o.n = n; o.w = w; o.a = vec4f(T.w, M.xyz); o.u = vec3f(a, T.w, P.w); o.t = T.xyz; return o;
}
fn rind(a: f32, y: f32, l: f32) -> vec2f {          // how high the bark stands: long plates with cracks between them   and the crack itself
  let p = vec3f(cos(a) * mix(1.7, 0.55, l), y * mix(5.0, 13.0, l), sin(a) * mix(1.7, 0.55, l)) + l * 17.0; let g = n3(p); let e = abs(2.0 * g.x - 1.0) * 2.4; let f = n3(p * vec3f(3.1, 1.7, 3.1) + 4.0).w; return vec2f(smoothstep(0.0, 0.42, e) * 0.75 + 0.55 * f, smoothstep(0.24, 0.02, e));
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let l = v.a.z / 5.0; let h = rind(v.u.x, v.u.y, l); let dy = 0.010; let ha = rind(v.u.x + 0.07, v.u.y, l).x; let hy = rind(v.u.x, v.u.y + dy, l).x; let n0 = normalize(v.n); let T = normalize(v.t); let far_ = length(eyeP() - v.w); let deep_ = 0.11 * smoothstep(7.0, 1.0, far_);
  let N = normalize(n0 - cross(T, n0) * (ha - h.x) / 0.07 * deep_ - T * (hy - h.x) / dy * deep_ * v.u.z); let Vd = normalize(eyeP() - v.w); let nv = max(dot(N, Vd), 0.03); let L = G.L0.xyz; let sh = mix(0.25, 1.0, shade(v.w + n0 * 0.03)); let ao = (0.35 + 0.65 * smoothstep(0.0, 0.5, length(v.w.xz))) * mix(0.35, 1.0, sat(h.x));
  let alb = mix(vec3f(0.105, 0.070, 0.052), ramp(0.12 + 0.35 * h.x) * 0.24, 0.5) * (0.45 + 0.75 * h.x); let around = glowAt(v.w + n0 * 0.05);
  var c = alb * (G.key.rgb * G.key.w * 0.30 * (max(dot(N, L), 0.0) + 0.35 * max(dot(N, G.L1.xyz), 0.0)) * sh + G.bg1.rgb * 2.0 * ao + around * 2.2 * ao) + env(reflect(-Vd, N), 0.45) * (0.025 + 0.25 * pow(1.0 - nv, 4.0)) * ao + mix(G.rim.rgb, G.key.rgb, 0.6) * G.rim.w * 0.035 * pow(1.0 - nv, 3.0) * ao;
  // the cracks the sap runs in, and the growth rings that light one after another as a beat climbs past them
  let ago = climb(v.a.x); let k = (kicked(ago) + kicked(ago + 0.025) + kicked(ago + 0.05)) * 0.3333; let k3 = k * k * k; let b = heard(v.a.y, ago); let y = v.u.y * 250.0; let fine = smoothstep(2.2, 0.9, fwidth(y)) * (1.0 - l); let ring = smoothstep(0.80, 0.98, sin(y + 5.0 * n3(vec3f(cos(v.u.x), v.u.y * 3.0, sin(v.u.x))).y)) * smoothstep(0.42, 0.60, n3(vec3f(cos(v.u.x) * 1.6, v.u.y * 34.0, sin(v.u.x) * 1.6)).y);
  let sap = (h.y * (0.05 + 0.9 * b * b + 2.6 * k3) + ring * fine * (0.02 + 0.25 * b * b + 2.6 * k3) + 0.10 * k3 + big() * (0.030 + 0.12 * h.y)) * (0.35 + 0.65 * G.hits.w) * (1.0 + 1.8 * big()) * mix(0.32, 1.0, smoothstep(1.50, 1.95, far_)); c += ramp(0.32 + 0.12 * v.a.x) * sap;
  c += glitter(v.w, N, Vd, far_, 0.5) * sh; return vec4f(select(hush(fogged(c), v.w), fogged(c), MIRROR == 1), 1.0);
}
`;
const leafStep = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> S0: array<vec4f>;
@group(1) @binding(1) var<storage,read_write> S1: array<vec4f>;       // where it is and how grown   speed and state   spin, unused, since
${air}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i * 3u >= arrayLength(&S0)) { return; } let A = S0[i * 3u]; let C = S0[i * 3u + 2u]; var a = S1[i * 3u]; var b = S1[i * 3u + 1u]; var c = S1[i * 3u + 2u]; let dt = G.time.y; let s = pcg(i ^ (u32(G.time.z) * 7654435u)); let r = vec4f(hf(s), hf(s + 1u), hf(s + 2u), hf(s + 3u)); let home = A.xyz + sway(A.xyz); let t = G.time.x;
  if (G.world.y == 0.0) { a = vec4f(home, 1.0); b = vec4f(0.0); c = vec4f(0.0); if (C.w < 0.055) { let q = r.x * TAU; let R = 0.3 + 2.4 * pow(r.y, 0.9) * (0.7 + 0.3 * r.z); a = vec4f(cos(q) * R + 0.2, 0.0, sin(q) * R, 1.0); a.y = max(landH(a.xz), 0.0) + 0.004; b.w = 2.0; c = vec4f(r.z * 6.0, 0.0, 12.0 * r.w, 0.0); } }
  c.z += dt; let E = big();
  if (b.w < 0.5) {                                  // on its twig
    a = vec4f(home, min(1.0, a.w + dt * 0.4)); let g = gustAt(home); let kg = kicked(climb(C.x)); let p = dt * (0.0008 + 0.010 * g * g + 0.055 * kg * kg * kg + 1.6 * G.drive.z); if ((a.w >= 1.0 && r.x < p) || E > 0.10 + 0.55 * C.w) { c.w = 0.0; b = vec4f(vec3f(0.5, 0.1, 0.3) * g + (r.yzw - 0.5) * 0.5 + normalize(home - vec3f(0.0, 0.9, 0.0)) * 0.9 * kg, 1.0); c = vec4f(C.w * TAU, 2.0 + 5.0 * r.y, 0.0, 0.0); }
  } else if (b.w < 1.5 && (E > 0.10 || c.w > 0.5)) {
    c.x += (1.0 + c.y * 0.6) * dt; c.z = 0.0; if (E > 0.10) {
      c.w = 1.0; let q = a.xz; let l = length(q) + 1e-3; let an = atan2(q.y, q.x); let rib = floor(C.z * 3.0); let lane = (rib + 0.62 * fract(C.z * 3.0)) / 3.0; let to = 0.85 + 1.15 * lane + 0.22 * sin(an * 3.0 - t * 1.1); let fray = pow(hf(i * 3u + 1u), 5.0); let to2 = to + (hf(i * 3u + 2u) - 0.5) * 0.7 * fray; let ey = G.camPos.xyz; let el = length(ey.xz) + 0.01; let toward = dot(q, ey.xz) / (l * el); let steep = (0.55 + 0.08 * (1.0 - lane) * sat(toward)) * (1.0 - smoothstep(0.25, 0.75, abs(ey.y - 1.2) / el)); let lean = -toward * steep; let round_ = 1.15 + 0.9 * (1.0 - lane) + 1.1 * G.hits.x;       // the ring leans to the eye: you look in over its near side at the bare tree
       let hy = 1.27 + lean + (hf(i * 3u + 3u) - 0.5) * 1.1 * fray + (0.09 + 0.04 * rib) * sin(an * (1.0 + rib) + t * (0.7 - 0.25 * rib) + rib * 2.1) + (C.w - 0.5) * (0.18 + 0.28 * pow(0.5 + 0.5 * sin(an * 5.0 - t * 2.0 + rib), 2.0)); let v = vec3f(-q.y, 0.0, q.x) / l * round_ + vec3f(q.x, 0.0, q.y) / l * (to2 - l) * 2.2 + vec3f(0.0, clamp((hy - a.y) * 3.6, -1.5, 1.5) + steep * round_ / l * (q.y * ey.x - q.x * ey.z) / (l * el), 0.0) + curl(a.xyz * 0.8, t * 0.4) * 0.40; b = vec4f(mix(b.xyz, v, 1.0 - exp(-dt * vec3f(2.8, 7.0, 2.8))), 1.0);
    } else { let d = home - a.xyz; let l = length(d); let v = d / (l + 1e-3) * min(l * 2.4 + 0.12, 1.7) + curl(a.xyz * 1.1, t * 0.5) * 0.25 * smoothstep(0.1, 0.8, l); b = vec4f(mix(b.xyz, v, 1.0 - exp(-dt * 4.0)), 1.0); if (l < 0.045) { b = vec4f(0.0); c.w = 0.0; } }
    a = vec4f(a.xyz + b.xyz * dt, min(1.0, a.w + dt)); a.y = max(a.y, max(landH(a.xz), 0.0) + 0.01);
  } else if (b.w < 1.5) {                           // in the air: it slides, stalls and turns over, the way leaves do
    let g = gustAt(a.xyz); c.x += c.y * dt; let tilt = sin(c.x); let v = vec3f(0.86, 0.0, 0.45) * (0.10 + 0.85 * g) + curl(a.xyz * 0.9, t * 0.3) * 0.22 + vec3f(cos(C.z * 40.0), 0.0, sin(C.z * 40.0)) * tilt * 0.42 + vec3f(0.0, -0.36 + 0.24 * abs(tilt), 0.0);
    b = vec4f(mix(b.xyz, v, 1.0 - exp(-dt * 2.6)) + normalize(a.xyz - vec3f(0.0, 0.8, 0.0)) * G.drive.y * 0.12, 1.0); a = vec4f(a.xyz + b.xyz * dt, a.w); let gr = max(landH(a.xz), 0.0) + 0.004; if (a.y < gr) { a.y = gr; b = vec4f(0.0, 0.0, 0.0, 2.0); c.z = 0.0; } if (length(a.xz) > 2.4 + 1.2 * C.z || c.z > 40.0) { a.w -= dt * 0.7 + 0.01; if (a.w <= 0.0) { b.w = 0.0; a.w = 0.0; } }
  } else if (E > 0.3 && r.x < dt * 2.0) { b = vec4f(0.0, 0.8, 0.0, 1.0); c.y = 3.0 + 5.0 * r.y; c.w = 1.0;
  } else {                                          // lying on the sand or floating
    let l = landH(a.xz); let r1 = length(a.xz); if (l > 0.0) { let k = kicked(r1 * 0.38); if (k > 0.5 && r.x < dt * 5.0 * k * (0.4 + gustAt(a.xyz))) { b = vec4f(a.x / (r1 + 0.1) * 0.25 + 0.2, 0.55 * k, a.z / (r1 + 0.1) * 0.25, 1.0); c.y = 3.0 + 5.0 * r.y; } } else { let F = textureSampleLevel(fieldT, samp, a.xz / G.plate.y / (2.0 * DOM) + 0.5, 0.0); let go = 0.02 + 0.10 * C.w * C.w; a.x += (go - F.y * 0.10) * dt; a.z += (0.5 * go - F.z * 0.10) * dt; a.y = F.x * G.plate.y + 0.003; }
    if (c.z > select(3.0, 11.0, l > 0.0) + 11.0 * C.z) { a.w -= dt * 0.5; if (a.w <= 0.0) { b.w = 0.0; a.w = 0.0; } }
  }
  S1[i * 3u] = a; S1[i * 3u + 1u] = b; S1[i * 3u + 2u] = c;
}
`;
const leaf = /* wgsl */`${head}
struct V { @builtin(position) p: vec4f, @location(0) n: vec3f, @location(1) w: vec3f, @location(2) u: vec2f, @location(3) @interpolate(flat) a: vec4f, @location(4) @interpolate(flat) s: vec4f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  var o: V; let A = S0[ii * 3u]; let Bn = S0[ii * 3u + 1u]; let C = S0[ii * 3u + 2u]; let a = S1[ii * 3u]; let b = S1[ii * 3u + 1u]; let c = S1[ii * 3u + 2u]; if (a.w <= 0.01 || (MIRROR == 1 && a.y < G.world.w + 0.006)) { o.p = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let s = array<vec2u,6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u)); let q = s[vi % 6u]; let cell = vi / 6u; let st = cell / 2u + q.x; let x = array<f32,4>(0.0, 0.30, 0.65, 1.0)[st]; let side = f32(cell % 2u + q.y) - 1.0;
  let wr = mix(array<f32,4>(0.52, 1.0, 0.86, 0.12)[st], array<f32,4>(0.40, 0.82, 1.12, 0.62)[st], step(0.5, G.wB.x)); let wd = 0.44 * wr; let t = G.time.x; let g = gustAt(a.xyz); var dir = Bn.xyz; var nor = normalize(cross(dir, vec3f(sin(C.w * 40.0), 0.25, cos(C.w * 40.0)))); var curlUp = 0.25;
  if (b.w < 0.5) { let fl = (0.10 + 0.75 * g + 0.35 * G.bands.w) * sin(t * (5.0 + 7.0 * C.z) + C.w * 60.0) + 0.3 * g; dir = normalize(dir + nor * fl * 0.55 + vec3f(0.86, -0.1, 0.45) * g * 0.7); let k = kicked(climb(C.x)); nor = normalize(cross(dir, vec3f(sin(C.w * 40.0 + fl + 2.3 * k), 0.25, cos(C.w * 40.0 + fl + 2.3 * k)))); }
  else if (b.w < 1.5) { let e = c.x; dir = normalize(vec3f(cos(C.z * 40.0) * cos(e), sin(e) * 0.7, sin(C.z * 40.0) * cos(e))); nor = normalize(cross(dir, vec3f(-sin(C.z * 40.0 + 0.4 * e), 0.3 * cos(e * 0.7), cos(C.z * 40.0 + 0.4 * e)))); }
  else { dir = normalize(vec3f(cos(C.z * 40.0), 0.10, sin(C.z * 40.0))); nor = normalize(vec3f(0.25 * sin(C.w * 9.0), 1.0, 0.25 * cos(C.w * 9.0))); curlUp = 0.18; }
  let bi = normalize(cross(nor, dir)); let near_ = distance(a.xyz, eyeP()); let sz = A.w * smoothstep(0.0, 1.0, a.w) * select(smoothstep(0.02, 0.07, near_), smoothstep(0.08, 0.32, near_), b.w > 0.5 && b.w < 1.5); let bend = curlUp * (x * x) - 0.45 * wd * wd * side * side; let w = a.xyz + (dir * x + bi * side * wd + nor * bend * 0.6) * sz * 1.25;
  o.n = normalize(nor - dir * curlUp * x * 0.9 + bi * side * 0.55); o.w = w; o.u = vec2f(x, side * wr); o.p = place(w); o.a = vec4f(Bn.w, C.x, C.y, C.z); o.s = vec4f(b.w, C.w, a.w, c.z); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let xx = clamp(v.u.x, 0.001, 0.999); var wd = pow(sin(PI * pow(xx, 0.72)), 0.9) * (1.0 - 0.18 * xx) + 0.030 * sin(xx * 46.0) * (1.0 - xx) * smoothstep(0.05, 0.25, xx) * 0.5; if (G.wB.x > 0.5) { wd = pow(sin(PI * pow(xx, 1.5)), 0.62) * 0.98 * smoothstep(0.0, 0.05, 1.0 - xx + 0.10 * abs(v.u.y) - 0.04); }
  let ed = wd - abs(v.u.y); let cut_ = sat(ed / max(fwidth(ed), 1e-4) + 0.5); if (cut_ < 0.1) { discard; } let sd = sat(abs(v.u.y) / max(wd, 0.05));
  let Vd = normalize(eyeP() - v.w); var N = normalize(v.n); if (dot(N, Vd) < 0.0) { N = -N; } let L = G.L0.xyz; let attached = v.s.x < 0.5; let dist = length(eyeP() - v.w); let open_ = floor(v.a.z) / 63.0; let sh = mix(0.30, 1.0, shade(v.w)) * select(1.0, mix(0.26, 1.15, fract(v.a.z)), attached); let ao = select(select(1.0, 0.55, v.s.x > 1.5), mix(0.24, 1.0, open_ * open_), attached);
  let ago = climb(v.a.y); let b = heard(v.a.x, ago); let k = kicked(ago); let rib = smoothstep(0.07, 0.0, abs(v.u.y)) + 0.6 * pow(1.0 - abs(fract((v.u.x * 1.6 - abs(v.u.y) * 0.5) * 5.0) * 2.0 - 1.0), 8.0) * (1.0 - sd);
  let fly = big() * step(0.5, v.s.x) * step(v.s.x, 1.5); var form = 1.0; if (fly > 0.0) { let o2 = normalize(vec3f(v.w.x, 0.0, v.w.z) + 1e-4); let nt = o2 * (2.0 * fract(v.a.w * 3.0) - 1.0) + vec3f(0.0, 2.0 * v.s.y - 1.0, 0.0); form = mix(1.0, sat(0.45 + 0.55 * dot(nt, vec3f(0.30, 0.75, 0.60))), fly); }
  var ct = 0.34 + 0.32 * v.a.w + 0.22 * (mix(v.w.y, 1.5, fly * G.wB.z) - 1.2) + 0.10 * v.u.x + 0.08 * b + G.wB.y; let full = G.wB.z; ct = ct + (0.10 - 0.06 * fly) * full - 0.7 * (1.0 - full) * max(ct - 0.72, 0.0) - (0.17 * (1.0 - ao) + 0.20 * (1.0 - form)) * mix(1.0, 0.33, full); let col = mix(ramp(ct), ramp(0.42 + 0.22 * v.a.w), 0.75 * G.wB.x) * (0.75 + 0.5 * v.s.y); let close_ = smoothstep(0.9, 0.25, dist); var skin = 1.0; if (close_ > 0.0) { let q = vec3f(v.u * vec2f(9.0, 5.5) + v.s.y * 40.0, v.a.w * 9.0); let e = n3(q * 2.6).z; let f = n3(q * 6.5).z; skin = 1.0 + close_ * (0.36 * smoothstep(0.42, 0.85, e) + 0.20 * smoothstep(0.45, 0.85, f) - 0.10); } let through = pow(sat(dot(-Vd, L) * 0.6 + 0.4), 2.0) * 1.1 + sat(-dot(N, L)) * 0.7; let nl = max(dot(N, L), 0.0); let around = glowAt(v.w);
  var c = col * skin * (G.key.rgb * G.key.w * (0.20 * nl + 0.24 * through * (0.7 + 0.6 * rib)) * sh * ao + (G.bg1.rgb * 2.2 + G.rim.rgb * G.rim.w * 0.045 * max(dot(N, G.L1.xyz), 0.0)) * ao + around * 0.9 * mix(0.5, 1.0, ao));
  let H = normalize(L + Vd); let H1 = normalize(G.L1.xyz + Vd); let nv = max(dot(N, Vd), 0.0); c += mix(vec3f(1.0), col, 0.4) * (pow(max(dot(N, H), 0.0), 70.0) * G.key.w * 0.9 * sh + pow(max(dot(N, H1), 0.0), 50.0) * G.rim.w * 0.5) * mix(0.3, 1.0, ao) * (0.4 + 1.2 * G.hits.z) * mix(0.10, 1.0, smoothstep(0.12, 1.4, dist));
  c += env(reflect(-Vd, N), 0.4) * mix(vec3f(1.0), col * 1.6, 0.5) * (0.03 + 0.25 * pow(1.0 - nv, 4.0)) * ao; c += mix(ramp(min(ct + 0.10, mix(0.76, 1.0, full))), col, 0.45) * (select(0.10 * b * b, (0.40 * b * b + 1.35 * k * k * k) * mix(0.35, 1.0, open_), attached)) * (0.45 + 0.8 * rib) * (0.3 + 0.7 * G.hits.w); if (fly > 0.0) { let kr = kicked(abs(atan2(v.w.x, -v.w.z)) * 0.19); c *= mix(0.22, 1.10, form); c += mix(ramp(0.55 + 0.35 * full), col, 0.4) * 0.9 * kr * kr * kr * fly; }
  c /= 1.0 + 0.45 * lum(c); return vec4f(select(hush(fogged(c), v.w), fogged(c), MIRROR == 1) * mix(cut_, 1.0, 0.35 * step(0.3, cut_)), cut_);
}
`;
export default {
  id: 3, key: 'tree', melt: 0.25, label: 'The Wind Tree', map, step, build: async () => { if (!made) { const m = await slowly(growing()); made ||= m; } }, floor: 3.0, far: 20, amount: 1, aux: () => grow().aux,
  solids: [{ code: bark, data: () => grow().bark, count: d => d.length / 20, verts: 84, mirror: true }, { code: leaf, step: leafStep, data: () => grow().leaves, count: d => d.length / 12, state: 84000 * 48, verts: 36, mirror: true }],
  place: { face: 3.46, big: [0.42, 1.32], c: [0, 1.05, 0], size: 1.75, floor: 0.05, near: [0.75, 1.35, 0.55], views: { top: { tgt: [0, 0.8, 0] }, front: { yaw: 3.46, pitch: 0.015, dist: 4.3, fov: 42, tgt: [0, 1.17, 0] }, low: { yaw: 3.12, pitch: -0.13, dist: 1.9, tgt: [0, 0.98, 0], fov: 62 }, close: { yaw: 3.45, pitch: -0.08, dist: 0.85, tgt: [-0.42, 0.87, 0.18], fov: 38 }, inside: { yaw: 3.35, pitch: 0.02, dist: 0.13, tgt: [-0.27, 0.70, -0.02], fov: 50 } } },
  shots: [
    { name: 'whole', first: 1, yaw: [3.2, 3.72], pitch: [-0.01, 0.04], dist: [4.0, 4.6], fov: 42, blur: 0, y: 0.20, w: 4 }, { name: 'under', yaw: [2.9, 3.6], pitch: [-0.18, -0.10], dist: [1.8, 2.2], fov: 62, blur: 0, y: -0.05, w: 2 }, { name: 'canopy', pitch: [0.10, 0.3], dist: [1.5, 1.9], fov: 40, blur: 0.15, r: 0.5, y: 0.40, w: 1 }, { name: 'roots', pitch: [0.14, 0.26], dist: [1.0, 1.4], fov: 42, blur: 0.2, y: -0.75, w: 1 }, { name: 'above', pitch: [0.5, 0.75], dist: [4.4, 5.0], fov: 38, blur: 0, y: -0.05, w: 1 },
  ],
  across: { leaves: 3, 'low branch': 3, giant: 1, climb: 1 },
  films: [
    { name: 'moonrise', role: 'wide', secs: 15, w: 4, a: { yaw: 3.46, pitch: 0.000, dist: 5.4, fov: 40, blur: 0, at: [0, 1.24, 0] }, b: { pitch: -0.012, dist: 3.9, fov: 42, at: [0, 1.29, 0], turn: 0.10 } },
    { name: 'round the tree', role: 'wide', secs: 14, w: 2, a: { yaw: 2.35, pitch: 0.10, dist: 4.6, fov: 38, blur: 0, at: [0.10, 1.10, 0] }, b: { pitch: 0.03, dist: 4.1, fov: 38, at: [0.05, 1.15, 0], turn: 0.85 } },
    { name: 'crane', role: 'wide', secs: 14, w: 2, a: { yaw: 3.0, pitch: 0.62, dist: 5.4, fov: 34, blur: 0, at: [0, 0.95, 0] }, b: { pitch: 0.10, dist: 4.3, fov: 38, at: [0, 1.15, 0], turn: 0.42 } },
    { name: 'giant', role: 'wide', secs: 13, w: 2, a: { yaw: 3.05, pitch: -0.13, dist: 1.75, fov: 62, blur: 0, at: [0.0, 0.92, 0.0] }, b: { pitch: -0.20, dist: 2.05, fov: 62, at: [0.0, 1.05, 0.0], turn: 0.40 } },
    { name: 'from above', role: 'wide', secs: 13, w: 0.4, a: { pitch: 1.5708, dist: 7.6, fov: 28, blur: 0, at: [0.25, 0.8, 0.1] }, b: { pitch: 1.5708, dist: 6.2, fov: 28, at: [0.10, 0.8, 0.05], turn: 0.55 } },
    { name: 'looking up', role: 'close', secs: 12, w: 2, a: { yaw: 3.3, pitch: -1.02, dist: 0.92, fov: 66, blur: 0, at: [0.0, 1.14, 0.0] }, b: { pitch: -1.16, dist: 0.90, fov: 66, at: [0.0, 1.16, 0.0], turn: 0.75 } },
    { name: 'climb', role: 'close', secs: 13, w: 1.5, a: { yaw: 2.55, pitch: 0.18, dist: 1.55, fov: 38, blur: 0.12, at: [0.02, 0.55, 0] }, b: { pitch: -0.10, dist: 1.35, fov: 44, at: [0.02, 0.95, 0], turn: 0.70 } },
    { name: 'low branch', role: 'close', secs: 12, w: 3, a: { yaw: 3.30, pitch: -0.05, dist: 1.05, fov: 38, blur: 0.12, at: [-0.36, 0.88, 0.16] }, b: { pitch: -0.11, dist: 0.72, fov: 38, at: [-0.44, 0.86, 0.20], turn: 0.30 } },
    { name: 'leaves', role: 'close', secs: 11, w: 2, a: { yaw: 3.62, pitch: -0.10, dist: 0.40, fov: 36, blur: 0.35, at: [-0.52, 0.82, 0.12] }, b: { pitch: -0.13, dist: 0.27, fov: 36, at: [-0.50, 0.80, 0.14], turn: -0.30 } },
    { name: 'roots', role: 'close', secs: 12, w: 2, a: { yaw: 2.5, pitch: 0.17, dist: 0.85, fov: 36, blur: 0.25, at: [0.22, 0.20, -0.25] }, b: { pitch: 0.30, dist: 0.70, fov: 36, at: [0.05, 0.24, -0.12], turn: 0.60 } },
    { name: 'the flight', role: 'wide', secs: 14, w: 0, big: 3, a: { yaw: 3.40, pitch: 0.02, dist: 6.0, fov: 42, blur: 0, at: [0, 1.52, 0] }, b: { pitch: 0.035, dist: 5.3, fov: 44, at: [0, 1.58, 0], turn: 0.14 } },
    { name: 'the ring', role: 'wide', secs: 14, w: 0, big: 2, a: { yaw: 2.95, pitch: 0.70, dist: 6.4, fov: 40, blur: 0, at: [0, 1.0, 0] }, b: { pitch: 0.03, dist: 5.6, fov: 43, at: [0, 1.55, 0], turn: 0.42 } },
  ],
  tick(app, dt, f, E, m) {
    const want = 0.12 + 0.55 * f.energy * f.level + 0.45 * f.bass + (E.drop ? 1.5 : 0); m.g = (m.g ?? 0.4) + (want - (m.g ?? 0.4)) * Math.min(1, dt * (want > (m.g ?? 0) ? 1.6 : 0.7));
    m.n = (m.n || 0) + dt * (1.5 + 8 * f.high); while (m.n > 1) { m.n--; if (app.drops.length < 7) { const a = Math.random() * 6.283, r = 0.5 + 0.45 * Math.random(); app.drops.push([Math.cos(a) * r, Math.sin(a) * r, 0.010, -0.6 * (0.3 + f.level)]); } }
    if (app.big.v > 0.4) m.turned = app.big.n; m.hue = (m.hue || 0) + ((m.turned ? [0.16, 0.30, -0.26, 0][m.turned % 4] : 0) - (m.hue || 0)) * Math.min(1, dt * 0.6);       // each flight brings back another season
    return { water: 0, clear: 3.0, deep: [0.0012, 0.0016, 0.0028], sky: 0.7, sun: MOON, wave: { from: [0, 0, 0], out: [0, -0.5, 0], speed: 4.6, throw: 0.055, light: 0.20, reach: 2.6 }, vbox: [0.1, 1.15, 0, 1.75], fog: [0.024, 2.2, 0, 0.9], fogC: [0.001, 0.001, 0.0015, 0.024], swell: 0.22, wA: [m.g, 0, 0, 0], wB: [app.S.palette === 'rose' || app.S.palette === 'coral' ? 1 : 0, m.hue, app.S.palette === 'aurora' ? 1 : 0, 0], powder: 0, beads: 0.3, motes: 1.5, bright: 0.055, rim: 1.0 };
  },
  scenes: [['The Wind Tree', 'glass', 'stardust', 'gold', 0.35, 'honey'], ['Blossom', 'glass', 'pearl', 'stardust', 0.5, 'rose'], ['Spirit Tree', 'glass', 'plankton', 'diamond', 0.3, 'aurora']],
};
