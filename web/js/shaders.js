// GPU code for the vibrating forms: patterns, ripples, how grains move on them, and the plate itself.
import { COMMON, SHARED, EMIT } from './core.js';

export const FIELD = /* wgsl */`${COMMON}
struct Mode { a: vec4f, b: vec4f };            // a: type, amplitude, swing, row   b: n, row2, turn, sign or k
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read> modes: array<Mode,8>;
@group(0) @binding(2) var<storage,read> tabs: array<f32>;
@group(0) @binding(3) var<storage,read> rip: array<vec2f>;
@group(0) @binding(4) var<storage,read_write> tmp: array<vec4f>;
@group(0) @binding(5) var outF: texture_storage_2d<rgba16float, write>;
@group(0) @binding(6) var outM: texture_storage_2d<rgba16float, write>;
const TN = 1024.0; const RN = 512;
const FN = 1024u;
fn tab(row: f32, x: f32) -> f32 {
  let u = clamp(x, 0.0, 1.0) * (TN - 1.0); let i = min(u32(u), 1022u); let o = u32(row) * 1024u + i;
  return mix(tabs[o], tabs[o + 1u], u - f32(i));
}
fn modeAt(M: Mode, p: vec2f, r: f32, th: f32) -> f32 {
  switch i32(M.a.x) {
    case 0: { return tab(M.a.w, r) * cos(M.b.x * (th - M.b.z)) * select(1.414, 1.0, M.b.x < 0.5); }
    case 1: {
      // b.x packs both parities: odd profiles flip sign across the middle
      let om = f32(i32(M.b.x) & 1); let on = f32((i32(M.b.x) >> 1) & 1);
      let sx = select(sign(p), vec2f(1.0), vec2f(om, om) < vec2f(0.5)); let sy = select(sign(p), vec2f(1.0), vec2f(on, on) < vec2f(0.5));
      let q = abs(p);
      return (tab(M.a.w, q.x) * sx.x * tab(M.b.y, q.y) * sy.y + M.b.w * tab(M.b.y, q.x) * sy.x * tab(M.a.w, q.y) * sx.y) * 0.75;
    }
    case 2: {
      var s = 0.0; let n = i32(M.b.x);
      for (var j = 0; j < n; j++) { let a = M.b.z * 0.4 + PI * f32(j) / f32(n); s += cos(M.b.w * dot(p, vec2f(cos(a), sin(a)))); }
      return s * 1.414 / sqrt(f32(n));
    }
    default: { return 0.0; }
  }
}
fn rp(i: vec2i) -> vec2f { let c = clamp(i, vec2i(0), vec2i(RN - 1)); return rip[u32(c.y * RN + c.x)]; }
fn ripple(uv: vec2f) -> vec2f {                // B-spline: keeps slopes smooth, so reflections do not facet
  let x = uv * f32(RN) - 0.5; let i = vec2i(floor(x)); let f = fract(x); let g = 1.0 - f;
  let w0 = g * g * g / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0; let w2 = (4.0 - 6.0 * g * g + 3.0 * g * g * g) / 6.0; let w3 = f * f * f / 6.0;
  let wx = array<f32,4>(w0.x, w1.x, w2.x, w3.x); let wy = array<f32,4>(w0.y, w1.y, w2.y, w3.y);
  var s = vec2f(0.0);
  for (var b = 0; b < 4; b++) { for (var a = 0; a < 4; a++) { s += rp(i + vec2i(a - 1, b - 1)) * wx[a] * wy[b]; } }
  return s;
}
@compute @workgroup_size(8, 8) fn bake(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / f32(FN); let p = (uv * 2.0 - 1.0) * DOM;
  let r = length(p); let th = atan2(p.y, p.x);
  var U = 0.0; var h = 0.0;
  for (var i = 0; i < 8; i++) { let M = modes[i]; if (M.a.y == 0.0) { continue; } let v = modeAt(M, p, r, th) * M.a.y; U += v; h += v * M.a.z; }
  let rr = ripple(uv);
  // soft limit so a sharp centre peak never spikes through the camera
  h = 2.2 * tanh(h / 2.2);
  tmp[id.y * FN + id.x] = vec4f(h * G.plate.w + rr.x, U, rr.y, 0.0);
}
fn T(x: i32, y: i32) -> vec4f { let m = i32(FN) - 1; return tmp[u32(clamp(y, 0, m)) * FN + u32(clamp(x, 0, m))]; }
@compute @workgroup_size(8, 8) fn derive(@builtin(global_invocation_id) id: vec3u) {
  let x = i32(id.x); let y = i32(id.y); let c = T(x, y); let l = T(x - 1, y); let r = T(x + 1, y); let d = T(x, y - 1); let u = T(x, y + 1);
  let s = f32(FN) / (4.0 * DOM); let dx = (r - l) * s; let dy = (u - d) * s; let t = f32(FN) / (2.0 * DOM);
  let lap = (l.x + r.x + d.x + u.x - 4.0 * c.x) * t * t;
  textureStore(outF, vec2i(id.xy), vec4f(c.x, dx.x, dy.x, lap));
  textureStore(outM, vec2i(id.xy), vec4f(c.y, dx.y, dy.y, c.z));
}
`;

export const RIPPLE = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read> A: array<vec2f>;
@group(0) @binding(2) var<storage,read_write> B: array<vec2f>;
@group(0) @binding(3) var<uniform> S: vec4f;     // dt, wave speed, damping, apply drops
const RN = 512;
fn at(x: i32, y: i32) -> vec2f { return A[u32(clamp(y, 0, RN - 1) * RN + clamp(x, 0, RN - 1))]; }
fn rimR(p: vec2f) -> f32 { let e = G.plate.x; let a = abs(p) + 1e-6; return pow(pow(a.x, e) + pow(a.y, e), 1.0 / e); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let x = i32(id.x); let y = i32(id.y); var c = at(x, y);
  let p = ((vec2f(id.xy) + 0.5) / f32(RN) * 2.0 - 1.0) * DOM; let R = rimR(p);
  let dx = 2.0 * DOM / f32(RN);
  let lap = (at(x - 1, y).x + at(x + 1, y).x + at(x, y - 1).x + at(x, y + 1).x - 4.0 * c.x) * (2.0 / 3.0)
          + (at(x - 1, y - 1).x + at(x + 1, y - 1).x + at(x - 1, y + 1).x + at(x + 1, y + 1).x - 4.0 * c.x) * (1.0 / 6.0);
  let lv = (at(x - 1, y).y + at(x + 1, y).y + at(x, y - 1).y + at(x, y + 1).y) * 0.25 - c.y;
  var v = c.y + S.x * (S.y * S.y * lap / (dx * dx) - c.x * 6.0);
  v = (v + lv * 0.06) * exp(-S.z * S.x);
  if (S.w > 0.5) { for (var i = 0; i < 8; i++) { let d = G.drops[i]; if (d.w == 0.0) { continue; }
    let q = length(p - d.xy) / d.z; v += d.w * (1.0 - q * q) * exp(-q * q); } }
  var h = c.x + v * S.x;
  let edge = 1.0 - smoothstep(0.985, 1.03, R);   // the rim soaks up a little, reflects the rest
  h = clamp(h, -0.2, 0.2) * mix(0.9, 1.0, edge); v = clamp(v, -4.0, 4.0) * mix(0.9, 1.0, edge);
  B[id.y * u32(RN) + id.x] = vec2f(h, v);
}
`;

export const SPHERE = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read> sm: array<vec4f,8>;    // degree, amplitude, first axis, axis count
@group(0) @binding(2) var<storage,read> dirs: array<vec4f>;
@group(0) @binding(3) var outS: texture_storage_2d<rgba16float, write>;
fn octDecode(e: vec2f) -> vec3f { var v = vec3f(e.x, 1.0 - abs(e.x) - abs(e.y), e.y); if (v.y < 0.0) { let t = (1.0 - abs(v.zx)) * select(vec2f(-1.0), vec2f(1.0), v.xz >= vec2f(0.0)); v.x = t.x; v.z = t.y; } return normalize(v); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = octDecode((vec2f(id.xy) + 0.5) / 512.0 * 2.0 - 1.0);
  var U = 0.0; var g = vec3f(0.0);
  for (var i = 0; i < 8; i++) { let m = sm[i]; if (m.y == 0.0) { continue; }
    let L = i32(m.x); let o = i32(m.z);
    for (var j = 0; j < i32(m.w); j++) {
      let d = dirs[o + j].xyz; let c = dot(n, d);
      var p0 = 1.0; var p1 = c; var q0 = 0.0; var q1 = 1.0;      // Legendre value and slope, by recurrence
      for (var k = 2; k <= L; k++) { let f = f32(k); let p2 = ((2.0 * f - 1.0) * c * p1 - (f - 1.0) * p0) / f; let q2 = q0 + (2.0 * f - 1.0) * p1; p0 = p1; p1 = p2; q0 = q1; q1 = q2; }
      U += m.y * p1; g += m.y * q1 * (d - c * n);
    } }
  textureStore(outS, vec2i(id.xy), vec4f(g, U));
}
`;

export const DENSITY = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read_write> dens: array<u32>;
@group(0) @binding(2) var<storage,read_write> acc: array<vec2f>;
@group(0) @binding(3) var outD: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var inD: texture_2d<f32>;
@group(0) @binding(5) var outP: texture_storage_2d<rgba16float, write>;
@group(0) @binding(6) var samp: sampler;
const N = i32(DG);
fn idx(x: i32, y: i32) -> u32 { return u32(clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)); }
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let i = id.y * DG + id.x; let cells = PI * pow(f32(DG) / (2.0 * DOM), 2.0); let u = cells / (64.0 * 1.15 * G.time.w);
  let v = vec2f(f32(dens[i]), f32(dens[i + DG * DG])) * u; dens[i] = 0u; dens[i + DG * DG] = 0u;
  acc[i] = mix(acc[i], v, 1.0 - exp(-G.time.y * 16.0));
}
@compute @workgroup_size(8, 8) fn blur(@builtin(global_invocation_id) id: vec3u) {
  let x = i32(id.x); let y = i32(id.y); var s = vec2f(0.0); var g = vec2f(0.0); var w = 0.0;
  for (var b = -3; b <= 3; b++) { for (var a = -3; a <= 3; a++) { let k = exp(-f32(a * a + b * b) / 4.5); let v = acc[idx(x + a, y + b)]; s += v * k; w += k; g += vec2f(f32(a), f32(b)) * v.x * k; } }
  s /= w; g = g / w / 2.0 * f32(DG) / (2.0 * DOM);
  textureStore(outD, vec2i(id.xy), vec4f(s.x, g, s.y));
}
@compute @workgroup_size(8, 8) fn pool(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 128.0; var s = vec4f(0.0); var w = 0.0;
  for (var b = -5; b <= 5; b++) { for (var a = -5; a <= 5; a++) { let k = exp(-f32(a * a + b * b) / 11.0); s += textureSampleLevel(inD, samp, uv + vec2f(f32(a), f32(b)) * 0.011, 0.0) * k; w += k; } }
  textureStore(outP, vec2i(id.xy), s / w);
}
`;

// The singing ball: always round. The figure is only a breath of relief on it; on a beat the whole ball swells.
const BALL = /* wgsl */`
fn octEncode(n: vec3f) -> vec2f { let s = abs(n.x) + abs(n.y) + abs(n.z); var e = n.xz / s; if (n.y < 0.0) { e = (1.0 - abs(e.yx)) * select(vec2f(-1.0), vec2f(1.0), e >= vec2f(0.0)); } return e; }
fn turn(p: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
fn ballR(U: f32) -> f32 { return G.ctr.y * (1.0 + 0.012 * clamp(U, -2.2, 2.2) * clamp(G.ctr.w, -1.2, 1.2) + 0.03 * G.bands.x + 0.09 * kicked(0.0)); }
`;

export const UPDATE = /* wgsl */`${SHARED}${EMIT}${BALL}
fn sphHome(i: u32) -> vec3f { let z = 1.0 - 2.0 * hf(i * 5u + 11u); let a = 6.28318 * hf(i * 5u + 12u); let r = sqrt(max(0.0, 1.0 - z * z)); return vec3f(r * cos(a), z, r * sin(a)); }
fn plateHome(i: u32) -> vec2f {                   // even spread over a disc that can square off
  let a = 6.28318 * hf(i * 5u + 13u); let r = sqrt(hf(i * 5u + 14u)) * 0.97; let d = vec2f(cos(a), sin(a)); return d * r / rimR(d);
}
fn flow(p: vec3f, t: f32) -> vec3f {              // divergence-free swirl (ABC flow, two scales)
  let a = vec3f(sin(p.z * 2.1 + t) + cos(p.y * 1.7), sin(p.x * 1.9 - t * 0.8) + cos(p.z * 2.3), sin(p.y * 2.0 + t * 0.6) + cos(p.x * 1.6));
  let q = p * 3.3 + a * 0.4; let b = vec3f(sin(q.z - t) + cos(q.y), sin(q.x + t * 1.3) + cos(q.z), sin(q.y) + cos(q.x - t * 0.7));
  return a * 0.6 + b * 0.4;
}
fn volField(p: vec3f, U: ptr<function,f32>) -> vec3f {
  var u = 0.0; var g = vec3f(0.0);
  for (var i = 0; i < 4; i++) { var m = G.vol[i]; if (m.w == 0.0) { continue; } m.w *= 1.15 * abs(m.w); let wide = 0.80 * pow(2.45 / length(m.xyz), 0.45);
    for (var j = 0; j < 3; j++) {
      var k = m.xyz; if (j == 1) { k = m.yzx; } if (j == 2) { k = m.zxy; }
      k *= wide * 1.7; let q = k * p; let c = cos(q); let s = sin(q);
      u += m.w * c.x * c.y * c.z; g -= m.w * k * vec3f(s.x * c.y * c.z, c.x * s.y * c.z, c.x * c.y * s.z);
    } }
  *U = u * 1.6; return g * 1.6;
}
fn volCross(p: vec3f, U: ptr<function,f32>) -> vec3f {      // a gyroid partner wave: where both vanish, curves hang in space
  var u = 0.0; var g = vec3f(0.0);
  for (var i = 0; i < 4; i++) { var m = G.vol[i]; if (m.w == 0.0) { continue; } m.w *= 1.15 * abs(m.w); let wide = 0.80 * pow(2.45 / length(m.xyz), 0.45);
    let k = (m.x + m.y + m.z) * 0.55 * wide; let q = p * k + 0.6; let c = cos(q); let s = sin(q);
    u += m.w * dot(s, c.yzx); g += m.w * k * (c * c.yzx - s.zxy * s); }
  *U = u; return g;
}

@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (f32(i) >= G.time.w) { return; }
  var p = P[i]; let fresh0 = G.world.y == 0.0 || f32(i) >= G.bend.y; let dt = G.time.y; let t = G.time.x; let k = grain(i);
  let seed = pcg(i ^ (u32(G.time.z) * 2654435u)); let r1 = hf(seed); let r2 = hf(seed + 1u); let r3 = hf(seed + 2u); let r4 = hf(seed + 3u);
  let ra = r3 * 6.28318; let rdir = vec2f(cos(ra), sin(ra));
  let S = G.plate.y; let drive = G.drive.x; let kick = G.drive.y; let burst = G.drive.z; let idle = G.drive.w;

  // which form this grain currently belongs to: they change over one by one, so forms pour into each other
  let tau = hf(i * 5u + 15u); let since = (G.stage.z - tau) * G.stage.w;
  let st = select(i32(G.stage.x), i32(G.stage.y), since > 0.0);
  let fresh = select(1.0, clamp(since / 2.6, 0.0, 1.0), since > 0.0 && G.stage.x != G.stage.y);
  let homing = 1.0 - smoothstep(0.35, 1.0, fresh);

  if (fresh0) {                                      // just arrived here from one of the worlds
    if (st == 0) { let h = plateHome(i) * S; p.pos = vec3f(h.x, 0.12 * (1.0 - 0.7 * idle) + 0.9 * (1.0 - 0.97 * idle) * hf(i * 5u + 19u) * (1.0 - 0.75 * dot(h, h) / (S * S)), h.y); } else { p.pos = sphHome(i) * G.ctr.y * (1.1 + 0.6 * hf(i * 5u + 19u)) + vec3f(0.0, G.ctr.x, 0.0); }
    p.vel = vec3f(0.0); p.age = 0.0; p.heat = 0.2;
  }
  p.age = min(p.age + dt, 9.0); p.heat *= exp(-dt * 2.6);
  var grounded = false;

  if (k.kind == 3u) {                                // motes: slow bright dust in the air around everything
    let v = flow(p.pos * 0.7 + f32(i % 7u), t * 0.12) * 0.05 * (1.0 + 2.5 * G.hits.w);
    p.vel = mix(p.vel, v + vec3f(0.0, 0.012, 0.0), 1.0 - exp(-dt * 1.5));
    p.vel += normalize(p.pos + vec3f(0.001)) * (kick * 0.10 + burst * 0.5) * r1;
    p.pos += p.vel * dt;
    if (length(p.pos.xz) > 2.6 || p.pos.y > 2.6 || p.pos.y < 0.02 || p.age < dt * 1.5) { let a = hf(seed + 5u) * 6.28318; let r = 2.5 * sqrt(hf(seed + 6u)); p.pos = vec3f(cos(a) * r, 0.05 + 2.4 * r2 * r2, sin(a) * r); p.vel = vec3f(0.0); p.age = dt * 2.0; }
    emit(i, p, k, hf(i * 7u + 8u), 0.0, 1.0, 0u); return;
  }

  // The moment. A flat plate's pattern lifts off and stands up as a stack of floating discs, each the same figure turned
  // a little further, each kick climbing through them. The sphere grows rings. The hanging cloud ties itself into a knot.
  var tower = false; var tglow = 0.0; var tct = 0.0; let E = big(); let hy = hf(i * 5u + 35u);
  if (E > 0.01 && homing <= 0.0 && hf(i * 5u + 34u) < select(select(0.72, 0.80, st == 2), 0.46, st == 1) && E * 1.4 > 0.06 + 0.34 * hy) {
    tower = true; let hb = hf(i * 5u + 36u); let hc = hf(i * 5u + 37u); let j3 = vec3f(hb, hc, hf(i * 5u + 38u)) - 0.5; var to = vec3f(0.0); let c = vec3f(0.0, G.ctr.x, 0.0); let Rs = G.ctr.y;
    if (st == 0) {
      let fl = floor(6.0 * (1.0 - sqrt(1.0 - hy * 0.9722))); let y = (fl + 1.0) / 6.0; let w = 1.0 - 0.155 * fl; var q = plateHome(i);
      for (var n = 0; n < 6; n++) { let M = textureSampleLevel(modeT, samp, q / (2.0 * DOM) + 0.5, 0.0); var s = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5); s *= min(1.0, 0.15 / (length(s) + 1e-4)); q += s; let rr = rimR(q); if (rr > 0.985) { q *= 0.985 / rr; } }
      let kk = kicked(y * 0.62); let b = heard(sat(length(q)), y * 0.8); let v = rot2(fl * 0.52 + t * select(-0.10, 0.10, fract(fl * 0.5) < 0.25)) * q * (w * (1.0 + 0.06 * kk)); let F2 = textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0).x; to = vec3f(v.x, 0.06 + 1.62 * y * (0.94 + 0.10 * G.bands.x) + 0.05 * kk + F2 * 1.5, v.y) * S + j3 * 0.006 * S; tct = 0.62 * y - 0.30; tglow = 0.30 + 2.0 * b * b + 2.8 * kk * kk;
    } else if (st == 1) {
      let x = (floor(hy * 9.0) + 0.5 + (hb - 0.5) * (0.34 + 0.36 * fract(floor(hy * 9.0) * 0.618))) / 9.0; let r = Rs * (1.30 + 0.95 * x); let b = heard(x, 0.0); let a = hc * TAU + t * 0.55 / pow(r / Rs, 1.5); let u = vec3f(cos(a), 0.0, sin(a)) * r + vec3f(0.0, (j3.z * 0.012 + b * b * 0.05 * sin(a * 3.0 + x * 6.0 - t * 1.6)) * Rs, 0.0); let ti = 0.30; to = c + vec3f(u.x, u.y * cos(ti) - u.z * sin(ti), u.y * sin(ti) + u.z * cos(ti)); let kk = kicked(x * 0.5); tct = 0.60 * x - 0.28; tglow = 0.12 + 1.7 * b * b + 1.6 * kk * kk;
    } else {
      let u = hy * TAU; let b = heard(abs(2.0 * hy - 1.0), 0.0); let ku = u + t * 0.16; let kc = 2.0 + cos(3.0 * ku); let m = vec3f(kc * cos(2.0 * ku), 1.25 * sin(3.0 * ku), kc * sin(2.0 * ku)); let e = 0.01; let kd = 2.0 + cos(3.0 * (ku + e)); let T_ = normalize(vec3f(kd * cos(2.0 * (ku + e)), 1.25 * sin(3.0 * (ku + e)), kd * sin(2.0 * (ku + e))) - m); let N_ = normalize(cross(T_, vec3f(0.0, 1.0, 0.0))); let B_ = cross(N_, T_); let a = (floor(hb * 6.0) / 6.0 + hc * 0.03) * TAU + u * 9.0 - t * 0.8; let tr = 0.20 + 0.36 * b + 0.25 * kicked(0.1);
      to = c + (m + (N_ * cos(a) + B_ * sin(a)) * tr) * Rs * 0.41 + j3 * 0.012; tct = 0.35 * sin(u) ; tglow = 0.08 + 1.5 * b * b + 1.0 * pow(kicked(0.0), 2.0);
    }
    let d = to - p.pos; let l = length(d); let near_ = smoothstep(0.7, 0.06, l); p.vel = mix(p.vel, d / (l + 1e-4) * min(l * select(11.0, 16.0, st == 2), select(2.8, 4.5, st == 2)) + flow(p.pos * 2.0, t * 0.5) * 0.35 * (1.0 - near_), 1.0 - exp(-dt * mix(3.0, 22.0, near_))); p.vel += normalize(p.pos - c + 1e-3) * burst * 1.2 * r1; p.pos += p.vel * dt; tglow *= near_ * (0.35 + 0.65 * E);
  }
  if (tower) {} else if (st == 0) {
    let q = p.pos.xz / S; let uv = q / (2.0 * DOM) + 0.5;
    let F = textureSampleLevel(fieldT, samp, uv, 0.0); let M = textureSampleLevel(modeT, samp, uv, 0.0); let D = textureSampleLevel(densT, samp, uv, 0.0);
    let R = rimR(q); let U = M.x; let gU = M.yz; let a = abs(U);
    let crease = exp(-a * a * 30.0); let node = -U * gU / (dot(gU, gU) + 1.5);         // Newton step: where the nearest nodal line is
    let stack = hf(i * 5u + 16u);
    let pile = G.phys2.x * (1.0 - exp(-D.x * 0.11));
    let rest = (F.x * S) + k.r + pile * stack * S;
    let onP = R < 1.0;
    let hgt = p.pos.y - rest;

    if (homing > 0.0) {                               // returning from another form: spiral down onto the plate
      let h = plateHome(i) * S; let to = vec3f(h.x, rest + 0.12, h.y) - p.pos;
      p.vel += (to * 26.0 * homing - p.vel * 5.0 * homing) * dt + vec3f(-p.pos.z, 0.0, p.pos.x) * 5.0 * homing * dt + flow(p.pos * 1.5, t * 0.4) * 2.0 * homing * dt;
    }
    if (k.kind == 1u && onP && homing <= 0.0) {       // powder rides the air: up over the antinodes, down at the nodes
      let H = 0.05 + 0.16 * drive; let y = clamp(hgt / H, 0.0, 1.6); let gl = gU / (length(gU) + 2.0);
      let e = min(a, 1.8) / 1.8;
      var w = vec3f(0.0); let toA = sign(U) * gl * cos(1.6 * y);
      w = vec3f(toA.x, 0.0, toA.y) * 0.34; w.y = (e * 1.25 - 0.42 - y * 0.4) * 0.42;
      let sw = vec2f(-gl.y, gl.x) * sign(sin(U * 9.0 + k.h * 60.0)) * 0.22;
      w += vec3f(sw.x, 0.0, sw.y) * G.phys2.z + (flow(p.pos * 5.0, t * 0.5) * 0.06 + flow(p.pos * 1.7 + vec3f(4.0, k.h * 0.6, 9.0), t * 0.4) * 0.13 * smoothstep(0.02, 0.16, hgt)) * G.phys2.z;       // and the higher it floats the more the room's air pulls it about, so no cloud keeps straight sides
      w *= drive * 1.35; w.y -= 0.05 * (1.0 - min(drive, 1.0));
      p.vel = mix(p.vel, w, 1.0 - exp(-dt * 7.0)); p.vel.y += (kick * 0.5 * (0.3 + e) + burst * 1.2) * r1;
      p.pos += p.vel * dt; p.heat = max(p.heat, min(1.0, length(p.vel) * 1.6));
      if (p.pos.y < rest) { p.pos.y = rest; p.vel.y = 0.0; }
    } else {
      let vs = M.w * S;                               // speed of the surface under a passing wave
      if (hgt <= 0.0015 && onP) {
        grounded = true; p.pos.y = max(p.pos.y, rest); if (p.vel.y < 0.0) { p.vel.y *= -0.22; }
        let heavy = 1.0 / (0.55 + 0.45 * sqrt(k.r / G.size.x));
        let hush = 1.0 - 0.85 * E; let e = drive * smoothstep(0.03, 1.1, a) * G.phys.y * hush;
        let rate = 1.0 - exp(-dt * (5.0 + 16.0 * drive));
        let g = G.phys.x;
        if (e > 0.012 && r1 < rate) {
          let vy = sqrt(2.0 * g * 0.055 * e) * (0.2 + 0.8 * r2 * r2) * heavy; let T = max(0.05, 2.0 * vy / g);
          var step = node * (0.35 + 0.4 * r4) * G.phys.w; let sl = length(step); step *= min(1.0, 0.16 / (sl + 1e-4));
          step += rdir * min(a, 1.4) * 0.016 * G.phys.z * drive;
          p.vel = vec3f(step.x * S / T, vy, step.y * S / T); p.heat = max(p.heat, min(1.0, e * 1.2)); grounded = false;
        } else {
          let slide = node * (1.2 + 3.4 * drive) * G.phys.w * smoothstep(0.02, 0.2, a) * (1.0 - 0.75 * idle);
          let crowd = -D.yz * smoothstep(8.0, 20.0, D.x) * 0.010;
          let river = q / (R + 1e-3) * crease * smoothstep(0.35, 0.95, R) * (0.05 + 0.30 * drive) * min(G.phys2.w * 50.0, 2.5) * (1.0 - idle);
          let want = (slide + clamp(crowd, vec2f(-0.35), vec2f(0.35)) + river) * S;
          let m = 1.0 - exp(-dt * 13.0); p.vel.x = mix(p.vel.x, want.x, m); p.vel.z = mix(p.vel.z, want.y, m);
        }
        // hits throw the whole pattern, hardest where the plate is moving
        let j = kick * (0.07 + min(a, 1.5) * 0.8) * (0.10 + r4 * r4) * G.phys.y * heavy * hush; if (j > 0.05 && r2 < 0.5) { p.vel.y = max(p.vel.y, j * 0.95); let o = rdir * j * 0.16; p.vel.x += o.x; p.vel.z += o.y; p.heat = 1.0; grounded = false; }
        if (vs > 0.12 && r4 < 0.35) { let up = hf(seed + 21u); p.vel.y = max(p.vel.y, 1.2 * tanh(vs / 1.2) * (0.15 + 1.6 * up * up * up)); let o = rdir * p.vel.y * (0.12 + 0.24 * r2); p.vel.x += o.x; p.vel.z += o.y; p.heat = max(p.heat, 0.7); }
      }
      if (burst > 0.0 && onP) { let o = normalize(vec3f(q.x, 0.9 + 0.8 * r2, q.y) + vec3f(rdir.x, 0.0, rdir.y) * 0.5); p.vel += o * burst * (0.35 + 1.9 * r1 * r1); p.heat = 1.0; }
      if (!grounded) { p.vel.y -= G.phys.x * dt; let loose = select(1.0, smoothstep(-0.25, -1.9, p.pos.y), R > 1.0 && p.pos.y < rest); let dr = (0.35 + 1.4 * smoothstep(1.6, 0.5, k.r / G.size.x)) * mix(0.45, 1.0, loose); p.vel *= exp(-dt * dr); p.vel += flow(p.pos * 3.0, t * 0.5) * 0.22 * G.phys2.z * dt * dr * (0.12 + 0.88 * loose); }
      p.pos += p.vel * dt;
      if (onP && p.pos.y < rest) { p.pos.y = rest; }
      // the rim: most grains are turned back, some spill
      let R2 = rimR(p.pos.xz / S);
      if (R <= 1.0 && R2 > 0.985 && p.pos.y < rest + 0.05 && hf(seed + 9u) > G.phys2.w * (0.12 + 11.0 * crease)) { let n = normalize(p.pos.xz); let vn = dot(p.vel.xz, n); if (vn > 0.0) { p.vel.x -= n.x * vn * 1.5; p.vel.z -= n.y * vn * 1.5; } p.pos.x *= 0.985 / R2; p.pos.z *= 0.985 / R2; }
      else if (R <= 1.0 && R2 > 1.0 && p.pos.y < rest + 0.05) { let n = normalize(p.pos.xz); p.vel = vec3f(n.x * (0.20 + 0.16 * r1), 0.10 * r2, n.y * (0.20 + 0.16 * r1)); p.heat = max(p.heat, 0.55); }
      if (p.pos.y < -2.9 || abs(p.pos.x) > 6.0 || abs(p.pos.z) > 6.0) {
        let h = plateHome(seed); p.pos = vec3f(h.x * S, 0.0, h.y * S); p.vel = vec3f(0.0); p.age = -1.2 - 0.8 * r1; p.heat = 0.0;       // what has fallen comes back up out of the surface, grain by grain and unseen: nothing ever rains down on the pattern
      }
    }
  } else {
    let c = vec3f(0.0, G.ctr.x, 0.0); let Rs = G.ctr.y; var q = turn(p.pos - c, G.ctr.z); var v = turn(p.vel, G.ctr.z);
    var acc = vec3f(0.0);
    if (st == 1) {
      let r = length(q) + 1e-5; let n = q / r; let s = textureSampleLevel(sphT, samp, octEncode(n) * 0.5 + 0.5, 0.0); let U = s.w; let g = s.xyz; let a = abs(U);
      let surf = ballR(U);
      let hh = hf(i * 5u + 16u); let shell = select(surf + k.r + 0.012 * hh, surf * (1.05 + 0.10 * hh), k.kind == 1u);
      let node = -(U - select(0.0, sign(U) * (0.30 + 0.80 * hf(i * 5u + 17u)), k.kind == 1u)) * g / (dot(g, g) + 1.5);       // the powder climbs toward the peaks, each grain to a height of its own, so it rests as a soft cap and never stacks into a pin
      if (homing > 0.0) { let to = sphHome(i) * surf - q; acc += to * 24.0 * homing - v * 4.5 * homing + vec3f(-q.z, 0.0, q.x) * 7.0 * homing + flow(q * 1.6, t * 0.4) * 2.5 * homing; }
      if (r < shell + 0.002) {
        let e = drive * smoothstep(0.03, 1.1, a) * G.phys.y; let vn = dot(v, n); if (vn < 0.0) { v -= n * vn * 1.15; }
        q = n * max(r, shell);
        if (e > 0.012 && r1 < 1.0 - exp(-dt * (5.0 + 16.0 * drive))) {
          let vy = sqrt(2.0 * G.phys.x * 0.045 * e) * (0.2 + 0.8 * r2 * r2); let T = max(0.05, 2.0 * vy / G.phys.x);
          let rt = normalize(cross(n, vec3f(rdir.x, r4 - 0.5, rdir.y)) + 1e-4);
          var step = node * (0.35 + 0.4 * r4) * G.phys.w; step *= min(1.0, 0.16 / (length(step) + 1e-4)); step += rt * min(a, 1.4) * 0.016 * G.phys.z * drive;
          v = n * vy + step * Rs / T; p.heat = max(p.heat, min(1.0, e * 1.2));
        } else { v = mix(v, node * (0.7 + 2.6 * drive) * G.phys.w * Rs * smoothstep(0.02, 0.2, a) * select(1.0, (1.0 - idle) * (1.0 - idle), k.kind == 1u), 1.0 - exp(-dt * 13.0)); }
        let far = hf(seed + 22u); let j = kick * (0.10 + min(a, 1.5) * 0.7) * (0.12 + 0.35 * r4 * r4 + 0.75 * pow(far, 14.0)) * G.phys.y; if (j > 0.03 && r2 < 0.5) { v += n * j; p.heat = 1.0; }      // most hop, a few leap
      } else { acc -= n * G.phys.x * 0.85 * min(1.0, 0.25 + r / Rs * 0.75) * (1.0 - homing); }
      if (burst > 0.0) { v += n * burst * (0.3 + 1.5 * r1 * r1); p.heat = 1.0; }
      v *= exp(-dt * 0.55);
    } else {
      var U = 0.0; let Rv = Rs * (1.0 + 0.07 * kicked(0.0) + 0.03 * G.bands.x); let g = volField(q / Rv, &U); let a = abs(U);
      var node = -(U - select(0.0, sign(U) * 0.95, k.kind == 1u)) * g / (dot(g, g) + 1.2) * Rs;
      if (k.kind != 1u && hf(i * 5u + 18u) < 0.88) { var W = 0.0; let gw = volCross(q / Rv, &W); node -= W * gw / (dot(gw, gw) + 1.0) * Rs; }
      if (homing > 0.0) { let to = sphHome(i) * pow(hf(i * 5u + 17u), 0.34) * Rs * 1.12 - q; acc += to * 22.0 * homing - v * 4.5 * homing + vec3f(-q.z, 0.0, q.x) * 7.0 * homing + flow(q * 1.6, t * 0.4) * 2.5 * homing; }
      let pull = 1.0 - homing; let r = length(q); let n = q / (r + 1e-4);
      acc += (node * (34.0 + 60.0 * drive) * G.phys.w - v * 7.5) * pull;
      let jit = vec3f(rdir.x, r4 * 2.0 - 1.0, rdir.y); v += jit * sqrt(dt) * (0.02 + 0.20 * drive * min(a, 1.3)) * G.phys.z * pull;
      acc += flow(q * 2.2, t * 0.35) * (0.18 + 0.5 * G.bands.y) * G.phys2.z * pull;
      v += n * (kick * (0.10 + 1.5 * pow(hf(seed + 23u), 9.0)) * (0.3 + a) + burst * (0.6 + 1.6 * r1));
      if (kick + burst > 0.0) { p.heat = max(p.heat, r1 * r1 * min(1.0, 0.6 * a * kick + burst)); }
      let edge = Rs * 1.16; if (r > edge) { acc -= n * (r - edge) * 45.0; }
    }
    v += acc * dt; q += v * dt; p.heat = max(p.heat, min(1.0, length(v) * 0.55));
    p.pos = turn(q, -G.ctr.z) + c; p.vel = turn(v, -G.ctr.z);
    if (p.pos.y < 0.012) { p.pos.y = 0.012; p.vel.y = abs(p.vel.y) * 0.4; }
    if (length(p.pos) > 9.0) { p.pos = c + sphHome(seed) * 0.2; p.vel = vec3f(0.0); p.age = 0.0; }
  }
  if (!(abs(p.pos.x) < 50.0) || !(abs(p.pos.y) < 50.0) || !(abs(p.vel.x) < 500.0) || !(abs(p.vel.y) < 500.0)) { p.pos = vec3f(plateHome(seed), 0.5).xzy; p.vel = vec3f(0.0); p.age = 0.0; }
  let sec = isSecond(i); let Bv = select(G.grB, G.grE, sec); let Cv = select(G.grC, G.grF, sec); let flash = ear[min(47u, u32(pow(k.h, select(0.8, 1.6, k.kind == 2u)) * 48.0))]; let beat = flash * flash;
  // colour: position on the palette drifts with place, grain size, heat and the note being played
  let sc = p.pos - vec3f(0.0, G.ctr.x, 0.0); let rr = length(select(sc.xz, p.pos.xz / S, st == 0)); let an = atan2(p.pos.z, p.pos.x);
  var ct = 0.47 + (hf(i * 7u + 10u) - 0.5) * Cv.y * select(select(0.30, 0.60, st == 1), 1.0, st == 0) + 0.23 * sin(rr * 4.2 - t * 0.22 + 1.6 * sin(an * 2.0 + t * 0.07)) + 0.22 * p.heat + 0.12 * (G.tone.x - 0.4);
  if (st != 0) { ct += select(0.24, 0.16, st == 1) * sc.y / G.ctr.y; } if (k.kind == 1u) { ct += 0.30; } ct += tct;
  emit(i, p, k, ct, Bv.y * (0.05 + 1.15 * p.heat * p.heat + 0.95 * beat * (0.3 + 0.7 * G.hits.w)) * 1.5 + tglow * (0.30 + 0.5 * Bv.y), smoothstep(-1.2, 0.0, p.age), 0u);

  // how much sand lies where: x = piles, second layer = shadows of what is in the air
  let L = G.L0.xyz; let air = p.pos.y > 0.03 * S + 0.02 || st != 0;
  let q2 = select(p.pos.xz, p.pos.xz - L.xz / max(L.y, 0.2) * p.pos.y, air) / S;
  let g2 = (q2 / (2.0 * DOM) + 0.5) * f32(DG);
  if (all(g2 >= vec2f(0.0)) && all(g2 < vec2f(f32(DG))) && p.pos.y > -0.1) {
    let c2 = u32(g2.y) * DG + u32(g2.x) + select(0u, DG * DG, air); let w = clamp(k.r / G.size.x, 0.4, 6.0); atomicAdd(&dens[c2], u32(64.0 * w * w));
  }
}
`;

// The dark behind it all: black, with the faintest warmth around the lamp.
const DARK = /* wgsl */`
fn dark(d: vec3f) -> vec3f {
  var c = mix(G.bg0.rgb, G.bg1.rgb, smoothstep(-0.2, 1.0, d.y) * 0.5) * 0.15;
  let p = d.xz * 1.9 + vec2f(d.y * 1.3, -d.y * 0.8); let t = G.time.x * 0.012;
  let n = fbm(p * vec2f(1.0, 1.6) + vec2f(t, -t * 0.6) + fbm(p * 1.7 - t) * 0.9);
  let haze = pow(sat(n * 1.45 - 0.35), 1.6);
  c += ramp(0.2 + 0.55 * n) * haze * G.misc.x * (0.014 + 0.03 * G.hits.w * G.bands.x);
  // the light above the plate, seen as a faint shaft
  let sh = exp(-pow(length(d.xz - normalize(-G.camPos.xyz).xz * 0.92) * 2.4, 2.0)) * smoothstep(-0.7, 0.5, d.y);
  return c + G.key.rgb * sh * 0.022 * G.misc.x * (0.6 + G.hits.w);
}
`;
export const BACKDROP = /* wgsl */`${SHARED}${DARK}
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { var o: V; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.uv = q * 2.0 - 1.0; o.p = vec4f(o.uv, 1.0, 1.0); return o; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let d = normalize(G.camF.xyz + G.camR.xyz * v.uv.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * v.uv.y * 0.5 * G.res.y / G.camPos.w);
  return vec4f(hushSky(dark(d)) * G.world.z, 0.0);
}
`;

// One mesh, four parts from the middle outwards: the vibrating face, a rounded lip, a shallow belly underneath, and the glass ball.
export const PLATE = /* wgsl */`${SHARED}${DARK}${BALL}
@group(1) @binding(0) var reflT: texture_2d<f32>;
struct V { @builtin(position) p: vec4f, @location(0) w: vec3f, @location(1) q: vec3f, @location(2) n: vec3f };
const NR = 420u; const NS = 900u; const FACE = 300u; const LIP = 314u; const BELLY = 332u;
const LX = 0.017; const LY = 0.022; const SAG = 0.055;      // how far the lip bulges, half its thickness, how deep the belly hangs
fn outward(q: vec2f) -> vec2f { let a = abs(q) + 1e-6; return normalize(sign(q) * pow(a / max(a.x, a.y), vec2f(G.plate.x - 1.0)) + q * 1e-4); }
fn orb() -> f32 {                                  // how much of the glass ball is here: it grows as its grains arrive
  let g = G.stage; return max(select(0.0, smoothstep(0.72, 1.0, g.z), g.y == 1.0), select(0.0, 1.0 - smoothstep(0.0, 0.35, g.z), g.x == 1.0)) * smoothstep(0.42, 0.70, G.morph.x);       // and when it comes in from a world it only forms as those grains land, never as a black ball in the dark
}
fn grainTint(w: vec3f, c: vec3f, up: f32) -> vec3f { let an = atan2(w.z, w.x); return ramp(0.47 + 0.23 * sin(length(w.xz - c.xz) * 4.2 - G.time.x * 0.22 + 1.6 * sin(an * 2.0 + G.time.x * 0.07)) + 0.16 * up); }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let ring = i / (NS + 1u); let seg = i % (NS + 1u); let a = 6.2831853 * f32(seg % NS) / f32(NS); let d = vec2f(cos(a), sin(a)); var o: V;
  if (ring > BELLY) {
    let th = PI * f32(ring - BELLY - 1u) / f32(NR - BELLY - 2u); let n = vec3f(sin(th) * d.x, cos(th), sin(th) * d.y); let s = textureSampleLevel(sphT, samp, octEncode(turn(n, G.ctr.z)) * 0.5 + 0.5, 0.0);
    o.w = vec3f(0.0, G.ctr.x, 0.0) + n * ballR(s.w) * 0.988 * orb(); o.q = vec3f(0.0, 0.0, 3.0); o.n = n; o.p = G.viewProj * vec4f(o.w, 1.0); return o;
  }
  let e = 1.0 / rimR(d); let nd = outward(d); let edge = textureSampleLevel(fieldT, samp, d * e / (2.0 * DOM) + 0.5, 0.0).x; var pos: vec3f; var q = d * e; var part = 0.0;
  if (ring <= FACE) {
    q *= f32(ring) / f32(FACE); pos = vec3f(q.x, textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0).x, q.y); o.n = vec3f(0.0, 1.0, 0.0);
    let r2 = pow(f32(ring) / f32(FACE), 2.0); pos.y = max(pos.y, edge * 0.5 * r2 - 2.0 * LY - SAG * (1.0 - r2) + 0.004);
  } else if (ring <= LIP) {
    part = f32(ring - FACE) / f32(LIP - FACE); let f = part * PI; pos = vec3f(q.x + nd.x * LX * sin(f), edge * (1.0 - 0.5 * part) - LY * (1.0 - cos(f)), q.y + nd.y * LX * sin(f)); o.n = vec3f(nd.x * sin(f), cos(f), nd.y * sin(f));
  } else {
    let r = f32(BELLY - ring) / f32(BELLY - LIP); q *= r; part = 1.0 + max(1.0 - r, 0.001); pos = vec3f(q.x, edge * 0.5 * r * r - 2.0 * LY - SAG * (1.0 - r * r), q.y); o.n = vec3f(2.0 * SAG * q.x, -1.0, 2.0 * SAG * q.y);
  }
  pos *= G.plate.y; o.w = pos; o.q = vec3f(q, part); o.p = G.viewProj * vec4f(pos, 1.0); return o;
}
// A dark glass ball. The figure glows softly in its skin, so it can always be read, however wildly the grains are flying.
fn ball(w: vec3f, n: vec3f, Vd: vec3f, dist: f32) -> vec3f {
  let s = textureSampleLevel(sphT, samp, octEncode(turn(n, G.ctr.z)) * 0.5 + 0.5, 0.0); let d = abs(s.w) / (length(s.xyz) + 0.8); let nv = max(dot(n, Vd), 0.0); let act = G.hits.w;
  let wd = 0.005 + 1.2 * dist / G.camPos.w / G.ctr.y; let away = smoothstep(0.35, 2.2, dist); let line = exp(-d * d / (wd * wd)) * 0.005 / wd * (0.35 + 1.25 * away); let halo = exp(-d * d / 0.0040) * (0.25 + 0.75 * away);
  let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0); let tint = grainTint(w, vec3f(0.0), n.y); let k = kicked((n.y * -0.5 + 0.5) * 0.25);
  return env(reflect(-Vd, n), 0.30) * fr * 0.40 + tint * (line * (0.10 + 0.30 * act + 0.9 * k * k) + halo * (0.012 + 0.05 * act + 0.10 * k * k)) + glowAt(w + n * 0.12) * (0.02 + 0.5 * fr);
}
// Lamps running along a rounded edge: one unbroken line all the way round, a little brighter toward each lamp.
fn lip(w: vec3f, nd: vec2f, f: f32, Vd: vec3f, tone: vec3f) -> vec3f {
  let H = normalize(Vd + vec3f(0.0, 1.0, 0.0)); let f0 = atan2(max(dot(H.xz, nd), 0.0), H.y); let x = f - f0; let side = vec3f(nd.x, 0.0, nd.y);
  let near = vec3f(pow(sat(0.5 + 0.5 * dot(side, normalize(vec3f(G.L0.x, 0.0, G.L0.z)))), 3.0), pow(sat(0.5 + 0.5 * dot(side, normalize(vec3f(G.L1.x, 0.0, G.L1.z)))), 4.0), pow(sat(0.5 + 0.5 * dot(side, normalize(vec3f(G.L2.x, 0.0, G.L2.z)))), 4.0));
  let k = kicked(0.48); let L = G.key.rgb * G.key.w * (0.05 + 0.10 * near.x) + G.rim.rgb * G.rim.w * (0.05 + 0.26 * (near.y + near.z)) * (1.0 + 1.5 * k * k);
  let N = side * sin(f) + vec3f(0.0, cos(f), 0.0);
  return L * tone * (1.25 * exp(-x * x / 0.020) + 0.07 * exp(-x * x / 0.50)) + glowAt(w + N * 0.09) * (0.03 + 0.16 * max(N.y, 0.0)) * tone;
}
// Seen from below: a shallow polished bowl. Glass and liquid let the figure on top shine through, metal is turned and dark.
fn belly(w: vec3f, q: vec2f, n0: vec3f, Vd: vec3f) -> vec3f {
  let r = length(q); let rd = vec3f(q.x, 0.0, q.y) / (r + 1e-4); let metal = G.sfA.x; let act = G.hits.w; let base = mix(vec3f(G.sfC.y), ramp(0.5), G.sfC.z) * mix(1.0, G.sfC.y * 3.0, G.sfC.z);
  let N = n0; let nv = max(dot(N, Vd), 0.02); let fr = 0.05 + 0.95 * pow(1.0 - nv, 5.0); let turned = G.sfC.x * (1.0 - G.plate.z);
  let La = normalize(vec3f(G.L1.x, -0.5, G.L1.z)); let Lb = normalize(vec3f(G.L2.x, -0.5, G.L2.z)); let H1 = normalize(Vd + La); let H2 = normalize(Vd + Lb); let tn = vec3f(-rd.z, 0.0, rd.x); let t1 = dot(tn, H1); let t2 = dot(tn, H2);
  // polished: one soft gleam per lamp   turned on a lathe: the gleam runs out along the radius, as on a cymbal
  let soft_ = pow(max(dot(N, H1), 0.0), 40.0) + pow(max(dot(N, H2), 0.0), 40.0); let groove = 0.45 + 0.75 * vnoise(vec2f(r * 190.0, 1.0)) * vnoise(vec2f(r * 41.0, 5.0)) * 2.0; let lathe = (exp(-t1 * t1 * 130.0) + 0.7 * exp(-t2 * t2 * 90.0)) * groove * smoothstep(0.0, 0.10, r);
  var c = G.rim.rgb * G.rim.w * (soft_ * 0.03 + fr * smoothstep(0.62, 1.0, r) * 0.022) * mix(vec3f(1.0), base * 2.5, metal) + G.key.rgb * G.key.w * base * metal * lathe * turned * 0.11 + G.bg1.rgb * 0.25;
  let T = refract(-Vd, N, 0.72); let q2 = q + T.xz / max(T.y, 0.35) * 0.05; let u2 = q2 / (2.0 * DOM) + 0.5; let D = textureSampleLevel(densT, samp, u2, 0.0); let Q = textureSampleLevel(poolT, samp, u2, 0.0); let k = kicked(length(q2) / 2.1); let see = mix(1.0 - metal, 0.85, G.plate.z);
  let fig = 1.0 - exp(-max(D.x - 0.8, 0.0) * 0.11);
  c += grainTint(vec3f(q2.x, 0.0, q2.y), vec3f(0.0), 0.0) * (fig * (0.16 + 0.45 * act + 0.9 * k * k) + min(Q.x, 6.0) * (0.006 + 0.016 * act + 0.03 * k * k)) * (1.0 + 0.8 * G.plate.z) * see * (1.0 - fr);
  return c * (1.0 - 0.6 * smoothstep(0.94, 1.0, r));
}
// Under a sculpture lies still black water: nothing in it but the reflection of the sculpture.
// what quicksilver sees: small hard lamps in a dark room, so it reads as liquid metal and never as paint
fn quick(r: vec3f) -> vec3f {
  let kd = max(dot(r, G.L0.xyz), 0.0); var c = mix(G.bg0.rgb, G.bg1.rgb, smoothstep(-0.25, 0.95, r.y)) * 0.8;
  c += G.key.rgb * G.key.w * (boxl(r, G.L0.xyz, 0.10, 0.065, 0.04) + 0.12 * pow(kd, 26.0)); c += G.rim.rgb * G.rim.w * 0.6 * (boxl(r, G.L1.xyz, 0.05, 0.9, 0.03) + 0.8 * boxl(r, G.L2.xyz, 0.07, 0.8, 0.03));
  let a = atan2(r.z, r.x) + G.L0.w; c += ramp(0.5 + 0.5 * sin(a)) * exp(-pow((r.y - 0.72) / 0.06, 2.0)) * pow(0.5 + 0.5 * cos(a * 9.0), 24.0) * 2.0 * (0.5 + G.bands.z);
  return c + ramp(0.35 + 0.3 * r.x) * 0.16 * smoothstep(0.5, 0.0, abs(r.y - 0.18));
}
fn still(v: V, F: vec4f, Vd: vec3f, dist: f32) -> vec3f {
  let N = normalize(vec3f(-F.y * 0.30, 1.0, -F.z * 0.30)); let nv = max(dot(N, Vd), 0.02); let fr = 0.10 + 0.90 * pow(1.0 - nv, 4.0);
  let sp = v.p.xy * G.res.zw; let off = vec2f(dot(N, G.camR.xyz), G.camU.y - dot(N, G.camU.xyz)); let ed = min(min(sp.x, 1.0 - sp.x), min(sp.y, 1.0 - sp.y));
  let rp = textureSampleLevel(reflT, samp, clamp(sp + off * 0.12 * smoothstep(0.0, 0.12, ed), vec2f(0.002), vec2f(0.998)), 0.6).rgb;
  return rp * fr * 1.7 * (1.0 - smoothstep(3.4, 5.2, length(G.camPos.xyz))) * (1.0 - big());
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let toC = G.camPos.xyz - v.w; let dist = length(toC); let Vd = toC / dist; let part = v.q.z;
  if (part <= 2.5 && G.world.z < 0.9 && G.world.z < 0.15 + 0.7 * fract(52.9829189 * fract(dot(v.p.xy, vec2f(0.06711056, 0.00583715))))) { discard; }       // coming in from a world and not lit yet: it thins in with its light, so that it never cuts a black slab out of the figure that is just leaving
  if (part > 2.5) { let n = normalize(v.n); if (dot(n, Vd) < 0.0) { discard; } return vec4f(hush(ball(v.w, n, Vd, dist), v.w) * G.world.z, 1.0); }      // from inside the ball you see straight out through it
  let S = G.plate.y; let q = v.q.xy; let uv = q / (2.0 * DOM) + 0.5; let R = rimR(q); let r = length(q); let pool = smoothstep(1.2, 2.2, S);
  let liq = G.plate.z; let metal = G.sfA.x; let rough = G.sfA.y;
  if (part > 0.0) {
    var c = vec3f(0.0);
    if (part <= 1.0) { c = lip(v.w, normalize(v.n.xz + outward(q) * 1e-3), part * PI, Vd, mix(vec3f(1.0), ramp(0.66) * 1.5, metal * 0.6)); c = mix(c, belly(v.w, q, vec3f(v.n.x * 0.1, -1.0, v.n.z * 0.1), Vd), smoothstep(0.75, 1.0, part)); }
    else { c = belly(v.w, q, v.n, Vd); }
    return vec4f(hush(mix(c, dark(-Vd), pool), v.w) * G.world.z, 1.0);
  }
  let F = textureSampleLevel(fieldT, samp, uv, 0.0);
  if (pool >= 1.0) { return vec4f(hush(mix(still(v, F, Vd, dist), dark(-Vd), smoothstep(0.30, 0.98, R)), v.w) * G.world.z, 1.0); }
  let M = textureSampleLevel(modeT, samp, uv, 0.0);
  let D = textureSampleLevel(densT, samp, uv, 0.0); let Pl = textureSampleLevel(poolT, samp, uv, 0.0);
  var N = normalize(vec3f(-F.y, 1.0, -F.z));
  // machining marks: fine circular brushing, or a faint polish haze
  let an = atan2(q.y, q.x); let br = G.sfC.x * (1.0 - liq);
  let g1 = vnoise(vec2f(r * 900.0, an * 5.0)) - 0.5; let g2 = vnoise(vec2f(r * 330.0, an * 11.0 + 7.0)) - 0.5;
  let rd = vec3f(q.x, 0.0, q.y) / (r + 1e-4); N = normalize(N + rd * (g1 * 0.10 + g2 * 0.07) * br);
  let nv = max(dot(N, Vd), 0.02); var Rv = reflect(-Vd, N); Rv.y = abs(Rv.y);

  let U = M.x; let a = abs(U); let act = G.hits.w; let deep = smoothstep(0.5, 1.0, G.sfC.x) * metal; let base = mix(vec3f(G.sfC.y), ramp(mix(0.35, 0.19, deep) + mix(0.3, 0.14, deep) * tanh(U * 0.6)), G.sfC.z) * mix(1.0, G.sfC.y * 3.0, G.sfC.z);
  var f0 = mix(vec3f(0.04 + 0.03 * G.sfA.w), base, metal); let fr = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.7);
  let tf = film(nv, 0.28 + 0.34 * fbm(q * 2.6 + vec2f(G.time.x * 0.03, F.x * 9.0)) + F.x * 2.6 + 0.05 * U) * 1.7;
  let ir = mix(vec3f(1.0), mix(vec3f(lum(tf)), tf, 0.66), G.sfA.z);

  let qk = smoothstep(0.35, 0.75, metal) * smoothstep(0.35, 0.75, liq); var spec = mix(env(Rv, rough), quick(Rv), qk) * mix(mix(0.22, 0.42, liq), mix(0.75, 0.34, liq), metal);
  spec *= 1.0 - 0.72 * metal * (1.0 - liq) * smoothstep(3.5, 5.2, dist);          // from far off a bare metal plate stops mirroring the lamps, so the figure stays the brightest thing on it
  // the grains, mirrored in the surface and bent by its waves
  let sp = v.p.xy * G.res.zw; let off = vec2f(dot(N, G.camR.xyz), G.camU.y - dot(N, G.camU.xyz));
  let rp = smoothstep(0.35, 0.75, N.y) * textureSampleLevel(reflT, samp, clamp(sp + off * 0.16 * (0.4 + min(1.0 / dist, 1.6)) * smoothstep(vec2f(0.0), vec2f(0.12), min(sp, 1.0 - sp)), vec2f(0.002), vec2f(0.998)), rough * 4.0).rgb * smoothstep(0.0, 0.05, min(min(sp.x, 1.0 - sp.x), min(sp.y, 1.0 - sp.y)) + 0.012);
  spec += rp * G.sfA.w * 2.2;
  var col = spec * fr * ir * (1.0 + 2.2 * G.sfA.z * (1.0 - metal));

  let L = G.L0.xyz; let nl = max(dot(N, L), 0.0); let shadow = exp(-D.w * 0.45) * mix(0.35, 1.0, shade(v.w + vec3f(0.0, 0.10, 0.0))); let around = glowAt(v.w + vec3f(0.0, 0.06, 0.0));
  let ao = 1.0 / (1.0 + Pl.x * 0.16);
  col += base * (1.0 - metal) * (G.key.rgb * nl * 0.20 * G.key.w * 0.25 * shadow + G.bg1.rgb * 0.5) * (1.0 - liq * 0.75) * ao;

  if (liq > 0.01) {
    // look down through the liquid: bend, find the floor of the dish, light it with focused ripples
    let T = refract(-Vd, N, 0.75); let dp = G.sfB.y; let q2 = q + T.xz / max(-T.y, 0.25) * (dp + F.x); let uv2 = q2 / (2.0 * DOM) + 0.5;
    var ca = 0.0; var disp = vec3f(0.0);
    for (var i = 0; i < 3; i++) { let lp = textureSampleLevel(fieldT, samp, uv2 + (N.xz * 0.012 + L.xz * 0.02) * f32(i - 1), 0.0).w; let fo = 1.0 / max(0.17, abs(1.0 + lp * dp * 0.30)); disp[i] = min(pow(fo, 1.6), 6.0); }
    ca = dot(disp, vec3f(0.333)); let path = dp / max(-T.y, 0.3) * (1.0 + F.x * 6.0);
    let tint = ramp(0.45 + 0.35 * tanh(F.x * 22.0)); let ab = exp(-G.sfB.x * path * (1.15 - tint) * 3.0);
    let bottom = (0.06 + G.sfB.z * max(mix(vec3f(ca), disp, 0.7) - 0.45, vec3f(0.0)) * 0.27) * G.key.rgb * 0.8 * (0.35 + 0.65 * shadow) * (1.0 - smoothstep(0.8, 1.02, rimR(q2)) * 0.7);
    let trans = bottom * ab * mix(vec3f(1.0), tint * 1.6, 0.6);
    let crest = sat(0.5 + F.x * 11.0); let sss = tint * pow(crest, 2.2) * G.sfC.w * (0.25 + 0.75 * pow(max(dot(-Vd, L), 0.0), 2.0) + 0.5 * nl) * 0.7;
    col += (trans + sss) * (1.0 - fr) * liq * (1.0 - metal);
    let gl = 1.0 - smoothstep(0.0, 0.16, a); col += ramp(0.55 + 0.4 * sin(r * 5.0 - G.time.x * 0.5)) * G.sfB.w * (gl * 0.5 + pow(crest, 3.0)) * (0.06 + 0.9 * act * (0.35 + G.bands.x)) * 0.55;
  } else {
    // dry plate: a breath of light where it is moving hardest
    let w = smoothstep(0.2, 1.8, a); col += ramp(0.5 + 0.28 * sign(U)) * w * G.sfB.w * (0.004 + 0.085 * act * (0.3 + G.bands.x));
  }
  col += around * (base * (1.0 - metal) * 1.6 + (fr * 0.22 + 0.012) * mix(0.35, 1.0, max(liq, metal)));          // dark glass stays dark
  col += ramp(0.62) * Pl.x * 0.012 * G.grB.y * (0.3 + 1.4 * act);
  col *= mix(1.0, 0.55 + 0.45 * shadow, 1.0 - liq * 0.5) * mix(1.0, ao, 0.6);
  // a plate on its way to becoming the still water under a sculpture
  if (pool > 0.0) { col = mix(col, mix(still(v, F, Vd, dist), dark(-Vd), smoothstep(0.30, 0.98, R)), pool); }
  return vec4f(hush(max(col, vec3f(0.0)), v.w) * G.world.z, 1.0);
}
`;

export const POST = /* wgsl */`${SHARED}
@group(1) @binding(0) var A: texture_2d<f32>;
@group(1) @binding(1) var B: texture_2d<f32>;
@group(1) @binding(2) var<storage,read_write> ex: array<f32,4>;
@group(1) @binding(3) var<storage,read> exr: array<f32,4>;
@group(1) @binding(4) var F: texture_2d<f32>;
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { var o: V; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.uv = vec2f(q.x, 1.0 - q.y); o.p = vec4f(q * 2.0 - 1.0, 0.0, 1.0); return o; }
fn s(uv: vec2f) -> vec3f { return textureSampleLevel(A, samp, uv, 0.0).rgb; }
@fragment fn trail(v: V) -> @location(0) vec4f {
  var a = textureSampleLevel(A, samp, v.uv, 0.0).rgb;
  let t = 1.2 / vec2f(textureDimensions(F)); var f = textureSampleLevel(F, samp, v.uv, 0.0) * 2.0; for (var j = 0; j < 4; j++) { let o = vec2f(f32(j & 1), f32(j >> 1)) * 2.0 - 1.0; f += textureSampleLevel(F, samp, v.uv + o * t, 0.0) * 1.5; } f /= 8.0;
  a = a * f.a + f.rgb;
  if (G.post2.y < 0.01) { return vec4f(a, 1.0); }
  let b = textureSampleLevel(B, samp, v.uv, 0.0).rgb; let k = pow(G.post2.y, G.clock.w * 60.0);
  return vec4f(mix(a, max(a, b), k), 1.0);
}
fn wide(uv: vec2f) -> vec3f {
  let t = 1.0 / vec2f(textureDimensions(A)); var c = s(uv) * 4.0; let o = t * 1.0;
  c += s(uv + vec2f(-o.x, -o.y)) + s(uv + vec2f(o.x, -o.y)) + s(uv + vec2f(-o.x, o.y)) + s(uv + o);
  let q = t * 2.0; c += 0.5 * (s(uv + vec2f(q.x, 0.0)) + s(uv - vec2f(q.x, 0.0)) + s(uv + vec2f(0.0, q.y)) + s(uv - vec2f(0.0, q.y)));
  return min(c / 10.0, vec3f(60.0));
}
@fragment fn down(v: V) -> @location(0) vec4f { return vec4f(wide(v.uv), 1.0); }
// only what is truly bright spills light, so the detail around it stays crisp
@fragment fn first(v: V) -> @location(0) vec4f { let c = wide(v.uv); let l = lum(c); return vec4f(c * (l * l / (l * l + 0.55) + 0.10), l); }
@fragment fn up(v: V) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(A)); var c = s(v.uv) * 4.0;
  c += 2.0 * (s(v.uv + vec2f(t.x, 0.0)) + s(v.uv - vec2f(t.x, 0.0)) + s(v.uv + vec2f(0.0, t.y)) + s(v.uv - vec2f(0.0, t.y)));
  c += s(v.uv + t) + s(v.uv - t) + s(v.uv + vec2f(t.x, -t.y)) + s(v.uv + vec2f(-t.x, t.y));
  return vec4f(c / 16.0, 1.0);
}
@compute @workgroup_size(1) fn meter() {           // gentle auto-exposure, like an eye settling
  var l = 0.0; for (var y = 0; y < 24; y++) { for (var x = 0; x < 24; x++) { l += log2(lum(textureSampleLevel(A, samp, (vec2f(f32(x), f32(y)) + 0.5) / 24.0, 3.0).rgb) + 0.004); } }
  l = exp2(l / 576.0); let want = clamp(pow(G.misc.x / (l + 0.02), 0.5), 0.22, 1.9) * (1.0 - 0.20 * G.wake.y * (1.0 - smoothstep(0.0, 6.0, G.wake.x))); if (ex[1] < 0.5) { ex[0] = want; ex[1] = 1.0; }
  var fast = select(select(1.6, 0.5, want < ex[0]), 0.25, G.time.x < 1.5); if (G.morph.z > 0.0) { fast = min(fast, 0.4); }        // a new shot: settle while it melts in
  ex[0] = mix(ex[0], want, 1.0 - exp(-G.clock.w / fast));
}
fn aces(x: vec3f) -> vec3f {                        // fitted filmic curve (Hill), keeps saturated highlights from clipping flat
  let a = mat3x3f(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  let b = (a * (a + 0.0245786) - 0.000090537) / (a * (0.983729 * a + 0.432951) + 0.238081);
  return clamp(mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * b, vec3f(0.0), vec3f(1.0));
}
@fragment fn final_(v: V) -> @location(0) vec4f {
  let c0 = v.uv - 0.5; let r2 = dot(c0, c0); let k = G.post.z * (0.0005 + 0.0022 * G.hits.x) * r2 * 4.0; let t = G.res.zw;
  var c = vec3f(s(v.uv + c0 * k).r, s(v.uv).g, s(v.uv - c0 * k).b); let held = G.morph.z;
  let n0 = s(v.uv + vec2f(t.x, 0.0)); let n1 = s(v.uv - vec2f(t.x, 0.0)); let n2 = s(v.uv + vec2f(0.0, t.y)); let n3_ = s(v.uv - vec2f(0.0, t.y));
  let lo = min(c, min(min(n0, n1), min(n2, n3_))); let hi = max(c, max(max(n0, n1), max(n2, n3_)));
  c = clamp(c + (c - (n0 + n1 + n2 + n3_) * 0.25) * G.post2.w, lo * 0.85, hi * 1.12);
  if (held > 0.0) { c = mix(c, textureSampleLevel(F, samp, v.uv, 0.0).rgb, held); }        // one shot melting into the next
  c = c + textureSampleLevel(B, samp, v.uv, 0.0).rgb * G.post.y * 0.05;
  c *= G.post.x * exr[0] * (1.0 - G.post.w * smoothstep(0.12, 0.62, r2) * 0.85);
  let l = lum(c); c = max(mix(vec3f(l), c, G.post2.z), vec3f(0.0)); c = aces(c * 1.15);
  if (G.pulse2.z > 0.5) {
    // Only the display changes. Leave the history, exposure meter and particle clocks alone.
    let y = dot(c, vec3f(0.2126, 0.7152, 0.0722));
    let red = smoothstep(0.62, 0.90, c.r / max(0.0001, c.r + c.g + c.b));
    c = mix(c, vec3f(y), 0.32 * red) / (1.0 + 5.0 * y);
  }
  c = pow(c, vec3f(1.0 / 2.2)); let n = h2(v.p.xy + fract(G.time.x) * 61.0) + h2(v.p.xy * 1.7 + fract(G.time.x * 1.3) * 37.0) - 1.0;
  let noiseLight = select(l, min(l, 1.0), G.pulse2.z > 0.5);
  c += n * (0.0022 + G.post2.x * 0.03 * (1.0 - 0.6 * noiseLight));
  return vec4f(c, 1.0);
}
`;

// Air: mist that thins with height, lit by the key light through the shadows of the grains, and by the grains themselves.
export const AIR = /* wgsl */`${SHARED}
@group(1) @binding(0) var depthT: texture_depth_2d;
@group(1) @binding(1) var<storage,read_write> foc: array<f32,4>;
const FAR = 60.0;
fn lin(z: f32) -> f32 { let n = G.lens2.y; return n * FAR / max(FAR - z * (FAR - n), 1e-6); }
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { var o: V; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.uv = q * 2.0 - 1.0; o.p = vec4f(o.uv, 0.0, 1.0); return o; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  // The ray stops at five box radii. Outside that plus the half diagonal it cannot meet any glow.
  if (G.fog.x == 0.0 && distance(G.camPos.xyz, G.vbox.xyz) > 6.74 * G.vbox.w) { return vec4f(0.0,0.0,0.0,1.0); }
  let dim = vec2i(textureDimensions(depthT)); let z = textureLoad(depthT, min(vec2i(v.p.xy * 2.0), dim - 1), 0);
  let d0 = G.camF.xyz + G.camR.xyz * v.uv.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * v.uv.y * 0.5 * G.res.y / G.camPos.w; let dl = length(d0); let rd = d0 / dl;
  let tm = min(select(lin(z) * dl, 1e3, z >= 1.0), G.vbox.w * 5.0); let N = 22; let j = fract(52.9829189 * fract(dot(v.p.xy + 5.588 * fract(G.time.z * 0.0625) * 16.0, vec2f(0.06711056, 0.00583715))));
  var T = 1.0; var c = vec3f(0.0); let ph = 0.35 + 1.5 * pow(max(dot(rd, G.L0.xyz), 0.0), 6.0) + 0.5 * pow(max(dot(rd, G.L0.xyz), 0.0), 40.0); var t0 = 0.0;
  for (var i = 0; i < N; i++) {
    let f1 = f32(i + 1) / f32(N); let t1 = tm * f1 * f1; let ds = t1 - t0; let p = G.camPos.xyz + rd * mix(t0, t1, j); t0 = t1;
    let dn = G.fog.x * exp(-max(p.y - G.fog.z, 0.0) * G.fog.y) * (0.35 + 1.3 * n3(p * 0.9 + vec3f(G.time.x * 0.05, -G.time.x * 0.02, 0.0)).w);
    let a = exp(-dn * ds); let g = glowAt(p); let li = G.fogC.rgb + G.key.rgb * G.key.w * G.fogC.w * ph * shade(p) + g * G.fog.w;
    c += T * (li * (1.0 - a) + g * 0.018 * ds) * (1.0 - 0.55 * asleep(p)); T *= a;
  }
  return vec4f(c * G.world.z, T);
}
// where the lens should focus: what is in the middle of the picture, and what the mouse is pointing at
@compute @workgroup_size(1) fn focus() {
  let dim = vec2f(textureDimensions(depthT)); var s = 0.0; var w = 0.0;
  for (var y = -9; y <= 9; y++) { for (var x = -9; x <= 9; x++) { let o = vec2f(f32(x), f32(y)) / 9.0; let z = textureLoad(depthT, vec2i(dim * 0.5 + o * dim.y * 0.14), 0); if (z < 1.0) { let k = exp(-2.5 * dot(o, o)); s += k / lin(z); w += k; } } }
  foc[0] = select(0.0, w / s, w > 1.0);
  var m = 1e9; let c = G.misc.zw * dim; for (var y = -3; y <= 3; y++) { for (var x = -3; x <= 3; x++) { let q = vec2i(c) + vec2i(x, y) * 3; if (all(q >= vec2i(0)) && all(q < vec2i(dim))) { let z = textureLoad(depthT, q, 0); if (z < 1.0) { m = min(m, lin(z)); } } } }
  foc[1] = select(0.0, m, m < 1e8);
  // and how high the plate stands right below the eye, so the eye can ride on it and never drowns in it
  let q = G.camPos.xz / G.plate.y; let e = abs(q) + 1e-6; let R = pow(pow(e.x, G.plate.x) + pow(e.y, G.plate.x), 1.0 / G.plate.x);
  foc[2] = select(-99.0, textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0).x * G.plate.y, R < 1.0);
}
`;
