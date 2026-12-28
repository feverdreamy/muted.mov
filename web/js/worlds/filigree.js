import { slowly, clamp, mix } from '../util.js';
// Filigree: the living Julia set, as jewellery. One figure, folded round into a rose of 5, 3 or 4 arms; its place of birth walks along the edge of the Mandelbrot set, and only music makes it walk.
// How far a point has to run before it escapes is the sound axis: deep bass in the wide outer rings, treble in the finest lace, and a beat runs along those rings from one to the other.
const map = /* wgsl */`
const LR = 9.42;                                    // how far out a point must run before its place in the pattern is read off: also the shape of a cell
fn cm(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn cdiv(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / dot(b, b); }
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
// ---- the sheet it is drawn on: flat, or bent toward a ball ----
fn sheet(w: vec2f) -> vec3f { let k = aux[261].y; let D = 1.0 + 0.25 * k * k * dot(w, w); return vec3f(w.x, 0.5 * k * dot(w, w), -w.y) / D + vec3f(0.0, aux[264].x, 0.0); }
fn unsheet(p: vec3f) -> vec2f { return vec2f(p.x, -p.z) / max(1.0 - 0.5 * aux[261].y * (p.y - aux[264].x), 1e-4); }
fn upon(p: vec3f) -> vec3f { let k = aux[261].y; return normalize(vec3f(-k * p.x, 1.0 - k * (p.y - aux[264].x), -k * p.z)); }
fn hits(o0: vec3f, d: vec3f) -> vec2f {             // where a ray passes through it: near and far, or -1
  let k = aux[261].y; let o = o0 - vec3f(0.0, aux[264].x, 0.0); let B = k * dot(o, d) - d.y; let C = k * dot(o, o) - 2.0 * o.y; let q = B * B - k * C; if (q < 0.0) { return vec2f(-1.0); }
  let r = -(B + select(-1.0, 1.0, B >= 0.0) * sqrt(q)); let a = select(-1.0, C / r, abs(r) > 1e-9); let b = select(-1.0, r / k, abs(k) > 1e-5); return select(vec2f(min(a, b), max(a, b)), vec2f(max(a, b), -1.0), min(a, b) <= 0.0);
}
// ---- the swell: every beat is a wave in the metal itself, that starts in the middle and runs out to the edge ----
fn swell(w: vec2f) -> vec3f { let r = length(w - aux[266].xy); let k = abs(aux[261].y); let x = select(r, 2.0 / max(k, 0.01) * atan(0.5 * k * r), k > 0.01) * aux[265].x * 40.0; let i = i32(x); if (i > 62) { return vec3f(0.0); } return mix(aux[272 + i].xyz, aux[273 + i].xyz, x - f32(i)); }       // how high it stands here, how steep, and how much light it carries: the height is gone before the border, so the outline stays true, but the light runs on to the last bead
fn above(p0: vec3f, k: f32, lift: f32) -> vec4f { let p = vec3f(p0.x, p0.y - lift, p0.z); let F = k * dot(p, p) - 2.0 * p.y; let h = -F / (1.0 + sqrt(max(1.0 + k * F, 0.0))); let s = vec3f(p.x, p.y - h, p.z) / max(1.0 - k * h, 0.05); return vec4f(vec2f(s.x, -s.z) / max(1.0 - 0.5 * k * s.y, 1e-4), h, 0.0); }       // the point of the sheet a thing floats over, and how high it floats
fn meet(ro: vec3f, rd: vec3f, t0: f32) -> f32 {     // where the ray meets the sheet once it is no longer smooth
  if (aux[265].z < 1e-5) { return t0; } let sg = select(1.0, -1.0, aux[265].y < 0.0); let c = dot(rd, upon(ro + rd * t0)) * sg; let span = aux[265].z * 1.25 / max(abs(c), 0.15); let dn = c < 0.0; let a = select(t0 - 0.1 * span, t0 - span, dn); var f0 = 0.0; var ta = a;
  for (var i = 0; i <= 9; i++) { let t = a + span * 1.1 * f32(i) / 9.0; let q = above(ro + rd * t, aux[261].y, aux[264].x); let f = (q.z * sg - swell(q.xy).x * abs(aux[265].y)) * select(-1.0, 1.0, dn); if (f <= 0.0) { if (i == 0) { return t0; } var lo = ta; var up = t; var fl = f0; var fu = f; var m = t;
      for (var n = 0; n < 4; n++) { m = mix(lo, up, clamp(fl / max(fl - fu, 1e-9), 0.08, 0.92)); let e = above(ro + rd * m, aux[261].y, aux[264].x); let g = (e.z * sg - swell(e.xy).x * abs(aux[265].y)) * select(-1.0, 1.0, dn); if (g > 0.0) { lo = m; fl = g; } else { up = m; fu = g; } }       // then closer and closer, so that a steep crest is as clean as the flat metal
      return mix(lo, up, clamp(fl / max(fl - fu, 1e-9), 0.0, 1.0)); } f0 = f; ta = t; }
  return t0;
}
var<private> gap: array<f32, 2>; var<private> again: bool;
fn nearby(ro: vec3f, rd: vec3f, t0: f32, i: i32) -> f32 {        // the ray next to one that has just been followed: one correction is enough, unless it falls over the edge of a crest
  if (aux[265].z < 1e-5) { return t0; } if (!again) { let t = meet(ro, rd, t0); gap[i] = t - t0; return t; }
  let t = t0 + gap[i]; let P = ro + rd * t; let q = above(P, aux[261].y, aux[264].x); let c = dot(rd, upon(P)); let d = (q.z - swell(q.xy).x * aux[265].y) / select(min(c, -0.15), max(c, 0.15), c > 0.0); if (abs(d) > 0.06 * aux[265].z) { return meet(ro, rd, t0); } return t - d;
}
fn skim(ro: vec3f, rd: vec3f) -> f32 {              // a ray that passes just outside the ball can still touch the crest of a wave
  let R = 1.0 / abs(aux[261].y); let o = vec3f(0.0, aux[264].x + 1.0 / aux[261].y, 0.0) - ro; let tc = dot(o, rd); let m2 = dot(o, o) - tc * tc; let Ro = R + aux[265].z; if (tc <= 0.0 || m2 > Ro * Ro) { return -1.0; } let a = tc - sqrt(Ro * Ro - m2); var f0 = 1e-4; var ta = a;
  for (var i = 1; i <= 9; i++) { let t = mix(a, tc, f32(i) / 9.0); let q = above(ro + rd * t, aux[261].y, aux[264].x); let f = q.z - swell(q.xy).x * aux[265].y; if (f <= 0.0) { return mix(ta, t, f0 / max(f0 - f, 1e-9)); } f0 = f; ta = t; }
  return -1.0;
}
// ---- the figure ----
struct Orb { z: vec2f, d: vec2f, j: i32, how: i32, dep: f32, r1: vec2f, silk: f32 };       // how: 0 still going, 1 escaped, 2 finer than a pixel
fn orbit(w: vec2f, px: f32) -> Orb {
  let P = aux[256]; let T = aux[257]; let Kf = aux[258]; var o: Orb; let k = Kf.x; let ki = i32(k); var de = w - T.xy; var off = 0; { let e = w - aux[266].xy; de -= (e + vec2f(-e.y, e.x) * aux[266].z) * (aux[266].w * swell(w).x); } de = cm(P.zw, de); var d = P.zw; let ns = i32(T.z); var z = P.xy + de; var begin = 0;
  // the first step gives it its number of arms
  { let u = z; var up = vec2f(1.0, 0.0); if (ns == 0) { for (var i = 1; i < ki; i++) { up = cm(up, u); } z = cm(up, u); } else { var s = vec2f(0.0); var wp = vec2f(1.0, 0.0); for (var i = 0; i < ki; i++) { s = cm(s, u) + wp; wp = cm(wp, P.xy); } for (var i = 1; i < ki; i++) { up = cm(up, u); } de = cm(de, s); z = aux[129].xy + de - Kf.yz; } d = k * cm(d, up); o.r1 = z; z += Kf.yz; }
  let Q = aux[267].zw; if (Q.x > 0.0) {             // in the great moment the figure goes on for ever: near its still point the rule only turns and stretches, so the way out from there can be begun as many steps earlier as you like, and the lace fills the whole ball from pole to pole with no edge and no seam
    let A = aux[268]; let e2 = aux[270]; let W = P.xy + cm(P.zw, w - T.xy); let lw = f32(ki) * log(max(length(W), 1e-9)) + Q.y; let aw = f32(ki) * atan2(W.y, W.x); let dl = aux[269].zw * exp(Q.y); var lu = lw; var au = aw;
    if (lw < 3.0) { let uu = exp(lw) * vec2f(cos(aw), sin(aw)) + dl; lu = log(max(length(uu), 1e-12)); au = atan2(uu.y, uu.x); } let nf = floor(Q.x); let n = ceil((lu + 3.2) / A.z); let m = min(n, nf); let v = exp(lu - m * A.z) * vec2f(cos(au - m * A.w), sin(au - m * A.w)); let v0 = exp(lw - m * A.z) * vec2f(cos(aw - m * A.w), sin(aw - m * A.w)); off = i32(m); begin = select(off, 0, n <= nf);
    let r = Q.x - m; let q = exp(-r * A.z) * vec2f(cos(r * A.w), -sin(r * A.w)); let b2 = cm(e2.xy, e2.xy) * 2.0; let a2 = e2.xy - cm(e2.xy, q); let a3 = e2.zw - cm(b2, q) + cm(b2 - e2.zw, cm(q, q)); let v2 = cm(v, v); z = A.xy + v + cm(a2, v2) + cm(a3, cm(v2, v)); d = f32(ki) * cm(cm(cdiv(v0, W), P.zw), vec2f(1.0, 0.0) + 2.0 * cm(a2, v) + 3.0 * cm(a3, v2)); o.r1 = exp(min(lw, 0.7)) * vec2f(cos(aw), sin(aw)); }
  let R2 = exp(2.0 * LR); let lim = 0.10 / (px * px); var was = 1e-6; var j = 1; var met = false; var wt = 0.42; var near = select(ns, 0, Q.x > 0.0);
  for (; j < 260; j++) {
    let r = dot(z, z); let q = dot(d, d) / (lim * max(r, 1.0)); if (!met && (q > 1.0 || r > R2)) { met = true; o.dep = f32(j) - log(q) / max(log(q / was), 0.7); } if (r > R2) { o.how = 1; break; } if (q > 60.0) { o.how = 2; break; } was = q;
    if (j > begin && wt > 0.012 && !met) { let e = z - aux[268].xy; let go = smoothstep(0.004, 0.09, dot(e, e)); o.silk += wt * go * 2.0 * z.x * z.y / (r + 0.02) * clamp(-0.4 * log(q), 0.0, 1.0); wt *= 1.0 - 0.18 * go; }       // which way the path leaned, step by step, as soon as it has left the still point: a slow silk for the places where the lace itself is too fine to see
    d = 2.0 * cm(z, d); if (j < near) { let m0 = aux[128 + j].xy; if (dot(de, de) > 0.01 * dot(m0, m0)) { near = 0; } else { de = cm(de, 2.0 * m0 + de); z = aux[129 + j].xy + de; } }       // close to the middle point's own path only the small difference is followed, which is what keeps it sharp however deep you go; every pixel leaves that path for itself, as soon as it has really gone elsewhere
    if (j >= near) { z = cm(z, z) + aux[clamp(j - off, 0, 127)].xy; }
  }
  o.dep -= f32(off); o.z = z; o.d = d; o.j = j - off; return o;
}
struct Cell { L: f32, v: f32, s: f32, dep: f32, gl: f32, nL: vec2f, nP: vec2f };       // where a point lies in the pattern: L and v its place in its cell, dep how deep, gl how fast that changes, nL and nP which way
fn cell(o: Orb) -> Cell { var c: Cell; let r2 = dot(o.z, o.z); c.L = 0.5 * log(r2); c.v = atan2(o.z.y, o.z.x) / TAU; let g = cm(o.d, vec2f(o.z.x, -o.z.y)) / r2; c.gl = length(g); c.nL = vec2f(g.x, -g.y) / c.gl; c.nP = vec2f(g.y, g.x) / c.gl; c.s = 1.0 - log2(c.L / LR); c.dep = f32(o.j) + c.s; c.v = fract(c.v + 0.5 - at(c.dep).w * c.L / LR) - 0.5; return c; }
fn at(dep: f32) -> vec4f { let x = clamp(dep, 0.0, 126.0); let i = i32(x); return mix(aux[i], aux[i + 1], x - f32(i)); }       // what the music is doing at this depth: c, light, sway
fn sweepOf(r1: vec2f) -> f32 { let r = min(length(r1), 2.5); return 0.5 * r1.x / (r + 0.3) + 0.35 * r; }
fn hueAt(h: f32) -> f32 { return 0.66 * abs(2.0 * fract((h + aux[261].z) * 0.5) - 1.0); }       // the enamels, there and back again, so no two neighbours clash
fn hues(h: f32) -> vec3f { return ramp(hueAt(h)); }
fn band(dep: f32) -> f32 { let b = 0.5 + 0.5 * cos(TAU * (dep - aux[261].w) / aux[264].w); return b * b; }
struct Vine { x: f32, hw: f32, S: f32, Fl: f32, m: f32, sv: f32, inner: bool };
fn vine(c: Cell) -> Vine { var q: Vine; let s = c.s; q.S = s * s * (3.0 - 2.0 * s); let av = abs(c.v); q.sv = select(-1.0, 1.0, c.v > 0.0); q.Fl = TAU * 1.5 * s * (1.0 - s) / (c.L * 0.6931); q.m = sqrt(1.0 + q.Fl * q.Fl); q.x = TAU * (av - 0.25 * q.S) / q.m; q.hw = 0.017 * c.L; q.inner = av < 0.25 * q.S; return q; }
`;
const sky = /* wgsl */`
var<private> fine: bool = false;                     // set when the pattern here is small enough to be worth looking at more than once
fn gold(N: vec3f, rd: vec3f, rough: f32) -> vec3f { let R = reflect(rd, N); return ramp(0.90) * (0.16 + env(R, rough) * 1.3 + G.key.rgb * 0.7 * max(dot(N, G.L0.xyz), 0.0)) + G.key.rgb * pow(max(dot(R, G.L0.xyz), 0.0), 60.0) * 2.0; }
fn line(x: f32, hw: f32, pl: f32) -> f32 { let h = max(hw, pl * 0.6); return (1.0 - smoothstep(h - pl * 0.75, h + pl * 0.75, abs(x))) * min(1.0, hw / h); }
fn bead(N0: vec3f, dir: vec3f, x: f32, hw: f32, pl: f32) -> vec3f { let q = clamp(x / max(hw, pl * 0.6), -1.0, 1.0) * smoothstep(0.3, 1.5, hw / pl); return normalize(N0 * sqrt(max(1.0 - q * q, 0.03)) + dir * q); }
fn melt(dep: f32, sweep: f32, lit: f32, silk: f32) -> vec3f {       // lace too fine to see: deep enamel with thin gold lines in it, like agate
  let b = band(dep + silk * 0.6); let col = hues(dep * aux[261].x + sweep + silk * 0.10); let l1 = 0.5 + 0.5 * cos(silk * 42.0); let l2 = 0.5 + 0.5 * cos(silk * 42.0 + 1.6 + dep * 0.5); let deep = mix(col * col * 1.4, col, 0.35);
  return deep * (0.10 + 0.75 * smoothstep(0.1, 0.9, b) + 1.6 * lit) * (0.30 + 0.70 * l2) + hues(dep * aux[261].x + sweep + 0.30) * pow(l1, 10.0) * (0.14 + 0.30 * b + 0.8 * lit) + hues(dep * aux[261].x + sweep + 0.55) * 0.12 * smoothstep(0.80, 0.99, b) * l2;
}
fn facets(q: vec2f, seat: f32) -> vec4f {           // one cut stone seen from above, q in its round: which way each face leans (xy), how bright its edge is, and a number of its own
  let r = length(q); let a = atan2(q.y, q.x) / TAU * 8.0 + 0.5; let i = floor(a); let f = abs(a - i - 0.5) * 2.0; let mid = (i) / 8.0 * TAU; let hv = (floor(a - 0.5) + 0.5) / 8.0 * TAU; let t = r * cos((a - i - 0.5) / 8.0 * TAU);
  if (t < 0.46) { return vec4f(0.0, 0.0, 0.0, seat); }                                              // the table
  let y = (t - 0.46) / 0.54; if (f * 0.62 > 1.0 - y * 1.25 && y < 0.8) { return vec4f(vec2f(cos(hv), sin(hv)) * 0.30, 0.0, seat + i + 9.0); } if (y > 0.45 + 0.42 * (1.0 - f)) { let h2 = mid + select(-0.2, 0.2, a - i > 0.5); return vec4f(vec2f(cos(h2), sin(h2)) * 0.85, 0.0, seat + 2.0 * i + select(0.0, 1.0, a - i > 0.5) + 30.0); }
  return vec4f(vec2f(cos(mid), sin(mid)) * 0.55, 0.0, seat + i + 60.0);
}
fn cut(q: vec2f, X: vec3f, Y: vec3f, up: vec3f, rd: vec3f, body: vec3f, seat: f32) -> vec3f {       // light inside a cut stone: every face throws back its own piece of the room
  let f = facets(q, seat); let N = normalize(up + X * f.x + Y * f.y); let R = reflect(rd, N); let T = refract(rd, N, 0.42); var iq = -q * 1.9 + 0.35 * vec2f(dot(T, X), dot(T, Y)); let i2 = dot(iq, iq); if (i2 > 1.0) { iq /= i2; } let inner = facets(iq, seat + 100.0); let B = reflect(T, normalize(up + (X * inner.x + Y * inner.y) * 0.9)); let o = fract(sin(f.w * 12.99 + inner.w * 78.23) * 437.58) * TAU;
  let s = dot(B, G.L0.xyz) * 5.0 + o; let w = 0.5 + 0.5 * cos(vec3f(s, s + 0.35, s + 0.7)); let fl = pow(0.5 + 0.5 * cos(o * 3.0 + dot(rd, X) * 23.0 + dot(rd, Y) * 17.0 + G.time.x * 0.5), 90.0); return G.key.rgb * fl * 5.0 + body * (0.10 + 0.85 * w.y) + pow(w, vec3f(9.0)) * (0.25 + body) * 1.1 + G.key.rgb * pow(max(dot(R, G.L0.xyz), 0.0), 40.0) * 1.6 + env(R, 0.25) * 0.08;
}
fn graved(u: f32, sp: f32) -> f32 { let d = (fract(u + 0.5) - 0.5) * sp; let a = (d - 0.9) / 0.8; let b = (d + 0.9) / 0.8; return 0.75 * exp(-a * a) - 0.6 * exp(-b * b); }
fn silkOf(u: f32, sp: f32) -> f32 { let oc = clamp(log2(max(sp, 1e-3) / 11.0), 0.0, 9.0); let oi = floor(oc); let f = oc - oi; let k = exp2(oi); return (graved(u * k, sp / k) * (1.0 - 0.35 * f) + graved(u * k * 2.0, 0.5 * sp / k) * f * 0.65) * smoothstep(9.0, 16.0, sp); }       // cut with a fine graver: the nearer you come, the more lines there are between the lines, and each is a hair with a bright side and a dark one
fn stone(q: vec2f, X: vec3f, Y: vec3f, up: vec3f, rd: vec3f, sc0: vec3f, lit: f32, soft: f32) -> vec3f {       // a round polished stone: a star, a cut gem, or a moon
  let sc = sc0 * clamp(0.22 / max(dot(sc0, vec3f(0.3, 0.6, 0.1)), 0.02), 1.0, 3.0); let kind = aux[264].z; let r2 = min(dot(q, q), 1.0); let l2 = vec2f(dot(G.L0.xyz, X), dot(G.L0.xyz, Y)); let v2 = vec2f(dot(rd, X), dot(rd, Y)); let Ns = normalize(up * sqrt(max(1.0 - r2 * 0.92, 0.05)) + X * q.x + Y * q.y); let Rs = reflect(rd, Ns); let rimf = 0.04 + 0.96 * pow(1.0 - max(dot(Ns, -rd), 0.0), 5.0);
  if (kind > 0.5 && kind < 1.5) { return cut(q, X, Y, up, rd, sc * (0.55 + 2.0 * lit), 3.0) + sc * lit; }
  let big = smoothstep(0.05, 0.012, soft); let rq = length(q - 0.12 * v2); let an = atan2(q.y, q.x); var under = mix(1.0, 0.62 + 0.38 * cos(rq * 34.0 + 2.4 * cos(an * 6.0) * rq) , big) * mix(1.0, 0.75 + 0.25 * cos(an * 24.0 + rq * 9.0), big * smoothstep(0.15, 0.5, rq));
  if (kind < 0.5) { let p = q - 0.12 * v2; let hx = max(abs(p.x * 0.9553 + p.y * 0.2955), max(abs(p.x * 0.2217 + p.y * 0.9751), abs(p.x * 0.7337 - p.y * 0.6795))); under = mix(1.0, 0.62 + 0.38 * cos(hx * 56.0), big) * (1.0 + 0.8 * silkOf(hx * 8.913, 0.1122 / soft)); }       // a star stone: fine needles lie in it in six-sided rings, and it is they that make the star
  let e = q - 0.42 * l2 - 0.55 * v2; let glow = pow(sat(0.55 - 0.5 * dot(q, l2)), 2.0) * (0.35 + 0.65 * r2); var c = sc * (0.25 + 0.75 * sc) * (0.22 + 1.5 * glow + 2.4 * lit) * under * (1.0 - 0.45 * r2 * r2); let dot0 = G.key.rgb * exp(-dot(e, e) / (0.004 + soft * soft)) * 1.6;
  if (kind < 0.5) { var st = 0.0; for (var i = 0; i < 3; i++) { let a = f32(i) * PI / 3.0 + 0.3; let d = vec2f(cos(a), sin(a)); let x = abs(e.x * d.y - e.y * d.x); let y = abs(dot(e, d)); let wd = 0.030 * exp(-1.2 * y) + soft * 0.5; st += exp(-x * x / (wd * wd)) * exp(-2.0 * y) * 0.030 / wd; } c += (sc + 0.25) * st * (0.75 + 2.0 * lit); }
  else { let sh = exp(-dot(e, e) * 2.4); let u = q.x * 0.31 + q.y * 0.95 + 0.12 * sin(q.x * 2.6 + 1.0); let lam = silkOf(u * 7.0, 0.1428 / soft) * big; let ir = 0.5 + 0.5 * cos(vec3f(0.0, 2.1, 4.2) + 7.5 * length(e) + 3.0 * u);       // a moonstone: a blue light floats in it, on leaves finer than a hair, with a rainbow round its edge
    c = sc * 0.10 * under + mix(vec3f(0.08, 0.26, 0.90), sc + 0.08, 0.40) * sh * (0.70 + 2.2 * lit) * (1.0 + 1.1 * lam) + ir * ir * sh * (1.0 - sh) * (0.9 + 2.0 * lit) * (1.0 + 0.5 * lam); }
  return c + dot0 + env(Rs, 0.5) * rimf * 0.5;
}
fn tame(x: f32) -> f32 { return x / (1.0 + 0.22 * x); }       // colour may glow, but never bleach
fn lay(c: ptr<function,vec4f>, x: vec3f, k: f32) { *c = mix(*c, vec4f(x, 1.0), k); }
fn paint(w: vec2f, px: f32, P: vec3f, up0: vec3f, rd: vec3f) -> vec4f {
  let o = orbit(w, px); let sweep = sweepOf(o.r1); if (o.how == 2) { return vec4f(melt(o.dep + 6.0, sweep, at(o.dep + 6.0).z, o.silk), 1.0); } if (o.how == 0) { return vec4f(0.0); }
  let C = cell(o); let H = aux[258].w; let row = f32(o.j) - H; if (row < -2.5) { return vec4f(0.0); }       // row: how many rows inside the edge of the figure
  let k = aux[261].y; let Dk = 1.0 + 0.25 * k * k * dot(w, w); let e1 = vec3f(1.0 - 0.5 * k * k * w.x * w.x / Dk, k * w.x / Dk, 0.5 * k * k * w.x * w.y / Dk); let e2 = vec3f(-0.5 * k * k * w.x * w.y / Dk, k * w.y / Dk, -(1.0 - 0.5 * k * k * w.y * w.y / Dk)); let up = up0 * sign(-dot(up0, rd));
  let WL = e1 * C.nL.x + e2 * C.nL.y; let WP = e1 * C.nP.x + e2 * C.nP.y; let nv = max(dot(up, -rd), 0.05);       // the two directions of the pattern, out in the world
  let pl = px * C.gl / mix(1.0, nv, 0.5); let cs = TAU / pl; let L = C.L; let v = C.v; let av = abs(v); let s = C.s; let dep = C.dep; let ring = swell(w).z; let r2 = ring * ring; let lit = at(dep).z + 0.75 * r2 / (1.0 + 0.45 * r2);       // pl: one pixel measured in the pattern   cs: one cell measured in pixels
  let V = vine(C); let F = V.x * V.m; let inner = V.inner; let sv = V.sv; let h0 = dep * aux[261].x + sweep; let b0 = band(dep); var c = vec4f(0.0);
  fine = fine || cs < select(22.0, 17.0, aux[267].z > 0.0) || row < 1.6; let LT = vec2f(dot(G.L0.xyz, WP) * sv, dot(G.L0.xyz, WL));       // where the eye and the light lean, measured in the pattern
  let rx = select(L - 2.0 * LR, L - LR, L < 1.42 * LR); let thin0 = mix(0.10, 1.0, smoothstep(12.0, 40.0, cs)); let near = smoothstep(5.0, 18.0, cs);       // near: 0 where a cell is so small that its colours would only mix to grey: there one colour speaks
  if (row > -0.5) {
    // the glass: deep in the middle, dark where the metal throws its shadow, and engraved underneath, so the engraving slides when you tilt it
    let ly = 2.0 * s - 1.0; let wid = max(select(PI - 0.5 * PI * V.S, 0.5 * PI * V.S, inner), 0.05); let lx = select((av - 0.5) * TAU / wid, v * TAU / wid, inner);
    let Nd = normalize(up + 0.45 * (WP * lx * select(sv, 1.0, inner) - WL * ly)); let fr = 0.04 + 0.96 * pow(1.0 - max(dot(Nd, -rd), 0.0), 5.0); let col = hues(h0 + select(0.0, 0.35, inner));
    let q0 = select(vec2f((av - 0.5) * TAU * sv, L - LR * 1.9), vec2f(v * TAU, L - LR * 0.9), inner) + vec2f(dot(rd, WP), dot(rd, WL)) / nv * 0.05 * L; let an = atan2(q0.y, q0.x); let far = length(q0); let sp = far / pl * 0.1745; let turn = an * 36.0 + 2.5 * sin(far * 1.4); let ray = 0.5 + 0.5 * cos(turn);
    let en = mix(0.70, mix(0.36, 0.62, smoothstep(12.0, 40.0, sp)) + mix(0.64, 0.30, smoothstep(12.0, 40.0, sp)) * ray, smoothstep(4.0, 12.0, sp)) * (1.0 + silkOf(turn / TAU, sp));
    let shx = V.x + dot(LT, vec2f(1.0, V.Fl)) / V.m * 0.045 * L; let ew = min(abs(V.x), abs(shx) + 0.35 * V.hw); let er = min(abs(rx), abs(rx + LT.y * 0.02 * L));
    c = vec4f(col * tame(0.05 + 1.25 * b0 + 1.6 * lit) * mix(1.35, 1.0, smoothstep(10.0, 40.0, cs)) * en * mix(0.12, 1.0, smoothstep(0.0, 0.085 * L, ew)) * mix(0.35, 1.0, smoothstep(0.0, 0.03 * L, er)) + env(reflect(rd, Nd), 0.25) * fr * 0.55, 1.0) * smoothstep(1.5, 2.5, row + aux[264].y * 4.0);
  }
  // a round stone in its own gold collar between every two stems. Beyond the pearls of the border there are only tiny beads, that open into stones when the swell has crossed the whole figure and leaves it
  let small = select(1.0, 0.10 + 0.34 * smoothstep(0.08, 0.7, ring), row < -1.5); let ds = vec2f((0.5 - av) * TAU, L - LR * 1.36); let rr = 0.156 * LR * small; let dd = length(ds); if (dd < rr * 1.6) {
    let q = vec2f(ds.x * sv, ds.y) / rr; let X = -WP; let dir = normalize(X * q.x + WL * q.y + up * 1e-4); var gem = stone(q, X, WL, up, rd, mix(hues(h0) * 0.9, hues(h0 + 0.85), near), lit + 1.6 * aux[128 + clamp(o.j, 0, 127)].w, pl / rr);
    let M = aux[267]; if (M.y > 0.0) { let mw = aux[256].xy + cm(aux[256].zw, w - aux[257].xy); let ml = length(mw); if (ml < M.x * 1.1) { gem = mix(gem, stone(mw / M.x, e1, e2, up, rd, hues(h0 + 0.85), lit, min(px * length(aux[256].zw) / M.x, 0.05)), M.y); } }       // the great one in the middle is a single stone, though the rule folds it round as many times as there are arms
    c = vec4f(c.rgb * mix(1.0, 0.35, smoothstep(1.6 * rr, 1.15 * rr, dd)), c.a); lay(&c, gem * select(1.0, 0.72, row < -0.5), 1.0 - smoothstep(rr - pl, rr, dd)); let bq = clamp((dd - rr) / (0.13 * rr), -1.0, 1.0); lay(&c, gold(normalize(up * sqrt(1.05 - bq * bq) + dir * bq), rd, 0.2), line(dd - rr, 0.13 * rr, pl) * thin0);
    let bn = 40.0; let bp = rr * TAU / bn; let ba = (fract(atan2(q.y, q.x) / TAU * bn) - 0.5) * bp; let bd = vec2f(ba, dd - rr * 1.18) / (0.46 * bp); let bl = length(bd); if (bl < 1.3 && bp > 5.0 * pl) { let tn = normalize(-X * q.y + WL * q.x + up * 1e-4); let on = smoothstep(5.0, 9.0, bp / pl) * (1.0 - smoothstep(1.0 - 2.2 * pl / bp, 1.0 + 2.2 * pl / bp, bl)); lay(&c, gold(normalize(up * sqrt(max(1.05 - bl * bl, 0.05)) + tn * bd.x + dir * bd.y), rd, 0.25), on); } }       // tiny gold beads round the collar, as soon as they are big enough to see
  // the wires: a ring round every row, beaded like the edge of a coin, and the vine itself, set with small cut stones. The ring that closes the figure is a heavy one
  let thin = mix(0.12, 1.0, smoothstep(6.0, 26.0, cs)); let rim = select(select(0.0, 1.0, L > 1.42 * LR), select(0.0, 1.0, L < 1.42 * LR), row < 0.0); let hr = 0.0065 * L * select(1.0, 3.0, abs(row + 0.5) < 0.9 && rim > 0.5);
  if (row > -0.5 || (row > -1.5 && rim > 0.5)) { lay(&c, gold(bead(up, WL, rx, hr, pl), rd, 0.3), line(rx, hr, pl) * thin);
    if (hr > 2.2 * pl) { let bn = select(26.0, 52.0, L < 1.42 * LR); let bd = vec2f((fract(v * bn) - 0.5) * TAU / bn, rx) / (1.5 * hr); let bl = length(bd); let on = smoothstep(2.2, 4.0, hr / pl) * (1.0 - smoothstep(1.0 - 0.7 * pl / hr, 1.0 + 0.7 * pl / hr, bl)); lay(&c, gold(normalize(up * sqrt(max(1.05 - bl * bl, 0.05)) + WP * bd.x + WL * bd.y), rd, 0.25), on); } }
  if (row > -0.5) { let nV = (WP * sv + WL * V.Fl) / V.m; let tV = (WL - WP * sv * V.Fl) / V.m; lay(&c, gold(bead(up, nV, V.x, V.hw, pl), rd, 0.2), line(V.x, V.hw, pl) * thin);
    if (V.hw > 3.0 * pl && abs(V.x) < V.hw) { let y0 = 26.0 * (1.0 - s); let y = (fract(y0) - 0.5) * L * 0.6931 / 26.0 * V.m; let q = vec2f(V.x, y) / (0.74 * V.hw); let on = smoothstep(3.0, 6.0, V.hw / pl); let r = length(q); if (r < 1.0 + 2.0 * pl / V.hw) { lay(&c, cut(q, nV, tV, up, rd, vec3f(0.80, 0.88, 1.0) * (0.45 + lit), floor(y0) + 7.0 * f32(o.j)), on * (1.0 - smoothstep(1.0 - 1.4 * pl / V.hw, 1.0, r))); } } }
  return mix(vec4f(melt(o.dep + 6.0, sweep, at(o.dep + 6.0).z, o.silk), 1.0) * smoothstep(-0.2, 0.2, dep - H), c, smoothstep(2.2, 5.0, cs));
}
fn look(rd: vec3f) -> vec3f {
  let ro = G.camPos.xyz; var h = hits(ro, rd); var c = vec3f(0.0); var T = 1.0; let past = h.x <= 0.0 && h.y <= 0.0 && aux[264].y > 0.3 && aux[265].z > 1e-5; if (past) { h.x = skim(ro, rd); }
  for (var i = 0; i < 2; i++) { let t = select(h.y, h.x, i == 0); if (t <= 0.0 || t > 4000.0 || T < 0.02) { continue; } var t1 = t; if (!past) { t1 = nearby(ro, rd, t, i); } let P = ro + rd * t1; let w = above(P, aux[261].y, aux[264].x).xy; var up = upon(P); let k = aux[261].y; let D = 1.0 + 0.25 * k * k * dot(w, w); if (dot(w, w) > 1e6) { continue; } if (aux[265].z > 1e-5) { let e = w - aux[266].xy; let u = e / (length(e) + 1e-5); up = normalize(up - normalize(sheet(w + u * 0.01 * (length(w) + 0.1)) - sheet(w) + vec3f(1e-9)) * swell(w).y * aux[265].y * aux[265].x); }
    let q = paint(w, t / G.camPos.w / sqrt(max(abs(dot(rd, up)), 0.02)) * D, P, up, rd); let under = above(ro, aux[261].y, aux[264].x).z > 0.0 && dot(rd, upon(P)) > 0.0; var eye = 1.0; if (aux[267].z > 0.0) { let m = aux[256].xy + cm(aux[256].zw, w - aux[257].xy); eye = mix(1.0, 0.05 + 0.95 * smoothstep(0.03, 0.36, min(length(m), 5.0 * length(aux[256].zw) / (k * k * length(w) + 1e-6))), smoothstep(0.0, 0.11, aux[267].z * aux[268].z / (9.2 * aux[258].x))); }       // the lace without end has a dark eye to fall into
    c += T * q.rgb * eye * clamp(1.0 + 2.0 * dot(up - upon(P), vec3f(-0.62, 0.25, -0.74)), 0.35, 1.9) * select(1.0, mix(0.12, 1.0, smoothstep(0.0, 0.5, aux[264].y)), under) * mix(1.0, 0.32 + 0.92 * sqrt(abs(dot(rd, upon(P)))), aux[264].y); T *= 1.0 - q.a; }
  return c;
}
fn sky(rd: vec3f) -> vec3f {                        // where the lace is fine it is looked at four times, a quarter of a pixel apart, so it never crawls
  let k = length(G.camF.xyz) / G.camPos.w; let a = G.camR.xyz * k; let b = G.camU.xyz * k; var at4 = array<vec2f, 4>(vec2f(0.0), vec2f(0.46, 0.19), vec2f(-0.19, 0.46), vec2f(-0.27, -0.46)); var n = 1; var c = vec3f(0.0); again = false;
  if (aux[267].z > 0.0) { at4[1] = vec2f(0.45, 0.22); at4[2] = vec2f(-0.42, 0.30); }       // while everything streams past, three looks do the work of four
  for (var i = 0; i < 4; i++) {                     // one loop, so the drawing is only compiled once: that is ready far sooner
    if (i >= n) { break; } var q = rd; if (i > 0) { q = normalize(rd + a * at4[i].x + b * at4[i].y); } c += look(q);
    if (i == 0) { if (!fine) { return c; } again = true; n = select(4, 3, aux[267].z > 0.0); }
  }
  return c / f32(n);
}
`;
const step = /* wgsl */`
fn seed(i: u32) -> vec3f {                          // somewhere on the sheet, chosen evenly across the picture you are looking at, so there are always grains where you look
  if (hf(i * 5u + 31u) < 0.25 && aux[257].w > 0.99) { let r = 1.7 * sqrt(R.x); return vec3f(vec2f(cos(R.y * TAU), sin(R.y * TAU)) * r, 1.0); }
  let u = (R.xy * 2.0 - 1.0) * 1.06; let d = normalize(G.camF.xyz + G.camR.xyz * u.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * u.y * 0.5 * G.res.y / G.camPos.w); let h = hits(G.camPos.xyz, d); let t = select(h.x, h.y, h.y > 0.0 && R.z < 0.4); if (t <= 0.0 || t > 30.0) { return vec3f(0.0); }
  return vec3f(unsheet(G.camPos.xyz + d * t), 1.0);
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let u1 = hf(i * 5u + 21u); let u2 = hf(i * 5u + 22u); let u3 = hf(i * 5u + 23u); let kc = aux[261].y; (*o).size = 0.0; let was = (*p).pos; var w: vec2f; let M0 = aux[269]; var fresh = first || was.y < -20.0 || R2.x < dt * aux[263].x;
  w = cm(aux[262].xy, above(was, M0.x, M0.y).xy) + aux[262].zw;
  if (!fresh) { let q = G.viewProj * vec4f(was, 1.0); if (hf(i * 5u + 31u) >= 0.25 && (q.w < 0.0 || max(abs(q.x), abs(q.y)) > q.w * 1.15)) { fresh = true; } }       // most, below: a grain is a glint, never bigger than a few pixels, however close you are
  if (fresh) { let q = seed(i); if (q.z < 0.5) { (*p).pos = vec3f(0.0, -30.0, 0.0); return; } w = q.xy; (*p).age = 0.0; }
  let S0 = sheet(w); let z = dot(S0 - G.camPos.xyz, G.camF.xyz); let D = 1.0 + 0.25 * kc * kc * dot(w, w); let px = max(z, 0.001) / G.camPos.w; let ob = orbit(w, px * D); let sweep = sweepOf(ob.r1);
  let dia = isSecond(i); var ct = 0.9; var glow = 0.0; var size = 1.0; var up = 0.0; var show = 1.0; let rp = k.r / px; let most = 1.7 * max(G.res.y / 1000.0, 1.0) / rp; var few = clamp(aux[263].y / max(rp * rp, 0.6), 0.0, 1.0);
  let mid = mix(0.10, 1.0, smoothstep(0.10, 0.55, length(aux[256].xy + cm(aux[256].zw, w - aux[257].xy)))); show = mid;       // the pattern gathers round the middle: fewer grains there, or it burns white
  if (ob.how == 1) {
    let C = cell(ob); let row = f32(ob.j) - aux[258].w; if (row < -1.5) { (*p).pos = vec3f(0.0, -30.0, 0.0); return; }
    let V = vine(C); let pl = px * D * C.gl; let cs = TAU / pl; let A = at(C.dep); var mv = vec2f(0.0); let ds = vec2f((0.5 - abs(C.v)) * TAU, C.L - LR * 1.36); let dd = length(ds); let rr = 0.156 * LR;
    if (cs > 5.5) {
      var x = V.x; var hw = V.hw; var n2 = (C.nP * V.sv + C.nL * V.Fl) / V.m; let inStone = dd < rr * 0.86;
      if (row < -0.5 || u1 > 0.80) { x = dd - rr; hw = 0.13 * rr; n2 = (C.nL * ds.y - C.nP * V.sv * ds.x) / max(dd, 1e-4); if (row < -0.5 && C.s > 0.9 && u1 < 0.5) { x = C.L - LR; hw = 0.02 * C.L; n2 = C.nL; } } else if (u1 > 0.55) { x = select(C.L - 2.0 * LR, C.L - LR, C.L < 1.42 * LR); hw = 0.0065 * C.L; if (row < 0.5 && C.L > 1.42 * LR) { hw *= 3.0; } n2 = C.nL; }
      if (dia && inStone && u3 < select(0.16, 0.08, row < -0.5)) { size = min(0.75, most); show *= smoothstep(8.0, 20.0, cs); ct = hueAt(C.dep * aux[261].x + sweep + 0.85); up = 0.004 * min(1.0, 40.0 * px); glow = 0.8 * aux[128 + clamp(ob.j, 0, 127)].w; }
      else {
        mv = -n2 * clamp(x - hw * (u3 * 1.6 - 0.8), -1.5, 1.5) / C.gl; show *= 1.0 - smoothstep(1.3 * hw + 1.5 * pl, 2.0 * hw + 3.0 * pl, abs(x));
        size = min(min(1.0, 0.8 * hw / (C.gl * D) / k.r), most); few = clamp(0.6 * aux[263].y / max(rp * rp * size * size, 0.6), few, 1.0); if (hf(i * 5u + 47u) < 0.12) { size = max(size, min(0.9, 1.5 * most)); } ct = 0.80 + 0.12 * u2; up = min(hw / (C.gl * D), 0.006) * (0.10 + 0.30 * u2) * select(1.0, 0.25, row < 0.5); if (row < -0.5) { show *= 0.6; size *= 0.8; } glow = 0.25 * A.z; show *= min(1.0, 45.0 / cs); if (cs < 40.0 && u3 > smoothstep(12.0, 40.0, cs)) { ct = hueAt(C.dep * aux[261].x + sweep); show *= 0.5; }
      }
    } else { ct = select(hueAt((ob.dep + 6.0) * aux[261].x + sweep), 0.80 + 0.12 * u2, u3 > 0.75); size = min(select(0.6, 0.45, dia), most); show *= select(0.05, 0.24, dia) + 0.10 * smoothstep(0.6, 0.95, band(ob.dep + 6.0)) + 0.3 * aux[263].z; glow = 0.3 * A.z; }
    w += mv - C.nL * min(A.z * dt * 0.25 * C.L * (0.5 + u2), 0.3) / C.gl; up += min(A.z * A.z, 1.0) * pow(u2, 5.0) * aux[263].w * select(1.0, 0.3, row < 0.5);       // when the beat passes, grains run on along their wire and some are thrown up from it
  } else if (ob.how == 2) { let A = at(ob.dep + 6.0); ct = select(hueAt((ob.dep + 6.0) * aux[261].x + sweep), 0.80 + 0.12 * u2, u3 > 0.75); size = min(select(0.6, 0.45, dia), most); show *= select(0.05, 0.24, dia) + 0.10 * smoothstep(0.6, 0.95, band(ob.dep + 6.0)) + 0.3 * aux[263].z; glow = 0.3 * A.z; }
  else { (*p).pos = vec3f(0.0, -30.0, 0.0); return; }
  { let lean = dot(normalize(S0 - G.camPos.xyz), upon(S0)); let slant = min(abs(lean) / 0.72, 1.0); show *= slant * slant * (1.0 - smoothstep(-0.04, 0.02, lean) * smoothstep(0.1, 0.5, aux[264].y)); up *= slant; }       // seen from the side the wires lie close together: fewer grains there, or the gold runs into one white band. And the ball is not made of glass: its far side stays hidden
  let S = sheet(w); let wv = swell(w); let sw = wv.x; glow += 1.3 * wv.z * wv.z / (1.0 + 0.45 * wv.z * wv.z); let to = S + upon(S) * (up + sw * aux[265].y); (*p).vel = vec3f(0.0); (*p).pos = to; (*o).ct = ct; (*o).glow = glow; (*o).size = size * smoothstep(0.0, 0.15 * few + 1e-6, few * show - hf(i * 5u + 41u));
}
`;
// ---- complex numbers, for the few hundred steps worth doing exactly ----
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], sca = (a, s) => [a[0] * s, a[1] * s], abs = a => Math.hypot(a[0], a[1]), pol = (r, t) => [r * Math.cos(t), r * Math.sin(t)];
const div = (a, b) => { const m = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; }, pow = (a, n) => { let r = [1, 0]; for (let i = 0; i < n; i++) r = mul(r, a); return r; };
const root = (a, near) => { const r = abs(a), x = Math.sqrt(Math.max(0, (r + a[0]) / 2)), y = Math.sqrt(Math.max(0, (r - a[0]) / 2)) * (a[1] < 0 ? -1 : 1); return x * near[0] + y * near[1] < 0 ? [-x, -y] : [x, y]; };
// ---- the walk: c goes round the edge of the Mandelbrot set, always at the same small distance outside it, so every figure on the way is whole and open ----
const GAP = 12.81 / 2 ** 11; let WALK = null;
function* edge(g, N) {
  const solve = (c, g, th) => { let n = 0; while (g * 2 ** n < 7) n++; const T = 2 ** n;
    for (let k = 0; k < 30; k++) { let x = c[0], y = c[1], dx = 1, dy = 0; for (let i = 0; i < n; i++) { const a = 2 * (x * dx - y * dy) + 1, b = 2 * (x * dy + y * dx); dx = a; dy = b; const q = x * x - y * y + c[0]; y = 2 * x * y + c[1]; x = q; }
      const m = x * x + y * y, l = 0.5 * Math.log(m) - g * T; let a = Math.atan2(y, x) - th * T; a -= Math.round(a / 6.283185307179586) * 6.283185307179586; const u = (dx * x + dy * y) / m, v = (dy * x - dx * y) / m, q = u * u + v * v, sx = (l * u + a * v) / q, sy = (a * u - l * v) / q; c = [c[0] - sx, c[1] - sy]; if (Math.hypot(sx, sy) < 1e-11) break; } return c; };       // Newton's method on where the point runs to, compared in logarithms so that every step is a sensible size
  let h = 2.5, c = [Math.exp(h), 0]; while (h > g) { h = Math.max(g, h * 0.93); c = solve(c, h, 0); } let n = 0; while (g * 2 ** n < 7) n++; const M = 2 ** n * 6, pts = [c], s = [0];
  for (let i = 1; i <= M; i++) { c = solve(c, g, i / M * Math.PI); pts.push(c); s.push(s[i - 1] + abs(sub(c, pts[i - 1]))); if (i % 200 === 0) yield; }
  const half = []; let j = 0; for (let k = 0; k <= N; k++) { const q = s[M] * k / N; while (j < M - 1 && s[j + 1] < q) j++; const f = (q - s[j]) / (s[j + 1] - s[j] || 1); half.push(add(pts[j], sca(sub(pts[j + 1], pts[j]), f))); }
  return { p: [...half, ...half.slice(1, -1).reverse().map(q => [q[0], -q[1]])], step: s[M] / N };       // the lower half is the mirror image of the upper
}
const along = (W, s) => { const P = W.p, n = P.length, x = ((s / W.step) % n + n) % n, i = Math.floor(x), t = x - i, [a, b, c, d] = [-1, 0, 1, 2].map(o => P[(i + o + n) % n]); return [0, 1].map(k => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))); };
// The three figures. arms: how often it is repeated round the middle   from, to: its own stretch of the edge, music walks it there and back   ring: how deep the stone in the middle sits   edge: the row where the figure ends   tint: how fast the colours change from row to row   win: how many rows from one dark band to the next   side: the rule has two still points, this says which one the figure grows from
const FIGS = [{ arms: 6, from: 0.05, to: 0.36, at: 0.9, ring: 30, edge: 6, hue: 0.88, warp: 0.75, side: 1, tint: 0.045, win: 12 }, { arms: 5, from: 3.26, to: 3.62, at: 1.6, ring: 40, edge: 6, hue: 0, tint: 0.050, win: 11 }, { arms: 6, from: 3.86, to: 4.36, at: 1.2, ring: 24, edge: 6, hue: 0, tint: 0.070, win: 8 }];
export default {
  id: 12, key: 'filigree', figure: true, label: 'Filigree', map: map + sky, step, floor: -9, far: 8, amount: 1, pool: false,
  async build() { WALK ||= await slowly(edge(GAP, 4000)); },
  place: { c: [0, 0, 0], size: 1.38, floor: -9, near: [0.5, 0.0, 0.3], nearest: 1e-10, views: { front: { pitch: 0.98, dist: 4.2 }, angle: { pitch: 0.74, dist: 3.9 }, low: { pitch: 0.40, dist: 2.75, fov: 46 }, close: { pitch: 0.82, dist: 0.62 }, inside: { pitch: 0.72, dist: 0.12, fov: 46 } } },
  shots: [
    { name: 'whole', pitch: [0.85, 1.2], dist: [3.9, 4.5], fov: 36, blur: 0, w: 3 }, { name: 'bowl', pitch: [0.42, 0.62], dist: [3.4, 3.9], fov: 38, blur: 0, w: 2 }, { name: 'near', pitch: [0.6, 0.95], dist: [1.6, 2.1], fov: 38, blur: 0, r: 0.4, w: 2 }, { name: 'lace', pitch: [0.6, 0.9], dist: [0.75, 1.0], fov: 38, blur: 0, r: 0.6, w: 1.5 },
  ],
  across: { 'the dive': 3, across: 1.5, 'the middle stone': 3, 'coming up': 2, 'along the vine': 1.5, stones: 1 },       // what fills two screens as one picture
  films: [
    { name: 'rose window', role: 'wide', secs: 14, w: 3, a: { pitch: 1.5708, dist: 7.2, fov: 26 }, b: { pitch: 1.5708, dist: 6.5, fov: 26, turn: 0.45 } },
    { name: 'the bowl', role: 'wide', secs: 14, w: 3, a: { pitch: 0.40, dist: 4.1, fov: 36 }, b: { pitch: 0.86, dist: 3.8, turn: 0.70 } },
    { name: 'drawing back', role: 'wide', secs: 14, w: 2.5, a: { pitch: 1.10, dist: 1.15, fov: 38, at: [0.35, 0, 0.1] }, b: { pitch: 0.92, dist: 4.2, turn: 0.80 } },
    { name: 'across', role: 'wide', secs: 13, w: 2, a: { pitch: 0.62, dist: 2.1, fov: 40, at: [0.55, 0, 0.2] }, b: { pitch: 0.80, dist: 2.3, at: [-0.40, 0, -0.1], turn: 0.45 } },
    { name: 'the dive', deep: true, role: 'close', secs: 16, w: 3, a: { pitch: 1.15, dist: 2.4, fov: 38, at: [0.45, 0, 0.2] }, b: { pitch: 0.95, dist: 0.0006, at: [0.45, 0, 0.2], turn: 1.1 } },
    { name: 'coming up', deep: true, role: 'close', secs: 15, w: 2, a: { pitch: 0.80, dist: 0.002, fov: 38, at: [0.3, 0, -0.5] }, b: { pitch: 1.05, dist: 1.5, at: [0.3, 0, -0.5], turn: -0.9 } },
    { name: 'along the vine', role: 'close', secs: 13, w: 2, a: { pitch: 0.52, dist: 0.62, fov: 38, at: [0.70, 0, 0.15] }, b: { pitch: 0.66, dist: 0.48, at: [0.62, 0, 0.32], turn: 0.55 } },
    { name: 'stones', deep: true, role: 'close', secs: 13, w: 2, a: { pitch: 0.72, dist: 0.10, fov: 36, at: [0.55, 0, 0.2] }, b: { pitch: 0.95, dist: 0.035, at: [0.55, 0, 0.2], turn: 0.8 } },
    { name: 'the middle stone', role: 'close', secs: 13, w: 1.5, a: { pitch: 0.66, dist: 1.9, fov: 30 }, b: { pitch: 1.05, dist: 1.35, turn: 0.9 } },
    { name: 'the globe', role: 'wide', secs: 15, w: 0, big: 3, a: { pitch: 0.70, dist: 4.4, fov: 36 }, b: { pitch: 0.22, dist: 3.7, turn: 0.8 } },
    { name: 'over the pole', role: 'wide', secs: 14, w: 0, big: 2, a: { pitch: 0.95, dist: 4.1, fov: 38 }, b: { pitch: 0.45, dist: 3.5, turn: -0.9 } },
    { name: 'skin of the globe', role: 'close', secs: 13, w: 0, big: 2, a: { pitch: 0.55, dist: 1.8, fov: 40, at: [0.25, 0.45, 0.55] }, b: { pitch: 0.30, dist: 1.45, at: [0.10, 0.30, 0.70], turn: 0.7 } },
  ],
  under(app, x, y) { const c = app.cam, a = this.at, r = c.ray(x, y, innerWidth, innerHeight), e = c.eye, t = a && Math.abs(r[1]) > 1e-4 ? -e[1] / r[1] : -1; if (t <= 0 || t > 40 || Math.abs(a.bend) > 0.05) return null; return [0, 1, 2].map(i => a.T[i] + (e[i] + r[i] * t - a.T[i] * a.kap) * a.kap); },       // the point of the sheet the mouse is on, however deep down
  tick(app, dt, f, E, m) {
    const S = app.S, cam = app.cam, X = S.fil || {}, live = 1 - f.idle, ver = { faberge: 0, cathedral: 1, moonstone: 2 }[S.palette] ?? m.ver ?? 0, FIG = FIGS[ver]; if (!m.a) Object.assign(m, { a: new Float32Array(336 * 4), k1: 0, k2: 0, s1: 0, acc: 0, kh: Array(260).fill(0), sh: Array(260).fill(0), ph: 0, hu: FIG.hue, ver, fold: 1, v: 0, k: 0, slow: 0, h: [], sn: [], bs: new Float32Array(48), was: null, spin: 0, sv: 0, y: 0, yt: 0, yv: 0, yd: 1, zm: 0, ball: 0, fz: 0, fu: 0, hf: 0, rip: 9, now: 0 });
    const a = m.a, put = (i, ...v) => a.set(v, i * 4), ez = (x, t) => 1 - Math.exp(-dt / t) * 1, B = app.audio.bands, ampl = X.gain ?? 1; m.now += dt;
    // ---- everything that moves is a spring that only sound can wind up ----
    m.k += (f.kick - m.k) * ez(0, f.kick > m.k ? 0.035 : 0.13); m.slow += (f.kick - m.slow) * ez(0, f.kick > m.slow ? 0.05 : 0.45); m.k0 = (m.k0 ?? 0) + (f.kick * live - (m.k0 ?? 0)) * ez(0, 0.30); const beat = Math.max(0, f.kick * live - 0.55 * m.k0); m.k1 += (beat - m.k1) * ez(0, beat > m.k1 ? 0.04 : 0.09); m.k2 += (m.k1 - m.k2) * ez(0, 0.05);       // beats that follow close on each other stay separate waves
    m.s1 += (f.snare * live - m.s1) * ez(0, f.snare > m.s1 ? 0.02 : 0.16);
    m.acc += dt; { let n = Math.min(40, Math.floor(m.acc * 100)); m.acc -= n / 100; const k0 = m.kh[0], s0 = m.sh[0]; for (let i = 1; i <= n; i++) { m.kh.unshift(mix(k0, m.k2, i / n)); m.sh.unshift(mix(s0, m.s1, i / n)); } m.kh.length = m.sh.length = 260; } const ago = (h, s) => { const x = clamp((s - m.acc) * 100, 0, 258), i = Math.floor(x); return mix(h[i], h[i + 1], x - i); };       // what the last two and a half seconds were like, a hundred times a second however fast the pictures come
    for (let i = 0; i < 48; i++) { const b = Math.min(1.1, B[i]) * live; m.bs[i] += (b - m.bs[i]) * ez(0, b > m.bs[i] ? 0.06 : 0.28); }       // every note, softened a little, so it swells and fades but never flickers
    const push = Math.max(E.kick, 0.8 * E.hit ** 1.7) * live; m.v += push * 0.048 * ampl; m.v *= Math.exp(-dt / 0.55); if (E.change) m.v += 0.4 * live; { const go = dt * (m.v + live * 0.012 * f.energy * f.level) * (X.still ? 0 : 1), G0 = FIGS[m.ver]; m.ph += go * 0.8 / (G0.to - G0.from); m.hu += go * 0.16; m.s = mix(G0.from, G0.to, 0.5 - 0.5 * Math.cos(m.ph + G0.at)); }
    if (X.s !== undefined) m.s = X.s;
    m.sv = Math.min(m.sv + push * 0.30 * ampl, 0.42); m.sv *= Math.exp(-dt / 0.28); m.spin += dt * (m.sv + 0.010 * live * f.energy * f.level); m.rip += dt;
    // another version: it folds into its own middle, and opens again with a different number of arms
    if (m.ver !== ver) { m.fold += (-0.05 - m.fold) * ez(0, 0.22 * (app.flow || 1)); if (m.fold < 0.02) { m.ver = ver; m.ph = 0; m.hu = FIG.hue; m.s = mix(FIG.from, FIG.to, 0.5 - 0.5 * Math.cos(FIG.at)); m.zc = null; m.F = null; m.y = m.yt = m.yv = 0; } } else m.fold += (1 - m.fold) * ez(0, 0.5 * (app.flow || 1)); if (X.s !== undefined && X.s !== m.xs) { m.xs = X.s; m.zc = null; }
    const FG = FIGS[m.ver], K = X.k || FG.arms, RING = X.mid ?? FG.ring, c = X.c || along(WALK, m.s), ha = X.halo ?? FG.edge, tg = sub(along(WALK, m.s + 0.01), along(WALK, m.s - 0.01)), dir = sca([tg[1], -tg[0]], 1 / (abs(tg) + 1e-9)), C = [];       // dir: straight away from the Mandelbrot set, the way the lace opens
    // what each depth of the pattern is doing: the beat starts at the first row you can see and runs down into the finest lace, and every note lights its own depth
    m.hat = (m.hat || 0) + (f.hat * live - (m.hat || 0)) * ez(0, f.hat > (m.hat || 0) ? 0.03 : 0.16); const jv = m.jv ?? 6;
    const near = clamp(((m.jv ?? 6) - 6.5) / 4), way = Math.max(6, RING - 7);
    for (let j = 0; j < 128; j++) { const y = j - jv, i = Math.min(47, Math.max(0, Math.floor(y * 2.6))), b = m.bs[i], w = ago(m.kh, mix(clamp((way - y) / way) * 0.85, clamp(1 - y / 9) * 0.45, near)), n = ago(m.sh, clamp(y / 16) * 0.40); C[j] = j ? add(c, sca(dir, (X.open ?? 0.010) * w * ampl * clamp(1 - 4 * (m.fu || 0)))) : c; put(j, ...C[j], (0.15 * b * b + 2.0 * w * w * ampl) * (1 - 0.5 * (m.ball || 0)) + 0.05 * f.idle * (0.5 + 0.5 * Math.sin(m.now * 0.8 - j * 0.6)), (X.sway ?? 0.10) * w * (j % 2 ? 1 : -1) * ampl); a[(128 + j) * 4 + 3] = n * n; }
    let top = 0; { const wd = Math.min(1, 3 * (m.fu || 0)), L1 = Array.from({ length: 64 }, (_, i) => { const e = clamp((63 - i) / 16); return 2.2 * ago(m.kh, i / 40 / 1.35) * e * e * (3 - 2 * e); }), K1 = L1.map((x, i) => { const e = clamp((49 - i) / 27); return x * mix(e * e * (3 - 2 * e), 1, wd); }); for (let i = 0; i < 64; i++) { top = Math.max(top, K1[i]); put(272 + i, K1[i], (K1[Math.min(63, i + 1)] - K1[Math.max(0, i - 1)]) * 20, L1[i], 0); } }       // the swell, from the middle outwards
    // the stone in the middle keeps its own address in the pattern while everything round it changes; every beat takes it one step on: stone, star, ring, stone
    if (push > 0.25 && m.rip > 0.18) { m.rip = 0; if (!X.still && m.now > (m.nx || 0)) { m.nx = m.now + 1.5; if (m.yt >= 2.9) m.yd = -1; if (m.yt <= 0.1) m.yd = 1; m.yt += m.yd; } } m.yv += ((m.yt - m.y) * 58 - m.yv * 15.2) * Math.min(dt, 0.02); m.y = clamp(m.y + m.yv * dt, 0, 3.4); if (X.y !== undefined) m.y = X.y;
    { const q = root(sub([1, 0], sca(c, 4)), m.zc && m.rq || [1, 0]); m.rq = q; const h = (FG.side || -1) / 2; m.al = [0.5 + h * q[0], h * q[1]]; } if (!m.zc) m.zc = Array(RING + 6).fill(m.al);       // the middle of the figure is the still point of the whole rule, the one that every arm of the set winds itself round
     const seat = at => { const l = Math.floor(m.y), q = m.y - l, n = RING + l, zc = m.zc; let z = pol(Math.exp(12.81 * 2 ** -q), 6.283185307179586 * (0.5 + 0.25 * q * q * (3 - 2 * q))); for (let j = n - 1; j >= 1; j--) z = root(sub(z, at(j)), zc[j]); return z; }, c0 = X.c0 || seat(j => C[j]); for (let j = 1, z = c0; j <= RING + 4; j++) { m.zc[j] = z; z = add(mul(z, z), C[j]); }
    // ---- the great moment, in two parts: the border opens and the lace grows out over everything you can see, without end; then all of it closes into a ball ----
    const bg = app.big, on = bg.on && bg.n > 0, two = on && bg.t > 6.5, soft = x => x * x * (3 - 2 * x); m.zm += ((two ? 1 : 0) - m.zm) * ez(0, 0.9); m.ball += (m.zm - m.ball) * ez(0, 0.9); if (m.ball < 1e-4 && !two) m.ball = 0; const ball = soft(m.ball);
    const go1 = on || m.ball > 0.2; m.fz += ((go1 ? 1 : 0) - m.fz) * ez(0, go1 ? 0.7 : 0.6); m.fu += (m.fz - m.fu) * ez(0, go1 ? 0.7 : 0.6); if (m.fu < 1e-4 && !go1) m.fu = 0;
    m.ti = FG.tint * mix(1, 0.42, ball);
    // lace without end: from the lower pole it streams upward, round the ball and into the upper one, faster with every beat. One step of the rule further it is exactly the same lace again, so it never runs out and never has to come back. It only streams while the border is out of sight, because the border would show every step
    const full = soft(m.fu) * clamp(Math.log(cam.pose.dist / 0.95) / Math.log(1.3 / 0.95)), al = m.al, ll = Math.log(abs(al) * 2), la = Math.atan2(al[1], al[0]); m.sig ??= 0; const sig0 = m.sig; if (on) m.sig -= dt * K * full * soft(clamp((full - 0.09) / 0.2)) * (0.05 * live + 0.30 * m.slow + 0.06 * f.level); else m.sig = m.sig > ll * 1e-4 ? m.sig * Math.exp(-dt / 0.35) : 0; let gro = Math.exp((sig0 - m.sig) / K), rot = [1, 0];
    while (m.sig < 0 || m.sig > ll * 0.9999) { const u = m.sig < 0 ? 1 : -1; m.sig = Math.max(0, m.sig + u * ll); m.hf += m.ti * u; m.lev = ((m.lev || 0) - u) % FG.win; m.spin += la / K * u; rot = mul(rot, pol(1, la / K * u)); if (m.sig === 0) break; }
    m.hf -= Math.round(m.hf / 2) * 2; if (!on) { m.hf *= Math.exp(-dt / 4); m.lev = (m.lev || 0) * Math.exp(-dt / 4); } const over = full > 1e-3 ? 9.2 * full * K / ll : 0; if (m.was) { m.was.A0 = sca(mul(m.was.A0, rot), gro); m.was.W0 = sca(mul(m.was.W0, rot), gro); } if (m.F) { m.F.A = mul(m.F.A, rot); m.F.W = mul(m.F.W, rot); }
    const wide = (0.5 + 0.5 * Math.sqrt(1 + 4 * abs(c)) + abs(c0)) ** (1 / K); m.wd = (m.wd ?? wide) + (wide - (m.wd ?? wide)) * ez(0, 0.5); const s0 = (X.sc ?? 0.80) * m.wd, Ab = pol(s0 / Math.max(m.fold, 0.02), m.spin), Wb = X.w0 || [0, 0], R0 = 1.08;
    // the camera may come as close as it likes: near the sheet it stops, and the figure grows under it instead
    const q = cam.pose, D = q.dist, g = D > 0.5 ? D : D > 0.02 ? 0.5 * (D / 0.5) ** 0.5 : Math.max(0.012, 0.1 * (D / 0.02) ** 0.12), kap = D / g, Tw = [q.tgt[0], -q.tgt[2]], deep = clamp(Math.log(0.9 / D) / Math.log(6)), H = add(Wb, mul(Ab, Tw));
    if (!m.F) { const A = D < 0.555 ? pol(s0, m.spin) : Ab; m.F = { A, W: add(Wb, mul(A, Tw)), Tw, sp: m.spin, orb: null }; } const F = m.F; let ns = 0;
    // far down you ride on the lace itself: the place you look at keeps its address in the pattern while c wanders, found again each time by running its path backward
    // only the stone in the middle does not move with the lace: over it the camera holds on to the stone, and when it fills the view the camera glides out over its collar
    const rs = full > 0.02 ? 0 : a[267 * 4], hold = rs > 0 ? soft(clamp((abs(F.W) / rs - 1.0) / 0.7)) : 1;
    if (F.orb && deep > 0) { const O = F.orb, N = O.z.length - 1; let z = O.z[N], d = [1, 0]; for (let j = N - 1; j >= 1; j--) { z = root(sub(z, C[Math.min(j, 127)]), O.z[j]); d = sca(mul(d, z), 2); } const v = sub(z, c0), r = abs(v) ** (1 / K), t0 = Math.atan2(v[1], v[0]) / K, w0 = Math.atan2(F.W[1], F.W[0]), t = t0 + Math.round((w0 - t0) * K / 6.283185307179586) * 6.283185307179586 / K, W = pol(r, t); d = sca(mul(d, pow(W, K - 1)), K);
      const u = div(O.d, d), l = Math.log(abs(u)), h = Math.atan2(u[1], u[0]); if (abs(sub(W, F.W)) < 0.2 && Number.isFinite(l)) { F.W = add(F.W, sca(sub(W, F.W), hold)); F.A = mul(F.A, pol(Math.exp(clamp(l, -0.2, 0.2) * deep * hold), h * deep * hold + (m.spin - F.sp) * 0.5 * deep)); } }
    F.sp = m.spin; F.W = add(F.W, mul(F.A, sub(Tw, F.Tw))); F.Tw = Tw;
    { const x = D < 0.7 ? (0.7 / D) ** 3 - 1 : 0, rate = Math.min(14, 5 / (x + 1e-3)) * (x > 1 ? clamp((D / (F.D || D) - 1) * 40) : 1), e = 1 - Math.exp(-dt * rate / (m.fold < 0.99 ? app.flow || 1 : 1)), u = div(Ab, F.A); F.A = mul(F.A, pol(abs(u) ** e, Math.atan2(u[1], u[0]) * e)); F.W = add(F.W, sca(sub(H, F.W), e)); F.D = D; }       // higher up it all belongs to the turning whole again
    if (deep > 0 && abs(F.W) < 0.02) F.W = pol(0.02, Math.atan2(F.W[1], F.W[0])); const path = () => { const O = { z: [F.W], d: [1, 0] }; let d = sca(pow(F.W, K - 1), K), z = add(pow(F.W, K), c0); O.z.push(z); let n = 1; while (n < 120 && abs(z) < 12400) { d = sca(mul(z, d), 2); z = add(mul(z, z), C[Math.min(n, 127)]); O.z.push(z); n++; } O.d = d; return O; };
    let O = path(); { const N = O.z.length - 1, z = O.z[N], L = Math.log(Math.max(abs(z), 1.01)), gr = div(O.d, z), cell = 6.283 / (abs(gr) * abs(F.A)), V = 2 * D * Math.tan(q.fov * Math.PI / 360), ex = Math.log(cell / ((X.near ?? 0.10) * V));       // nothing to see here? then it slides down the nearest field line until there is: the lace always comes to meet you
      const see = V * abs(F.A), r0 = abs(F.W), over0 = deep > 0 && rs > 0 && see < 2.4 * rs && r0 < 1.7 * rs; if (over0) { const go = (1.7 * rs - r0) * (1 - Math.exp(-dt * 7 * clamp(Math.log(2.4 * rs / see)))); F.W = r0 > 1e-6 ? sca(F.W, 1 + go / r0) : [go + 1e-6, 0]; O = path(); }
      else if (deep > 0 && ex > 0 && abs(z) >= 12400) { const st = L * (1 - Math.exp(-ex * (1 - Math.exp(-dt / 0.10)) * Math.min(1, deep * 3) * 0.7)); let u = div([st, 0], gr); const most = Math.max(0.05 * V * abs(F.A), 0.008) * (1 + 2 * clamp(ex - 0.7)), s1 = abs(u); if (s1 > most) u = sca(u, most / s1); F.W = sub(F.W, u); O = path(); }
      m.bare = over0 ? (see < 1.1 * rs && r0 < 1.2 * rs ? 9 : 0) : deep > 0 && abs(z) >= 12400 && !(rs > 0 && r0 < 1.7 * rs) ? ex : 0;
      const lv = N + 1 - Math.log2(Math.max(L, 1) / 9.42), to = 6 + deep * Math.max(0, lv - 9); m.jv = jv + (to - jv) * ez(0, 0.4); }
    F.orb = O; const A0 = F.A, W = F.W, W0 = sub(W, mul(A0, Tw)); { ns = Math.min(120, O.z.length - 1); for (let n = 1; n < Math.min(127, O.z.length); n++) { a[(128 + n) * 4] = O.z[n][0]; a[(128 + n) * 4 + 1] = O.z[n][1]; } if (ns < 2) ns = 0; }
    const flat = 1 - clamp(Math.log(0.9 / D) / Math.log(1.6)), bow = ((X.bow ?? 0.22) + 0.014 * f.idle * Math.sin(m.now * 0.7) + (X.flex ?? 0.35) * m.slow * ampl * (1 - Math.min(1, 3 * m.fu))) * (1 - 0.80 * soft(Math.min(1, 1.8 * m.fz))), lift = flat * (-0.12 + (0.12 + R0) * ball), bend = flat * (bow - (1 / R0 + bow) * ball);       // endless lace lies almost flat, then its far edges sink away on all sides, until it is a ball: so it never passes through the eye
    put(256, ...W, ...sca(A0, kap)); put(257, Tw[0] * kap, Tw[1] * kap, ns, kap); const cc = add(al, sca(sub(c0, al), 1 - full)); put(258, K, ...cc, ha - Math.floor(over)); put(261, m.ti, bend, X.hue ?? m.hu + (FG.warp || 0) * 0.159 * Math.sin(6.2832 * (m.hu - 0.35)) + m.hf, m.lev || 0); put(264, lift, ball * flat, X.gem ?? m.ver, FG.win);
    { const v = Math.min(1, g / 2.6), hi = (X.high ?? 0.20) * v * ampl * (1 - 0.5 * ball) * (1 - 0.8 * deep) * (0.22 + 0.78 * clamp((Math.sin(q.pitch) - 0.35) / 0.45)); put(265, mix(1, 0.46, Math.max(ball, full, deep)) / v, hi, Math.abs(hi) * top, 0); put(266, ...(D < 0.9 ? sca(Tw, kap * deep) : [0, 0]), X.turn ?? 0.8, (X.rip ?? 0.14) * ampl * (1 - ball)); }       // a ring runs out through the metal from the middle
    // grains stay on their own wire while everything under them turns, moves and grows
    const n = { A0, W0, Tw, kap, bend, lift }, o = m.was || n;  put(269, o.bend, o.lift, 0, 0);
    const cs = div(o.A0, A0), co = div(sub(o.W0, W0), A0); put(262, ...sca(cs, o.kap / kap), ...add(sca(Tw, kap), sca(add(mul(cs, sca(o.Tw, 1 - o.kap * o.kap)), sub(co, Tw)), 1 / kap))); m.was = n;
    { let d = [1, 0]; const l = Math.floor(m.y + 0.5), n = RING + l; for (let j = 1; j < n; j++) d = sca(mul(d, m.zc[j]), 2); const la2 = mul(sca(al, 2), sca(al, 2)), L1 = sca(al, 2), a2 = div([1, 0], sub(la2, L1)), a3 = div(sca(a2, 2), sub(mul(la2, L1), L1)); put(268, ...al, ll, la); put(270, ...a2, ...a3);
      const c1 = over > 0 ? seat(() => c) : c0; let u = sub(c1, al), g = 1; if (over > 0 && full < 0.995) { const pz = m.pz ||= [], b2 = sca(mul(a2, a2), 2); for (let j = 0, z = c1; j < 400; j++) { const r = over - j, e = sub(z, al); if (r < 1 || abs(e) < 0.04) { const q = pol(Math.exp(-r * ll), -r * la), k2 = sub(a2, mul(a2, q)), k3 = add(sub(a3, mul(b2, q)), mul(sub(b2, a3), mul(q, q))); let v = e, h = [1, 0]; for (let i = 0; i < 6; i++) { const v2 = mul(v, v); h = add([1, 0], add(sca(mul(k2, v), 2), sca(mul(k3, v2), 3))); v = sub(v, div(sub(add(add(v, mul(k2, v2)), mul(k3, mul(v2, v))), e), h)); } g *= Math.exp(j * ll) / abs(h); u = mul(v, pol(Math.exp(j * ll), j * la)); break; } z = pz[j] = root(sub(z, c), pz[j] || al); g /= 2 * abs(z); } } else m.pz = null;       // where the stone in the middle lies while the lace grows out over everything: its own path, run backward, so it keeps its depth and never falls out of the pattern
      a.set(mul(u, pol((1 - clamp((full - 0.10) / 0.90)) ** K, la * m.sig / ll)), 269 * 4 + 2); put(267, (0.156 * 9.42 * abs(m.zc[n]) / abs(d) * g) ** (1 / K), clamp(2.3 - Math.abs(m.y - l) * 15) * clamp(1.2 - 9 * full), over, m.sig); }       // first the dark eye closes over the stone, then the middle sinks into the still point and becomes an endless funnel of lace; on the way home the stone rises out of the dark again, in its own place
    const zo = m.gD ? Math.max(0, Math.log(D / m.gD)) * 2 / Math.max(dt, 1e-3) + (abs(sub(Tw, m.gT)) > 0.4 * D ? 1e3 : 0) : 0; m.gD = D; m.gT = Tw;       // when the view grows wider, or jumps somewhere else, just as many grains find a new place as keeps them evenly spread
    put(263, 0.05 + 0.35 * live + zo, (X.few ?? 0.16) * (1 + 0.9 * ball), m.hat, 0.09 * Math.min(1, g / 2.6)); app.R.d.queue.writeBuffer(app.R.auxBuf, 0, a);
    this.at = { T: q.tgt, kap, bend, lift }; this.wait = m.bare > 1.2; if (kap < 1) { const T = q.tgt; cam.eye = [0, 1, 2].map(i => T[i] * kap + (cam.eye[i] - T[i]) / kap); cam.near = Math.min(0.02, Math.max(0.0015, g * 0.04)); cam.focus = g; }
    return { water: null, sky: 0, sun: [0.3, 0.8, 0.5], vbox: [0, -40, 0, 0.5], fog: [0, 0, 0, 0], fogC: [0, 0, 0, 0], wave: { throw: 0, light: 0 }, powder: 0, beads: 0.1, motes: 0, grain: X.grain ?? 0.85, bright: 0.07, key: 0.8, bloom: 0.5, dark: 0 };
  },
  scenes: [['Imperial Enamel', 'ink', 'gold', 'diamond', 0.20, 'faberge'], ['Cathedral Fire', 'ink', 'gold', 'diamond', 0.20, 'cathedral'], ['Moonstone Lace', 'ink', 'gold', 'diamond', 0.20, 'moonstone']],
};
