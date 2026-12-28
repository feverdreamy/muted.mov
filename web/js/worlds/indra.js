// Indra's Net: a net of rings, each one a round mirror that shows all the others, which show it back, without end.
// The mathematics is a reflection group: one ring in the middle, petals around it, a rim outside, all touching, and in every gap between three
// of them one more mirror you never see. Reflect everything in everything and rings come out, thousands of them, no two crossing.
// Its symmetries are Moebius maps, so the whole net can travel and always land exactly on itself. That is every movement here.
import { slowly } from '../util.js';
import { SHARED } from '../core.js';

// ---- the mathematics, in exact numbers on the processor ----
// a map of the plane is [a b; c d] as eight numbers, with a flag for the ones that also turn left into right
const mul = (A, f, B) => { const s = f ? -1 : 1, [a, ai, b, bi, c, ci, d, di] = A, e = B[0], ei = s * B[1], g = B[2], gi = s * B[3], h = B[4], hi = s * B[5], k = B[6], ki = s * B[7]; return [a * e - ai * ei + b * h - bi * hi, a * ei + ai * e + b * hi + bi * h, a * g - ai * gi + b * k - bi * ki, a * gi + ai * g + b * ki + bi * k, c * e - ci * ei + d * h - di * hi, c * ei + ci * e + d * hi + di * h, c * g - ci * gi + d * k - di * ki, c * gi + ci * g + d * ki + di * k]; };
const flipIn = (x, y, r) => [x / r, y / r, (r * r - x * x - y * y) / r, 0, 1 / r, 0, -x / r, y / r];       // the mirror image in a circle
const ID = [1, 0, 0, 0, 0, 0, 1, 0], turnBy = a => [Math.cos(a / 2), Math.sin(a / 2), 0, 0, 0, 0, Math.cos(a / 2), -Math.sin(a / 2)], growBy = k => [Math.sqrt(k), 0, 0, 0, 0, 0, 1 / Math.sqrt(k), 0];
const G_ = (m, f) => ({ m, f }), word = (m, f, chi) => ({ m, f, chi }), unpack = P => [P.m, P.f], join = (P, Q) => G_(mul(P.m, P.f, Q.m), P.f ^ Q.f);
const ring = (P, x, y, r) => { if (P.f) y = -y; const [a, ai, b, bi, c, ci, d, di] = P.m, ux = c * x - ci * y + d, uy = c * y + ci * x + di, px = a * x - ai * y + b, py = a * y + ai * x + bi, s = 1 / (ux * ux + uy * uy - r * r * (c * c + ci * ci)); return [(px * ux + py * uy - r * r * (a * c + ai * ci)) * s, (py * ux - px * uy - r * r * (ai * c - a * ci)) * s, r * s]; };
// where a point hanging h above the plane came from: undoes the map P
const back = (P, x, y, h) => { const [a, ai, b, bi, c, ci, d, di] = P.m, ux = -(c * x - ci * y) + a, uy = -(c * y + ci * x) + ai, px = d * x - di * y - b, py = d * y + di * x - bi, k = 1 / (ux * ux + uy * uy + (c * c + ci * ci) * h * h), X = (px * ux + py * uy - (d * c + di * ci) * h * h) * k, Y = (py * ux - px * uy - (di * c - d * ci) * h * h) * k; return [X, P.f ? -Y : Y, h * k]; };
// the mirrors of the net with n petals: rim, heart, petals, then the unseen ones in the gaps, outer and inner. com: which cross at right angles
const mirrors = n => {
  const A = Math.PI / n, q = (1 - Math.sin(A)) / (1 + Math.sin(A)), g = [[0, 0, 1], [0, 0, q]]; for (let j = 0; j < n; j++) g.push([(1 + q) / 2 * Math.cos(2 * A * j), (1 + q) / 2 * Math.sin(2 * A * j), (1 - q) / 2]);
  for (const k of [1, q]) for (let j = 0; j < n; j++) { const t = 2 * A * j + A; g.push([k * Math.cos(t) / Math.cos(A), k * Math.sin(t) / Math.cos(A), k * Math.tan(A)]); }
  const com = g.map(() => 0), link = (a, b) => { com[a] |= 1 << b; com[b] |= 1 << a; }; for (let j = 0; j < n; j++) for (const m of [2 + j, 2 + (j + 1) % n]) { link(2 + n + j, m); link(2 + 2 * n + j, m); link(2 + n + j, 0); link(2 + 2 * n + j, 1); }
  return { n, q, A, g, com, I: g.map(c => G_(flipIn(...c), 1)), hop: 4 * Math.atanh((1 - Math.sin(A)) / Math.cos(A)) };
};
const NR = 1500, CAP = 8000, SMALL = [0.0017, 0.0034, 0.0062, 0.0105], FINE = { 4: 0.0188, 5: 0.0146, 6: 0.0124, 7: 0.0112, 8: 0.0105, 9: 0.0098, 10: 0.0094, 12: 0.0062 }, DIM = [1, 0.7, 0.5, 0.35, 0.25, 0.2], BITS = new Uint32Array(1), F32 = new Float32Array(BITS.buffer), pack = b => { BITS[0] = b | 1 << 29; return F32[0]; };       // thirty bits to a number, and never one the card would call broken
const touch = (c, p) => { const dx = c[0] - p[0], dy = c[1] - p[1], l = Math.hypot(dx, dy), r = Math.abs(c[2]), g = Math.abs(p[2]); return l > 1e-9 && Math.abs(l + r - g) < 1e-7 + 1e-5 * r ? [c[0] + dx / l * r, c[1] + dy / l * r] : null; };       // where a ring touches the one it lies in, if it does
// every ring down to a size where it is only a point of light. Each comes up exactly once: no reflection is ever written two ways. Two lists: one for seeing the net whole, big rings
// first, and one for being in it, where every direction is worth the same and size is measured from where you hang, in the middle of the first room
function* weave(n) {
  const N = mirrors(n), { g, com, I, q } = N, lists = []; let work = 0;
  for (const inside of [0, 1]) {
    const key = c => Math.round(c[0] * 1e6) + ',' + Math.round(c[1] * 1e6) + ',' + Math.round(Math.abs(c[2]) * 1e6), out = [[0, 0, 1, 0, 0, 1, null]], low = com.map((c, k) => c & ((1 << k) - 1)), lim = d => inside ? FINE[n] : SMALL[Math.min(d, 3)], as = c => inside ? Math.abs(c[2]) * 1.25 / (q + c[0] * c[0] + c[1] * c[1]) : Math.abs(c[2]); const todo = [[G_(ID, 0), 0, 1, 0, 0, null]];
    while (todo.length) { const [P, last, no, deep, len, up] = todo.pop();
      for (let k = 0; k < g.length; k++) { const seen = k < n + 2, on = (k || len) && !(no >> k & 1) && len <= 90; if (!on && !(seen && (k || len) && !(last & (1 << k | com[k])))) continue; const c = ring(P, ...g[k]), r = Math.abs(c[2]), a = as(c); if (seen && (k || len) && !(last & (1 << k | com[k])) && a > lim(deep) && r < 1) out.push([c[0], c[1], r, k, deep, inside ? a : r ** 0.8 * (DIM[deep] || 0.2), up]);
        if (!on || a < lim(deep + (seen ? 1 : 0)) * (seen ? 1 : 1.6)) continue; todo.push([join(P, I[k]), 1 << k | last & com[k], 1 << k | no & com[k] | low[k], deep + (seen ? 1 : 0), len + 1, seen ? { c, up } : up]); }
      if (++work % 12 === 0) yield; }
    out.sort((a, b) => b[5] - a[5]); const E = Math.min(out.length, CAP), a = new Float32Array(CAP * 2), data = new Float32Array(CAP * 3), at = x => Math.round((x * 0.5 + 0.5) * 32767), rank = new Map(); for (let i = 1; i < Math.min(E, 2048); i++) rank.set(key(out[i]), i);
    // where two rings touch, more and more of them lie one in the other, all touching at that same point: a fan without end. Every ring in it is told how many follow in the list, and where the pearls beside it hang; what is too small for the list the card paints by itself
    const all = new Map(), id = c => all.get(key(c)) ?? 0, same = (a, b, r) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3 * r + 1e-7, at_ = Array(E), petal = i => out[i][3] > 1, apart_ = i => petal(i) && petal(id(out[i][6].c)) ? 1 / Math.cos(Math.PI / n) : 2 * Math.cos(Math.PI / n), next = new Int32Array(E), prev = new Int32Array(E), row = new Map(), fan = new Float32Array(NR * 4); yield; for (let i = 1; i < E; i++) { all.set(key(out[i]), i); if (i % 2000 === 0) yield; }
    for (let i = 1; i < E; i++) { if (i % 1000 === 0) yield; const h = out[i][6]; at_[i] = h && touch(out[i], h.c); if (at_[i] && h.up && same(touch(h.c, h.up.c), at_[i], out[i][2])) { const j = id(h.c); if (j) { next[j] = i; prev[i] = j; } } }
    // seen from the touching point the rings are straight lines a step apart, and x, y are steps. Between every two hangs a row of pearls, T apart (closer where petal touches petal than where a petal touches the middle or the rim), and between those smaller ones, T * T / 8 big, against both lines, or in a wide row against the petal's: here is where the row begins
    const step = i => 1 - out[i][2] / Math.abs(out[i][6].c[2]) * Math.sign(out[i][6].c[2]), first = i => { while (prev[i]) i = prev[i]; return i; }; yield; for (let i = 1; i < E; i++) { if (i % 1000 === 0) yield; const q = out[i], j = q[6] ? id(q[6].c) : 0; if (!j || !at_[j] || next[j] === i || row.has(first(j))) continue; const c = out[j], p = at_[j], t = touch(q, c), d = step(j), T = apart_(j); if (!t) continue; const f = (x, y) => { const u = (x - c[0]) / c[2], v = (y - c[1]) / c[2], pu = (p[0] - c[0]) / c[2], pv = (p[1] - c[1]) / c[2], m = Math.max((pu - u) ** 2 + (pv - v) ** 2, 1e-12) * d; return [(1 - u * u - v * v) / m, 2 * (u * pv - v * pu) / m]; }, A = f(t[0], t[1]), B = f(2 * q[0] - t[0], 2 * q[1] - t[1]), wide = ((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2) / (2 * Math.max(B[0] - A[0], 1e-9)); if (Math.abs(wide - 0.5) < 0.004) row.set(first(j), A[1] - Math.round(A[1] / T) * T); }
    for (let i = 1; i < Math.min(E, NR); i++) { if (!at_[i] || !rank.has(key(out[i][6].c)) || !row.has(first(i))) continue; let m = 0; for (let j = i; next[j] && m < 60; j = next[j]) m++; const c = out[i], d = step(i); const b = apart_(i) > 1.42 ? 100 : 0; fan.set([next[i] && next[i] < NR && rank.has(key(c)) ? -1 - b : 1 + m + b, Math.atan2(at_[i][1] - c[1], at_[i][0] - c[0]), row.get(first(i)) * d, petal(i) ? d : -d], i * 4); }       // how many follow (below nought: the next ring paints what lies in it; a hundred more for the wide row), which way the touching point is, where a pearl hangs, how long a step is (below nought: the smaller pearls hang on the next ring)
    for (let i = 0; i < E; i++) { const c = out[i]; let h = c[6]; while (h && !rank.has(h.k ||= key(h.c))) h = h.up; const in_ = h ? rank.get(h.k) : 0; a[i * 2] = pack(at(c[0]) | c[3] << 15 | (c[4] & 1) << 19 | (in_ & 511) << 20); a[i * 2 + 1] = pack(at(c[1]) | Math.min(4095, Math.round(-Math.log2(c[2]) * 370)) << 15 | in_ >> 9 << 27); data.set([c[0], c[1], c[2]], i * 3); }       // where it is, how big, which mirror it is an image of, and which ring it lies in
    lists.push({ E, a, fan, data, lim: inside ? out[E - 1][5] / 1.25 : -Math.max(SMALL[3], (out[E - 1][5] / 0.25) ** 1.25) });
  }
  return Object.assign(N, { lists });
}
const NETS = {}, MADE = {}, net = n => MADE[n] ||= slowly(weave(n)).then(o => NETS[n] = o);

const map = /* wgsl */`
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
fn sky(d: vec3f) -> vec3f { return vec3f(0.0); }
`;
// ---- the net on the card: where every ring is, how it hangs, what colour it has. The grains and the engraved discs both read it ----
const net_ = /* wgsl */`
// aux: two nets of rings (centre, size, which mirror it is an image of), then what tick() works out for this frame
fn U(k: u32) -> vec4f { return aux[16000u + k]; }
fn cm(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn cj(a: vec2f) -> vec2f { return vec2f(a.x, -a.y); }
fn mob(A: vec4f, B: vec4f, f: f32, q: vec3f) -> vec3f {       // where a Moebius map carries a circle
  let c = vec2f(q.x, select(q.y, -q.y, f > 0.5)); let u = cm(B.xy, c) + B.zw; let p = cm(A.xy, c) + A.zw; let r2 = q.z * q.z; let s = 1.0 / (dot(u, u) - r2 * dot(B.xy, B.xy)); return vec3f((cm(p, cj(u)) - r2 * cm(A.xy, cj(B.xy))) * s, q.z * s);
}
fn note(x: f32) -> f32 { let q = sat(x) * 47.0; let i = u32(q); let j = min(i + 1u, 47u); return mix(U(16u + i / 4u)[i % 4u], U(16u + j / 4u)[j % 4u], fract(q)); }       // how loud a note is, smoothed
fn swell(ago: f32) -> f32 { let x = U(29u).x - clamp(ago, 0.0, 2.0) * 60.0; let i = i32(floor(x)); let a = u32(i & 127); let b = u32((i + 1) & 127); return mix(U(32u + a / 4u)[a % 4u], U(32u + b / 4u)[b % 4u], fract(x)); }       // the beat, as a smooth push
struct Ring { c: vec3f, q: vec3f, k: f32, kind: f32, chi: f32, up: u32, fan: vec4f };
fn ring_(st: u32, k: u32, over: bool) -> Ring {              // one ring of the list, and where it is now. Its size comes out negative when its inside is out
  let F = U(4u + st); let w = aux[u32(U(6u + st).y) + k / 2u]; let a = bitcast<vec2u>(select(w.xy, w.zw, (k & 1u) == 1u)); var r: Ring; r.k = f32(k); r.kind = f32((a.x >> 15u) & 15u); r.chi = f32((a.x >> 19u) & 1u); r.up = ((a.x >> 20u) & 511u) | (((a.y >> 27u) & 3u) << 9u); r.fan = vec4f(0.0); if (k < ${NR}u) { r.fan = aux[17000u + u32(U(6u + st).y) / 4000u * ${NR}u + k]; }
  r.c = vec3f(vec2f(a & vec2u(32767u)) / 16383.5 - 1.0, exp2(-f32((a.y >> 15u) & 4095u) / 370.0)); var c = r.c; if (over) { c /= dot(c.xy, c.xy) - c.z * c.z; r.chi = 1.0 - r.chi; }       // the world beyond the rim is this one, mirrored in it
  r.chi = abs(r.chi - F.y); r.q = mob(U(2u * st), U(2u * st + 1u), F.x, c); r.q.z = clamp(r.q.z, -1e5, 1e5); return r;
}
fn seen_(q: vec3f, uc: f32) -> f32 { let CC = dot(q.xy, q.xy); let g = 1.0 - uc * uc * (CC - q.z * q.z); return abs(q.z) / sqrt(4.0 * uc * uc * CC + g * g); }       // how big a ring looks once it lies on the dome
fn tone(r: f32) -> f32 { return sat(log(max(1.15 * U(8u).x / r, 1.0)) / 5.0); }       // big rings sing low, small ones high
fn hue_(st: u32, r: Ring) -> f32 { let i = u32(r.kind) + 16u * u32(r.chi > 0.5); return U(68u + st * 8u + i / 4u)[i % 4u]; }       // each kind of ring has its own stone, and another one where the net is seen inside out
fn lean(h: f32, to: f32, k: f32) -> f32 { let d = to - h; return h + (d - round(d)) * k; }       // along the wheel of colours, the short way round
struct Bent { p: vec3f, n: vec3f, s: f32 };
// every ring is a hinge: the disc inside it swings up out of the plane and stays hung on the ring. It is a turn about a circle, so whatever circles lie in it stay circles, and touch where they touched
fn hinge(b: Bent, C: vec2f, r2: f32, k: f32) -> Bent {
  let q = vec3f(b.p.xy - C, b.p.z); let v = vec3f(k * q.xy, 1.0 - k * q.z); let L = dot(v, v); let f = (1.0 + k * k * r2) / L; let m = vec3f(b.n.xy, -b.n.z); var o: Bent; o.s = b.s * f; o.n = m - v * (2.0 * dot(v, m) / L);
  o.p = vec3f(C + q.xy * f, (k * (r2 - dot(q, q)) + q.z * (1.0 - k * k * r2)) / L); return o;
}
fn wave_(C: vec2f, uc: f32) -> f32 { let W0 = U(13u); let l = length(C - W0.xy); return swell(l / (1.0 + 0.6 * uc * l) * W0.z); }       // the beat runs outward from the middle
// how far a ring's disc has swung open just now. A great one swings a small way and a small one a long way, so all of them rise by a hand's breadth, and those at the hem lie still: the outline stays clean
fn swing(c: Ring, cr: f32, uc: f32) -> f32 {
  let H = U(31u); let X = U(65u); let rim = U(10u); let nb = note(tone(cr)); let fit = 1.0 - smoothstep(0.55, 1.0, cr / H.x); let hem = mix(smoothstep(0.03, 0.34, (rim.z - length(c.q.xy - rim.xy)) / rim.z), 1.0, X.w);
  let th = min(fit * (H.y + H.z * wave_(c.q.xy, uc) + H.w * nb * nb + U(29u).w * smoothstep(0.10, 0.35, tone(cr))), 1.5) * hem; return min(th, 2.0 * atan(X.z / max(cr, 1e-6))) * mix(-0.8, 1.0, c.chi);
}
fn world_(p: vec3f) -> vec3f { let q = vec3f(p.x, p.z, -p.y); return vec3f(dot(U(12u).xyz, q), dot(U(14u).xyz, q), dot(U(15u).xyz, q)); }
// Fine engraving throws the light back in two fans, like silk or an old record: along the lamp, across the grooves. r: which way is outward here, tw: how far the beat has turned the fans
fn fans(n: vec3f, v: vec3f, r: vec3f, tw: f32) -> f32 {
  let L = U(66u).xyz; let H = normalize(L + v); let hp = H - n * dot(H, n); let hl = length(hp) + 1e-4; let h0 = hp / hl; let h1 = h0 * cos(tw) + cross(n, h0) * sin(tw); let s = 1.0 - pow(dot(r, h1), 2.0); return exp(-s * hl * hl / (0.075 * hl * hl + 0.0012));
}
`;
const step = net_ + /* wgsl */`
struct Spot { p: vec3f, ct: f32, glow: f32, size: f32 };
fn pick(st: u32, u: f32, over: bool) -> Ring { let E = U(6u + st).x; return ring_(st, u32(min(floor(E * u * u * u), E - 1.0)), over); }
struct Bead { a: f32, r: f32, d: f32 };
// stones on a string, laid edge to edge. Come nearer and new small ones grow in between, so a string is never sand and never a row of boulders.  a: roughly where, want: how many go round, cn: how many grains there are for it
fn bead(a: f32, R: f32, want: f32, cn: f32) -> Bead {
  let L = log2(clamp(min(want, cn * 0.30), 8.0, 4e6)); let L0 = floor(L); let f = 0.5 * smoothstep(0.35, 1.0, L - L0); let M = exp2(L0 + 1.0); let j = round(a / TAU * M); let odd = abs(fract(j * 0.5) - 0.5) < 0.25; var o: Bead; o.a = j / M * TAU; o.r = PI * R * exp2(-L0) * select(1.0 - f, f, odd); o.d = cn / M; return o;
}
fn spot(st: u32, i: u32, kd: Kind) -> Spot {
  var o: Spot; let F = U(4u + st); let S = U(6u + st); let vw = U(8u); let cu = U(9u); let T_ = U(30u); let X0 = U(64u); let uc = cu.x; let id = i * 29u;       // F: turned over, colours swapped, how small the rings get, share of grains beyond the rim   S: how many rings, where they start, petals, how many grains each gets for the ones out of sight
  let over = hf(id + 1u) < F.w; var g = pick(st, hf(id), over); for (var t = 0u; t < 5u && (length(g.q.xy) - abs(g.q.z) > vw.w || abs(g.q.z) - length(g.q.xy) > vw.w || seen_(g.q, uc) < T_.y); t++) { g = pick(st, hf(id + 20u + t), over); }       // a grain whose ring is out of sight looks for another: fly in, and they all come with you
  let chi = g.chi; let C = g.q.xy; let R = abs(g.q.z); let cnt = G.time.w * select(1.0 - F.w, F.w, over) * S.w * (pow((g.k + 1.0) / S.x, 0.33333) - pow(g.k / S.x, 0.33333)); let VS = vw.x; let r3 = seen_(g.q, uc); let band = tone(r3); let b = note(band); let kk = wave_(C, uc); let Rp = r3 * X0.x;       // Rp: its size on the screen, in pixels of a picture 1440 lines high
  // round the ring. A ring far bigger than the picture keeps its grains on the part you can see
  let bt = min(1.0, vw.y / R); let v = hf(id + 2u) * 2.0 - 1.0; var a = v * PI; var stretch = 1.0; if (bt < 1.0) { let a0 = atan2(-C.y, -C.x); let t = tan(0.5 * (a - a0)); let tb = bt * t; stretch = bt * (1.0 + t * t) / (1.0 + tb * tb); a = a0 + 2.0 * atan(tb); }
  let p0 = C + R * vec2f(cos(a), sin(a)); let pu = X0.x / (1.0 + uc * uc * dot(p0, p0)); let ga = hf(id + 4u) * TAU; let gr = sqrt(-2.0 * log(max(hf(id + 3u), 1e-5))); let gx = gr * cos(ga); let gy = gr * sin(ga);
  let hem = f32(g.kind < 0.5 && F.w < 0.5 && chi < 0.5); let tube = X0.w * (1.0 - 0.45 * hem) * (6.0 * (1.0 - exp(-Rp / 330.0)) * smoothstep(16.0, 70.0, Rp) + 0.05) * (1.0 + 0.45 * b * b) / pu; let pitch = mix(1.35, 3.3, smoothstep(12.0, 420.0, Rp)); let around_ = TAU * R * pu / pitch; let cn = cnt / stretch;
  let part = hf(id + 5u); let sec = isSecond(i); var h: Bent; h.n = vec3f(0.0, 0.0, 1.0); h.s = 1.0; var ang = a; var rb = 0.0; var px = 0.0; var dup = 1.0; var shine = 1.0; var dc = 0.0; var on_disc = false; let open = sat(smoothstep(vw.z, vw.z * 3.0, r3 / VS) * (0.7 * kk + 0.45 * b * b) + 0.35 * cu.z) * (1.0 - smoothstep(0.25, 0.60, r3 / VS));
  var role = 0u; if (sec) { role = select(4u, 1u, part < 0.75); if (role == 1u && Rp < 26.0) { role = 0u; } } else if (part >= 0.56) { role = select(select(5u, 4u, part < 0.96), 3u, part < 0.66); }
  switch role {
    case 0u: {                                       // the ring itself: three strings of tiny stones, laid round each other like a rope
      let s = floor(hf(id + 6u) * 3.0) / 3.0 * TAU; let sh = mix(0.56, 0.187, smoothstep(16.0, 50.0, Rp)); let q = bead(a, R, around_, cn * sh); ang = q.a; rb = q.r; dup = q.d; let tn = 16.0 + 4.0 * g.kind; let l = log2(max(Rp / 130.0, 1.0)); let l0 = floor(l); let w0 = ang * tn * exp2(l0) + s + 2.0 * cu.y; let w1 = ang * tn * exp2(l0 + 1.0) + s + 2.0 * cu.y; let f = smoothstep(0.75, 1.0, l - l0); let w = mix(vec2f(cos(w0), sin(w0)), vec2f(cos(w1), sin(w1)), f);
      h.p = vec3f(C + (R + tube * w.x) * vec2f(cos(ang), sin(ang)), tube * w.y); dc = 0.05 * w.y; shine = 0.75 + 0.25 * w.y;
    }
    case 1u: {                                       // larger cut stones threaded through the middle of the rope
      let big_ = clamp(0.055 * Rp, 1.0, 3.9) * (1.0 - 0.4 * hem) * select(0.62, 1.0, fract(g.kind / 3.0) < 0.1); let q = bead(a, R, TAU * R * pu / (3.0 * big_), cn * 0.75 * G.gmix.x); ang = q.a; rb = min(q.r, big_ / pu) * smoothstep(26.0, 44.0, Rp); dup = q.d; h.p = vec3f(C + R * vec2f(cos(ang), sin(ang)), 0.0); dc = -0.10; shine = 1.3;
    }

    case 3u: {                                       // the lashes: grains the sound draws out of the ring, curling in toward its middle
      let m = 16.0; let j = floor(hf(id + 6u) * m); let w = (floor(pow(hf(id + 7u), 0.8) * 9.0) + 0.5) / 9.0; let t = open * w; let gather = smoothstep(0.02, 0.25, open); let dir = 1.0 - 2.0 * chi; ang = (j + 0.5) / m * TAU + dir * (cu.y + 0.35 * t); on_disc = true;
      h.p = vec3f(C + R * (1.0 - 0.20 * t) * vec2f(cos(ang), sin(ang)), R * 0.10 * t * t); px = 1.7 * (1.0 - 0.6 * w) * gather * smoothstep(24.0, 60.0, Rp); dup = cnt * 0.10 / (m * 9.0); shine = 1.1 - 0.5 * w; dc = 0.10 * w;
    }
    case 4u: {                                       // glitter strewn over the disc inside it: it only shows where the engraving throws the light at you
      var q = sqrt(hf(id + 6u)) * 0.96 * R * vec2f(cos(ga), sin(ga)); if (bt < 1.0) { q = 0.62 * vw.y * sqrt(hf(id + 6u)) * 1.6 * vec2f(cos(ga), sin(ga)) - C; } let rho = length(q) / R; ang = atan2(q.y, q.x); on_disc = true; h.p = vec3f(C + q, 0.0); px = (0.55 + 0.5 * hf(id + 7u)) * smoothstep(14.0, 40.0, Rp) * step(rho, 0.97) * smoothstep(0.10, 0.5, rho) * f32(g.q.z > 0.0); dc = 0.05 * (1.0 - rho); shine = -1.0;
    }
    default: { h.p = vec3f(C + (R + 0.9 * tube * gx) * vec2f(cos(a), sin(a)), 0.9 * tube * gy); px = 0.7 * smoothstep(40.0, 120.0, Rp); shine = 0.6; dup = cn * 0.04 / (0.12 * TAU * R * pu); }       // and a breath of loose dust
  }
  let flat_ = h.p.xy; var up = g.up; var hu = hue_(st, g); if (on_disc && g.q.z > 0.0) { h = hinge(h, C, R * R, tan(0.5 * swing(g, r3, uc)) / g.q.z); }
  for (var l = 0u; l < 9u && up > 0u; l++) { let c = ring_(st, up, over); let cr = seen_(c.q, uc); h = hinge(h, c.q.xy, c.q.z * c.q.z, tan(0.5 * swing(c, cr, uc)) / c.q.z); hu = lean(hu, hue_(st, c), U(67u).x * smoothstep(0.08, 0.30, cr / VS) * (1.0 - smoothstep(0.9, 1.8, cr / VS))); up = c.up; }       // one swings out, the next one in it swings in: a shell with a pleat for every ring. And whatever lies in a great ring takes on some of its colour
  h = hinge(h, vec2f(0.0), 0.0, uc);                 // and all of it lies on the great dome, which is the same turn once more
  let A = U(11u); let nw = world_(h.n); o.p = A.xyz + world_(h.p * A.w); let eye_ = normalize(G.camPos.xyz - o.p); let face = dot(nw, eye_); var d_: Bent; d_.p = vec3f(flat_, 0.0); d_.n = vec3f(0.0, 0.0, 1.0); d_.s = 1.0; d_ = hinge(d_, vec2f(0.0), 0.0, uc); let side = dot(world_(d_.n), eye_);       // the far side of the dome, seen through the near one, hangs back in the dark. A disc that only swings away on its hinge keeps most of its light
  // light: polished metal catches the lamp on two sides, its own note runs round it, the wave of the beat lights it
  let back_ = mix(U(29u).z, 1.0, smoothstep(-0.1, 0.45, side)); let small_ = smoothstep(T_.x, T_.x * 3.0, r3); let round_ = heard(band, abs(fract(ang / TAU + 0.25) - 0.5) * 1.4); let tw = pow(sat(sin(hf(id + 14u) * TAU + G.time.x * (0.5 + 1.6 * hf(id + 15u)) + dot(o.p, vec3f(17.0, 23.0, 11.0) * (0.6 + hf(id + 16u))))), 26.0);       // tw: each grain catches the light for a moment, in its own time
  if (shine < 0.0) { let f = fans(nw, eye_, normalize(world_(vec3f(cos(ang), sin(ang), 0.0))), 0.9 * kk * (1.0 - 2.0 * chi) + 0.3 * sin(cu.y)); o.glow = U(67u).y * (0.10 + 5.0 * tw * (0.5 + b)) * f * (0.7 + 0.9 * kk) * back_; px *= smoothstep(0.02, 0.25, f); }
  else { let sheen = 0.50 + 0.9 * pow(0.5 + 0.5 * cos(2.0 * (ang - 0.9)), 3.0); o.glow = cu.w * mix(0.16, 1.0, smoothstep(5.0, 120.0, Rp)) * sheen * shine * (0.75 + 0.7 * round_ * round_ + 0.7 * kk) * back_ * mix(0.6, 1.0, smoothstep(-0.2, 0.5, abs(face))) * (1.0 + (2.2 + 4.0 * U(13u).w * smoothstep(0.25, 0.6, band)) * tw); }       // the hat strikes sparks from the finest lace, each in the colour of its ring
  let need = 4.5 / max(dup, 1e-3); let wr = select(rb * h.s * A.w, px * A.w / X0.x, px > 0.0) * mix(0.20, 1.0, smoothstep(-0.32, 0.0, side)) * mix(0.62, 1.0, smoothstep(6.0, 40.0, Rp)); o.size = X0.z * wr / kd.r * smoothstep(0.0, 0.25, small_) * smoothstep(-0.10, 0.02, need - hf(id + 12u)); if (hem > 0.5) { o.size *= smoothstep(-0.30, 0.02, side); } if (small_ <= 0.0) { o.size = 0.0; }       // grains there is no room for on the string stay home
  o.glow *= small_; let ct = hu + dc * U(67u).z + 0.03 * cos(ang + 1.0) + 0.012 * gx + 0.03 * kk; o.ct = fract(ct + 1.0);
  if (F.w > 0.0) { let rim = U(10u); o.size *= 1.0 - rim.w * smoothstep(0.0, 0.004 * VS, length(flat_ - rim.xy) - rim.z); }       // nothing shows outside the rim
  return o;
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let T = U(28u); let h = hf(i * 29u + 9u); var s: Spot; var hop_ = false;       // T: how far the grains have changed over, how far last time, 1 if they fly there, how fast is a jump
  if (T.z < 0.5) { let now = h < T.x; s = spot(select(0u, 1u, now), i, k); hop_ = now != (h < T.y); }
  else { s = spot(0u, i, k); let z = spot(1u, i, k); let x = sat(T.x * 1.9 - 0.45 * h - 0.45 * sat(length(s.p.xz) / 1.5)); let e = x * x * x * (x * (x * 6.0 - 15.0) + 10.0); let up = 4.0 * e * (1.0 - e); s.p = mix(s.p, z.p, e) + vec3f(0.0, up * (0.08 + 0.35 * hf(i * 29u + 10u)) * (1.0 - 0.9 * smoothstep(0.7, 1.35, length(s.p.xz))), 0.0); s.ct = mix(s.ct, z.ct, e); s.glow = mix(s.glow, z.glow, e); s.size = mix(s.size, z.size, e); }
  let nv = (s.p - (*p).pos) / max(dt, 1e-3); if (T.w > 1e8) { (*p).vel = vec3f(0.0); } else if (first || hop_ || length(nv) > T.w) { (*p).vel = vec3f(0.0); if (!first) { (*p).age = 0.0; } } else { (*p).vel = nv * 0.16 * min(1.0, 0.16 * T.w / max(length(nv), 1e-4)); }
  (*p).pos = s.p; (*o).ct = s.ct; (*o).glow = s.glow; (*o).size = s.size;
}
`;

// ---- the discs: inside every ring that is big enough to see hangs a dark mirror, engraved like the case of an old watch. It is light only, painted behind the grains, exact to the pixel however near you come ----
const ND = NR * 4, SEG = 32;       // SEG: pieces a thread is laid in, each bent to the true circle in the pixel shader
const discHead = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> S0: array<vec4f>;
`;
const discStep = /* wgsl */`${discHead}
@group(1) @binding(1) var<storage,read_write> S1: array<vec4f>;
${net_}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= ${ND}u) { return; } let st = (i >> 1u) & 1u; let over = (i & 1u) == 1u; let k = i >> 2u; let T = U(28u); let F = U(4u + st); let S = U(6u + st); let vw = U(8u); let uc = U(9u).x; let X0 = U(64u); S1[i * 7u] = vec4f(0.0);
  var w = select(1.0 - T.x, T.x, st == 1u); if (T.z > 0.5) { w = select(1.0 - smoothstep(0.05, 0.40, T.x), smoothstep(0.62, 1.0, T.x), st == 1u); } if (over) { w *= sat(F.w * 2.0 - 0.0); }
  if (w <= 0.002 || f32(k) >= S.x) { return; } let r = ring_(st, k, over); let R = abs(r.q.z); let C = r.q.xy; let off = length(C); if (off - R > vw.w || R - off > vw.w) { return; }
  let cr = seen_(r.q, uc); let Rp = cr * X0.x; let see = mix(1.0, 0.34, smoothstep(110.0, 400.0, Rp)) * smoothstep(10.0, 52.0, Rp) * (1.0 - smoothstep(900.0, 2000.0, Rp)) * f32(k > 0u && r.q.z > 0.0); var pet = smoothstep(9.0, 24.0, Rp) * (1.0 - smoothstep(60.0, 200.0, R / vw.y)) * f32(r.fan.x != 0.0 && r.q.z > 0.0 && k > 0u); let thr = smoothstep(7.0, 26.0, Rp) * (1.0 - smoothstep(60.0, 160.0, R / vw.y)); if (see + thr + pet <= 0.0) { return; }
  var b: array<Bent, 8>; for (var j = 0u; j < 4u; j++) { let a = f32(j) * TAU / 3.0; b[j].p = vec3f(C + select(R, 0.0, j == 3u) * vec2f(cos(a), sin(a)), 0.0); b[j].n = vec3f(0.0, 0.0, 1.0); b[j].s = 1.0; }
  let rim = U(10u); let past_ = (distance(b[0].p.xy, rim.xy) + distance(b[1].p.xy, rim.xy) + distance(b[2].p.xy, rim.xy)) / 3.0; w *= 1.0 - rim.w * smoothstep(1.0005, 1.003, past_ / rim.z);       // nothing hangs outside the rim
  b[3] = hinge(b[3], C, R * R, tan(0.5 * swing(r, cr, uc)) / r.q.z); var np = 4u; var d0 = 1.0; var h2_ = 0.0; var few = vec2f(0.0); if (pet > 0.0) { let u = ring_(st, r.up, over); d0 = max(1.0 - R / u.q.z, 1e-3); h2_ = hue_(st, u) - hue_(st, r); np = 8u; let co = r.c.xy + vec2f(cos(r.fan.y), sin(r.fan.y)) * r.c.z; let nn = sin(PI / S.z); let lim = select(-F.z, F.z * ((1.0 - nn) / (1.0 + nn) + dot(co, co)), F.z > 0.0); let do_ = max(1.0 - r.c.z / u.c.z, 1e-3); few = vec2f(1.0 / do_, sqrt(max(r.c.z * do_ / lim, 0.0)) / do_ * sign(r.fan.w)); let pt = vec2f(cos(r.fan.y), sin(r.fan.y)) * r.c.z; let z5 = vec2f(1.0 + abs(r.fan.w), r.fan.z) * 0.5; let z7 = vec2f(1.0, r.fan.z) * 0.5; for (var j = 4u; j < 8u; j++) { var x = r.c.xy + cm(pt, array<vec2f, 4>(vec2f(1.0, 0.0), vec2f(1.0, 0.0) - z5 / dot(z5, z5), vec2f(-1.0, 0.0), vec2f(1.0, 0.0) - z7 / dot(z7, z7))[j - 4u]); if (over) { x /= dot(x, x); } b[j].p = vec3f(mob(U(2u * st), U(2u * st + 1u), F.x, vec3f(x, 0.0)).xy, 0.0); b[j].n = vec3f(0.0, 0.0, 1.0); b[j].s = 1.0; } b[5] = hinge(b[5], C, R * R, tan(0.5 * swing(r, cr, uc)) / R); }       // where its fan runs together, the next ring in it, the point across, and where a pearl touches it
  var up = r.up; var hu = hue_(st, r);
  for (var l = 0u; l < 9u && up > 0u; l++) { let c = ring_(st, up, over); let q = seen_(c.q, uc); let kc = tan(0.5 * swing(c, q, uc)) / c.q.z; for (var j = 0u; j < np; j++) { b[j] = hinge(b[j], c.q.xy, c.q.z * c.q.z, kc); } hu = lean(hu, hue_(st, c), U(67u).x * smoothstep(0.08, 0.30, q / vw.x) * (1.0 - smoothstep(0.9, 1.8, q / vw.x))); up = c.up; }
  let A = U(11u); var P: array<vec3f, 8>; for (var j = 0u; j < np; j++) { let z = hinge(b[j], vec2f(0.0), 0.0, uc); P[j] = A.xyz + world_(z.p * A.w); }
  var d_: Bent; d_.p = vec3f(C, 0.0); d_.n = vec3f(0.0, 0.0, 1.0); d_.s = 1.0; d_ = hinge(d_, vec2f(0.0), 0.0, uc); let side = dot(world_(d_.n), normalize(G.camPos.xyz - P[3]));
  let u = P[1] - P[0]; let v = P[2] - P[0]; let x = cross(u, v); let c3 = P[0] + (cross(x, u) * dot(v, v) + cross(v, x) * dot(u, u)) / max(2.0 * dot(x, x), 1e-30); let rr = distance(P[0], c3); var n = normalize(x); let q = (P[3] - c3) / rr; if (dot(q, n) < 0.0) { n = -n; } let z = max(dot(q, n), 1e-5); let ka = (1.0 - dot(q, q)) / z; let t = 2.0 / (ka + sqrt(ka * ka + 4.0));       // a disc on a dome is a piece of a ball: its ring, which way it bulges, and how much
  let near_ = 1.0 - smoothstep(0.50, 1.15, rr / max(distance(P[3], G.camPos.xyz), 1e-6) * G.camPos.w / G.res.y);       // one that fills the whole picture bows out: you are in it
  let nb = note(tone(cr)); let ax = (P[0] - c3) / rr; let to = A.xyz - c3; S1[i * 7u + 1u] = vec4f(n, t); S1[i * 7u + 2u] = vec4f(ax, fract(hu + 1.0)); S1[i * 7u + 4u] = vec4f(w * thr * mix(0.45, 1.0, smoothstep(20.0, 200.0, Rp)) * (0.7 + 0.5 * nb * nb), mix(0.70, 1.35, smoothstep(20.0, 420.0, Rp)), atan2(dot(to, cross(n, ax)), dot(to, ax)), min(1.0, vw.y * A.w / rr)); S1[i * 7u + 3u] = vec4f(w * see * near_ * mix(U(29u).z * 1.4, 1.0, smoothstep(-0.1, 0.45, side)) * (0.55 + 0.7 * nb * nb), wave_(C, uc), (1.0 - 2.0 * r.chi) * (1.0 + fract(lean(hu, hu + h2_, 0.4) + 2.0)), 8.0 + 2.0 * r.kind); S1[i * 7u + 5u] = vec4f(0.0); if (pet > 0.0) { let e2 = cross(n, ax); var g: array<vec2f, 4>; for (var j = 0u; j < 4u; j++) { let q = (P[4u + j] - c3) / rr; g[j] = vec2f(dot(q, ax), dot(q, e2)) / (1.0 + dot(q, n) * t); } let p0 = normalize(g[0]); let dl = (1.0 - dot(g[1], g[1])) / max(dot(g[1] - p0, g[1] - p0), 1e-9); let n0 = select(min(r.fan.x % 100.0 - 1.0, floor(max((Rp / 9.0 - 1.0) / d0, 0.0))) + 0.999, 1.0 + 0.999 * (1.0 - smoothstep(9.0, 24.0, Rp / (1.0 + d0))), r.fan.x < 0.0); let z1 = normalize(g[3]); let z0 = normalize(g[2]); S1[i * 7u + 6u] = vec4f(few.x, few.y, 2.0 * (z0.x * p0.y - z0.y * p0.x) / (max(dot(z0 - p0, z0 - p0), 1e-9) * dl), 2.0 * (z1.x * p0.y - z1.y * p0.x) / (max(dot(z1 - p0, z1 - p0), 1e-9) * dl)); S1[i * 7u + 5u] = vec4f(atan2(p0.y, p0.x), select(dl, -dl, abs(r.fan.x) > 99.0), n0, w * pet * mix(U(29u).z, 1.0, smoothstep(-0.1, 0.45, side))); }
  S1[i * 7u] = vec4f(c3, rr);
}
`;
const disc = /* wgsl */`${discHead}
@group(1) @binding(1) var<storage,read> S1: array<vec4f>;
override MIRROR = 0;
${net_}
struct V { @builtin(position) p: vec4f, @location(0) s: vec3f, @location(1) @interpolate(flat) a: vec4f, @location(2) @interpolate(flat) b: vec4f, @location(3) @interpolate(flat) c: vec4f, @location(4) @interpolate(flat) d: vec4f, @location(5) @interpolate(flat) e: vec4f, @location(6) @interpolate(flat) h: vec4f };
// the thread every ring is strung on: a fine polished wire. A turn about a circle leaves circles circles, so three points of a ring say where all of it lies
fn turn_(x: f32, h: vec4f) -> f32 { return h.z + 2.0 * atan(h.w * tan(clamp(PI * (x - 0.5), -1.5706, 1.5706))); }       // a ring far bigger than the picture has its pieces where you look
fn thread(vi: u32, ii: u32, a: vec4f, c: vec4f, e2: vec3f) -> V {
  var o: V; o.p = vec4f(2.0, 2.0, 2.0, 1.0); let h = S1[ii * 7u + 4u]; if (h.x <= 0.002) { return o; } let j = f32(vi / 6u); let q = array<vec2f, 6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0))[vi % 6u];
  let a0 = turn_(j / ${SEG}.0, h); let a1 = turn_((j + 1.0) / ${SEG}.0, h); let am = 0.5 * (a0 + a1); let ae = select(a0, a1, q.x > 0.5); let ro = c.xyz * cos(ae) + e2 * sin(ae); let tn = e2 * cos(ae) - c.xyz * sin(ae); let w = a.xyz + a.w * ro; let mid = a.xyz + a.w * (c.xyz * cos(am) + e2 * sin(am));
  let c0 = G.viewProj * vec4f(a.xyz + a.w * (c.xyz * cos(a0) + e2 * sin(a0)), 1.0); let c1 = G.viewProj * vec4f(a.xyz + a.w * (c.xyz * cos(a1) + e2 * sin(a1)), 1.0); let cm_ = G.viewProj * vec4f(mid, 1.0); if (min(cm_.w, min(c0.w, c1.w)) < G.lens2.y) { return o; }
  let hr = 0.5 * G.res.xy; let p0 = c0.xy / c0.w * hr; let p1 = c1.xy / c1.w * hr; let ch = (p1 - p0) / max(length(p1 - p0), 1e-4); let sag = dot(cm_.xy / cm_.w * hr - 0.5 * (p0 + p1), vec2f(-ch.y, ch.x)); let ce = select(c0, c1, q.x > 0.5); let dq = G.viewProj * vec4f(tn, 0.0); let tv = (dq.xy * ce.w - ce.xy * dq.w) * hr; let tl = tv / max(length(tv), 1e-9);
  let px = h.y * clamp(G.res.y / 1440.0, 0.6, 3.0); let v = q.y * (2.2 * px + 0.8 + abs(sag)); let at = select(p0, p1, q.x > 0.5) + vec2f(-tl.y, tl.x) * v; o.p = vec4f(at / hr, 1.0 - f32(2u * ii + 2u) * 5.9604645e-8, 1.0);
  let A = U(11u); let up = vec3f(U(12u).y, U(14u).y, U(15u).y); let eye_ = normalize(G.camPos.xyz - w); let side = dot(normalize(w - A.xyz + up * 0.5 * A.w / U(9u).x), eye_); let H = normalize(U(66u).xyz + eye_); let th = dot(tn, H); let shine = pow(max(1.0 - th * th, 0.0), 9.0);       // a bent wire catches the lamp in two places
  o.s = vec3f(q.x * 2.0 - 1.0, v, h.x * mix(U(29u).z, 1.0, smoothstep(-0.1, 0.45, side)) * mix(mix(0.05, 1.0, smoothstep(0.35, 1.0, U(29u).z)), 1.0, smoothstep(-0.28, 0.08, side)) * (0.30 + 1.5 * shine + 0.9 * S1[ii * 7u + 3u].y)); o.a = vec4f(sag, px, 0.0, -1.0); o.b = vec4f(mid, 0.0); o.c = c; o.d = vec4f(0.0); return o;
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  var o: V; o.p = vec4f(2.0, 2.0, 2.0, 1.0); let a = S1[ii * 7u]; if (a.w <= 0.0) { return o; } let b = S1[ii * 7u + 1u]; let c = S1[ii * 7u + 2u]; let e2 = cross(b.xyz, c.xyz); if (vi >= 6u) { return thread(vi - 6u, ii, a, c, e2); } if (S1[ii * 7u + 3u].x + S1[ii * 7u + 5u].w <= 0.0) { return o; } let wide = a.w * max(1.0, 0.5 * (b.w + 1.0 / b.w) * step(1.0, b.w)); var lo = vec2f(9.0); var hi = vec2f(-9.0);
  for (var k = 0u; k < 16u; k++) { let g = f32(k & 7u) * PI / 4.0; let w = a.xyz + (c.xyz * cos(g) + e2 * sin(g)) * wide * 1.0824 + b.xyz * a.w * b.w * f32(k >> 3u); let q = G.viewProj * vec4f(w, 1.0); if (q.w < G.lens2.y) { lo = vec2f(-1.0); hi = vec2f(1.0); break; } lo = min(lo, q.xy / q.w); hi = max(hi, q.xy / q.w); }       // the smallest upright box it fits in on the screen
  lo = max(lo, vec2f(-1.0)); hi = min(hi, vec2f(1.0)); if (any(lo >= hi)) { return o; } let q = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0))[vi]; o.s = vec3f(mix(lo, hi, q), U(6u + ((ii >> 1u) & 1u)).z); if (S1[ii * 7u + 5u].y < 0.0) { o.s.z = 2.0 * cos(PI / o.s.z); } else { o.s.z = 1.0 / cos(PI / o.s.z); } o.p = vec4f(o.s.xy, 1.0 - f32(2u * ii + 1u) * 5.9604645e-8, 1.0); o.a = a; o.b = b; o.c = c; o.d = S1[ii * 7u + 3u]; o.e = S1[ii * 7u + 5u]; o.h = S1[ii * 7u + 6u]; return o;       // it stands behind everything, each a hair before the last: light adds up and hides nothing
}
fn hair(ph: f32, N: f32, g: f32, w: f32) -> f32 { let sp = TAU / (N * g * w); let d = (0.5 - abs(fract(ph / TAU * N) - 0.5)) * sp; return mix(exp(-d * d * 1.15), min(1.65 / sp, 0.55), smoothstep(4.5, 1.8, sp)); }       // lines closer together than the screen can draw melt into an even shimmer
fn braid(rho: f32, th: f32, rc: f32, wide: f32, n: f32, w: f32, gap: f32) -> f32 {       // a woven band, as on a banknote or the case of an old watch: many waving threads, each a little further round than the last. Nearer, new ones appear between them
  let x = (rho - rc) / wide; if (abs(x) >= 1.0) { return 0.0; } let a = acos(x); let sn = max(sqrt(1.0 - x * x), 0.03); let g = sqrt(1.0 / (wide * wide * sn * sn) + n * n / (rho * rho)); let g0 = sqrt(1.0 / (wide * wide) + n * n / (rc * rc)); let l = log2(max(TAU / (g0 * w * gap), 3.0)); let l0 = floor(l); let N = exp2(l0); let f = smoothstep(0.25, 1.0, l - l0); let h = PI / N;
  return max(hair(a - th * n, N, g, w), hair(-a - th * n, N, g, w)) + f * max(hair(a - th * n + h, N, g, w), hair(-a - th * n + h, N, g, w));
}
// The inside of a fan, where ring lies in ring in ring for ever, all touching at one point. Seen from that point they are straight lines, evenly spaced, with a row of rings between every two: so it can be drawn to the pixel at any depth.
// q: how many rings in, how far along.  c: how much of a step one pixel is
fn petals(q: vec2f, T: f32, far: f32, c: f32, hu: f32, hv: f32, near_: f32, f: f32, deep: bool) -> vec3f {
  let big = 1.0 - smoothstep(0.025, 0.16, c); let wd = c * (1.0 + 0.7 * big); let i = floor(q.x + 0.5); let odd = abs(fract(i * 0.5)) > 0.25; let mean = min(2.2 * c, 0.5); let d = (q.x - i) / wd; let line = mix(exp(-d * d / 1.5), mean, smoothstep(0.16, 0.34, c)); let j = vec2f(floor(q.x), floor(q.y / T + 0.5)); let z = vec2f(fract(q.x), q.y - j.y * T); let y2 = 0.5 * T - abs(z.y); let r2 = T * T / 8.0; let x2 = select(z.x, 1.0 - z.x, select(fract((j.x + far) * 0.5) > 0.25, z.x > 0.5, r2 < 0.26)); let e = (length(vec2f(z.x - 0.5, z.y)) - 0.485) / wd; let e2 = (length(vec2f(x2 - r2, y2)) - r2 * 0.97) / wd; let pearl = mix(max(exp(-e * e / 0.9), exp(-e2 * e2 / 0.9)), 0.12, smoothstep(0.07, 0.16, c)) * (1.0 - smoothstep(0.2, 0.5, c)); let k = fract(0.5 * j.x + 0.381966 * j.y);
  return (ramp(select(hu, hv, odd)) * line * (1.1 + 1.3 * big) * f32(deep) + ramp(fract(hu + 0.22 * (k - 0.35) + 1.0)) * pearl * (0.45 + 0.65 * big)) * (0.42 + 0.8 * f + 0.7 * near_);
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  if (v.a.w < 0.0) { let d = (v.s.y - v.a.x * (1.0 - v.s.x * v.s.x)) / v.a.y; return vec4f(hush(ramp(v.c.w), v.b.xyz) * exp(-d * d) * v.s.z * U(67u).w * G.world.z, 0.0); }
  let rd = G.camF.xyz + G.camR.xyz * v.s.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * v.s.y * 0.5 * G.res.y / G.camPos.w; let ro = (G.camPos.xyz - v.a.xyz) / v.a.w; let n = v.b.xyz; let t = v.b.w; let e = 1.0 - t * t; let oz = dot(ro, n); let dz = dot(rd, n);
  let A = t * dot(rd, rd); let B = 2.0 * t * dot(ro, rd) + dz * e; let C = t * (dot(ro, ro) - 1.0) + oz * e; let D = B * B - 4.0 * A * C; if (D < 0.0) { discard; } let q = -0.5 * (B + select(-1.0, 1.0, B >= 0.0) * sqrt(D)); let l1 = C / q; let l2 = q / A; var l = min(l1, l2); var p = ro + rd * l; var z = dot(p, n); if (l <= 0.0 || z < -1e-4) { l = max(l1, l2); p = ro + rd * l; z = dot(p, n); if (l <= 0.0 || z < -1e-4) { discard; } }
  let e2 = cross(n, v.c.xyz); let m = vec2f(dot(p, v.c.xyz), dot(p, e2)) / (1.0 + z * t); let rho = length(m); if (rho > 1.0) { discard; } var fan_ = vec2f(0.0); let p0 = vec2f(cos(v.e.x), sin(v.e.x)); let mp = p0 - m; if (v.e.w > 0.0) { fan_ = vec2f(1.0 - rho * rho, 2.0 * (m.x * p0.y - m.y * p0.x)) / (dot(mp, mp) * abs(v.e.y)); } var few = 0.0; if (v.e.w > 0.0) { few = select(smoothstep(1.0, 1.35, length(vec2f(fan_.x + v.h.x, fan_.y - v.h.z)) / abs(v.h.y)), 1.0, fan_.x > floor(v.e.z)) * select(1.0, fract(v.e.z) / 0.999, fan_.x > floor(v.e.z)); fan_.y -= v.h.w; } if (v.d.x <= 0.0 && few <= 0.0) { discard; }       // few: here the list has no more rings
  let N = normalize(2.0 * t * p + e * n); let Vd = -normalize(rd); let w = l / G.camPos.w / (1.0 + z * t) / max(abs(dot(N, Vd)), 0.25); let rh = normalize(v.c.xyz * m.x + e2 * m.y);
  let turn = sign(v.d.z); let f = fans(N, Vd, rh, 0.9 * v.d.y * turn + 0.3 * sin(U(9u).y)); let ph = atan2(m.y, m.x); let hu = v.c.w; let sp = U(9u).y * turn; let nl = v.d.w; let gap = 12.0 * clamp(G.res.y / 1440.0, 0.45, 2.0);
  let b1 = braid(rho, ph + 0.10 * sp, 0.81, 0.125, nl * 2.0, w, gap); let b2 = braid(rho, ph - 0.16 * sp, 0.532, 0.168, nl, w, gap); let b3 = braid(rho, ph + 0.24 * sp, 0.215, 0.165, nl * 0.5, w, gap);       // three bands of lace, one within the other, turning against each other as the music goes on
  let near_ = v.d.y; let lit = 0.07 + 1.30 * f + 0.75 * near_; var c = ramp(fract(hu + 0.02)) * b1 * lit + ramp(fract(hu + 0.09)) * b2 * lit * 0.85 + ramp(fract(hu + 0.95)) * b3 * lit * 0.75 + ramp(hu) * (exp(-(1.0 - rho) * 11.0) * 0.09 * (0.4 + near_) + 0.02 * f * smoothstep(0.1, 0.7, rho));
  c *= v.d.x * U(65u).y; if (few > 0.0) { let g = normalize(cm(cj(p0), cm(mp, mp))); c = mix(c, petals(fan_, v.s.z, step(v.h.y, 0.0), w * 2.0 / (dot(mp, mp) * abs(v.e.y)), hu, abs(v.d.z) - 1.0, near_, fans(N, Vd, v.c.xyz * g.x + e2 * g.y, 0.9 * near_ * turn), fan_.x > floor(v.e.z)), v.e.w * few); }
  c = hush(c, v.a.xyz + p * v.a.w); return vec4f(max(c, vec3f(0.0)) * G.world.z, 0.0);
}
`;

// which stone each kind of ring is cut from: a place on the wheel of colours. The petals step round it by the golden angle, so neighbours never match; the rim and the heart are gold; seen inside out, each takes the colour across the wheel
const hues = (N, to, at) => { for (let c = 0; c < 2; c++) for (let k = 0; k < 16; k++) to[at + c * 16 + k] = (k < 2 ? 0.535 + 0.47 * c : 0.07 + (k - 2) * 0.381966 + 0.52 * c) % 1; };
const RAD = 1.5, NEAR = 0.16, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const HOME = [0, -0.06, 0], HOLD = { c: HOME, t: -1e9 };       // the middle to come back to when you roll out; far inside, that is simply where you are
const START = [6, 8, 5], NEXT = [6, 8, 5, 10, 7, 12, 4, 9];

export default {
  id: 9, key: 'indra', figure: true, fine: 4.6, label: 'Indra\u2019s Net', map, step, solids: [{ code: disc, step: discStep, data: () => new Float32Array(4), count: () => ND, state: ND * 112, verts: 6 + SEG * 6 }], floor: 2.0, far: 8, amount: 1.6, pool: false, build: async () => { await net(START[0]); (async () => { for (const n of NEXT) await net(n); })(); },
  aux: () => new Float32Array(65536),
  // the point of the dome the mouse is on, worked out rather than looked up: the discs are light only, and have no depth to be found by
  under(app, x, y) { const m = app.mem, s = m && m.ball; if (!s) return null; const c = app.cam, r = c.ray(x, y, innerWidth, innerHeight), l = Math.hypot(...r), d = r.map(v => v / l), e = c.eye.map((v, i) => v - s.c[i]), b = e[0] * d[0] + e[1] * d[1] + e[2] * d[2], D = b * b - e[0] ** 2 - e[1] ** 2 - e[2] ** 2 + s.r * s.r; if (D > 0) for (const t of [-b - Math.sqrt(D), -b + Math.sqrt(D)]) if (t > 0 && e[1] + d[1] * t >= s.y) return c.eye.map((v, i) => v + d[i] * t);
    let n = e.map((v, i) => v + d[i] * Math.max(-b, 0)); if (n[1] < s.y) { const h = Math.hypot(n[0], n[2]) || 1, w = Math.sqrt(Math.max(s.r * s.r - s.y * s.y, 0)); n = [n[0] / h * w, s.y, n[2] / h * w]; } const l2 = Math.hypot(...n) || 1; return n.map((v, i) => s.c[i] + v / l2 * s.r); },       // off the net, over the black, its nearest edge catches you
  place: { home: HOME, keep: w => HOLD.k > 1 ? { tgt: w.tgt.map((x, i) => (x - HOLD.b[i]) / HOLD.k), dist: w.dist / HOLD.k } : {}, get c() { return HOLD.cam?.held && performance.now() - HOLD.t < 500 ? HOLD.c : HOME; }, size: 1.62, floor: -20, near: [0.52, -0.02, 0.30], back: 11, big: [0, 1.0], bigDist: 4.6, bigFov: 34, views: { front: { pitch: 0.62, dist: 4.5, fov: 34 }, angle: { pitch: 0.98, dist: 5.4, fov: 34 }, top: { dist: 7.3, fov: 24 }, low: { pitch: 0.40, dist: 3.2, fov: 46 }, close: { pitch: 0.75, dist: 0.9 }, inside: { pitch: 0.55, dist: 0.22, fov: 46 } } },
  across: { 'over the middle': 3, 'the endless dive': 3, 'a room of light': 2, 'out of the deep': 1.5, 'rising over it': 1 },
  shots: [
    { name: 'whole', pitch: [0.9, 1.15], dist: [5.2, 5.8], fov: 34, blur: 0, w: 3 }, { name: 'above', pitch: [1.45, 1.57], dist: [7.0, 7.5], fov: 26, blur: 0, w: 3 }, { name: 'plate', pitch: [0.42, 0.62], dist: [4.4, 5.0], fov: 36, blur: 0, w: 2 }, { name: 'lace', pitch: [0.6, 0.95], dist: [1.4, 1.9], fov: 34, blur: 0, r: 0.6, w: 2 },
  ],
  films: [
    { name: 'the whole net', role: 'wide', secs: 14, w: 3, a: { pitch: 1.5708, dist: 8.1, fov: 24 }, b: { pitch: 1.5708, dist: 7.3, turn: 0.5 } },
    { name: 'rising over it', role: 'wide', secs: 14, w: 3, a: { pitch: 0.56, dist: 5.6, fov: 34 }, b: { pitch: 1.18, dist: 5.4, turn: 0.8 } },
    { name: 'out of the deep', deep: true, role: 'wide', secs: 16, w: 2, oneway: true, a: { pitch: 1.25, dist: 0.004, fov: 34, at: [0.17, 0, 0.11] }, b: { pitch: 1.0, dist: 5.8, turn: 0.9 } },
    { name: 'the endless dive', deep: true, role: 'close', secs: 18, w: 3, oneway: true, a: { pitch: 1.05, dist: 2.6, fov: 36, at: [0.45, 0, 0.30] }, b: { pitch: 1.18, dist: 0.0006, turn: 0.9 } },
    { name: 'lace', role: 'close', secs: 12, w: 2, a: { pitch: 0.80, dist: 1.45, fov: 34, at: [0.70, 0, 0.10] }, b: { pitch: 0.95, dist: 1.0, at: [0.20, 0, 0.50], turn: 0.5 } },
    { name: 'over the shells', role: 'close', secs: 12, w: 2, a: { pitch: 0.42, dist: 0.62, fov: 38, at: [0.52, 0, 0.12] }, b: { pitch: 0.55, dist: 0.46, at: [0.35, 0, 0.45], turn: 0.4 } },
    { name: 'a room of light', deep: true, role: 'close', secs: 12, w: 1.5, a: { pitch: 0.75, dist: 0.10, fov: 36, at: [0.30, 0, 0.62] }, b: { pitch: 1.0, dist: 0.035, turn: 0.6 } },
    { name: 'the globe', role: 'wide', secs: 14, w: 0, big: 3, a: { pitch: 0.30, dist: 5.3, fov: 34 }, b: { pitch: 0.80, dist: 4.5, turn: 0.9 } },
    { name: 'down the pole', role: 'wide', secs: 13, w: 0, big: 2, a: { pitch: 1.5708, dist: 7.2, fov: 24 }, b: { pitch: 1.5708, dist: 6.3, turn: 0.6 } },
    { name: 'over the middle', role: 'close', secs: 14, w: 0, a: { pitch: 1.45, dist: 2.2, fov: 34 }, b: { pitch: 1.12, dist: 1.35, turn: 0.6 } },
    { name: 'inside the globe', role: 'close', secs: 14, w: 0, big: 2, a: { pitch: -1.05, dist: 1.40, fov: 64, at: [0, 0.92, 0] }, b: { pitch: -0.75, dist: 1.25, turn: 1.1 } },
  ],
  tick(app, dt, f, E, m) {
    const Q = app.R.d.queue, aux = app.R.auxBuf, live = 1 - f.idle, B = app.audio.bands;
    if (!m.home) {
      const n0 = START[(((app.S?.scene ?? 24) % 3) + 3) % 3], n = NETS[n0] ? n0 : START[0]; Object.assign(m, { N: NETS[n], Nb: NETS[n], slot: 0, home: G_(ID, 0), Wa: word(ID, 0, 0), Wb: word(ID, 0, 0), out: [0, 0], top: [1, 1], see: [1, 1], sw: 1, was: 1, fly: 0, ph: 0, goal: 0, v: 0, gap: 0, head: 1.0, roll: 0, rollTo: 0, rollV: 0, z: 0, zTo: 0, zV: 0, k: 1, b: [0, 0, 0], u: 0.14, spin: 0, bs: new Float32Array(48), hist: new Float32Array(128), hn: 0, ha: 0, kx: 0, kv: 0, sx: 0, sv: 0, ht: 0, since: 0, turn: 0, nth: 0, quiet: 9, buf: new Float32Array(336) });
      for (const i of [0, 1]) { Q.writeBuffer(aux, i * CAP * 8, m.N.lists[i].a); Q.writeBuffer(aux, 272000 + i * NR * 16, m.N.lists[i].fan); }
    }
    let N = m.N; const pose = app.cam.pose || app.cam.cur, wide = soft((pose.dist / (app.cam.held ? m.k : 1) * Math.tan(pose.fov * Math.PI / 360) / RAD - 0.20) / 0.25), big = app.big.v * wide, burst = app.big.v * (1 - wide), on = app.big.on && big > 0, spring = (x, v, to, w, z, h) => { v += (w * w * (to - x) - 2 * z * w * v) * h; return [x + v * h, v]; };
    // the sound, made smooth: every note has weight, and the beat is a push, not a flash
    for (let i = 0; i < 48; i++) { const t = B[i] * live; m.bs[i] += (t - m.bs[i]) * (1 - Math.exp(-dt / (t > m.bs[i] ? 0.09 : 0.42))); }
    m.ha += dt * 60; while (m.ha >= 1) { m.ha--; [m.kx, m.kv] = spring(m.kx, m.kv, f.kick * live, 21, 0.9, 1 / 60); m.hn++; m.hist[m.hn & 127] = Math.max(0, m.kx * 1.55); [m.sx, m.sv] = spring(m.sx, m.sv, f.snare * live, 13, 0.95, 1 / 60); m.ht += ((f.hat || 0) * live - m.ht) * 0.25; }
    const hit = Math.max(E.kick, E.hit * 0.6); m.quiet = hit > 0.3 ? 0 : m.quiet + dt;

    // ---- travel: each clear beat pushes the net a part of the way to its next copy: off quickly, softly down again before the next one. The longer the wait, the further it goes; when the music stops it comes to rest exactly on a copy ----
    const calm = clamp((m.h ?? 1) / 0.55) ** 1.4, globe = on || big > 0.25 || m.z || m.zTo, land = (x, by = 1) => (Math.round(x / by) * by - x);
    if (!globe) { m.push = (m.push ?? 9) + dt; const beat = Math.max(E.kick, E.hit * 0.35); m.peak = Math.max((m.peak || 0) * Math.exp(-dt / 4), beat); if (beat > 0.35 && beat > 0.6 * m.peak && m.push > 0.38) { m.goal = Math.min(m.goal + 0.20 * Math.min(beat, 1) * clamp((m.push - 0.2) / 0.3) * calm, m.ph + 0.45); m.push = 0; } m.goal += dt * 0.02 * f.energy * Math.min(f.level, 1) * live * calm; if (m.quiet > 2.2 && calm > 0.6) m.goal += land(m.goal) * Math.min(1, dt * 1.6); } else m.goal += land(m.goal) * Math.min(1, dt * 5);
    const pair = app.spans?.() === 'pair' && app.cam2;       // a second camera looks at the same net: then it is laid out for both of them
    m.goal = m.ph + (m.goal - m.ph) * Math.min(1, 0.02 ** (dt * (1 - calm) * 4)); [m.ph, m.v] = spring(m.ph, m.v, m.goal, 7.5, 1, dt); m.v *= 0.02 ** (dt * (1 - calm) * 4);       // close up it hardly travels: what you came to look at stays
    if (globe && Math.abs(m.goal - m.ph) < 0.002 && Math.abs(land(m.goal)) < 0.002) { m.ph = m.goal = Math.round(m.goal); m.v = 0; }
    m.spin += dt * live * (0.10 + 0.9 * f.energy * f.level); m.head += dt * live * (0.12 * Math.sin(f.hue) + 0.05); m.snap = (m.snap ?? 9) + dt; m.crack = Math.max((m.crack || 0) * Math.exp(-dt / 4), E.snare); if (E.snare > 0.3 && E.snare > 0.6 * m.crack && m.snap > 0.38) { m.rollTo += Math.min(E.snare, 1) * 0.16 * clamp((m.snap - 0.2) / 0.3) * calm; m.snap = 0; } if (on) m.rollTo += dt * live * 0.25 * f.level; [m.roll, m.rollV] = spring(m.roll, m.rollV, m.rollTo, 7, 0.9, dt);
    const gapDir = j => { const c = ring(m.home, ...N.g[2 + N.n + j]); return Math.atan2(c[1], c[0]); }, slide = ph => { const a = Math.tanh(N.hop * ph / 2), t = m.dir, s = 1 / Math.sqrt(1 - a * a); return G_([s, 0, -a * Math.cos(t) * s, -a * Math.sin(t) * s, -a * Math.cos(t) * s, a * Math.sin(t) * s, s, 0], 0); };
    const choose = () => { let b = -9; for (let j = 0; j < N.n; j++) { const c = Math.cos(gapDir(j) + m.roll - m.head); if (c > b) { b = c; m.gap = j; } } m.dir = gapDir(m.gap); }; if (m.dir === undefined) choose();
    while (m.ph >= 1) { const I = N.I[2 + N.n + m.gap], P = join(join(slide(1), m.home), I), c = Math.atan2(P.m[1], P.m[0]) - Math.atan2(P.m[7], P.m[6]); m.home = G_(turnBy(c), P.f); for (const k of m.fly ? ['Wa'] : ['Wa', 'Wb']) m[k] = word(...unpack(join(I, m[k])), m[k].chi); m.ph -= 1; m.goal -= 1; choose(); }
    // a new part of the song: the sand gets up and settles as another net, with more petals or fewer
    m.since += dt * live; if (E.change || (m.since > 48 && hit > 0.5)) m.turn = 6; m.turn = Math.max(0, m.turn - dt); if (m.turn && !globe && !m.fly && m.sw >= 1 && m.top[0] && m.top[1] && !m.near && m.since > 9) { let L; for (let i = 0; i < 9 && !L; i++) { const c = NETS[NEXT[(m.nth + i) % NEXT.length]]; if (c && c !== N) { L = c; m.nth += i + 1; } }
      if (L) { const o = m.slot ^ 1; for (const i of [0, 1]) { Q.writeBuffer(aux, (o * 2 + i) * CAP * 8, L.lists[i].a); Q.writeBuffer(aux, 272000 + (o * 2 + i) * NR * 16, L.lists[i].fan); } m.Nb = L; m.Wb = word(ID, 0, 0); m.fly = 1; m.sw = m.was = 0; m.since = m.turn = 0; } }
    // in the great moment it dives through the middle instead, ring after ring, for as long as the music carries it
    if (on && big > 0.35 && !m.fly) { if (hit > 0.3) m.zTo += 0.45 * hit; m.zTo += dt * live * 0.22 * f.energy * f.level; } else if (m.zTo) { m.zTo += land(m.zTo, 2) * Math.min(1, dt * 2.5 * calm); m.zTo = m.z + (m.zTo - m.z) * 0.02 ** (dt * (1 - calm) * 4); } [m.z, m.zV] = spring(m.z, m.zV, m.zTo, 4.5, 1, dt); const s_ = 1 / N.q;
    if (!on && m.zTo && Math.abs(land(m.zTo, 2)) < 0.001 && Math.abs(m.z - m.zTo) < 0.001 && m.ph === 0) { const G = G_(growBy(s_ ** Math.round(m.zTo)), 0); for (const k of ['Wa', 'Wb']) m[k] = word(...unpack(join(G, m[k])), m[k].chi); m.z = m.zTo = m.zV = 0; }
    let Mb = G_(turnBy(m.roll), 0), M = join(Mb, join(slide(Math.max(m.ph, -0.2)), m.home)), Mo = join(Mb, join(slide(Math.max(m.ph + clamp(m.v * 0.12, 0, 0.3), -0.2)), m.home)); if (m.z) { M = join(G_(growBy(s_ ** m.z), 0), M); Mo = M; }       // where it is, and where it is about to be

    // ---- its shape: flat from straight above, a dome when you stand beside it, a whole globe in the great moment ----
    const cam = app.cam, q = cam.pose || cam.cur, stand = 1 - soft((Math.abs(q.pitch) - 0.25) / 1.05), lean = mix(0.13, 0.98, stand), P0 = m.p0, now = { d: cam.held ? q.dist / m.k : q.dist, t: q.tgt.map((x, i) => cam.held ? (x - m.b[i]) / m.k : x), p: q.pitch, h: cam.held };
    const cut_ = !P0 || (!now.h && !P0.h && (Math.abs(Math.log(now.d / P0.d)) > 0.35 || Math.hypot(...now.t.map((x, i) => x - P0.t[i])) > 0.5 * now.d + 0.02 || Math.abs(now.p - P0.p) > 0.25)) || (globalThis.host?.job && m.cur !== cam.cur); m.p0 = now;       // the picture cuts to another place: be there at once, whole and lit
    if (cut_) { m.u = lean; if (now.d < 0.8) { m.goal = m.ph; m.v = m.rollV = 0; m.rollTo = m.roll; } } else m.u += (lean - m.u) * Math.min(1, dt * 3) * soft((now.d - 0.35) / 0.8);       // near by, the curve holds still
    const u = mix(m.u, 1.0, soft(big)), rad = RAD * (1 + u * u) / (1 + 0.10 * u) * mix(1, 0.77, soft(big)), Rs = rad / (2 * u), low = mix(rad * u / (1 + u * u) * (0.75 + 0.12 * soft((Math.abs(q.pitch) - 0.40) / 0.22)), Rs - 0.09, soft(big)), drop = [0, low, 0], heart = [0, low - Rs, 0];

    // ---- the camera, and flying in for ever: past a certain nearness it is the net that grows, not the camera that moves ----
    const off = (p, d) => { for (let i = 0; i < 3; i++) p[i] += d[i]; }, inWorld = p => p.map((x, i) => (x - m.b[i]) / m.k);
    const apart = (p, o) => Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]), home_ = () => { m.k = 1; m.b = [0, 0, 0]; }, plain = c => { c.tgt = inWorld(c.tgt); c.dist = Math.max(c.dist / m.k, 0.02); };
    if (!cam.held) { if (m.k > 1) { if (m.hand) plain(cam.cur); if (cam.gl && cam.gl !== m.gl) plain(cam.gl.from); if (m.hand) { plain(q); cam.eye = inWorld(cam.eye); } } home_(); m.hand = 0; m.gl = cam.gl; }
    else { if (m.k > 1) { if (m.cur !== cam.cur && (m.hand || apart(cam.cur.tgt, m.aim) > 1)) home_(); else if (cam.asked === cam.want) { cam.want.tgt = cam.want.tgt.map((x, i) => x * m.k + m.b[i]); cam.want.dist *= m.k; } } m.hand = 1; } m.cur = cam.cur; cam.asked = null;
    // near by, what you look at is a point of the net itself, wherever its curve goes
    const onto = (p, by) => { const X = inWorld(p).map((x, i) => x - heart[i]), l = Math.hypot(...X) || 1; return X.map(x => x / l * (Rs - l) * m.k * by); }, near = d => 1 - soft((d / m.k - 0.7) / 0.9);
    if (cam.held) off(cam.want.tgt, onto(cam.want.tgt, near(cam.want.dist))); { const d = onto(q.tgt, near(q.dist)); if (cam.held) off(cam.cur.tgt, d); off(q.tgt, d); off(cam.eye, d); }
    if (cam.held) { const k = pair ? 1 : clamp(m.k * NEAR / cam.cur.dist, 1, 1e11), s = k / m.k; if (s !== 1) { const T = [...cam.cur.tgt], by = p => { for (let i = 0; i < 3; i++) p[i] = T[i] + (p[i] - T[i]) * s; }; for (const p of [m.b, cam.want.tgt, q.tgt, cam.eye]) by(p); for (const c of [cam.cur, cam.want, q]) c.dist *= s; cam.focus *= s; m.k = k; } if (m.k === 1 && m.b.some(x => x)) { const d = m.b.map(x => -x); for (const p of [cam.cur.tgt, cam.want.tgt, q.tgt, cam.eye]) off(p, d); m.b = [0, 0, 0]; } }
    else if (q.dist < NEAR && !pair) { m.k = NEAR / q.dist; const T = [...q.tgt]; m.b = T.map(x => x * (1 - m.k)); cam.eye = cam.eye.map((x, i) => T[i] + (x - T[i]) * m.k); q.dist = NEAR; } m.aim = [...q.tgt]; if (pair && cam.held && cam.want.dist < 0.012) cam.want.dist = 0.012;
    cam.near = clamp(q.dist * 0.04, 0.0015, 0.02); HOLD.t = performance.now(); HOLD.cam = cam; HOLD.k = m.k; HOLD.b = m.b; HOLD.c = m.k > 1 ? [...cam.cur.tgt] : HOME;
    const X = inWorld(q.tgt).map((x, i) => x - heart[i]), Xl = Math.hypot(...X) || 1; let dn = X.map(x => x / Xl), far = q.dist / m.k; if (near(q.dist) < 0.99) { const e = inWorld(cam.eye).map((x, i) => x - heart[i]), d = cam.f, bb = e[0] * d[0] + e[1] * d[1] + e[2] * d[2], D = bb * bb - e[0] ** 2 - e[1] ** 2 - e[2] ** 2 + Rs * Rs, S = Math.sqrt(D), front = -bb - S;
      // Looking up through the open rim, the nearer sphere crossing can lie on the missing half.
      const t = front > 0 && (d[1] <= 0 || big >= 1 / 3 || e[1] + d[1] * front >= Rs * (1 - u * u) / (1 + u * u)) ? front : -bb + S;
      if (D > 0 && t > 0) { far = t; dn = e.map((x, i) => (x + d[i] * t) / Rs); } else if (dn[1] < -0.5) dn = [0, 1, 0]; }
    let h = Math.max(far * Math.tan(q.fov * Math.PI / 360) / rad, 0.4 * soft(big)), h2 = h; if (pair && pair.pose) { const p = pair.pose, d = onto(p.tgt, near(p.dist)); off(p.tgt, d); off(pair.eye, d); pair.near = clamp(p.dist * 0.04, 0.0015, 0.02); h2 = p.dist * Math.tan(p.fov * Math.PI / 360) / rad; const lo = Math.min(h, h2); h = clamp(Math.sqrt(h * h2), 0.42, 1.1); h2 = lo; dn = [0, 1, 0]; }
    const za = [dn[0] / (1 + dn[1]) / u, -dn[2] / (1 + dn[1]) / u], hv = h * m.k, mu = 1 / Math.sqrt(1 + u * u * (za[0] ** 2 + za[1] ** 2)), toView = join(G_(growBy(m.k), 0), G_([mu, 0, -za[0] * mu, -za[1] * mu, u * u * za[0] * mu, -u * u * za[1] * mu, mu, 0], 0));
    M = join(toView, M); Mo = join(toView, Mo); Mb = join(toView, Mb); m.near = h < (m.near ? 0.5 : 0.4) && !on && big < 0.05 && !m.fly && !pair; m.h = h2; m.ball = { c: heart.map((x, i) => x * m.k + m.b[i]), r: Rs * m.k, y: (1 - u * u) / (1 + u * u) * Rs * m.k - 1e-6 };

    // the same net can be written down from any of its rings: keep to the one that is around you, so there is always as much inside as outside
    const isTop = W => { const r = ring(W, 0, 0, 1); return Math.hypot(r[0], r[1]) + Math.abs(Math.abs(r[2]) - 1) < 1e-5; }, all = m.near || !!m.z;
    const reduce = W0 => { let W = W0, n = 0; if (!all && !isTop(W)) { W = word(ID, 0, 0); n = 1; } for (; n < 300; n++) { const P = join(Mo, W), p = m.near ? back(P, 0, 0, Math.max(hv, 1e-9)) : back(P, ...at0, all ? hv0 : 0), top = isTop(W) && !m.z; let pick = -1, bv = all && p[2] < 0.05 ? 0.9999 : 0.93; for (let j = 0; j < N.g.length; j++) { if (!all && (j < 2 + N.n || j >= 2 + 2 * N.n) || !j && top) continue; const c = N.g[j], d = ((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + p[2] ** 2) / (c[2] * c[2]), v = j ? d : 1 / d; if (v < bv) { bv = v; pick = j; } } if (pick < 0) break; W = word(...unpack(join(W, N.I[pick])), W.chi ^ (pick < 2 + N.n ? 1 : 0)); } return W; };
    const c0 = back(toView, 0, 0, 0), o0 = ring(toView, 0, 0, 1e-4), at0 = [o0[0], o0[1]], hv0 = Math.abs(o0[2]) * 1e4;       // where the middle of the whole figure is, seen from here
    const rush = Math.abs(Math.log(h / (m.hv || h))) / Math.max(app.dt0, 1e-3); m.rush = Math.max(rush, (m.rush || 0) * Math.exp(-app.dt0 * 6)); m.was = m.sw; m.sw = Math.min(1, m.sw + (m.fly ? dt / 2.6 : Math.max(2 * dt, Math.abs(m.v) * 3.2 * dt, Math.abs(m.zV) * 2 * dt, m.rush > 1.5 ? m.rush * 1.6 * app.dt0 : 0)));       // the faster it travels, or the hand on the wheel, the sooner the next root takes over
    const jump = cut_ || Math.abs(Math.log(h / (m.hv || h))) > 0.35 || Math.hypot(za[0] - (m.za || za)[0], za[1] - (m.za || za)[1]) > 0.5 * h + 0.02; m.hv = h; m.za = za; if (jump && !m.fly) m.sw = m.was = 1;       // the camera was put somewhere else at once: so are the grains
    if (m.was >= 1) { if (m.fly) { m.fly = 0; m.N = N = m.Nb; m.slot ^= 1; m.home = G_(ID, 0); m.ph = m.goal = m.v = 0; m.dir = undefined; M = Mo = Mb; } m.Wa = m.Wb; m.top[0] = m.top[1]; m.see[0] = m.see[1]; const W = reduce(m.Wa); if (W !== m.Wa) { m.Wb = W; m.sw = m.was = jump ? 1 : 0; if (jump) { m.Wa = W; m.see = [1, 1]; } } m.top[1] = isTop(m.Wb) && !m.z ? 1 : 0; }

    // ---- what the grains need to know ----
    const U = m.buf, set = (i, ...v) => U.set(v, i * 4), Pa = join(M, m.Wa), Pb = join(m.fly ? Mb : M, m.Wb), reach = m.near ? hv * (2.6 + 1.2 / Math.max(0.25, Math.abs(cam.f[0] * dn[0] + cam.f[1] * dn[1] + cam.f[2] * dn[2]))) : 1e6; U.set(Pa.m, 0); U.set(Pb.m, 8);
    const VS = Math.min(1, Math.max(hv * 0.9, 1e-4)), cut = mix(0.012, 0.0042, soft((hv - 0.05) / 0.35)) * VS, uk = u / m.k, gb = soft(big), out = s => m.top[s] ? 0.5 * soft(big) : 0.4, share = (P, L, o, s) => { let c = 0; for (let i = 0; i < 160; i++) { const k = Math.min(L.E - 1, Math.floor(L.E * ((i + 0.5) / 160) ** 3)) * 3; let x = L.data[k], y = L.data[k + 1], r = L.data[k + 2]; if ((i * 0.618) % 1 < o) { const z = 1 / (x * x + y * y - r * r); x *= z; y *= z; r *= z; } const t = ring(P, x, y, r); if (Math.abs(Math.hypot(t[0], t[1]) - Math.abs(t[2])) <= reach && Math.abs(t[2]) / (1 + uk * uk * (t[0] * t[0] + t[1] * t[1])) > cut * 1.5) c += 1 / 160; } c = Math.max(c, 0.004); m.see[s] += (c - m.see[s]) * (m.see[s] === 1 ? 1 : Math.min(1, dt * 6 + app.dt0 * m.rush * 3)); c = m.see[s]; return (1 - (1 - c) ** 6) / c; }, Lb = m.fly ? m.Nb : N;
    const rm = ring(toView, 0, 0, 1), w0 = m.near ? [0, 0] : at0;
    set(4, Pa.f, m.Wa.chi, N.lists[m.top[0] ? 0 : 1].lim, out(0)); set(5, Pb.f, m.Wb.chi, Lb.lists[m.top[1] ? 0 : 1].lim, out(1)); for (const [s, L, P, pair] of [[0, N, Pa, m.slot], [1, Lb, Pb, m.fly ? m.slot ^ 1 : m.slot]]) { const w = m.top[s] ? 0 : 1; set(6 + s, L.lists[w].E, (pair * 2 + w) * CAP / 2, L.n, share(P, L.lists[w], out(s), s)); }
    set(8, VS, Math.max(2 * hv, 0.3 * VS), 0.03, reach); set(9, uk, m.spin, gb, mix(mix(2.6, 1.6, soft((hv - 0.1) / 0.6)), 5.2, gb) * (1 + 0.8 * f.idle)); { const x = Math.min(hv, 1 / uk), to = m.near ? 0.94 * x / (1 + uk * uk * x * x) : Math.min(hv, 0.5 / uk, 1); m.hx = m.hx === undefined || jump || to < m.hx * 0.4 ? to : m.hx + (to - m.hx) * Math.min(1, dt * 7); }       // no ring big enough to hold you may swing, or writing the net down from its other side would move it
    set(31, m.hx, mix(0.28, 0.42, gb) + 0.55 * soft(burst), mix(0.8, 0.6, gb), mix(0.7, 0.6, gb)); set(10, rm[0], rm[1], Math.abs(rm[2]), rm[2] > 0 ? 1 - soft(big * 3) : 0);
    const S0 = dn.map((x, i) => (heart[i] + Rs * x) * m.k + m.b[i]), [x, y, z] = dn, w = 1 / Math.max(1 + y, 1e-6); set(11, ...S0, rad); set(12, 1 - x * x * w, x, -x * z * w, 0); set(14, -x, y, -z, 0); set(15, -x * z * w, z, 1 - z * z * w, 0);
    set(13, ...w0, 0.30 / Math.max(VS, 1e-4), m.ht); set(28, m.sw, m.was, m.fly, jump && !m.fly ? 1e9 : clamp(hv * 28, 1.2, 34) + 1.6 * Math.hypot(...S0.map((x, i) => x - (m.S0 || S0)[i])) / Math.max(dt, 1e-3)); m.S0 = S0; set(29, m.hn - 1 + m.ha, mix(0, 0.58, soft((hv - 0.08) / 0.5)) * (1 - gb), mix(mix(mix(0.3, 0.20, soft(u * 1.3 - 0.3)), 0.14, gb), 1, soft((1.06 - Math.hypot(...inWorld(cam.eye).map((x, i) => x - heart[i])) / Rs) * 5)), Math.max(0, m.sx) * 0.55); set(30, cut, cut * 1.5, mix(mix(0.0105, 0.0055, soft(hv / 0.5)), 0.0070, gb), mix(0.5, 1, soft(hv / 0.45)) * (1 - 0.35 * gb)); set(64, 720 / hv, hv, app.S.size, 1); set(65, 1, 0.45, mix(0.06, 0.05, gb), gb); { const a = 0.5 + 0.35 * m.spin; set(66, 0.62 * Math.sin(a), 0.74, 0.62 * Math.cos(a), 0); } set(67, 0.5, 1, 1, 1.7); hues(N, U, 68 * 4); hues(Lb, U, 76 * 4); U.set(m.bs, 64); U.set(m.hist, 128); Q.writeBuffer(aux, 16000 * 16, U);
    return { water: null, sky: 0, sun: [0.3, 0.9, 0.35], vbox: [0, -40, 0, 0.5], fog: [0, 0, 0, 0], fogC: [0, 0, 0, 0], wave: { throw: 0, light: 0 }, powder: 0, beads: 0.35, motes: 0.3, grain: 1.7 * rad * hv / 720 / (0.00118 * Math.pow(2.5 / Math.max(app.S.count, 0.2), 0.25)), bright: 0.036, key: mix(0.3, 0.14, soft(hv / 0.6)), rim: mix(0.4, 0.2, soft(hv / 0.6)), bloom: 0.55, dark: 0 };
  },
  scenes: [['Indra\u2019s Net', 'ink', 'nebula', 'diamond', 0.05, 'indra'], ['The Golden Net', 'ink', 'nebula', 'diamond', 0.05, 'byzantine'], ['Moonlit Pearls', 'ink', 'nebula', 'diamond', 0.07, 'pearls']],
};
