// A horseshoe canyon of six-sided crystal columns. Every column is one frequency. Water or sand pours over the rim,
// breaks on the steps and rings the pool. When the music falls away, so does gravity.
import { smooth } from '../util.js';

const map = /* wgsl */`
const CS = 0.150;                                   // column spacing
fn hexD(p: vec2f) -> f32 { let q = abs(p); return max(q.x * 0.8660254 + q.y * 0.5, q.y); }
fn cellOf(p: vec2f) -> vec2f {                      // centre of the nearest column
  let sx = CS * 1.7320508; let c1 = vec2f(round(p.x / sx) * sx, round(p.y / CS) * CS); let c2 = vec2f((round(p.x / sx - 0.5) + 0.5) * sx, (round(p.y / CS - 0.5) + 0.5) * CS);
  return select(c2, c1, dot(p - c1, p - c1) < dot(p - c2, p - c2));
}
fn spot(c: vec2f) -> i32 { let i = vec2i(vec2f(round(c.x / (CS * 0.8660254)), round(c.y / (CS * 0.5)))) + vec2i(48, 96); return clamp(i.y, 2, 189) * 96 + clamp(i.x, 1, 94); }
fn slot(c: vec2f) -> u32 { return u32(spot(c)) >> 1u; }
fn hc(c: vec2f) -> vec2f { return aux[slot(c)].yz; }
fn tall(c: vec2f) -> f32 { return aux[slot(c)].x; }
fn rimE(c: vec2f) -> f32 { let q = c - vec2f(0.0, 0.55); return length(q * vec2f(0.92, 1.0)) - 1.72 - 0.10 * sin(atan2(q.x, -q.y) * 5.0); }
fn col(q: vec2f, y: f32, k: i32) -> f32 {           // one column, whole or with its top half lifted off
  let A = aux[u32(k) >> 1u]; let H = A.x; let dh = hexD(q.yx) - CS * 0.5 + 0.0145; var w = vec2f(dh, y - H + 0.008 + max(dh + 0.022, 0.0) * 0.4); if (A.w <= 0.0005) { return length(max(w, vec2f(0.0))) + min(max(w.x, w.y), 0.0) - 0.008; }
  let L = 0.30 + 0.5 * A.z; w.y += L; let v = vec2f(dh, max(y - H - A.w, H - L + A.w - y) + 0.008); return min(length(max(w, vec2f(0.0))) + min(max(w.x, w.y), 0.0), length(max(v, vec2f(0.0))) + min(max(v.x, v.y), 0.0)) - 0.008;
}
var<private> near_only: bool = false;               // while a surface is being lit, look only at the columns beside it
fn map(p: vec3f) -> f32 {
  let B = 1.3 * big(); let top = p.y - 2.85 - B; if (top > 0.12) { return top; }
  let e = rimE(p.xz); if (e > 2.32) { return min(max((e - 2.28) * 0.9, 0.03), p.y + 1.2); }          // open water all round the island
  if (e < -0.42) { let f = max(-e - 0.27, 0.0) * 0.9; let fl = p.y + 0.26; let a = min(max(f, 0.03), max(fl, 0.0)); if (near_only) { return a; } return max(a, min((0.19 - e) * 0.9, p.y - 0.95 - B)); }
  if (!near_only) {                                 // long strides wherever nothing is near: over the pool, and over the tops
    if (e < 0.12 && p.y > 1.07 + B) { return min((0.19 - e) * 0.9, p.y - 0.95 - B); }
    let g = vec2i(floor((p.xz - vec2f(0.0, 0.55)) / 0.3)) + 16; let C = p.y - aux[9216 + clamp(g.y, 0, 31) * 32 + clamp(g.x, 0, 31)].x; if (C > 0.12) { return min(C, 0.45); }
  }
  let c = cellOf(p.xz); let q = p.xz - c; let k = spot(c); let u = CS * vec2f(0.8660254, 0.5);
  var d = min(0.115, col(q, p.y, k)); d = min(d, col(q - u, p.y, k + 97)); d = min(d, col(q + u, p.y, k - 97)); d = min(d, col(q - vec2f(u.x, -u.y), p.y, k - 95)); d = min(d, col(q + vec2f(u.x, -u.y), p.y, k + 95)); d = min(d, col(q - vec2f(0.0, CS), p.y, k + 192)); return min(d, col(q + vec2f(0.0, CS), p.y, k - 192));
}
fn after(y: f32) -> f32 { return sqrt(max(1.95 - y, 0.0) * 0.7) * 0.8; }          // how long the water takes to fall this far
fn round_(p: vec2f) -> f32 { return abs(atan2(p.x, 0.55 - p.y)); }                 // how far round the horseshoe from the great fall
fn surf(p: vec3f, n: vec3f) -> Surf {
  near_only = true;
  var s: Surf; let c = cellOf(p.xz - n.xz * 0.01); let r = hc(c); let off = aux[slot(c)].w; let up_ = off > 0.0005 && p.y > tall(c) - 0.31 - 0.5 * r.y + off; let H = tall(c) + select(0.0, off, up_); let b = heard(r.x, 0.0); let q = p.xz - c; let edge = smoothstep(0.018, 0.0, CS * 0.5 - hexD(q.yx)); let top = smoothstep(0.6, 0.95, n.y);
  let v = n3(vec3f(p.x * 7.0, p.y * 2.2, p.z * 7.0) + r.x * 9.0); let fine = n3(p * 19.0); s.n = normalize(n + (vec3f(v.x, v.w, v.y) - 0.5) * 0.16 + (fine.xyx - 0.5) * 0.07);
  let t = ramp(0.12 + 0.75 * r.x); s.alb = mix(vec3f(0.012), t * 0.16, 0.20 + 0.5 * v.w) * (0.5 + 0.8 * r.y); s.metal = 0.35; s.rough = 0.16 + 0.25 * v.w; s.film = 0.35; s.glit = 1.1; s.sss = 0.6;
  // light lives inside the crystal: it wells up in the column whose note is sounding, and every beat runs down the edges with the water, from each one's own top. From far off (wide) the whole island glows a little by itself
  let in_ = 0.30 + 0.70 * smoothstep(1.5, 0.5, rimE(c)); let wide = smoothstep(4.5, 9.0, length(G.camPos.xyz - vec3f(0.0, 1.0, 0.1))); let ra = after(1.95 - max(H - p.y, 0.0)) + 0.20 * round_(c) + 0.10 * r.x; let run = 0.5 * (kicked(ra) + kicked(ra + 0.05)); let vein = pow(1.0 - abs(2.0 * n3(vec3f(q.x * 5.0 + r.x * 60.0, p.y * 0.9, q.y * 5.0 + r.y * 60.0)).x - 1.0), 16.0); let down = exp(-max(H - p.y, 0.0) * (5.0 - 3.0 * b));
  s.glow = t * in_ * (b * b * (0.75 * down * (0.25 + edge) + 0.40 * top * (0.4 + 0.6 * edge)) + vein * (0.03 + 0.45 * run * run) + edge * (0.012 + 0.030 * top + 0.10 * wide) + 0.035 * wide + run * run * (0.045 + 0.55 * edge) * (0.3 + 0.7 * r.y)) * (0.25 + 0.75 * G.hits.w); if (up_) { s.glow += t * (0.10 + 0.5 * b) * sat(0.4 - n.y) * exp(-(p.y - H + 0.30 + 0.5 * r.y) * 5.0); } return s;
}
fn stars(d: vec3f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 2; k++) { let s = 120.0 + 130.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.5) * step(0.968, r.z) * smoothstep(0.12, 0.0, f) * (0.3 + 1.9 * r.x * r.x) * (0.6 + 0.4 * sin(G.time.x * (1.0 + 4.0 * r.x) + r.y * 40.0) + ear[u32(r.y * 47.0)]); } return c; }
fn sky(d: vec3f) -> vec3f {                          // black, a great many small stars, one moon, and the faintest curtain of colour low behind the falls
  let L = G.L0.xyz; var m = dot(d, L); let zf = dot(d, G.camF.xyz); let zl = dot(L, G.camF.xyz); if (zf > 0.1 && zl > 0.1) { let q = d / zf - L / zl; m = 1.0 - 0.5 * zl * zl * dot(q, q); }          // the moon is measured on the picture itself, so it stays round however far off centre it hangs
  var c = G.bg0.rgb * 0.4 + G.bg1.rgb * 0.10 * exp(-max(d.y, 0.0) * 9.0);
  if (d.y > -0.05) {
    let a = d.x / (0.35 + abs(d.z)); let fold = n3(vec3f(a * 2.4 + G.time.x * 0.010, 1.7, G.time.x * 0.013)).x; let ray_ = n3(vec3f(a * 11.0 + fold * 9.0, d.y * 0.7, G.time.x * 0.05)).y; let h = d.y - 0.10 - 0.55 * (fold - 0.35);
    c += ramp(0.35 + 0.5 * fold + 0.4 * h) * smoothstep(-0.05, 0.16, h) * exp(-max(h, 0.0) * 5.0) * (0.25 + 0.75 * ray_) * smoothstep(0.42, 0.75, n3(vec3f(a * 1.1 + 4.0, 0.3, G.time.x * 0.01)).x) * (0.4 + 0.6 * ray_) * 0.09 * (0.35 + 0.65 * G.hits.w) * smoothstep(0.30, -0.6, d.z); c += stars(d) * smoothstep(-0.05, 0.12, d.y) * (0.6 + 0.6 * G.hits.w);
  }
  let mr = mix(0.9945, 0.9850, big()); let disc = smoothstep(mr, mr + 0.0007, m); let cr = n3(d * 34.0).z; let mt = 0.80 * smoothstep(0.40, 0.62, 0.45 * n3(d * 9.0 + vec3f(1.3, 6.1, 2.2)).y + 0.30 * n3(d * 26.0 + 3.0).x + 0.25 * n3(d * 80.0).w) + 0.20 * smoothstep(0.10, 0.18, cr); c = mix(c, G.key.rgb * (0.10 + 0.62 * mt) * (0.40 + 0.60 * smoothstep(mr, mix(mr, 1.0, 0.6), m)), disc); c += G.key.rgb * (0.10 * pow(max(m, 0.0), 160.0) + 0.003 * pow(max(m, 0.0), 14.0)) * (0.7 + 0.6 * G.bands.x); return c;
}
`;
const prep = /* wgsl */`
const CS = 0.150;
fn hc0(c: vec2f) -> vec2f { return vec2f(h2(floor(c * 53.0 + 0.5)), h2(floor(c * 53.0 + 0.5) + 17.0)); }
fn rimE(c: vec2f) -> f32 { let q = c - vec2f(0.0, 0.55); return length(q * vec2f(0.92, 1.0)) - 1.72 - 0.10 * sin(atan2(q.x, -q.y) * 5.0); }
fn column(c: vec2f) -> vec4f {                       // how high the column at c stands, its two lucky numbers, and how far its top has floated off
  let e = rimE(c); let r = hc0(c); let front = smoothstep(1.9, 0.1, c.y); let q = c - vec2f(0.0, 0.55); let th = atan2(q.x, -q.y); let B = G.gmix.y; let own = smoothstep(0.16, 0.34, abs(th));          // behind the great fall the columns keep together, one clean face with no ledge halfway, so nothing pokes holes in the curtain
  var h = -0.30 + 0.36 * smoothstep(-0.16, 0.02, e + (r.x - 0.5) * 0.16) + 0.42 * smoothstep(0.10, 0.20, e + (r.y - 0.5) * 0.18) + 1.30 * smoothstep(mix(0.385, 0.34, own), mix(0.405, 0.46, own), e + (r.x - 0.5) * 0.12 * own) + 0.42 * smoothstep(0.70, 1.7, e);
  h += (r.y - 0.5) * 0.17 * mix(0.4, 1.0, own) * smoothstep(-0.1, 0.2, e); h -= 0.13 * exp(-th * th * 26.0) * smoothstep(0.2, 0.45, e);
  h = mix(min(h, 0.34 * r.x - 0.10 + 0.22 * smoothstep(0.4, 0.9, e)), h, front);
  // each column leaps with its own note, and with the beat as it runs round the horseshoe
  let b = heard(r.x, 0.0); let k = kicked(0.22 * abs(th) + 0.10 * max(e, 0.0)); h += (0.02 + 0.22 * b * b * mix(0.4, 1.0, own) + 0.26 * k * k * mix(0.3, r.y, own)) * smoothstep(-0.02, 0.2, e);
  h = mix(h, -1.2, smoothstep(0.0, 1.0, (e - 1.02 + (r.x - 0.5) * 0.5 + 0.14 * sin(th * 4.0 + 0.8)) / 0.95));          // and the island crumbles away into dark water
  let x = sat(B * 1.45 - 0.45 * r.x); let lift = select(0.0, x * x * (3.0 - 2.0 * x) * (0.12 + 1.05 * fract(r.x * 7.3)) * (1.0 + 0.07 * sin(G.time.x * 0.9 + r.x * 40.0)) * smoothstep(0.02, 0.3, e) * step(c.y, 1.0) * step(e, 1.35), r.y > 0.40);
  return vec4f(mix(h, mix(-0.35, -1.2, smoothstep(0.0, 0.3, e)), smoothstep(1.0, 1.7, c.y) * B), r, lift);
}
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.x; if (n >= 10240u) { return; }
  if (n >= 9216u) {                                  // the tallest thing within reach of each patch of ground, so rays can take long strides above it
    let m = i32(n) - 9216; let g = vec2f(f32(m % 32 - 16) + 0.5, f32(m / 32 - 16) + 0.5) * 0.3 + vec2f(0.0, 0.55); let o = vec2i(round(g / (CS * vec2f(0.8660254, 0.5)))); var H = -1.2;
    for (var j = -10; j <= 10; j++) { for (var i = -6; i <= 6; i++) { let a = o + vec2i(i, j); if (((a.x + a.y) & 1) != 0) { continue; } let c = vec2f(a) * CS * vec2f(0.8660254, 0.5); if (length(c - g) > 0.76) { continue; } let v = column(c); H = max(H, v.x + v.w); } } aux[n] = vec4f(H + 0.01, 0.0, 0.0, 0.0); return;
  }
  let j = i32(n * 2u / 96u); var i = i32((n * 2u) % 96u); if (((i + 48 + j + 96) & 1) != ((48 + 96) & 1)) { i += 1; } aux[n] = column(vec2f(f32(i - 48) * CS * 0.8660254, f32(j - 96) * CS * 0.5));
}
`;
const step = /* wgsl */`
fn lipAt(u: f32, j: f32) -> f32 {                   // where along the rim: one great fall, two lesser, and a veil all round
  if (u < 0.60) { return (j + hf(u32(u * 1e7)) + hf(u32(j * 1e7) + 3u) - 1.5) * 0.24; } if (u < 0.82) { let s = select(-1.0, 1.0, j > 0.5); return s * 0.86 + (fract(j * 2.0) + fract(u * 97.0) - 1.0) * 0.12; }
  if (u < 0.90) { let s = select(-1.0, 1.0, j > 0.5); return s * 1.42 + (fract(j * 2.0) + fract(u * 97.0) - 1.0) * 0.07; } let a = (j * 2.0 - 1.0) * 1.75; return a + 0.05 * sin(a * 40.0);
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let u = hf(i * 5u + 21u); let up = G.wA.x; let wet = G.plate.z > 0.5; let kick = G.drive.y; let mid = vec2f(0.0, 0.55);
  if (k.kind == 3u) { let v = curl((*p).pos * 0.6 + f32(i % 7u), t * 0.1) * 0.06; (*p).vel = mix((*p).vel, v + vec3f(0.0, 0.03 + 0.2 * up, 0.0), 1.0 - exp(-dt)); (*p).pos += (*p).vel * dt; if (first || (*p).pos.y > 3.0 || length((*p).pos.xz) > 2.8) { (*p).pos = vec3f((R.x - 0.5) * 3.6, 0.03 + 2.6 * R.y * R.y, (R.z - 0.6) * 3.6); (*p).age = 0.0; } (*o).ct = 0.4 + 0.6 * u; return; }
  if (u < 0.0022) {                                  // mist: rises where the water lands
    if (first || (*p).age > 2.6 + 3.0 * R.x || (*p).pos.y > 1.9) { let a = lipAt(R.y * 0.90, R.z); let e = 1.72 * (0.90 - 0.25 * R.w * R.w); (*p).pos = vec3f(sin(a) * e, 0.03 + 0.10 * R2.x, 0.55 - cos(a) * e); (*p).vel = vec3f(D.x, abs(D.y), D.z) * vec3f(0.35, 0.45, 0.35) * (0.5 + G.hits.w); (*p).age = select(0.0, 3.0 * R2.y, first); }
    (*p).vel = mix((*p).vel, curl((*p).pos * 1.3, t * 0.25) * 0.12 + vec3f(0.0, 0.08 + 0.3 * up, 0.0), 1.0 - exp(-dt * 0.9)); (*p).pos += (*p).vel * dt;
    let life = (*p).age / 4.0; (*o).shape = 2u; (*o).size = 2.0 + 1.9 * R2.w * 0.0 + 1.9 * hf(i); (*o).ct = 0.62 + 0.2 * u; (*o).glow = 0.02; if (life > 1.0) { (*o).size *= sat(2.0 - life); } return;
  }
  var born = first; let E = big(); let g = G.phys.x * mix(mix(0.85, -0.10, up), -0.24, E);
  if (!first) {
    let pool_ = (*p).pos.y < 0.03 && rimE((*p).pos.xz) < 0.02;
    if (pool_) {
      let q = (*p).pos.xz / G.plate.y; let F = textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0); let M = textureSampleLevel(modeT, samp, q / (2.0 * DOM) + 0.5, 0.0); let node = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5);
      if ((*p).vel.y < -0.8) { (*p).heat = 1.0; (*p).age = 1.0; if (R.x < 0.30) { (*p).vel = vec3f(D.x * 0.55, 0.4 + 1.3 * R.y * R.y, D.z * 0.55); (*p).pos.y = 0.031; } else { let d2 = normalize((*p).pos.xz - mid + 1e-3); (*p).vel = vec3f(-d2.x * 0.5 * R.y + D.x * 0.2, 0.0, -d2.y * 0.5 * R.y + D.z * 0.2); } }
      if ((*p).pos.y < 0.0305) { let w = (node * (0.4 + 1.5 * G.drive.x)) * G.plate.y; let m = 1.0 - exp(-dt * 1.6); (*p).vel = vec3f(mix((*p).vel.x, w.x, m), 0.0, mix((*p).vel.z, w.y, m)); (*p).pos.y = F.x * G.plate.y + k.r; (*p).pos.x += (*p).vel.x * dt; (*p).pos.z += (*p).vel.z * dt; if (R2.x < dt * (mix(0.95, 0.35, up) + 2.5 * E) + 0.15 * kick * (1.0 - up)) { born = true; } if (up > 0.3 && R2.y < dt * 0.9) { (*p).vel.y = 0.25 + 0.6 * R2.z; (*p).pos.y = 0.032; } }
      else { (*p).pos += (*p).vel * dt; }
    } else {
      let d = map((*p).pos); let rr = k.r + 0.003;
      if (d < rr) { let n = slope((*p).pos); let vn = dot((*p).vel, n); if (vn < 0.0) { (*p).vel -= n * vn * (1.25 + 0.35 * R.x); (*p).heat = max((*p).heat, sat(-vn * 0.6)); if (R.y < 0.3) { (*p).vel += (n + D * 0.8) * (-vn) * 0.28 * R.z; } } (*p).pos += n * (rr - d); let inw = normalize(mid - (*p).pos.xz); (*p).vel += vec3f(inw.x, 0.0, inw.y) * dt * (1.6 + 2.0 * G.hits.w) * n.y; (*p).vel *= exp(-dt * 1.2); }
      (*p).vel.y -= g * dt; let drag = mix(0.14 + 0.5 * smoothstep(1.5, 0.5, k.r / G.size.x), 1.8, up); (*p).vel *= exp(-dt * drag); (*p).vel += curl((*p).pos * vec3f(2.0, 0.8, 2.0), t * 0.7) * dt * (0.10 + 0.55 * up); 
      if (kick > 0.40 && (*p).pos.y > 1.30 + 0.55 * hf(i * 5u + 28u) && (*p).pos.y < 2.10 && (*p).vel.y < 0.2 && rimE((*p).pos.xz) > 0.02) { let s = smoothstep(0.40, 1.10, kick) * (0.15 + 0.85 * R2.z * R2.z) * (1.0 - E); let inw = normalize(mid - (*p).pos.xz); (*p).vel += vec3f(inw.x * 0.25, 1.05, inw.y * 0.25) * s; }          // a beat heaves the water over the brink, each grain from its own height, so no straight seam opens across the falls
      if (E > 0.02) { let s = smoothstep(1.9, 2.7, (*p).pos.y) * E; let q = (*p).pos.xz - mid; let l = length(q) + 1e-3; let w = vec2f(-q.y, q.x) / l * (1.5 / (0.5 + l)) - q / l * 0.55 * smoothstep(0.15, 0.8, l); (*p).vel += (vec3f(w.x, (2.62 + 0.42 * smoothstep(1.2, 0.0, l) + 0.10 * sin(l * 9.0 - t * 2.4 + 2.0 * atan2(q.y, q.x)) - (*p).pos.y) * 2.6, w.y) - (*p).vel) * min(1.0, dt * 5.0 * s); if (s > 0.5 && (l < 0.10 || R2.w < dt * 0.30)) { born = true; } }       // a whirlpool in the sky
      (*p).pos += (*p).vel * dt;
      if ((*p).pos.y < -0.25 || (*p).age > 14.0 || length((*p).pos.xz) > 3.6 || (*p).pos.y > 3.1 + 1.2 * E) { born = true; }
    }
  }
  if (born) {
    let a = lipAt(R.x, R.y); let q = vec2f(sin(a), -cos(a)); let e = 1.72 + 0.10 * sin(a * 5.0) + 0.46 + 0.10 * R.z; let c = mid + q * e * vec2f(1.0 / 0.92, 1.0); let s = 0.34 + 0.30 * R.w + 0.30 * G.bands.x;
    (*p).pos = vec3f(c.x, tall(cellOf(c)) + 0.012 + 0.03 * R2.x * R2.x, c.y); (*p).vel = vec3f(-q.x * s, 0.0, -q.y * s); (*p).age = 0.2; (*p).heat = 0.4 * kick;
    if (E > 0.45 && !first) { let e2 = e * (0.80 - 0.10 * R.w); (*p).pos = vec3f(mid.x + q.x * e2 / 0.92, 0.035, mid.y + q.y * e2); (*p).vel = vec3f(q.x * 0.10, 0.25 + 0.5 * R2.w, q.y * 0.10); (*p).heat = 1.0; }
    if (first) { let tf = 0.95 * R2.y; if (R2.z < 0.75) { (*p).pos += (*p).vel * tf - vec3f(0.0, 0.5 * G.phys.x * 0.85 * tf * tf, 0.0); (*p).vel.y = -G.phys.x * 0.85 * tf; } else { let r = 1.6 * sqrt(R2.w); let b = R2.y * TAU; (*p).pos = vec3f(cos(b) * r, 0.02, 0.55 + sin(b) * r); (*p).vel = vec3f(0.0); } }
  }
  // sound falls with the water: what you see lower down was played a moment earlier
  let drop_ = max(1.95 + (hf(i * 5u + 27u) - 0.5) * 1.5 * big() - (*p).pos.y, 0.0); let ago = sqrt(drop_ * 0.7) + 0.13 * hf(i * 5u + 24u); let a2 = abs(atan2((*p).pos.x, -((*p).pos.z - 0.55))); let b = heard(sat(a2 * 0.55 + 0.08 * hf(i * 5u + 23u)), ago * 0.8); let kk = kicked(ago * 0.8);
  let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec);
  (*o).ct = 0.55 + (hf(i * 7u + 10u) - 0.5) * C.y + 0.16 * b - 0.10 * drop_ + 0.25 * (*p).heat; (*o).glow = (0.10 + B.y) * mix(0.45, 1.0, max(smoothstep(0.05, 0.40, drop_), E)) * (1.0 + smoothstep(4.5, 9.0, length(G.camPos.xyz - vec3f(0.0, 1.0, 0.1)))) * (0.05 + 0.8 * b * b + 1.5 * kk * kk + 0.8 * (*p).heat * (*p).heat + 0.6 * up + (0.30 + 0.55 * smoothstep(1.9, 2.5, (*p).pos.y)) * E);
  if (!wet) { (*o).glow += (0.05 + 0.10 * E) * mix(0.3, 1.0, max(smoothstep(0.05, 0.40, drop_), E)) * (1.0 + 2.0 * smoothstep(4.5, 9.0, length(G.camPos.xyz - vec3f(0.0, 1.0, 0.1)))); (*o).size *= 1.0 + 0.35 * E; }          // dry sand has only the light it carries: a low steady ember, stronger from far off, so a fall never goes out between beats. In the big moment it is brighter and a little coarser
  (*o).size = (0.85 + 0.5 * kk) * select(1.0, 1.25, wet); if (wet && !sec) { (*o).shape = 1u; }
  if (wet) { (*o).size *= mix(1.0, smoothstep(0.30, 1.10, length(G.camPos.xyz - (*p).pos)), smoothstep(0.80, 0.45, (*p).pos.y)); }          // spray right in front of the lens is finer, so no big dark drops cross the bright water
  if (E > 0.1 && (*p).pos.y > 2.2 && hf(i * 7u + 11u) < 0.017 * G.lens.z) { (*o).shape = 3u; }          // up in the whirlpool a few stars are plenty
}
`;
// the camera walks over the crystals, never through them
const ground = (x, z) => { const q = z - 0.55, e = Math.hypot(x * 0.92, q) - 1.72 - 0.10 * Math.sin(Math.atan2(x, -q) * 5), front = 1 - smooth(0.1, 1.9, z); return 0.06 + (0.55 * smooth(-0.2, 0.05, e) + 1.85 * smooth(0.10, 0.36, e)) * (0.15 + 0.85 * front) * (1 - smooth(1.3, 2.1, e)); };
export default {
  outside: 'smoothstep(0.05, -0.05, dot(R.xz, normalize(h.xz - vec2f(0.0, 0.55))))', id: 2, key: 'falls', label: 'The Falls', map, step, prep, prepN: 40, floor: 1.9, far: 18, amount: 1.25,
  place: { face: 0, big: [0.52, 1.24], c: [0, 0.75, 0.4], size: 1.75, floor: ground, back: 12, near: [0.25, 0.9, -0.9], views: { close: { yaw: 0.78, pitch: -0.28, dist: 1.15, tgt: [0.05, 1.75, -1.08], fov: 48 }, angle: { pitch: 0.55, tgt: [0, 0.5, 0.4], dist: 8, fov: 40 }, top: { tgt: [0, 0.3, 0.5], dist: 9.4, fov: 46 }, front: { pitch: 0.06, dist: 4.4, tgt: [0, 1.15, -0.3], fov: 40 }, low: { yaw: 0.25, pitch: 0.03, dist: 2.6, tgt: [0, 0.75, -0.6], fov: 58 } } },
  shots: [
    { name: 'wide', first: 1, yaw: [-0.28, 0.28], pitch: [0.03, 0.14], dist: [4.0, 4.7], fov: 42, blur: 0.05, tgt: [0, 1.15, -0.3], w: 3 }, { name: 'pool', yaw: [-0.5, 0.5], pitch: [0.02, 0.06], dist: [2.4, 2.9], fov: 58, blur: 0.1, tgt: [0, 0.85, -0.6], w: 3 },
    { name: 'high', yaw: [-0.5, 0.5], pitch: [0.55, 0.80], dist: [3.7, 4.3], fov: 46, blur: 0.05, tgt: [0, 0.6, -0.1], w: 2 }, { name: 'curtain', yaw: [0.5, 0.9], pitch: [0.08, 0.2], dist: [1.2, 1.5], fov: 44, blur: 0.2, tgt: [-0.1, 0.95, -0.85], w: 2 },
    { name: 'island', yaw: [-0.6, 0.6], pitch: [0.30, 0.58], dist: [7.4, 8.4], fov: 40, blur: 0, tgt: [0, 0.5, 0.5], w: 1.5 },
  ],
  across: { 'on the pool': 3, landing: 3, horseshoe: 2, 'the drop': 2, crest: 2 },
  films: [
    { name: 'horseshoe', role: 'wide', secs: 14, w: 3, a: { yaw: 0, pitch: 0.05, dist: 6.4, fov: 34, blur: 0, at: [0, 1.15, -0.2] }, b: { pitch: 0.07, dist: 4.0, fov: 38, at: [0, 1.1, -0.4], turn: 0 } },
    { name: 'island', role: 'wide', secs: 14, w: 2, a: { yaw: 0.55, pitch: 0.72, dist: 9.4, fov: 40, blur: 0, at: [0, 0.3, 0.75] }, b: { pitch: 0.36, dist: 7.6, fov: 40, at: [0, 0.6, 0.4], turn: -0.75 } },
    { name: 'from above', role: 'wide', secs: 13, w: 1, a: { yaw: -0.25, pitch: 1.5708, dist: 9.2, fov: 46, blur: 0, at: [0, 0.3, 0.45] }, b: { pitch: 1.5708, dist: 6.6, fov: 46, at: [0, 0.3, -0.3], turn: 0.5 } },
    { name: 'on the pool', role: 'wide', secs: 13, w: 2.5, a: { yaw: -0.42, pitch: 0.02, dist: 3.0, fov: 52, blur: 0, at: [0, 0.85, -0.6] }, b: { pitch: 0.05, dist: 2.6, fov: 52, at: [0, 0.85, -0.6], turn: 0.8 } },
    { name: 'moonrise', role: 'wide', secs: 14, w: 1.5, big: 3, a: { yaw: -0.50, pitch: -0.17, dist: 6.6, fov: 48, blur: 0, at: [0.1, 1.95, -0.1] }, b: { pitch: -0.14, dist: 5.6, fov: 48, at: [0.1, 2.0, -0.1], turn: 0.22 } },
    { name: 'whirlpool', role: 'wide', secs: 13, w: 0, big: 2, a: { yaw: -0.25, pitch: 0.38, dist: 6.8, fov: 44, blur: 0, at: [0, 1.75, 0.2] }, b: { pitch: 0.26, dist: 6.0, fov: 44, at: [0, 1.85, 0.2], turn: 0.5 } },
    { name: 'under the whirl', role: 'close', secs: 13, w: 0, big: 1.5, a: { yaw: -0.44, pitch: -0.42, dist: 3.4, fov: 62, blur: 0, at: [0, 2.55, 0.1] }, b: { pitch: -0.50, dist: 2.8, fov: 62, at: [0, 2.6, 0.2], turn: 0.3 } },
    { name: 'the drop', role: 'close', secs: 13, w: 2.5, a: { yaw: 0.42, pitch: 0.36, dist: 2.2, fov: 44, blur: 0, at: [0, 1.72, -1.4] }, b: { pitch: 0.10, dist: 2.4, fov: 44, at: [-0.15, 0.55, -1.1], turn: -0.75 } },
    { name: 'landing', role: 'close', secs: 12, w: 2, a: { yaw: 1.25, pitch: 0.07, dist: 1.55, fov: 36, blur: 0.1, at: [-0.15, 0.24, -0.45] }, b: { pitch: 0.12, dist: 1.35, fov: 36, blur: 0.1, at: [0.1, 0.22, -0.6], turn: -0.7 } },
    { name: 'crest', role: 'close', secs: 12, w: 2, a: { yaw: -0.80, pitch: 0.12, dist: 1.9, fov: 46, blur: 0, at: [0.15, 1.85, -1.35] }, b: { pitch: 0.0, dist: 1.45, fov: 46, at: [0.15, 1.92, -1.35], turn: 0.45 } },
  ],
  tick(app, dt, f, E, m) {
    // gravity lets go in a breakdown and comes back with the drop
    if (E.fall) m.ask = 0.7; if (m.ask > 0) { m.ask -= app.dt0; if (m.ask <= 0 && f.level > 0.12 && f.idle < 0.1 && !(app.audio.echo > 0.02)) m.float = 9; } m.mute = f.level < 0.05 ? (m.mute || 0) + app.dt0 : 0; if (m.mute > 0.5 || f.idle > 0.15) m.float = 0; if (E.drop || E.kick > 0.75 && m.float < 6) m.float = 0; m.float = Math.max(0, (m.float || 0) - dt); if (app.big.on) m.float = 0; m.up = (m.up || 0) + ((m.float > 0 ? 1 : 0) - (m.up || 0)) * Math.min(1, m.float > 0 ? dt * 0.9 : app.dt0 * 3); if (app.fake?.up !== undefined) m.up = app.fake.up;
    m.n = (m.n || 0) + dt * (8 + 34 * f.level) * (1 - m.up); while (m.n > 1) { m.n--; if (app.drops.length < 7) { const a = (Math.random() + Math.random() - 1) * (Math.random() < 0.6 ? 0.4 : 1.6), r = 1.62 * (0.93 + 0.06 * Math.random()); app.drops.push([Math.sin(a) * r / 1.9, (0.55 - Math.cos(a) * r) / 1.9, 0.022, -0.9 * (0.3 + f.level)]); } }
    // each beat reaches the pool when the water does
    for (const d of app.drops) if (!d[0] && !d[1] && !d.soft) { d[3] *= 0.4; d.soft = 1; }
    const k = Math.max(E.kick, E.hit * 0.7), fall = 0.88; m.land ||= []; if (k > 0.25 && m.land.length < 6) m.land.push([fall, k]); for (const q of m.land) q[0] -= dt;
    while (m.land.length && m.land[0][0] <= 0) { const v = m.land.shift()[1] * (1 - m.up) * (1 - app.big.v); if (v > 0.1 && app.drops.length < 6) app.drops.push([0, -0.53, 0.085, -2.4 * v], [-0.62, -0.28, 0.055, -1.5 * v], [0.62, -0.28, 0.055, -1.5 * v]); }
    const b = app.cur.bg1;          // the dark takes a breath of the palette, no more
    return { water: 0, clear: 3.4, deep: [b[0] * 0.8, b[1] * 0.8, b[2] * 0.8], sky: 0.6, sun: [0.38, 0.36, -0.80], vbox: [0, 1.15, -0.1, 2.0], fog: [0.12, 1.7, 0, 1.0], fogC: [b[0] * 0.15, b[1] * 0.15, b[2] * 0.15, 0.010], swell: 0.5, wA: [m.up, 0, 0, 0], powder: 0, beads: 0.4, bright: 0.055, rim: 1.2, key: 1 - 0.4 * app.big.v,
      wave: { from: [0, 1.95, -1.55], out: [0, 0.5, -3.1], speed: 2.1, throw: 0.055 * (1 - 0.85 * app.big.v), light: 0.5 * (1 - 0.6 * app.big.v), reach: 2.6 } };
  },
  scenes: [['The Falls', 'lagoon', 'ice', 'stardust', 0.12, 'lagoon'], ['Golden Falls', 'stone', 'gold', 'ember', 0.10, 'honey'], ['Falls at Dusk', 'ink', 'opal', 'stardust', 0.15, 'violet']],
};
