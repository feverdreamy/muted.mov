// The endless mandala. One rule, for ever: a rosette is a heart and a ring of petals, and every heart and every petal is again a rosette.
const RW = 2, SLOTS = 1790, BLOCKS = 20480, HIST = 64, DISC = 320, BT = 512, ND = 5632, T0 = 7, T1 = 11, NC = 11, HEART = 0.80;
const map = /* wgsl */`
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
fn sky(d: vec3f) -> vec3f { return vec3f(0.0); }
`;
const step = /* wgsl */`
const RW = ${RW}.0; const HIST = ${HIST}u; const DISC = ${DISC}u; const BT = ${BT}u; const ND = ${ND}u;
struct Ros { p: vec2f, s: f32, a: f32, y: f32, g: vec2f, c: f32, n: f32, lev: f32, hue: f32, r: vec2f, q: f32, k: f32, code: f32 };       // one rosette: where, how big, how far turned, how high, which way it leans, how big its heart is, how many petals
struct Mot { l: vec2f, h: f32, ct: f32, gl: f32, sz: f32 };
var<private> VIS: u32 = 0u;                             // which petals can be seen, when only some of them can
var<private> NEAR: f32 = 0.0; var<private> WIDE: f32 = 0.0; var<private> SETR: f32 = 0.0;       // seen from near the petals behind are set in rows as well: how near, how many pixels wide, how large the stone
var<private> CALM: f32 = 1.0;                           // 1 for a rosette you see from outside, 0 for one you are deep inside of
var<private> DT: f32 = 1.0;                             // 0 to 1: is there room for the fine lines
fn sig(ago: f32) -> vec4f { let x = G.clock.x - clamp(ago, 0.0, 4.0) * 60.0; let i = floor(x); return mix(aux[HIST + u32(i32(i) & 255)], aux[HIST + u32((i32(i) + 1) & 255)], x - i); }
fn hum(lev: f32) -> f32 { let l = u32(lev) & 7u; return aux[4u + (l >> 2u)][l & 3u]; }
fn heartOf(n: f32, lev: f32, k: f32) -> f32 { return (0.20 + 0.0165 * n) * (1.0 + G.wA.z + 0.16 * hum(lev) + 0.30 * k); }
fn late(r: vec2f) -> f32 { return length(r) * 0.34; }
fn geo(n: f32, c: f32) -> vec4f { let A = (0.93 - c) * 0.5; let d = (0.93 + c) * 0.5; let w = min(A, d * sin(PI / n) * G.wA.y); return vec4f(d, A, w, G.wA.x * w); }       // how far out a petal sits, half its length, half its width, and the round window in it
fn rise(r: f32, d: f32) -> f32 { return 0.05 * smoothstep(0.3, 1.0, r) + 0.06 * (1.0 - smoothstep(0.0, 0.5, abs(r - d))); }       // the relief of a rosette: its petals stand a little higher
fn small(e: vec4f, c: f32) -> vec2f { return vec2f(min(0.36 * e.z, (1.015 - e.x - e.w) * 0.42), min(0.30 * e.z, (e.x - e.w - c) * 0.42)); }       // the two little rosettes above and below the window
fn side(e: vec4f, n: f32) -> f32 { let z = (0.875 - e.x) / e.y; return 0.80 * max(min(0.875 * sin(PI / n) - e.z * sqrt(max(1.0 - z * z, 0.0)), 0.14), 0.01); }       // the one between two petals
fn jew(h: f32) -> f32 { return 0.27 + 0.73 * abs(2.0 * fract(h) - 1.0); }
fn ogee(psi: f32, tip: f32) -> f32 { let a = abs(psi); let t = max(1.0 - a / G.wB.z, 0.0); let b = max(1.0 - (PI - a) / 0.9, 0.0); return 1.0 + tip * t * t + G.wB.w * b * b; }
fn edge(e: vec4f, tip: f32, psi: f32, k: f32) -> vec2f { let o = ogee(psi, tip) * k; return vec2f(e.x + e.y * o * cos(psi), e.z * o * sin(psi)); }
fn tipOf(e: vec4f) -> f32 { return (1.015 - e.x - e.y) / e.y; }
// A petal need not be a whole one: while the figure grows into another of its family, new petals open between the old ones. For each petal: which way it points, how much of it is there, the gap after it, how far it is to the next.
fn hd(code: f32) -> u32 { let k = u32(code); return select(select(k - 3u, 4u, k == 8u), k, k < 2u); }
fn pet(code: f32, j: f32) -> vec4f { if (code > 1.5) { let s = TAU / code; return vec4f(j * s, 1.0, (j + 0.5) * s, s); } return aux[8u + u32(code) * 16u + (u32(j) & 15u)]; }
fn slot(code: f32, k: f32) -> f32 { if (code > 1.5) { return k; } let q = u32(k) & 15u; return aux[50u + u32(code) * 4u + (q >> 2u)][q & 3u]; }
fn many(cls: u32) -> f32 { return select(select(select(1.0, 2.0, cls == 4u), 12.0, cls == 7u), 4.0, cls == 9u); }       // how many of a kind each petal has
fn medal(e: vec4f, i: f32) -> vec3f { let sd = select(-1.0, 1.0, i < 6.0); let k = i - select(6.0, 0.0, i < 6.0); let psi = sd * (0.62 + 0.36 * k); let A = edge(e, tipOf(e), psi, 0.95); let B = vec2f(e.x + e.w * 1.10 * cos(psi), e.w * 1.10 * sin(psi)); return vec3f(mix(B, A, 0.5), 0.33 * length(A - B)); }       // medallions in the enamel of each petal
fn inMedal(e: vec4f, l: vec2f, psi: f32) -> bool { let k = clamp(round((abs(psi) - 0.62) / 0.36), 0.0, 5.0); for (var d = -1.0; d < 1.5; d += 1.0) { let m = medal(e, clamp(k + d, 0.0, 5.0) + select(6.0, 0.0, psi > 0.0)); if (length(l - m.xy) < m.z * 1.03) { return true; } } return false; }
fn turnBy(a: f32, v: vec2f) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * v.x - s * v.y, s * v.x + c * v.y); }
fn kid(R: Ros, cls: u32, j: f32) -> Ros {
  let dh = select(1.0, 0.55, R.lev > 0.5);   var K = R; let e = geo(R.n, R.c); let st = TAU / R.n; K.lev = R.lev + 1.0; if ((cls == 3u || cls == 9u) && R.lev > 0.5) { K.lev = floor(R.lev) + 1.4; } let sg = 1.0 - 2.0 * f32(u32(K.lev) & 1u); var at = vec2f(0.0); var s = 1.0; var S0 = sig(late(R.r)); S0.w *= CALM;
  if (cls == 1u) { s = R.c * ${HEART}; K.a = R.a + st * 0.5 + sg * S0.z * st; K.y = R.y + R.s * (0.06 + 0.12 * R.k); K.hue = R.hue + 0.09 * dh; }
  else {
    let mu = many(cls); let pq = u32(j + 0.5) / u32(mu); let i = j - f32(pq) * mu; let p = pet(R.code, f32(pq)); var th = p.x; var u = vec2f(cos(th), sin(th)); let wt = p.y; K.code = 6.0;
    if (cls == 2u) { at = u * e.x; s = e.w * 0.90 * wt; K.code = select(select(select(8.0, 6.0, R.code == 8.0), 6.0, R.code == 1.0), 1.0, R.code == 0.0); K.hue = R.hue + 0.38 * dh; K.y = R.s * (0.010 + 0.045 * R.k); }
    else if (cls == 7u) { let q = medal(e, i); at = turnBy(th, vec2f(e.x + (q.x - e.x) * wt, q.y * wt)); s = q.z * (0.90 + 0.16 * S0.w) * wt; K.hue = R.hue + select(0.36, 0.93, (u32(i) & 1u) == 0u) * dh; K.y = R.s * 0.006; }
    else if (cls == 4u) { let t = small(e, R.c); let up = i < 0.5; at = u * (e.x + select(-e.w - t.y * 1.06, e.w + t.x * 1.06, up) * wt); s = 0.88 * select(t.y, t.x, up) * wt; K.code = select(5.0, 6.0, up); K.hue = R.hue + select(0.80, 0.70, up) * dh; K.y = R.s * 0.008; }
    else { th = p.z; let s3 = side(e, R.n); if (cls == 3u) { at = vec2f(0.875, 0.0); s = s3 * (1.0 + 0.28 * S0.w); K.hue = R.hue + 0.42 * dh; K.y = R.s * (0.01 + 0.10 * S0.w); }       // the crown between two petal tips, and the one at their feet
      else if (i < 1.5) { th += (i * 2.0 - 1.0) * 0.245 * st; at = vec2f(min(0.98, 0.945 + 0.006 * (R.n - 6.0)), 0.0); s = 0.86 * max(0.056, 0.094 - 0.0095 * (R.n - 6.0)) * (1.0 - 0.22 * S0.w); K.hue = R.hue + 0.88 * dh; K.y = R.s * (0.006 + 0.03 * S0.w); }
      else if (i < 2.5) { let q = 0.875 + s3 * 1.05; at = vec2f(0.5 * (1.046 + q) + 0.02 * S0.w, 0.0); s = 0.43 * (1.046 - q); K.code = 5.0; K.hue = R.hue + 0.20 * dh; K.y = R.s * 0.006; }
      else { let q = 1.0 / max(R.n - 3.2, 1.0); at = vec2f(R.c * (1.05 + 0.30 * q), 0.0); s = 0.88 * (0.0245 + 0.058 * q); K.hue = R.hue + 0.70 * dh; K.y = R.s * 0.004; }
      s *= smoothstep(0.0, 1.0, p.y); u = vec2f(cos(th), sin(th)); at = u * at.x; }
    K.n = aux[40u + hd(K.code)].x; K.a = R.a + th + sg * S0.y * TAU / K.n; let w = turnBy(R.a, u); K.g = R.g + w * (0.16 + 0.30 * R.k); K.y += R.y + R.s * rise(length(at), e.x);
  }
  let v = turnBy(R.a, at); K.p = R.p + v * R.s; K.y += dot(R.g, v * R.s); K.s = R.s * s; K.q = R.q * s; K.r = R.r + v * R.q; let S = sig(late(K.r)); K.k = S.x; K.c = heartOf(K.n, K.lev, K.k); return K;
}
fn inside(l: vec2f, e: vec4f, tip: f32) -> f32 { let q = vec2f((l.x - e.x) / e.y, l.y / e.z); return length(q) / ogee(atan2(q.y, q.x), tip); }
fn covered(l: vec2f, e: vec4f, tip: f32, n: f32) -> f32 { let st = TAU / n; var a = atan2(l.y, l.x); a -= st * round(a / st); return inside(length(l) * vec2f(cos(a), sin(a)), e, tip); }       // below 1: under a front petal
fn hole(l: vec2f, e: vec4f, lt: vec2f, k: f32) -> bool { return length(l - vec2f(e.x + e.w + lt.x * 1.06, 0.0)) < lt.x * k || length(l - vec2f(e.x - e.w - lt.y * 1.06, 0.0)) < lt.y * k; }
// The little rosettes float over the enamel. Only what they hide from where you are is left out; seen from the side the enamel goes on underneath them, in their shade.
var<private> SHADE: f32 = 1.0;
fn slant(R: Ros, th: f32, l: vec2f, d: f32) -> vec2f { let on = 1.0 - smoothstep(0.0, 0.3, aux[3].x); if (on <= 0.0) { return vec2f(0.0); } let v = turnBy(R.a + th, l) * R.s; let p = R.p + v; let E = aux[1].xyz - dome(p, R.y + dot(R.g, v) + R.s * rise(length(l), d)); let g = R.g - 2.0 * aux[0].w * (aux[0].xy + p / aux[0].z); return turnBy(-R.a - th, E.xz * on / max(E.y - dot(g, E.xz), 0.14 * length(E))); }
fn behind(l: vec2f, D: vec2f, x: f32, s: f32, g: f32, d: f32) -> bool { let c = vec2f(x, 0.0); let b = rise(x, d) + 0.008 + 0.08 * s - rise(length(l), d); var q = l; for (var i = 0; i < 2; i++) { q = l + D * max(b + g * (q.x - x), 0.0); } return length(q - c) < s; }
fn hidden(R: Ros, th: f32, l: vec2f, e: vec4f, lt: vec2f, tip: f32) -> bool {
  let D = slant(R, th, l, e.x); let g = 0.16 + 0.30 * R.k; if (behind(l, D, e.x + e.w + lt.x * 1.06, lt.x * 1.08, g, e.x) || behind(l, D, e.x - e.w - lt.y * 1.06, lt.y * 1.08, g, e.x)) { return true; }
  let q = l + D * 0.012; let v = q - vec2f(e.x, 0.0); if (inMedal(e, q, atan2(v.y / e.z, v.x / e.y))) { return true; } let w = l - vec2f(e.x, 0.0); SHADE = select(1.0, 0.30, hole(l, e, lt, 1.0) || inMedal(e, l, atan2(w.y / e.z, w.x / e.y))); return false;
}
fn enamel(H: f32, lam: f32, f: f32) -> vec2f { return vec2f(jew(H + 0.17 * lam + 0.10 * f), 0.16 + 1.10 * lam * lam * lam + 0.25 * smoothstep(0.2, 1.3, f)); }       // deep near the window, bright toward the edge
fn motif(R: Ros, cls: u32, u0: f32, v0: f32, stone: u32, h: f32) -> Mot {
  let e = geo(R.n, R.c); let st = TAU / R.n; let tip = tipOf(e); let hh = aux[40u + hd(R.code)]; var x0 = u0 * hh.z; if (VIS != 0u) { let y = u0 * f32(countOneBits(VIS)); var n = u32(y); var v = VIS; for (; n > 0u; n--) { v &= v - 1u; } x0 = f32(firstTrailingBit(v)) + fract(y); } let x = fract(x0); let P = pet(R.code, slot(R.code, floor(x0))); var ax = P.x; var wt = P.y; var m: Mot; m.sz = 1.0; m.gl = 0.0; var l = vec2f(0.0); let H = R.hue; let lt = small(e, R.c);
  if (stone < 256u) {                               // the set stones
    let j = f32(stone / 16u); let q = stone % 16u; m.sz = 0.0; if (j < hh.y) { let T = pet(R.code, j); if (T.y > 0.0) { ax = T.x; wt = T.y; m.ct = jew(H + 0.30); m.gl = 0.5; if (q == 0u) { l = vec2f(1.035, 0.0); m.sz = -0.017 * wt; wt = 1.0; } else if (q == 1u) { ax = T.z; wt = 1.0; l = vec2f(R.c * 0.975, 0.0); m.sz = -0.010; m.ct = 0.150; }
      else if (q < 10u) { let a = (f32(q) - 1.5) * TAU / 8.0; l = vec2f(e.x, 0.0) + vec2f(cos(a), sin(a)) * e.w * 1.085; m.sz = -0.0078 * wt; if ((q & 1u) == 0u) { m.ct = 0.150; } else { m.ct = jew(H + 0.44); m.sz *= 1.15; } }
      else { let f = (f32(q - 10u) + 0.5) / 6.0; ax = T.x + f * T.w; wt = 1.0; l = vec2f(1.012 + (0.034 * sin(PI * f) + 0.060) * G.wB.y, 0.0); m.sz = -0.0052; m.ct = select(0.19, jew(H + 0.20), (q & 1u) == 0u); } } }
  } else if (cls == 5u) {                           // enamel: a smooth sheet of small stones
    let back = x > 0.80; let y = select(x / 0.80, (x - 0.80) / 0.20, back); if (!back) { let psi = (y * 2.0 - 1.0) * PI; let lam = sqrt(v0); l = mix(vec2f(e.x + e.w * 1.10 * cos(psi), e.w * 1.10 * sin(psi)), edge(e, tip, psi, 0.95), lam); if (hidden(R, ax, l, e, lt, tip)) { m.sz = 0.0; }
      let q = enamel(H, lam, (l.x - e.x) / e.y); m.ct = q.x; m.gl = q.y * SHADE; }
    else { ax = P.z; var y2 = y; var vv = v0 * v0; if (NEAR > 0.0) {       // every row of stones splits into two as you come closer, and the old stones stay where they are
        let deep = 0.5 * e.z; let g = max(log2(deep * WIDE / (6.0 * sqrt(max(WIDE, 100.0) / 500.0)) / 4.0), 0.0); let gf = floor(g); let f = smoothstep(0.05, 0.85, g - gf); let big_ = h < 0.35; let rows = 4.0 * exp2(gf + select(1.0, 0.0, big_)); let cols = rows * 9.0; let c = vec2f(round(y * cols), min(round(v0 * rows), rows - 1.0)); let old = big_ || (abs(c.x % 2.0) < 0.5 && c.y % 2.0 < 0.5); let d = deep / (4.0 * exp2(gf)); SETR = 0.64 * d * select(0.5 * f, 1.0 - 0.5 * f, old); y2 = mix(y, c.x / cols, NEAR); vv = mix(vv, c.y / rows, NEAR); }
      let psi = (y2 * 2.0 - 1.0) * 1.8; let k = 0.965 - 0.50 * vv; l = edge(e, tip * 0.8, psi, k); m.sz = mix(0.95, 0.45, sqrt(vv)) * smoothstep(0.0, 0.8, wt); if (covered(turnBy(st * 0.5, l), e, tip, R.n) < 1.07) { m.sz = 0.0; } wt = 1.0; let iv = 1.0 - sqrt(vv); m.ct = jew(H + 0.42 + 0.55 * (0.965 - k)); m.gl = 0.75 * iv * iv + 0.05; }
  } else if (cls == 6u) {                           // the finest filigree: a beaded setting round every little rosette between the petals
    if (x >= 0.18 && x < 0.36) {                    // and one round every medallion in the enamel, so that no hole ends in a ragged edge
      let t = (x - 0.18) / 0.18 * 12.0; let q = medal(e, floor(t)); let a = fract(t) * TAU; let r0 = q.z * (1.0 + 0.12 * CALM * sig(late(R.r)).w) * (1.0 + 0.05 * abs(sin(a * 6.0))); let b = q.xy + vec2f(cos(a), sin(a)) * r0; l = vec2f(e.x + (b.x - e.x) * wt, b.y * wt); m.h = rise(length(q.xy), e.x) + 0.008 + (0.16 + 0.30 * R.k) * (b.x - q.x); m.ct = 0.115; m.gl = 0.35; m.sz = 0.80 * smoothstep(0.0, 0.5, wt); m.l = turnBy(ax, l); return m;
    }
    if (x < 0.18) { let t = x / 0.18 * 4.0; let q = floor(t); let g = fract(t) * TAU; let ds = CALM * sig(late(R.r)).w; let s3 = side(e, R.n); let bead = 1.0 + 0.10 * abs(sin(g * 8.0)); var c0 = vec2f(0.875, 0.0); var rr = s3 * (1.02 + 0.28 * ds); var al = 0.0;
      if (q < 1.5) { al = (q * 2.0 - 1.0) * 0.245 * st; c0 = vec2f(min(0.98, 0.945 + 0.006 * (R.n - 6.0)), 0.0); rr = 0.90 * max(0.056, 0.094 - 0.0095 * (R.n - 6.0)); } else if (q < 2.5) { let z = 0.875 + s3 * 1.05; c0 = vec2f(0.5 * (1.046 + z), 0.0); rr = 0.46 * (1.046 - z); }
      l = turnBy(al, c0 + vec2f(cos(g), sin(g)) * rr * bead * smoothstep(0.0, 1.0, wt)); ax = P.z; m.ct = 0.115; m.gl = 0.35; m.sz = 0.85; if (covered(turnBy(st * 0.5, l), e, tip, R.n) < 1.02) { m.sz = 0.0; } m.l = turnBy(ax, l); m.h = rise(length(l), e.x); return m; }
    else {                                          // when a heart or a rose lifts out of its setting, a gallery of arches rises with it and holds it
      let win = x > 0.66; var K: Ros; var c0 = vec2f(0.0); var r0 = R.c * 0.965; var bays = hh.x * 2.0; var y = 0.0; var a = 0.0; if (win) { y = (x - 0.66) / 0.34; K = kid(R, 2u, slot(R.code, floor(x0))); c0 = vec2f(cos(P.x), sin(P.x)) * e.x; r0 = e.w * 0.985 * wt; bays = 10.0; } else { y = (floor(x0) + (x - 0.36) / 0.30) / hh.z; K = kid(R, 1u, 0.0); }
      let t = y * bays * 4.0; let fam = floor(t % 4.0); let b = floor(t / 4.0); let f = fract(t); var hh2 = 0.0; if (fam < 1.5) { a = (b + f + 0.5 * fam) / bays * TAU; hh2 = pow(max(1.0 - abs(2.0 * f - 1.0), 0.0), 0.55); } else if (fam < 2.5) { a = (b + 0.5 + (f - 0.5) * 0.56) / bays * TAU; hh2 = 0.62 * pow(max(1.0 - abs(2.0 * f - 1.0), 0.0), 0.6); } else { a = (b + f) / bays * TAU; hh2 = 0.98; }
      let w = vec2f(cos(a), sin(a)); let B = c0 + w * r0; let bv = turnBy(R.a, B) * R.s; let by = R.y + dot(R.g, bv) + R.s * rise(length(B), e.x); let tv = turnBy(R.a, w) * K.s * select(1.075, 1.010, win); let ty = K.y + dot(K.g, tv) + K.s * 0.05; let V = mix(bv, K.p + tv - R.p, hh2); let Y = mix(by, ty, hh2);
      m.l = turnBy(-R.a, V) / R.s; m.h = (Y - R.y - dot(R.g, V)) / R.s; m.ct = select(select(0.115, 0.19, fam > 2.5), jew(H + select(0.12, 0.30, win)), fam == 2.0); m.gl = select(0.40, 0.8, fam == 2.0); m.sz = 0.9 * sat(length(vec3f(V - bv, Y - by)) / (0.02 * R.s)); return m;
    }
    wt = 1.0;
  } else if (x < 0.30) {                            // the edge of a petal: two strands of gold twisted into a rope
    let t = x / 0.30 * 2.0; let str = floor(t); let psi = (fract(t) * 2.0 - 1.0) * PI; let ph = psi * 40.0 + str * PI; l = edge(e, tip, psi, 1.0); l += normalize(l - vec2f(e.x, 0.0)) * 0.0040 * sin(ph); m.h = 0.0040 * cos(ph); m.ct = 0.105 + 0.055 * sat(0.5 + 0.5 * cos(ph + 0.6)); m.gl = 0.32 + 0.22 * cos(ph); m.sz = 1.45;
  } else if (x < 0.41) {                            // and a thin bright line inside it
    let psi = ((x - 0.30) / 0.11 * 2.0 - 1.0) * PI; l = edge(e, tip, psi, 0.955); m.ct = jew(H + 0.24); m.gl = 1.0; m.sz = 0.7;
  } else if (x < 0.56) {                            // the petals behind, seen between the front ones
    ax = P.z; wt = 1.0; let t = (x - 0.41) / 0.15 * 2.0; let row = floor(t); let psi = (fract(t) * 2.0 - 1.0) * 1.8; l = edge(e, tip * 0.8, psi, 1.0 - 0.06 * row); if (covered(turnBy(st * 0.5, l), e, tip, R.n) < 1.05) { m.sz = 0.0; } m.ct = select(jew(H + 0.66), 0.11, row < 0.5); m.gl = 0.30 + 0.4 * row; m.sz *= (1.1 - 0.4 * row) * DT * smoothstep(0.0, 0.8, P.y);
  } else if (x < 0.67) {                            // the ring around each window
    let t = (x - 0.56) / 0.11 * 2.0; let row = floor(t); let psi = fract(t) * TAU; let r = e.w * (1.0 + 0.07 * row); l = vec2f(e.x + r * cos(psi), r * sin(psi)); m.ct = 0.12; m.gl = 0.3;
  } else if (x < 0.71) {                            // a gold setting for each of the two small rosettes: it floats with them, so the enamel always ends in a clean edge
    let t = (x - 0.67) / 0.04 * 2.0; let up = t < 1.0; let r0 = select(lt.y, lt.x, up) * 1.045; let c = e.x + select(-e.w - lt.y * 1.06, e.w + lt.x * 1.06, up); let a = fract(t) * TAU; l = vec2f(c + r0 * cos(a), r0 * sin(a)); m.h = rise(c, e.x) - rise(length(l), e.x) + 0.009 + (0.16 + 0.30 * R.k) * r0 * cos(a); m.ct = 0.12; m.gl = 0.32; m.sz = 0.9;
  } else if (x < 0.765) {                           // rings around the heart
    let t = (x - 0.71) / 0.055 * 3.0; let row = floor(t); ax = P.x; wt = 1.0; let a = fract(t) * P.w; let r = R.c * (0.955 + 0.022 * row); l = vec2f(cos(a), sin(a)) * r; m.ct = select(0.12, jew(H + 0.1), row == 1.0); m.gl = 0.25 + 0.4 * select(0.0, 1.0, row == 1.0);
  } else {                                          // the lace edge, from tip to tip: an arc, two threads that cross, and a row of scallops
    let t = (x - 0.765) / 0.235 * 4.0; let row = floor(t); let f = fract(t); wt = 1.0; let a = f * P.w; var r = 0.034 * sin(PI * f); if (row == 1.0 || row == 2.0) { r += 0.016 + 0.014 * sin(12.0 * PI * f + row * PI) ; } else if (row == 3.0) { r += 0.032 + 0.020 * abs(sin(6.0 * PI * f)); } r = 1.012 + r * G.wB.y; l = vec2f(cos(a), sin(a)) * r; m.ct = select(0.12, jew(H + 0.30), row == 1.0 || row == 2.0); m.gl = 0.5; m.sz = select(0.95 * mix(DT, 1.0, f32(row < 0.5)), 0.75 * DT, row == 1.0 || row == 2.0);
  }
  l = vec2f(e.x + (l.x - e.x) * wt, l.y * wt); let r = length(l); m.h += rise(r, e.x) + select(0.0, 0.010, stone < 256u); m.l = turnBy(ax, l); return m;
}
// Seen from near, the enamel is pave set: rows of stones that ring each window and spread out from it, every gap between four stones holding a fifth. Come closer and the fifths have grown, with new gaps between them, for ever.
struct Pave { m: Mot, r: f32 };
fn pave(R: Ros, part: u32, b: u32, N: f32, h: f32, W0: f32) -> Pave {
  var o: Pave; o.r = 0.0; let P = pet(R.code, f32(part >> 11u)); let ti = (part >> 7u) & 15u; let i = (part & 127u) * 256u + b; var k = 0u; var c = vec2f(f32(i & 3u), f32(i >> 2u)); if (i >= 16u) { let g = firstLeadingBit(i >> 4u); k = g + 1u; let q = i - (16u << g); let hs = exp2(-f32(g >> 1u)); let sd = 4u << (g >> 1u); if ((g & 1u) == 0u) { c = (vec2f(f32(q % sd), f32(q / sd)) + 0.5) * hs; } else { let t = q >> 1u; c = (vec2f(f32(t % sd), f32(t / sd)) + select(vec2f(0.5, 0.0), vec2f(0.0, 0.5), (q & 1u) == 1u)) * hs; } }
  let g = log2(max(N, 16.0) / 16.0); let kf = floor(g); let f = g - kf; if (f32(k) > kf + 1.0) { return o; } let e = geo(R.n, R.c); let tip = tipOf(e); let CE = TAU / 32.0; let d = exp2(-0.5 * kf); let old = mix(0.5, 0.35355, f) * d; var rr = old; if (f32(k) > kf) { rr = (0.7071 * d - old) * smoothstep(0.0, 0.35, f); }
  let loose = d * mix(0.30, 0.05, smoothstep(2.5, 6.0, d * e.w * CE * 1.5 * W0)); c += (vec2f(h, fract(h * 57.31)) - 0.5) * loose; let phi = (f32(ti & 7u) * 4.0 + c.x) * CE; let rho = e.w * 1.10 * exp((f32(ti >> 3u) * 4.0 + c.y) * CE); let v = vec2f(cos(phi), sin(phi)) * rho; let l = vec2f(e.x, 0.0) + v; let K = inside(l, e, tip); let lt = small(e, R.c); o.r = rr * rho * CE * 1.20; if (K > 0.945 || hidden(R, P.x, l, e, lt, tip)) { o.r = 0.0; return o; }
  let lam = sat((rho - 1.1 * e.w) / max(rho / max(K, 0.01) * 0.95 - 1.1 * e.w, 1e-4)); let q = enamel(R.hue, lam, v.x / e.y); let lr = log(rho / e.w); let weave = cos(12.0 * phi + 9.0 * G.wA.w * lr) * cos(12.0 * phi - 9.0 * G.wA.w * lr); o.m.ct = q.x; o.m.gl = q.y * (1.0 + 0.55 * weave) * SHADE; o.m.sz = 1.0;
  let ll = vec2f(e.x + v.x * P.y, v.y * P.y); o.r *= P.y; o.m.h = rise(length(ll), e.x) + 0.004 * weave; o.m.l = turnBy(P.x, ll); if (P.y <= 0.0) { o.r = 0.0; } return o;
}
// flat, a shallow dome or half a ball: a map that keeps every circle a circle
fn dome(d0: vec2f, y: f32) -> vec3f {
  let O = aux[0].xy; let K = aux[0].z; let r0 = O + d0 / K; let rl = length(r0); let d = d0 + r0 / (rl + 0.05) * G.wB.x * K * sig(rl * 0.34).x; let T = aux[0].w; let e = 2.0 * dot(O, d) + dot(d, d) / K; let D0 = 1.0 + dot(O, O) * T * T; let D = D0 + e * T * T / K; let f = (1.0 + T * T) / (D * D0); let q = O + d / K; let t2 = dot(q, q) * T * T; let bl = aux[3].x;
  let N = mix(vec3f(0.0, 1.0, 0.0), vec3f(2.0 * T * q.x, 1.0 - t2, 2.0 * T * q.y) / (1.0 + t2) * (1.0 + T * T) / D, bl); return (vec3f((d.x * D0 - O.x * T * T * e) * f, select(0.0, T, K == 1.0) - T * e * f, (d.y * D0 - O.y * T * T * e) * f) + N * y) * RW;
}
// In the big moment the one mandala becomes sixty two, each lying on the same ball: twelve large, twenty in between, thirty small, every one touching its neighbours.
var<private> BD: u32 = 0u; var<private> BS: f32 = 1.0;
fn spun(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
fn disc(g: f32) -> u32 { var lo = 0u; var hi = 61u; for (var i = 0; i < 6; i++) { let m = (lo + hi) / 2u; if (g < aux[DISC + m * 3u + 2u].z) { hi = m; } else { lo = min(m + 1u, hi); } } return lo; }       // the grains go where the eye is: a mandala has as many as it is large in the picture
fn lie(d0: vec2f, y: f32) -> vec3f {
  if (aux[3].y <= 0.0) { return dome(d0, y); } let q = aux[DISC + BD * 3u]; let c = aux[DISC + BD * 3u + 1u]; let T = aux[DISC + BD * 3u + 2u].x; let rl = length(d0); let d = d0 + d0 / (rl + 0.05) * G.wB.x * sig(rl * 0.34).x; let e = dot(d, d); let D = 1.0 + e * T * T; let f = (1.0 + T * T) / D;
  let N = mix(vec3f(0.0, 1.0, 0.0), vec3f(2.0 * T * d.x, 1.0 - e * T * T, 2.0 * T * d.y) / D, aux[3].x); return c.xyz + spun(q, (vec3f(d.x * f, T - T * e * f, d.y * f) + N * y) * RW * c.w);
}
var<private> EYES: u32 = 3u;
fn pxAt(P: vec3f, w: f32) -> f32 { let a = length(P - aux[1].xyz); let b = length(P - aux[2].xyz); return w * max(select(0.0, aux[1].w / max(a - w, 0.3 * a), (EYES & 1u) != 0u), select(0.0, aux[2].w / max(b - w, 0.3 * b), (EYES & 2u) != 0u)); }       // how many pixels a thing of this size covers
fn there(code: f32) -> f32 { return select(aux[40u + hd(code)].z, f32(countOneBits(VIS)), VIS != 0u); }       // how many petals the grains are shared between
fn x_rope(u: f32, code: f32) -> f32 { return fract(u * there(code)); }
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let b = i >> 8u; (*o).size = 0.0; (*o).glow = 0.0; (*p).vel = vec3f(0.0); var ent = 0.0; if (b < ${BLOCKS}u) { ent = aux[BT + (b >> 2u)][b & 3u]; } let en = bitcast<u32>(ent); if ((en & 0x40000000u) == 0u) { (*p).pos = vec3f(0.0, -40.0, 0.0); (*p).age = 0.0; return; }
  let fresh = (en >> 31u) == 1u; let at = ND + (en & 2047u) * 6u; let part = (en >> 11u) & 32767u; let cls = (en >> 26u) & 15u; let q = part * 256u + (i & 255u); let tiled = cls == 8u; let lines = cls == 0u || cls == 6u; let agg = (cls > 0u && cls < 5u) || cls == 7u || cls == 9u;
  let a0 = aux[at]; let a1 = aux[at + 1u]; let a2 = aux[at + 2u]; let a3 = aux[at + 3u]; let born = select(0.17, 1.0, agg || a3.w < 0.999); let N2 = bitcast<u32>(aux[at + 4u + (cls >> 3u)][(cls >> 1u) & 3u]); let N = exp2(f32(select(N2 & 0xffffu, (N2 >> 16u) & 0x3fffu, (cls & 1u) == 1u)) / 737.0) - 1.0; let code = floor(a2.x); CALM = aux[at + 5u].w; EYES = (bitcast<u32>(aux[at + 5u].z) >> 16u) & 3u; if (lines || cls == 5u) { VIS = bitcast<u32>(aux[at + 5u].z) & 0xffffu; } var R = Ros(a0.xy, a0.z, a0.w, a1.x, a1.yz, a1.w, aux[40u + hd(code)].x, a2.y, a2.z, a3.xy, a3.z, a2.w, code); let anchor = fract(a2.x) / 0.99;
  var w = 1.0; if (!tiled) { w = sat(N / 256.0 - f32(part)); } if (lines) { let g = log2(max(N / 256.0, 1.0)); let k2 = exp2(floor(g)); w = select(smoothstep(0.15, 0.95, fract(g)), 1.0, f32(part) < k2); } var u = f32(reverseBits(q)) / 4294967296.0; var v2 = f32(q * 2654435769u) / 4294967296.0; let h1 = hf(i * 5u + 22u); var show = a3.w; var what = cls; var stone = select(999u, i & 255u, cls == 10u); let ball = aux[3].y > 0.0; let bl = aux[3].x; var Nd = N;
  if (ball) { BD = disc(f32(q * 3242174889u) / 4294967296.0); if (cls == 10u) { if (R.lev < 0.5 && part < 62u) { BD = part; w = select(bl, 1.0, part == 0u); } else { w *= 1.0 - bl; } } BS = aux[DISC + BD * 3u + 1u].w; Nd *= aux[DISC + BD * 3u + 2u].w; }
  if (agg) {       // whole numbers: a division of fractions put some rosettes into the wrong petal and left black holes
    let mu = many(cls); var m = 1.0; var sub = 0.0; let t = u * select(aux[40u + hd(R.code)].z * mu, 1.0, cls == 1u); var j = floor(t); if (cls != 1u) { let pq = u32(j) / u32(mu); j = slot(R.code, f32(pq)) * mu + j - f32(pq) * mu; } let K = kid(R, cls, j); show = 1.0 - smoothstep(${T0}.0, ${T1}.0, pxAt(lie(K.p, K.y), K.s * RW * BS) * aux[6].x); R = K; u = fract(t); CALM = 1.0;
    for (var g = 0u; g < 2u; g++) { let c = hf(i * 5u + 24u + g * 2u); if (c < 0.72) { break; } let j2 = hf(i * 5u + 25u + g * 2u); var cl = 1u; if (c > 0.80) { cl = 2u; } if (c > 0.95) { cl = 3u; } R = kid(R, cl, slot(R.code, floor(j2 * aux[40u + hd(R.code)].z))); u = hf(i * 5u + 31u + g); }
    v2 = hf(i * 5u + 33u); what = select(0u, 5u, hf(i * 5u + 34u) < 0.55); { let L = aux[40u + hd(R.code)].z; u = (floor(u * L) + select(0.41, 0.80, what == 5u) * fract(u * L)) / L; }       // so small, only the petals themselves can be seen
  }
  if (show < 0.01) { (*p).pos = vec3f(0.0, -40.0, 0.0); return; }
  let W0 = pxAt(lie(R.p, R.y), R.s * RW * BS); { var dh = R.hue - anchor; dh -= round(dh); if (R.lev > 0.5) { R.hue = anchor + dh * mix(0.22, 1.0, smoothstep(14.0, 120.0, W0)); } if (fract(R.lev) > 0.2) { R.hue += select(-0.14, 0.14, fract(R.hue) > 0.5); } if (ball) { R.hue += fract(aux[DISC + BD * 3u + 2u].y) * bl; } }
  DT = smoothstep(75.0, 190.0, W0); if (cls == 5u && hf(i * 5u + 45u) > smoothstep(150.0, 300.0, W0)) { let L = aux[40u + hd(R.code)].z; u = (floor(u * L) + 0.80 * fract(u * L)) / L; }
  let nearly = smoothstep(260.0, 400.0, W0) * (1.0 - bl); if (cls == 5u && hf(i * 5u + 44u) < nearly) { let L = there(R.code); u = (floor(u * L) + 0.80 + 0.20 * fract(u * L)) / L; Nd *= 0.8; }       // seen from near, the sheet leaves the front petals to the set stones and lies in the petals behind
  if (cls == 5u) { NEAR = nearly; WIDE = W0; }
  var m: Mot; var pr = 0.0; if (tiled) { let v = pave(R, part, i & 255u, N, h1, W0); m = v.m; pr = v.r; } else { m = motif(R, what, u, v2, stone, h1); }
  if (pr <= 0.0 && tiled) { (*p).pos = vec3f(0.0, -40.0, 0.0); return; }
  let v = turnBy(R.a, m.l) * R.s; let y = R.y + dot(R.g, v) + R.s * m.h; let to = lie(R.p + v, y); let W = R.s * RW * BS; let px = 1e-4 / pxAt(to, 1e-4); let Rp = pxAt(to, W);
  var rad = 0.5 * px; if (agg) { rad = select(0.46, 0.95, what == 5u) * px; } if (cls == 0u) { rad = clamp(0.0011 * W, 0.45 * px, 12.0 * px); } if (cls == 5u) { rad = clamp(0.62 * W / sqrt(max(Nd, 1.0)), 0.80 * px, 12.0 * px); if (SETR > 0.0) { rad = mix(rad, SETR * W * 1.1, NEAR); } } if (cls == 6u) { rad = clamp(0.0010 * W, 0.42 * px, 7.0 * px) * smoothstep(90.0, 200.0, Rp); } rad *= m.sz * sqrt(w) * sqrt(show); if (tiled) { rad = pr * W * sqrt(show * nearly); } if (m.sz < 0.0) { rad = max(-m.sz * W, 0.5 * px) * sqrt(show * w); }
  let rr = length(R.r + v * R.q / R.s); let S = sig(rr * 0.34); let b0 = heard(sat(rr * 0.8), 0.0); let sx = max(S.x, 0.0); let light = (0.50 + 0.55 * b0 * b0 + 0.55 * sx) * mix(1.0, 0.72, bl); if (m.ct > 0.265) { m.ct = 0.27 + abs(fract((m.ct - 0.27) * 0.5 / 0.73 + 0.06 * sx + 0.5) - 0.5) * 1.46; } let fine = smoothstep(3.0, 16.0, Rp);
  if (m.ct < 0.26 && hf(i * 5u + 35u) < 1.0 - smoothstep(9.0, 30.0, Rp)) { m.ct = jew(R.hue + 0.05); m.gl += 0.5; }
  if (m.ct > 0.265 && R.lev > 0.5) { m.ct = mix(jew(R.hue + 0.05), m.ct, mix(0.25, 1.0, smoothstep(24.0, 170.0, W0))); }
  if (m.sz < 0.0) { m.gl += 0.7 * G.hits.z + 0.9 * max(S.w, 0.0); }
  var fc = 1.0; { let T2 = aux[0].w * aux[0].w; let up = normalize(mix(vec3f(2.0 * aux[0].w * (aux[0].x + to.x / RW), 1.0, 2.0 * aux[0].w * (aux[0].y + to.z / RW)), (to - vec3f(0.0, aux[3].z, 0.0)) * 3.0, select(0.0, aux[3].x, ball))); fc = smoothstep(0.05, 0.95, abs(dot(up, normalize(aux[1].xyz - to)))); if (m.sz > 0.0 && !tiled) { rad *= mix(0.62, 1.0, fc); } if (ball && hf(i * 5u + 46u) > mix(1.0, 0.22 + 0.95 * fc, sat(bl * 3.0))) { rad = 0.0; } }       // what leans away from the eye is packed denser, so it is drawn finer
  var far_ = 1.0; if (ball) { let C = vec3f(0.0, aux[3].z, 0.0); far_ = 1.0 - bl * smoothstep(0.25, -0.45, dot(normalize(to - C), normalize(aux[1].xyz - to))); rad *= mix(0.6, 1.0, far_); }       // the far side of the ball, seen through the lace, is deeper and darker
  let gz = isSecond(i); if (gz && (lines || what == 0u) && m.sz > 0.0 && x_rope(u, code) > 0.30) { rad = 0.0; } rad *= aux[6].y;
  { let c0 = hf(i * 5u + 51u); let t = G.time.x * (0.55 + 0.75 * hf(i * 5u + 52u)) + c0 * 31.0; let cyc = floor(t); let f = fract(t); let star = hf(i * 7u + 11u) < 0.02 * G.lens.z; let hat = past(50u, rr * 0.34); let hi = heard(0.72 + 0.26 * c0, rr * 0.20); let pb = (0.004 + 0.022 * hi * hi + 0.050 * hat * hat + 0.012 * sx) * select(1.0, 9.0, star) * select(1.0, 5.0, m.sz < 0.0) * mix(1.0, 0.42, bl); let pk = pb * clamp(pow(rad / px, 1.7), 0.05, 2.0) * select(1.0, 0.45, agg) * fc * fc * mix(0.3, 1.0, fc); let a = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.08, 0.42, f)) * sat((pk - hf(i * 5u + 53u + u32(cyc) * 977u)) / max(pk * 0.35, 1e-4));
    if (a > 0.0 && rad > 1.7 * px) { m.gl += 2.2 * a; } else if (a > 0.04 && rad > 0.0 && far_ > 0.5) { (*o).shape = 3u; (*o).ct = select(m.ct, 0.20, m.ct < 0.26); (*o).glow = a * select(2.6, 5.6, star); (*o).size = max(rad, 0.75 * px) / k.r; (*p).vel = vec3f(0.0); if (fresh) { (*p).age = born; } (*p).pos = to; return; } }
  (*o).ct = m.ct; (*o).glow = m.gl * light * select(1.0, 0.55, fract(R.lev) > 0.2) * mix(select(0.85, 0.55, agg), 1.0, fine) * mix(0.04, 1.0, far_) * mix(0.35, 1.0, fc); (*o).size = rad / k.r + (h1 - 0.5) / 16.0 * step(0.01 * px, rad);
  let nv = (to - (*p).pos) / max(dt, 1e-3); let jump_ = first || fresh || aux[3].w > 0.5 || length(nv) > 9.0; if (fresh) { (*p).age = born; } (*p).vel = select(nv * select(0.15, 0.0, ball), vec3f(0.0), jump_); (*p).pos = to;
}
`;
const { sin, cos, PI, min, max, sqrt, hypot, floor, ceil, abs, exp, log, log2 } = Math, TAU = 2 * PI, sat = x => min(1, max(0, x)), sm = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const FAM = [0.68, 0.965, 0, 0.75, 1.05, 0.10, 0];    // the member of the family we are at: how large the windows, how wide the petals, how big the hearts, how far the weave twists, how round the tips, how pointed the feet, and its colours
const geo = (n, c) => { const A = (0.93 - c) / 2, d = (0.93 + c) / 2, w = min(A, d * sin(PI / n) * FAM[1]), v = FAM[0] * w; return [d, A, w, v, min(0.36 * w, (1.015 - d - v) * 0.42), min(0.30 * w, (d - v - c) * 0.42)]; };
const rise = (r, d) => 0.05 * sm(0.3, 1, r) + 0.06 * (1 - sm(0, 0.5, abs(r - d)));
const ogee = (psi, tip) => { const a = abs(psi), t = max(1 - a / FAM[4], 0), b = max(1 - (PI - a) / 0.9, 0); return 1 + tip * t * t + FAM[5] * b * b; }, tipOf = e => (1.015 - e[0] - e[1]) / e[1];
const side = (e, n) => { const z = (0.875 - e[0]) / e[1]; return 0.80 * max(min(0.875 * sin(PI / n) - e[2] * sqrt(max(1 - z * z, 0)), 0.14), 0.01); };
const inside = (e, x, y) => { const X = (x - e[0]) / e[1], Y = y / e[2]; return hypot(X, Y) / ogee(Math.atan2(Y, X), tipOf(e)); };
const medal = (e, i) => { const sd = i < 6 ? 1 : -1, psi = sd * (0.62 + 0.36 * (i % 6)), o = ogee(psi, tipOf(e)) * 0.95, ax = e[0] + e[1] * o * cos(psi), ay = e[2] * o * sin(psi), bx = e[0] + e[3] * 1.10 * cos(psi), by = e[3] * 1.10 * sin(psi); return [(ax + bx) / 2, (ay + by) / 2, 0.33 * hypot(ax - bx, ay - by)]; };
// How many petals: the endless chain of hearts has its own number, the roses in the windows have theirs, and both can change. A new petal opens between two old ones while they make room for it.
const FLAT = c => ({ n: c, m: c, live: Array.from({ length: c }, (_, i) => i), a: Array.from({ length: c }, (_, i) => i * TAU / c), w: Array(c).fill(1), g: Array.from({ length: c }, (_, i) => (i + 0.5) * TAU / c), d: Array(c).fill(TAU / c) });
const KIND = { 0: null, 1: null }, HD = c => c < 2 ? c : c === 8 ? 4 : c - 3, MANY = [0, 1, 1, 1, 2, 0, 0, 12, 0, 4];
const BORN = [{ g: 4, p: 4, of: { 8: [1, 0, 1, 0], 12: [1, 1, 1, 0], 16: [1, 1, 1, 1] } }, { g: 2, p: 6, of: { 6: [1, 0, 1, 0, 1, 0], 8: [1, 1, 1, 0, 1, 0], 10: [1, 1, 1, 1, 1, 0], 12: [1, 1, 1, 1, 1, 1] } }];
const turned = K => { K.ca = K.a.map(cos); K.sa = K.a.map(sin); K.cg = K.g.map(cos); K.sg = K.g.map(sin); return K; };
const petals = (sp, w) => { const m = w.length, n = w.reduce((q, x) => q + x, 0), st = TAU / n, a = [], g = []; let c = -w[0] / 2; for (let j = 0; j < m; j++) { a.push((c + w[j] / 2) * st); c += w[j]; g.push(c * st); } const live = w.map((x, j) => x > 1e-3 ? j : -1).filter(j => j >= 0), d = Array(m).fill(0); live.forEach((j, k) => { const q = live[(k + 1) % live.length]; d[j] = a[q] - a[j] + (k + 1 === live.length ? TAU : 0); }); return turned({ n, m, live, a, w: w.map(x => x > 1e-3 ? x : 0), g, d }); };
for (const c of [5, 6, 8]) KIND[c] = turned(FLAT(c));
const mulq = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rotq = (q, v) => { const c = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t = c(q, v).map((x, i) => x + q[3] * v[i]); return c(q, t).map((x, i) => v[i] + 2 * x); };
const nlerp = (a, b, t) => { const m = a.map((x, i) => x + (b[i] - x) * t), l = hypot(...m); return m.map(x => x / l); };
const slerp0 = (q, t) => { const s = q[3] < 0 ? -1 : 1, w = min(1, abs(q[3])), a = Math.acos(w), k = a < 1e-4 ? t : sin(a * t) / sin(a); return [q[0] * s * k, q[1] * s * k, q[2] * s * k, cos(a * t)]; };
// Sixty two circles on a ball that all touch: on the corners, the faces and the edges of an icosahedron. For each: which way it turns, how wide it is, its hue, which large one it comes out of, and where it goes.
const CAP = (() => {
  const V = [[0, 1, 0]], u = Math.atan(2); for (let k = 0; k < 10; k++) { const t = k < 5 ? u : PI - u, p = (k * 72 + (k < 5 ? 0 : 36)) * PI / 180; V.push([sin(t) * cos(p), cos(t), sin(t) * sin(p)]); } V.push([0, -1, 0]); const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], by = (a, b) => dot(a, b) > 0.4, F = [], L = [], mid = (...v) => { const m = [0, 1, 2].map(i => v.reduce((q, x) => q + x[i], 0)), l = hypot(...m); return m.map(x => x / l); };
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (by(V[i], V[j])) { L.push([mid(V[i], V[j]), (i + j) % 2 ? i : j]); for (let k = j + 1; k < 12; k++) if (by(V[i], V[k]) && by(V[j], V[k])) F.push([mid(V[i], V[j], V[k]), [i, j, k][(i + j + k) % 3]]); }
  const A = [[V.map((v, i) => [v, i]), 1, 24.095, 0], [F, -1, 13.283, 0.36], [L, 1, 7.622, 0.68]].flatMap(([A, sg, a, h]) => A.map(([v, q]) => [sg, a * PI / 180, h, q, v])); A.forEach(a => a.push(A.findIndex(b => dot(a[4], b[4]) < -0.999))); return A;
})();
// n petals, r in each rose   tip: small is a needle, large is round
const FAMILY = [
  { n: 12, r: 8, window: 0.68, width: 0.955, heart: 0.00, twist: 0.75, tip: 1.05, foot: 0.10, hue: 0.00 },
  { n: 8, r: 12, window: 0.74, width: 0.930, heart: 0.10, twist: 1.20, tip: 1.50, foot: 0.16, hue: 0.50 },
  { n: 16, r: 6, window: 0.66, width: 0.965, heart: -0.10, twist: 0.45, tip: 0.72, foot: 0.05, hue: 0.27 },
  { n: 12, r: 12, window: 0.75, width: 0.965, heart: 0.12, twist: 1.00, tip: 1.65, foot: 0.12, hue: -0.15 },
  { n: 8, r: 10, window: 0.64, width: 0.840, heart: 0.02, twist: 0.60, tip: 0.66, foot: 0.03, hue: 0.38 },
  { n: 16, r: 10, window: 0.72, width: 0.965, heart: 0.06, twist: 0.90, tip: 1.40, foot: 0.14, hue: 0.68 },
];
const KIDS = [1, 2, 3, 4, 7, 9];
const KEPT = {};                                // the garden on show, so that a kept view can remember the shape it had
class Garden {                                  // which rosettes can be seen, and which grains draw each of them. A block of 256 grains stays with its rosette for as long as it can
  constructor() { this.a = new Float32Array(16384 * 4); this.u = new Uint32Array(this.a.buffer); this.h = new Float32Array(1024); this.head = -1; this.free = []; for (let i = SLOTS; i > 0; i--) this.free.push(i); this.blk = []; this.nb = 0; this.root = this.node(); this.live = []; this.stamp = 0; this.dens = 0.7; this.B = new Float32Array(8); this.V = new Float32Array(8); this.k = [0, 0]; this.sn = [0, 0]; this.t1 = [0, 0, 0]; this.t2 = [0, 0, 0]; this.few = 1; this.pend = 0; this.q = {}; this.o = [0, 0, 0]; this.fan = BORN.map(b => ({ b, from: null, to: null, t: 1 })); this.member(0); this.grow(0); }
  node() { return { on: 3, t: 0, s: null, kids: null, slot: 0, blk: Array.from({ length: NC }, () => []), pv: null, stamp: 0, R: null }; }
  // The family. Each member has its own number of petals and roses, its own tips and windows; going from one to the next everything in between is a figure too.
  member(i) { const M = FAMILY[this.at = i]; this.goal = M; for (const [k, F] of this.fan.entries()) { const all = F.b.of[k ? M.r : M.n], to = Array.from({ length: F.b.g * F.b.p }, (_, j) => all[j % F.b.p]); F.from = F.now ? [...F.now] : to; F.to = to; F.t = F.now ? 0 : 1; F.still = false; } }
  grow(h) {
    // before a petal opens or closes, the whole steps every rose has already taken are dropped, or they would all be turned back at once
    if (h > 0 && this.fan.every(F => F.t === 0 && F.now.every(x => abs(x - Math.round(x)) < 1e-6))) for (const [t, c] of [[this.t1, 1], [this.t2, 2]]) { let n = 1e9; for (let j = 0; j < 256; j++) n = min(n, this.h[j * 4 + c]); n = 4 * floor(n / 4); if (n > 0) { t[0] -= n; t[2] -= n; for (let j = 0; j < 256; j++) this.h[j * 4 + c] -= n; } }
    for (const [k, F] of this.fan.entries()) { if (F.now && F.t >= 1 && F.still) continue; F.t = min(1, F.t + h * (k ? 0.17 : 0.14)); F.still = F.t >= 1; F.now = F.from.map((x, j) => { const y = sat(F.t * 1.30 - 0.30 * floor(j / F.b.p) / F.b.g), e = y * y * y * (y * (y * 6 - 15) + 10); return x + (F.to[j] - x) * e; }); KIND[k] = petals(F.b, F.now); } }
  sig(ago, c) { const x = this.clock - min(4, max(0, ago)) * 60, i = floor(x), h = this.h; return h[(i & 255) * 4 + c] * (1 - x + i) + h[(i + 1 & 255) * 4 + c] * (x - i); }
  heart(n, lev, k, w) { return (0.20 + 0.0165 * n) * (1 + FAM[2] + w * 0.16 * this.B[lev & 7] + 0.30 * k); }
  // A rosette larger than the screen holds still while you are inside it, so that nothing sweeps you away.
  // Deep inside, how still depends on how close you are looking: the least movement of the whole would throw you out of a rosette a million times smaller.
  calm(px, s = 0) { return min(1, (0.75 * this.H / max(px, s * this.ry, 1)) ** 2.2); }
  // On its way to standing still it finishes its turn; once it is far larger than the screen it does not move at all.
  step(node, v, px) { if (!node) return v; if (node.s === null) { node.s = v; node.t = v; return v; } const w = sm(1.1 * this.H, 0.55 * this.H, px); const d = v - node.s, j = Math.round(d); node.t += (d - j) * w; node.s = v; if (j && (w > 0 || this.K === 1)) node.t += Math.round(v - node.t); if (w < 1) node.t += (Math.round(node.t) - node.t) * (1 - w) * this.settle * sm(5 * this.H, 2 * this.H, px); return node.t; }
  // Where a small one sits and how large it is: most of them turn out too small or out of sight, so this comes first and costs little. The rest is worked out by born().
  spot(R, cls, i, p) {
    const e = R.e, q = this.q, P = KIND[R.code], dh = R.lev >= 1 ? 0.55 : 1, sn = R.s3; let ux = 1, uz = 0, r = 0, off = 0, s = 0, code = 6, hue = 0, y = 0, th = 0;
    if (cls === 1) { s = R.c * HEART; code = R.code; hue = 0.09; y = 0.06 + 0.12 * R.k; }
    else if (cls === 2 || cls === 7 || cls === 4) {
      const wt = P.w[p]; th = P.a[p]; ux = P.ca[p]; uz = P.sa[p]; r = e[0];
      if (cls === 2) { s = e[3] * 0.90 * wt; code = R.code === 0 ? 1 : R.code === 1 || R.code === 8 ? 6 : 8; hue = 0.38; y = 0.010 + 0.045 * R.k; }
      else if (cls === 7) { const m = R.med[i % 6]; r = e[0] + (m[0] - e[0]) * wt; off = (i < 6 ? m[1] : -m[1]) * wt; s = m[2] * (0.90 + 0.16 * sn) * wt; hue = i & 1 ? 0.36 : 0.93; y = 0.006; }
      else { const up = i === 0; r = e[0] + (up ? e[3] + e[4] * 1.06 : -e[3] - e[5] * 1.06) * wt; s = 0.88 * (up ? e[4] : e[5]) * wt; code = up ? 6 : 5; hue = up ? 0.70 : 0.80; y = 0.008; }
    } else {
      th = P.g[p]; ux = P.cg[p]; uz = P.sg[p]; const s3 = R.sd, there = sm(0, 1, P.w[p]); if (cls === 3) { r = 0.875; s = s3 * (1 + 0.28 * sn); hue = 0.42; y = 0.01 + 0.10 * sn; }
      else if (i < 2) { th += (i * 2 - 1) * 0.245 * TAU / R.n; ux = cos(th); uz = sin(th); r = min(0.98, 0.945 + 0.006 * (R.n - 6)); s = 0.86 * max(0.056, 0.094 - 0.0095 * (R.n - 6)) * (1 - 0.22 * sn); hue = 0.88; y = 0.006 + 0.03 * sn; }
      else if (i === 2) { const z = 0.875 + s3 * 1.05; r = 0.5 * (1.046 + z) + 0.02 * sn; s = 0.43 * (1.046 - z); code = 5; hue = 0.20; y = 0.006; }
      else { const z = 1 / max(R.n - 3.2, 1); r = R.c * (1.05 + 0.30 * z); s = 0.88 * (0.0245 + 0.058 * z); hue = 0.70; y = 0.004; }
      s *= there;
    }
    q.s = s; if (R.px * s * 1.6 < T0 * this.few) return false; const ax = ux * r - uz * off, az = uz * r + ux * off, vx = R.ca * ax - R.sa * az, vz = R.sa * ax + R.ca * az; q.gx = R.gx; q.gz = R.gz; y *= R.s;
    if (cls !== 1) { const t = 0.16 + 0.30 * R.k; q.gx += (R.ca * ux - R.sa * uz) * t; q.gz += (R.sa * ux + R.ca * uz) * t; y += R.s * rise(sqrt(ax * ax + az * az), e[0]); }
    q.x = R.x + vx * R.s; q.z = R.z + vz * R.s; q.y = R.y + y + (R.gx * vx + R.gz * vz) * R.s; q.w = s * R.s; q.th = th; q.code = code; q.hue = R.hue + hue * dh; q.rx = R.rx + vx * R.q; q.rz = R.rz + vz * R.q; return true;
  }
  born(R, cls, node, px) {
    const q = this.q, lv = floor(R.lev) + 1, lev = R.lev < 1 ? 1 : cls === 3 || cls === 9 ? lv + 0.4 : R.lev + 1, sg = 1 - 2 * (lv & 1), l = R.far, n = KIND[q.code].n, own = R.px * q.s, w = this.calm(own, q.w), rr = sqrt(q.rx * q.rx + q.rz * q.rz) * 0.34, k = this.sig(rr, 0) * w, c = this.heart(n, lv, k, w);
    const a = cls === 1 ? R.a + PI / R.n + sg * this.step(node, this.sig(l, 2), own) * TAU / R.n : R.a + q.th + sg * this.step(node, this.sig(l, 1), own) * TAU / n;
    return { x: q.x, z: q.z, s: q.w, a, y: q.y, gx: q.gx, gz: q.gz, c, n, code: q.code, lev, hue: q.hue, an: R.lev ? R.an : q.hue, rx: q.rx, rz: q.rz, q: R.q * q.s, k, px, e: geo(n, c) };
  }
  dome(x, z, y, o = this.o) {                               // the same map as on the graphics card
    const T = this.T, K = this.K, Ox = this.Ox, Oz = this.Oz, T2 = T * T, e = 2 * (Ox * x + Oz * z) + (x * x + z * z) / K, D0 = 1 + (Ox * Ox + Oz * Oz) * T2, D = D0 + e * T2 / K, f = (1 + T2) / (D * D0), qx = Ox + x / K, qz = Oz + z / K, t2 = (qx * qx + qz * qz) * T2, bl = this.bl, h = bl * y * (1 + T2) / D / (1 + t2);
    o[0] = ((x * D0 - Ox * T2 * e) * f + 2 * T * qx * h) * RW; o[1] = ((K === 1 ? T : 0) - T * e * f + (1 - t2) * h + (1 - bl) * y) * RW; o[2] = ((z * D0 - Oz * T2 * e) * f + 2 * T * qz * h) * RW; return o;
  }
  // however far in you fly, the sums are done around the place you are looking at, blown up to an ordinary size
  frame(cam) {
    const q = cam.pose, d = q.dist, K = (cam.held || cam.film) && d < 0.35 && !this.s && !this.two ? 8 ** ceil(Math.log(0.35 / d) / Math.log(8)) : 1, T = this.T, T2 = T * T; let moved = K !== this.K; if (K === 1) { this.Ox = this.Oz = this.Oy = 0; }
    else { const tx = q.tgt[0] / RW, tz = q.tgt[2] / RW, l = hypot(tx, tz) + 1e-30; let p = l; for (let i = 0; i < 40; i++) p = l * (1 + p * p * T2) / (1 + T2); const ox = tx * p / l, oz = tz * p / l; if (moved || hypot(ox - this.Ox, oz - this.Oz) * K > 1.5) { moved = true; this.Ox = ox; this.Oz = oz; this.Oy = q.tgt[1] / RW - T * (1 - p * p) / (1 + p * p * T2); } }
    this.K = K; const O2 = this.Ox ** 2 + this.Oz ** 2, D = 1 + O2 * T2, F = K === 1 ? [0, 0, 0] : [this.Ox * (1 + T2) / D * RW, (T * (1 - O2) / D + this.Oy) * RW, this.Oz * (1 + T2) / D * RW]; this.F = F; this.moved = moved ? 1 : 0; if (K > 1) { cam.eye = cam.eye.map((x, i) => (x - F[i]) * K); cam.near = min(0.02, max(0.0015, d * K * 0.04)); cam.focus = d * K; }
  }
  who(P, w) {                                   // which of two cameras can see it: only those decide how finely it is made
    const E = this.eyes; if (E.length < 2 || this.s > 0) return 3; let k = 0; for (const i of [0, 1]) { this.eyes = [E[i]]; if (this.seen(P, w)) k |= 1 << i; } this.eyes = E; return k || 3;
  }
  px(P, w, on = 3) { let m = 0; for (const [i, c] of this.eyes.entries()) if (on >> i & 1) { const d = hypot(P[0] - c.e[0], P[1] - c.e[1], P[2] - c.e[2]); m = max(m, w * c.f / max(d - w, 0.3 * d)); } return this.s > 0 ? m + (w * this.bpx - m) * sm(0, 0.15, this.s) : m; }
  seen(P, w) { if (this.s > 0) return true; w *= 1.6; for (const c of this.eyes) { const x = P[0] - c.e[0], y = P[1] - c.e[1], z = P[2] - c.e[2], d = x * c.F[0] + y * c.F[1] + z * c.F[2]; if (d < -w || d - w > 60) continue; if (abs(x * c.R[0] + y * c.R[1] + z * c.R[2]) < d * c.tx + w * c.sx && abs(x * c.U[0] + y * c.U[1] + z * c.U[2]) < d * c.ty + w * c.sy) return true; } return false; }
  walk(node, R, px) {                           // from the whole down to the finest rosette worth a place of its own
    node.R = R; node.px = R.px = px; node.stamp = this.stamp; const T0f = T0 * this.few, T1f = T1 * this.few; node.show = R.lev ? sm(T0f, T1f, px) : 1; this.list.push(node); const e = R.e, P = KIND[R.code], L = P.live, m = L.length, far_ = (1 - sm(6e4, 2.5e5, px)) * (1 - sm(2e5, 1.2e6, R.s * this.ry)), more = this.more, flat = 1 - this.bl, A = this.s > 0 ? 6e5 : 0;
    R.ca = cos(R.a); R.sa = sin(R.a); R.far = sqrt(R.rx * R.rx + R.rz * R.rz) * 0.34; R.w = this.calm(px, R.s); R.s3 = this.sig(R.far, 3) * R.w; R.sd = side(e, R.n); const M = R.med = [], N = node.N ||= new Float32Array(16); let lo = 1, hi = 0; if (px * 0.06 * 1.6 > T0 * 0.5) for (let i = 0; i < 6; i++) { const q = medal(e, i); M.push(q); lo = min(lo, q[2]); hi = max(hi, q[2]); }
    // seen from the side a rosette covers less of the picture, so it needs fewer grains
    const Q0 = this.dome(R.x, R.z, R.y), up = this.T * 2, ex = this.eyes[0].e, dx = ex[0] - Q0[0], dy = ex[1] - Q0[1], dz = ex[2] - Q0[2], zn = (node.z = hypot(dx, dy, dz) - R.s * RW), nx = up * (this.Ox + R.x / this.K), nz = up * (this.Oz + R.z / this.K), fc = this.two || this.s ? 1 : min(1, 0.22 + 0.90 * abs(nx * dx + dy + nz * dz) / sqrt((1 + nx * nx + nz * nz) * (dx * dx + dy * dy + dz * dz))), fl = 0.4 + 0.6 * fc;
    node.vis = 0; let part = 1; if (px > 1100 && !this.s) { let v = 0, n = 0; const rad = hypot(0.40, 4.6 / R.n) * 0.72; for (let t = 0; t < m; t++) { const a = R.a + P.a[L[t]] + 0.25 * P.d[L[t]], vx = cos(a) * 0.70 * R.s, vz = sin(a) * 0.70 * R.s; if (this.seen(this.dome(R.x + vx, R.z + vz, R.y + R.gx * vx + R.gz * vz + R.s * 0.08), rad * R.s * RW)) { v |= 1 << t; n++; } } node.vis = n === m ? 0 : v; part = n / m; }
    N[0] = min(260000 + A, 63 * px * min(1, px / 26) * part) * far_ * more * fl; N[5] = min(200000, 0.34 * px * px * mix(1, 0.40, sm(400, 520, px) * flat)) * far_ * more * fc; N[6] = min(260000 + A, 76 * px * sm(90, 170, px) * part) * far_ * more * fl; N[10] = px < 40 ? 0 : R.lev || !this.s ? 256 : 15872; N[8] = 0; node.tiles = null; if (!node.kids) node.kids = {};
    if (px > 250 && !this.s && far_ > 0) { const cell = 1.6 * e[3] * px * TAU / 32, want = 2.15 * (px / 500) ** 0.55; N[8] = 16 * 2 ** min(11, max(0, 2 * log2(cell / want))) * far_; this.tile(node, R, px); }
    for (const c of KIDS) {
      const mu = MANY[c], S = c === 1 ? R.c * HEART : c === 2 ? e[3] * 0.90 : c === 3 ? R.sd : c === 4 ? 0.88 * max(e[4], e[5]) : c === 7 ? hi * 0.92 : 0.055, Z = c < 4 ? S : c === 4 ? 0.88 * min(e[4], e[5]) : c === 7 ? lo * 0.90 : 0.026, q = px * S, q1 = min(q, T1f * 0.9), all = c === 1 ? 1 : m * mu; N[c] = c === 7 && !hi ? 0 : (1 - sm(T0f, T1f, px * Z)) * all * q1 * q1 * 1.1 * sm(0.5, 2, q) * more * (1 - 0.75 * this.bl) * fc; if (q * 1.6 < T0f) continue;
      for (let t = 0; t < all; t++) { const p = c === 1 ? 0 : L[t / mu | 0], i = c === 1 ? 0 : t % mu; if (!this.spot(R, c, i, p)) continue; const q = this.q, Q = this.dome(q.x, q.z, q.y), w = q.w * RW, kp = this.px(Q, w, node.on); if (kp < T0f || !this.seen(Q, w)) continue; const at = c * 256 + p * mu + i, kid = node.kids[at] ||= this.node(); kid.on = this.who(Q, w); const own = kid.on === node.on ? kp : this.px(Q, w, kid.on); this.walk(kid, this.born(R, c, kid, own), own); kid.show = sm(T0f, T1f, kp); }
    }
  }
  // The set stones of a large rosette lie in tiles, sixteen to a petal, so that all of them can be where you are looking.
  tile(node, R, px) {
    const e = R.e, P = KIND[R.code], CE = TAU / 32, v1 = e[3] * 1.10, ok = [], T = node.tiles = []; for (let t = 0; t < 16; t++) { const r = v1 * exp((t >> 3) * 4 * CE); for (let q = 0; q < 5; q++) { const a = ((t & 7) + q / 4) * 4 * CE; if (inside(e, e[0] + r * cos(a), r * sin(a)) < 0.945) { ok.push([t, e[0] + r * 1.48 * cos(((t & 7) + 0.5) * 4 * CE), r * 1.48 * sin(((t & 7) + 0.5) * 4 * CE), r * 0.80]); break; } } }
    for (const j of P.live) { const w = P.w[j], a = R.a + P.a[j], ca = cos(a), sa = sin(a), at = (x, z, r) => { const X = (e[0] + (x - e[0]) * w), Z = z * w, vx = (ca * X - sa * Z) * R.s, vz = (sa * X + ca * Z) * R.s; return this.seen(this.dome(R.x + vx, R.z + vz, R.y + R.gx * vx + R.gz * vz + R.s * 0.1), r * R.s * RW * 0.75); }; if (!at(e[0], 0, e[1] * 1.4)) continue; for (const [t, x, z, r] of ok) if (px < 700 || at(x, z, r)) T.push(j << 4 | t); }
  }
  give(L, k = 0) { while (L.length > k) { const b = L.pop(); this.blk.push(b); this.u[BT * 4 + b] = 0; } }
  drop(node) { for (const L of node.blk) this.give(L); if (node.pv) { for (const L of node.pv.values()) this.give(L); node.pv = null; } if (node.slot) this.free.push(node.slot); node.slot = 0; node.kids = null; }
  // The big moment. Every flat disc is the cap of some ball: here that ball shrinks until the figure curls into a bowl. Its heart is a small copy of the whole, so the heart can leave: one after another eleven of them
  // lift out, grow as they fly round in a spiral and settle, and out of theirs come fifty more, until sixty two mandalas cover the ball. At the end they all slide home, each into the heart it came from.
  ball(app, dt, f, E) {
    const cam = app.cam, near = cam.held && cam.pose.dist < 0.9, on = app.big.on && !near ? 1 : 0, h = min(dt, 0.05); if (!on && !this.s) { this.s = 0; this.more = 1; this.bl = 0; return; }
    if (!this.s) { this.s = 1e-4; this.sv = 0.55; this.sh = new Float32Array(62); this.sh[0] = 1; this.M = [0, 0, 0, 1]; this.om = 0; this.t3 = [0, 0, 0]; } const w = on ? 0.92 : 1.25; for (let i = 0; i < 2; i++) { this.sv += (w * w * (on - this.s) - 2 * (on ? 0.80 : 0.95) * w * this.sv) * h / 2; this.s += this.sv * h / 2; } if (!on && this.s < 0.012) { this.s = 0; this.more = 1; this.bl = 0; return; }
    const s = this.s, a0 = 2 * Math.atan(this.T), R0 = RW / sin(a0), k0 = this.sig(0, 0), Rb = 1.6 * (1 + 0.05 * k0 + 2.5 * (s > 0.9 ? s - 1 : -0.1) * sm(0.9, 1, s)), R = Math.exp(Math.log(R0) + (Math.log(Rb) - Math.log(R0)) * sm(0, 0.5, s)), aA = Math.asin(min(0.94, RW / R)), w2 = sm(0.28, 0.97, s), e = sm(0.10, 0.92, s), cy = -R * cos(aA) * (1 - w2);
    // it turns with the music: a slow drift that every beat pushes on, about an axis that wanders
    if (on && s > 0.6 && (E.kick > 0.35 || E.hit > 0.55)) { this.t3[2]++; this.om += 0.55 * max(E.kick, E.hit); } const q = this.t3; q[1] += (64 * (q[2] - q[0]) - 12.5 * q[1]) * h; q[0] += q[1] * h; this.om += (0.10 + 0.22 * f.energy - this.om) * min(1, h * 1.6); const live = 1 - f.idle, an = this.om * h * live * 0.5, tl = 0.45 * sin(app.big.t * 0.31), nn = sqrt(1 + tl * tl); this.M = mulq([sin(an) * tl / nn, sin(an) / nn, 0, cos(an)], this.M); { const l = hypot(...this.M); this.M = this.M.map(x => x / l); }
    const M = slerp0(this.M, sm(0.05, 1, s)); this.bl = sm(0, 0.45, s); this.more = 1 + 20 * sm(0.12, 0.75, s); this.cy = cy; const c = this.eyes[0].e, dE = hypot(c[0], c[1] - cy, c[2]); this.bpx = 0; const aV = Math.exp(Math.log(aA) + (Math.log(CAP[0][1]) - Math.log(aA)) * w2);
    for (const o of this.eyes) { const d = hypot(o.e[0], o.e[1] - cy, o.e[2]); this.bpx = max(this.bpx, R * sin(aV) / RW * o.f / max(d - R, 0.35 * R)); }
    const go = CAP.map((q, i) => i === 0 ? 1 : i < 12 ? sm(0.27 + 0.032 * (11 - i), 0.60 + 0.032 * (11 - i), s) : sm(0.70 + 0.10 * Math.acos(q[4][1]) / PI, 0.88 + 0.10 * Math.acos(q[4][1]) / PI, s)), sizes = [], W = []; let sum = 0; CAP.forEach(([sg, ad0, hu, par, at, opp], i) => {
      const e = go[i], up = i < 12 ? 1 : go[par], D0 = i < 12 ? at : nlerp(CAP[par][4], at, e), e1 = i < 12 ? e : up, th = Math.acos(max(-1, min(1, D0[1]))), ph = Math.atan2(D0[2], D0[0]), t = th * e1, p = ph + 2.6 * (1 - e1), a = i ? exp(mix(log((i < 12 ? 0.36 * aV : 0.15 * sizes[par])), log(ad0), e ** 0.8)) : aV; sizes.push(a);
      const lift = 1 + 0.10 * this.sig(th * 0.28, 0) * w2 + (i ? 0.17 : 0) * sin(PI * e), r = R * lift, S = sin(t / 2), Q = mulq(M, mulq([sin(p) * S, 0, -cos(p) * S, cos(t / 2)], (x => [0, sin(x), 0, cos(x)])(sg * q[0] * PI / 12))), D = rotq(Q, [0, 1, 0]), z = r * cos(a), P = [D[0] * z, cy + D[1] * z, D[2] * z], sc = R * sin(a) / RW;
      this.a.set([...Q, ...P, sc, Math.tan(a / 2), hu + 4 * (i < 12 ? 0 : par)], (DISC + i * 3) * 4); let v = 0; for (const o of this.eyes) { const x = [0, 1, 2].map(k => D[k] * r + (k === 1 ? cy : 0) - o.e[k]), d = hypot(...x), px = sc * RW * o.f / max(d, 0.35 * R), f0 = -(x[0] * D[0] + x[1] * D[1] + x[2] * D[2]) / d, zf = x[0] * o.F[0] + x[1] * o.F[1] + x[2] * o.F[2], w = sc * RW * 1.1, vis = zf > -w && abs(x[0] * o.R[0] + x[1] * o.R[1] + x[2] * o.R[2]) < zf * o.tx + w * o.sx && abs(x[0] * o.U[0] + x[1] * o.U[1] + x[2] * o.U[2]) < zf * o.ty + w * o.sy; v = max(v, px * px * (vis ? 1 : 0.03) * mix(1, 0.10 + 0.90 * sm(-0.45, 0.65, f0), w2)); }
      W.push(e > 0 ? v * (i && w2 < 1 ? i < 12 ? 0.2 + 0.8 * sm(0, 0.7, e) : 0.04 + 0.96 * sm(0.2, 0.8, e) : 1) : 0); sum += W[i];
    }); let c2 = 0; const sh = this.sh; W.forEach((v, i) => { sh[i] += (v / sum - sh[i]) * min(1, dt * 7); }); const tot = sh.reduce((a, b) => a + b, 0); sh.forEach((v, i) => { c2 += v / tot; this.a.set([i === 61 ? 2 : c2, v / tot], (DISC + i * 3 + 2) * 4 + 2); });
  }
  tick(app, dt, f, E, m) {
    const t0 = performance.now(), a = this.a, U = this.u, cam = app.cam; this.stamp++; this.settle = 1 - exp(-3 * dt); for (const b of this.fresh || []) U[BT * 4 + b] &= 0x7fffffff; this.fresh = [];
    // the sound, on springs, kept for four seconds so that it can travel
    const hit = f.kick, live = 1 - f.idle; this.pend += max(0, hit - (this.hw ?? 0) - 0.03) * live; this.hw = hit; this.ps = (this.ps || 0) + max(0, f.snare - (this.sw ?? 0) - 0.03) * live; this.sw = f.snare; if (this.head < 0 || app.head - this.head > 240) this.head = app.head - 1; if (E.kick > 0.35 || E.hit > 0.55) { if (this.t1[2] - this.t1[0] < 1.05) { this.t1[2]++; if (this.t1[2] % 4 === 0) this.t2[2]++; } }
    while (this.head < app.head) { this.head++; const h = 1 / 60, K = this.k, W = 10, Z = 0.86; K[1] += this.pend * 30; this.pend = 0; for (let q = 0; q < 2; q++) { K[1] += (-W * W * K[0] - 2 * Z * W * K[1]) * h / 2; K[0] += K[1] * h / 2; } const S = this.sn; S[1] += this.ps * 40; this.ps = 0; for (let q = 0; q < 2; q++) { S[1] += (-196 * S[0] - 25 * S[1]) * h / 2; S[0] += S[1] * h / 2; } for (const [t, w] of [[this.t1, 6], [this.t2, 2.8]]) { t[1] += (w * w * (t[2] - t[0]) - 1.7 * w * t[1]) * h; t[0] += t[1] * h; }
      this.h.set([K[0] < 0 ? K[0] * 0.55 : K[0], this.t1[0], this.t2[0], S[0]], (this.head & 255) * 4); }
    if (min(this.t1[0], this.t2[0]) > 48) for (const [t, c] of [[this.t1, 1], [this.t2, 2]]) { t[0] -= 24; t[2] -= 24; for (let i = 0; i < 256; i++) this.h[i * 4 + c] -= 24; }
    for (let l = 0; l < 8; l++) { let e = 0; const lo = 2 + l * 6; for (let b = lo; b < lo + 6; b++) e = max(e, app.audio.bands[min(47, b)] || 0); this.V[l] += (e * live - this.V[l]) * min(1, dt * (e > this.V[l] ? 14 : 5)); this.B[l] += (this.V[l] - this.B[l]) * min(1, dt * 10); }
    this.clock = app.head - 1 + app.hAcc;
    // the eyes
    this.s ??= 0; const nr = min(1, (cam.pose.dist / 3) ** 1.6); if (cam.want.shape && !(cam.want.dist < 0.35)) cam.want.shape = null; const old = cam.held && cam.want.dist < 0.35 && cam.want.shape, go = this.T === undefined ? 1 : min(1, app.dt0 * 8); this.T ??= 0.15; this.T += old ? (old[0] - this.T) * go : (0.14 + 0.17 * (this.en ?? 0) - this.T) * min(1, dt * 0.6 * nr); KEPT.g = this; if (cam.film && !cam.held && app.dir.now?.name === 'falling in' && this.apex !== undefined) { const h = this.apex - cam.pose.tgt[1]; cam.eye[1] += h; cam.pose.tgt[1] += h; } this.two = !!app.R.view2?.w; app.W.place.nearest = this.two ? 0.01 : 1e-10; if (this.two && cam.held && cam.want.dist < 0.01) cam.want.dist = 0.01;       // with two screens the second one still has to see the whole, so there you stop a little sooner
    this.frame(cam); const duo = app.spans() === 'wide' ? app.spread() : null, look = (c, v, o) => { const q = c.pose, H = v.h, asp = v.w / H, t = Math.tan(q.fov * PI / 360) / (app.S.lens || 1) * (o?.k || 1), tx = t * asp, cx = (o?.x || 0) * tx; return { e: c.eye, F: c.f, R: cx ? c.r.map((x, k) => x - c.f[k] * cx) : c.r, U: c.u, f: H / 2 / t, tx, ty: t, sx: sqrt(1 + (tx + abs(cx)) ** 2), sy: sqrt(1 + t * t) }; }; this.eyes = duo ? [look(cam, app.R.view, duo[0]), look(cam, app.R.view2, duo[1])] : [look(cam, app.R.view)]; if (!duo && app.R.view2?.w && app.cam2.pose && app.cam2.eye) this.eyes.push(look(app.cam2, app.R.view2)); this.ball(app, dt, f, E); this.low = 0.8 * (1 - sm(0.25, 0.60, abs(sin(cam.pose.pitch))));       // from the side everything lies packed together, so it gets a softer light
    this.H = app.R.view.h; const cd = cam.pose.dist; this.ry = this.two || this.s ? 0 : RW * this.eyes[0].f * sm(0.35, 0.10, cd) / (cd * this.K); const near = min(1, (cam.pose.dist / 3) ** 1.6), z = near * live, st = TAU / 12; this.yaw ||= 0; if (old) { const d = old[1] - this.yaw, st = old.slice(9, 25).some(x => x > 0.001 && x < 0.999) ? TAU : TAU / 4; this.yaw += (d - Math.round(d / st) * st) * go; } else this.yaw += dt * 0.06 * z * f.level * (0.4 + f.energy);
    // the harmony walks the figure round its family, and a new part of the music sends it somewhere else
    this.since = (this.since || 0) + dt * live * f.level; if (E.change || E.drop || this.since > 32 && E.kick > 0.5) this.since = 0, this.member((this.at + 1 + floor(Math.random() * (FAMILY.length - 1))) % FAMILY.length); this.grow(dt * live * sm(0.1, 0.8, near) * (0.5 + 0.8 * f.energy)); if (old?.length > 9) { let q = 9; for (const [k, F] of this.fan.entries()) { F.now = F.now.map(x => x + (old[q++] - x) * go); F.from = F.to = F.now; F.t = 1; F.still = true; KIND[k] = petals(F.b, F.now); } } this.hu ??= [1, 0]; for (const [i, v] of [cos(f.hue), sin(f.hue)].entries()) this.hu[i] += (v - this.hu[i]) * min(1, dt * 0.5);
    const g = this.goal, u = this.hu, want = [g.window + 0.03 * u[0], g.width + 0.015 * u[1], g.heart + 0.07 * u[1], g.twist + 0.25 * u[1] + 0.6 * this.B[3], g.tip + 0.10 * u[0], g.foot, g.hue + 0.04 * u[1]]; const fa = this.fam ||= [...FAM]; for (let i = 0; i < 7; i++) fa[i] += old ? (old[i + 2] - fa[i]) * go : (want[i] - fa[i]) * min(1, dt * (i === 3 ? 1.2 : 0.45) * (0.02 * (i === 6 ? 1 : min(1, cd / 0.3)) + z)); FAM[4] = fa[4]; FAM[5] = fa[5]; this.rest = (this.rest ?? 0) + (f.idle - (this.rest ?? 0)) * min(1, dt * 0.6); FAM[0] = fa[0]; FAM[1] = fa[1]; FAM[3] = fa[3]; FAM[2] = fa[2] + 0.030 * this.rest * near * sin((this.bt = (this.bt || 0) + dt) * 0.62); this.rip = 0.055 * near;       // in silence one slow breath, nothing else
    this.en = (this.en ?? 0) + (f.energy * live - (this.en ?? 0)) * min(1, dt * 0.5);
    // who is there
    this.fewNow = this.few; this.list = []; const rp = this.root.px || 700, w0 = this.calm(rp, this.K), k = this.sig(0, 0) * w0, n0 = KIND[0].n, c = this.heart(n0, 0, k, w0), Q = this.K, R = { x: -this.Ox * Q, z: -this.Oz * Q, s: Q, a: PI / 2 + this.yaw, y: -(this.Oy || 0) * Q, gx: 0, gz: 0, c, n: n0, code: 0, lev: 0, hue: 0.08 + fa[6], rx: 0, rz: 0, q: 1, k, px: rp, e: geo(n0, c) }; this.walk(this.root, R, this.px(this.dome(R.x, R.z, R.y), RW * Q));
    // Rolled in so fast that you flew past everything, into the dark? Then it takes you back to the last place where there was something to see, or back out if there was none.
    if (cam.held && !cam.gl && this.K > 1) { let q = 0; for (const n of this.list) if (n.z < 4 * cd * this.K) if (n.tiles?.length || n.px > 0.02 * this.H && max(n.px, n.R.s * this.ry) < 5 * this.H) q += n.tiles ? 9 : 1; const p = cam.pose, w = cam.want, G = this.good; this.well = q > 30 ? (this.well || 0) + dt : 0; if (this.well > 0.25) this.lost = 0; else if (q < 6) this.lost = (this.lost || 0) + dt; if (this.well > 0.25) this.good = { dist: p.dist, tgt: [...p.tgt] }; else if (this.lost > 0.25) { if (G && G.dist > w.dist * 1.01) { w.dist = G.dist; w.tgt = [...G.tgt]; this.lost = -1.2; } else w.dist *= exp(9 * min(dt, 0.05)); } } else { this.lost = 0; this.good = null; }
    for (const n of this.live) if (n.stamp !== this.stamp) this.drop(n); this.live = this.list;
    const nb = min(BLOCKS, floor((app.count || 2.5e6) / 256)); if (this.nb < nb) { const add = []; for (let b = nb; b-- > this.nb;) add.push(b); this.blk = add.concat(this.blk); this.nb = nb; } else if (nb < this.nb) { for (const n of this.list) for (const B of [...n.blk, ...(n.pv ? n.pv.values() : [])]) { const k = B.findIndex(b => b >= nb); if (k >= 0) this.give(B, k); } this.blk = this.blk.filter(b => b < nb); this.nb = nb; } const L = this.list; this.few += (min(2.4, max(1, this.few * (L.length / 1050) ** 0.5)) - this.few) * min(1, dt * 3); L.sort((p, q) => q.px - p.px); let D = 0; for (const n of L) for (let c = 0; c < NC; c++) D += c === 8 ? (n.tiles ? n.N[8] * 1.5 * n.tiles.length : 0) : n.N[c] * (c && c !== 6 ? 1 : 1.5); const dn = min(1.6, max(nb * 0.4, nb - L.length * 3) * 256 * 0.97 / D); this.dens = dn < this.dens ? dn : this.dens + (dn - this.dens) * min(1, dt * 2);
    let used = 0; const take = (B, want, head) => { while (B.length < want && this.blk.length) { const b = this.blk.pop(); U[BT * 4 + b] = (0xc0000000 | head | B.length << 11) >>> 0; this.fresh.push(b); B.push(b); } used += B.length; }, two = N => { const g = log2(max(1, N)); return 2 ** floor(g) * (g % 1 > 0.15 ? 2 : 1); };
    for (const n of L) {
      if (!n.slot) { if (!this.free.length) continue; n.slot = this.free.pop(); } const N = n.N;
      for (let c = 0; c < NC; c++) { const B = n.blk[c]; if (c === 8 || !(N[c] > 0 || B.length)) continue; if (c !== 10) N[c] *= this.dens; const want = N[c] < 6 ? 0 : min(32767, c === 0 || c === 6 ? two(N[c] / 256) : ceil(N[c] / 256)); this.give(B, want); take(B, want, n.slot | c << 26); if (B.length * 256 < N[c]) N[c] = B.length * 256; }
      if (n.tiles) { N[8] = max(16, N[8] * min(1, this.dens)); const V = n.pv ||= new Map(), want = min(128, max(1, two(N[8] / 16) / 16)), st = this.stamp; let q = 1e9; for (const t of n.tiles) { let B = V.get(t); if (!B) V.set(t, B = []); B.st = st; this.give(B, want); take(B, want, n.slot | t << 18 | 8 << 26); q = min(q, B.length); } for (const [t, B] of V) if (B.st !== st) { this.give(B); V.delete(t); } if (q < want) N[8] = min(N[8], q * 256); } else if (n.pv) { for (const B of n.pv.values()) this.give(B); n.pv = null; }
      const R = n.R, at = (ND + n.slot * 6) * 4; a[at] = R.x; a[at + 1] = R.z; a[at + 2] = R.s; a[at + 3] = R.a; a[at + 4] = R.y; a[at + 5] = R.gx; a[at + 6] = R.gz; a[at + 7] = R.c; a[at + 8] = R.code + 0.99 * (((R.an ?? 0) % 1 + 1) % 1); a[at + 9] = R.lev; a[at + 10] = R.hue; a[at + 11] = R.k; a[at + 12] = R.rx; a[at + 13] = R.rz; a[at + 14] = R.q; a[at + 15] = n.show;
      for (let c = 0; c < 6; c++) U[at + 16 + c] = 0x40000000 | log2(1 + N[c * 2]) * 737 + 0.5 | (log2(1 + N[c * 2 + 1]) * 737 + 0.5) << 16; U[at + 22] = 0x40000000 | n.on << 16 | n.vis; a[at + 23] = R.w;
    }
    for (const [k, F] of this.fan.entries()) { const P = KIND[k], o = (8 + k * 16) * 4; for (let j = 0; j < P.m; j++) a.set([P.a[j], P.w[j], P.g[j], P.d[j]], o + j * 4); a.set(P.live, (50 + k * 4) * 4); } for (const c of [0, 1, 5, 6, 8]) a.set([KIND[c].n, KIND[c].m, KIND[c].live.length, 0], (40 + HD(c)) * 4);
    { let n = this.root, q = n; while (q = n.kids?.[256]) { if (q.stamp !== this.stamp) break; n = q; } this.apex = this.dome(n.R.x, n.R.z, n.R.y)[1] / this.K + this.F[1]; }
    const e0 = this.eyes[0], e1 = this.eyes[1] || { e: [0, 1e6, 0], f: 0 }; a.set([this.Ox, this.Oz, this.K, this.T, ...e0.e, e0.f, ...e1.e, e1.f, this.bl, this.s, this.cy || 0, this.moved], 0); a.set(this.B, 16); a[24] = 1 / this.fewNow; a[25] = Math.sqrt(app.S.size);       // the beads lie edge to edge, so the grain size works at half strength here
    a.set(this.h, HIST * 4); app.R.d.queue.writeBuffer(app.R.auxBuf, 0, a);
    if (globalThis.window?.host?.job && this.stamp % 60 === 1) console.log(`trace mandala nodes ${L.length} blocks ${used}/${nb} dens ${this.dens.toFixed(2)} kick ${this.k[0].toFixed(2)} ball ${this.s.toFixed(2)} px ${this.root.px.toFixed(0)} petals ${KIND[0].n.toFixed(2)}/${KIND[1].n.toFixed(2)} member ${this.at} work ${(performance.now() - t0).toFixed(1)} ms`);
    return e0;
  }
}
// The point of the figure under the mouse, leaning toward the heart of the rosette you are pointing at, so that the wheel always has somewhere to go, for ever.
const under = (app, x, y) => {
  const g = app.mem.g, c = app.cam; if (!g?.F || !g.live.length || g.s) return null; const K = g.K, W = innerWidth, H = innerHeight, d = c.ray(x, y, W, H), f = H / 2 / (c.win?.th ?? Math.tan((c.pose || c.cur).fov * PI / 360)), sh = c.win?.off; let best = null, bs = K > 1 ? 1e9 : 9;
  for (const n of g.live) { const R = n.R, P = g.dome(R.x, R.z, R.y, []), v = P.map((q, i) => q - c.eye[i]), z = v[0] * c.f[0] + v[1] * c.f[1] + v[2] * c.f[2]; if (z <= 0) continue; const px = R.s * RW * f / z; if (px < 0.012 * H || px > 4 * H) continue; const pen = px > 0.7 * H ? 2.5 : 0; const X = W / 2 * (1 - (sh?.x || 0)) + (v[0] * c.r[0] + v[1] * c.r[1] + v[2] * c.r[2]) / z * f, Y = H / 2 * (1 + (sh?.y || 0)) - (v[0] * c.u[0] + v[1] * c.u[1] + v[2] * c.u[2]) / z * f, s0 = hypot(X - x, Y - y) / px, s = s0 + 0.25 * abs(Math.log(px / (0.25 * H))) + pen; if (s < bs) { bs = s; best = [P, z, s0]; } }
  if (!best && K > 1) return [...c.want.tgt];
  const h = best ? best[0] : g.dome(0, 0, 0.05 * K, []), nn = d[1]; let t = abs(nn) > 0.05 ? (h[1] - c.eye[1]) / nn : -1; if (t < 0 || t > 60) t = best ? best[1] : -1; if (t < 0) return K > 1 ? [...c.want.tgt] : null;
  const p = c.eye.map((q, i) => (q + d[i] * t) / K + g.F[i]); if (!best) return p;
  // Turning the wheel keeps this point still. Aim a little past the heart of the rosette and it settles gently under the mouse instead of sliding away, however long you go on.
  const w = c.want, o = c.pose, a = h.map((q, i) => q / K + g.F[i]), m = p.map((q, i) => i === 1 ? w.tgt[1] : w.tgt[i] + (q - o.tgt[i]) * w.dist / o.dist), k = 0.9 * sm(0.1, 0.9, best[2]); return a.map((q, i) => q + (q - m[i]) * (i === 1 ? 0.8 : k));
};
export default {
  under,
  id: 10, key: 'mandala', figure: true, label: 'The Endless Mandala', map, step, floor: 2.0, far: 8, amount: 2.0, pool: false,
  place: { keep: () => { const g = KEPT.g; return g?.fam ? { shape: [g.T, g.yaw, ...g.fam, ...g.fan.flatMap(F => F.now)] } : {}; }, big: [0, 1.11], c: [0, 0.1, 0], size: 2.1, floor: -9, nearest: 1e-10, near: [1.33, 0.22, 0.30], views: { top: { tgt: [0, 0, 0], dist: 7.9, fov: 34 }, front: { pitch: 0.76, dist: 6.1, fov: 38, tgt: [0, -0.05, 0.34] }, angle: { pitch: 0.52, dist: 5.7, yaw: 0.4, fov: 38, tgt: [0.12, -0.05, 0.28] }, low: { pitch: 0.36, dist: 3.7, fov: 50, tgt: [0.13, -0.10, 0.38] }, inside: { tgt: [0, 0.30, 1.10], pitch: 0.42, dist: 0.55, fov: 56 } } },
  shots: [
    { name: 'whole', pitch: [0.8, 1.1], dist: [7.3, 7.8], y: -0.5, fov: 38, blur: 0, w: 4 },
    { name: 'crown', pitch: [0.45, 0.62], dist: [5.8, 6.4], y: -0.25, fov: 38, blur: 0, w: 2 },
    { name: 'petals', pitch: [0.6, 0.9], dist: [1.1, 1.6], fov: 42, r: 1.4, y: 0.15, blur: 0, w: 2 },
  ],
  films: [
    { name: 'from above', role: 'wide', secs: 14, w: 2, big: 1, a: { pitch: 1.5708, dist: 9.6, fov: 34 }, b: { pitch: 1.5708, dist: 7.8, turn: 0.35 } },
    { name: 'the crown', role: 'wide', secs: 14, w: 2, a: { pitch: 0.46, dist: 6.2, fov: 36, at: [0, 0.08, 0.1] }, b: { pitch: 0.86, dist: 6.5, fov: 36, at: [0, -0.02, 0.36], turn: 0.55 } },
    { name: 'falling in', deep: true, role: 'close', secs: 15, w: 2, oneway: 1, a: { pitch: 1.5708, dist: 5.0, fov: 36, at: [0, 0.4, 0] }, b: { pitch: 1.5708, dist: 0.012, fov: 36, at: [0, 0.4, 0], turn: 0.9 } },
    { name: 'the rose', role: 'wide', secs: 13, w: 1.5, a: { pitch: 1.15, dist: 3.4, fov: 36, at: [0, 0.30, 0] }, b: { pitch: 0.80, dist: 2.3, fov: 36, at: [0, 0.34, 0], turn: 0.6 } },
    { name: 'over the petals', role: 'close', secs: 13, w: 2, a: { pitch: 0.62, dist: 1.9, fov: 42, at: [-0.35, 0.18, 1.35] }, b: { pitch: 0.78, dist: 1.25, fov: 42, at: [0.30, 0.22, 1.28], turn: 0.35 } },
    { name: 'one window', role: 'close', secs: 12, w: 1.5, a: { pitch: 1.30, dist: 1.25, fov: 40, at: [0.05, 0.22, 1.33] }, b: { pitch: 1.05, dist: 0.62, fov: 40, at: [-0.05, 0.22, 1.33], turn: 0.5 } },
    { name: 'along the lace', role: 'close', secs: 13, w: 1, a: { pitch: 0.36, dist: 2.5, fov: 46, at: [-0.2, 0.05, 1.15] }, b: { pitch: 0.56, dist: 1.9, fov: 46, at: [0.2, 0.10, 1.25], turn: 0.5 } },
    { name: 'sixty two', role: 'wide', secs: 15, w: 0, big: 3, a: { pitch: 0.42, dist: 6.4, fov: 37, at: [0, 0, 0] }, b: { pitch: 0.12, dist: 5.6, fov: 37, at: [0, 0, 0], turn: 0.5 } },
    { name: 'over the ball', role: 'wide', secs: 14, w: 0, big: 1.5, a: { pitch: 1.20, dist: 5.4, fov: 38, at: [0, 0, 0] }, b: { pitch: 0.65, dist: 4.4, fov: 42, at: [0, 0, 0], turn: 0.7 } },
    { name: 'among the roses', role: 'close', secs: 13, w: 0, big: 1, a: { pitch: 0.34, dist: 2.9, fov: 44, at: [0.3, 0.45, 1.0] }, b: { pitch: 0.14, dist: 2.2, fov: 44, at: [-0.3, 0.10, 1.2], turn: 0.5 } },
  ],
  tick(app, dt, f, E, m) {
    const g = m.g ||= new Garden(), e = g.tick(app, dt, f, E, m), S = app.S, dist = app.cam.pose.dist * g.K, base = 0.00118 * S.size * Math.pow(2.5 / max(S.count, 0.2), 0.25), rp = g.root.px, unit = dist / e.f * min(2.6, 1.05 * max(1, (rp / 1200) ** 0.5)) ;
    return { wA: FAM.slice(0, 4), wB: [g.rip, 0.85 + 0.6 * g.B[7], FAM[4], FAM[5]], water: null, sky: 0, sun: [0.25, 0.85, 0.45], vbox: [0, -40, 0, 0.5], fog: [0, 0, 0, 0], fogC: [0, 0, 0, 0], wave: { throw: 0, light: 0 }, powder: 0, beads: 0.3, motes: 0, grain: unit * Math.sqrt(S.size) / base, bright: 0.045, key: 0.6 - 0.22 * max(g.bl, g.low), rim: 0.6 - 0.28 * max(g.bl, g.low), bloom: 0.5, dark: 0 };
  },
  scenes: [['Rose Window', 'ink', 'gold', 'diamond', 0.015, 'rosewindow'], ['Peacock Lace', 'ink', 'gold', 'opal', 0.05, 'peacocklace'], ['Winter Rose', 'ink', 'gold', 'diamond', 0.015, 'winterrose']],
};
