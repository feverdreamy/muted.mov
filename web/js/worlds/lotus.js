// A lotus the size of a room. Silence closes it, music opens it, and each petal carries the figure of the note in its veins.
// On a drop the petals come apart into butterflies. They climb round the moonbeam in two ribbons, gather into one great butterfly, and come home to be a flower again.
import { smooth } from '../util.js';
import { SHARED } from '../core.js';

const BIG = [[13, 0.00, 0.98], [13, 0.22, 0.90], [11, 0.45, 0.80], [9, 0.66, 0.68], [8, 0.85, 0.56], [5, 1.00, 0.44]], SMALL = [[9, 0.1, 0.95], [9, 0.5, 0.78], [6, 0.9, 0.55]], BN = 6400;
// how far a butterfly's wing reaches in each direction from the shoulder: a pointed fore wing, a round hind wing with a small tail
const sq = x => Math.sqrt(Math.max(0, x)), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const wingR = a => { const p = (a - 0.72) / 0.50, f = p > 0 ? 1.14 * sq(1 - p * p) : (0.70 + 0.44 * Math.max(0, (a + 0.06) / 0.78) ** 1.7) * ss(-0.16, -0.04, a), y = (a + 0.74) / 0.70; return Math.max(f, 0.86 * sq(1 - y ** 4) + 0.16 * Math.exp(-(((a + 1.02) / 0.08) ** 2))); };
let made;
function grow() {                                   // petals first (big flower, then six small ones adrift), then a butterfly for every scale of petal
  if (made) return made; let s = 77; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; const aux = new Float32Array(16384 * 4), P = [];
  const flower = (rows, ox, oz, sc, turn) => rows.forEach(([n, lay, size], j) => { for (let i = 0; i < n; i++) P.push([(i + (j % 2) * 0.5 + (rnd() - 0.5) * 0.16) / n * 6.2832 + turn, lay, size * (0.94 + 0.12 * rnd()), rnd(), ox, oz, sc, P.length < 59 ? 1 : 0]); });
  flower(BIG, 0, 0, 1, 0); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4 + rnd() * 0.5, r = 1.75 + rnd() * 0.75; flower(SMALL, Math.cos(a) * r, Math.sin(a) * r, 0.24 + 0.13 * rnd(), rnd() * 6); }
  P.forEach((p, i) => { aux.set(p.slice(0, 4), i * 4); aux.set(p.slice(4), (i + 256) * 4); });
  const petals = new Float32Array(P.length * 4); P.forEach((_, i) => petals.set([i, rnd(), rnd(), rnd()], i * 4)); const flies = new Float32Array(BN * 8);
  for (let i = 0; i < BN; i++) { let x, y, e; do { x = rnd() * 1.0; y = rnd() * 2 - 1; e = Math.hypot(x, y) / Math.max(1e-3, wingR(Math.atan2(y, x))); } while (e > 0.98); aux.set([x, y, i % 2 ? 1 : -1, e], (1024 + i) * 4); }        // each small butterfly's place in the great one
  for (let i = 0; i < BN; i++) { const k = Math.floor(rnd() * 59), u = 0.12 + 0.85 * rnd(); flies.set([k, u, (rnd() * 2 - 1) * 0.85, rnd(), rnd(), rnd(), 0.030 + 0.034 * rnd() * rnd() + (rnd() < 0.03 ? 0.03 : 0), rnd()], i * 8); } return made = { aux, petals, flies };
}

const petal = /* wgsl */`
// the great butterfly: q is a point on one wing (body at the origin), sg which side
fn great(q: vec2f, sg: f32) -> vec3f { let S = vec3f(G.wC.x, 0.0, G.wC.y); let B = vec3f(-S.z, 0.0, S.x); let F = normalize(vec3f(0.0, 0.88, 0.0) + B * G.wC.z); let U = cross(S, F); let fl = G.wB.x + 0.10 * sin(q.x * 3.0 - G.time.x * 2.0) - 0.16 * q.y * G.wB.y - 0.22 * q.x * q.x * G.wB.y; return vec3f(0.0, G.wB.z, 0.0) + (S * sg * cos(fl) * q.x + U * sin(fl) * q.x + F * (q.y + 0.05)) * 1.62; }
// reach of a wing in this direction, and whether that is the fore wing
fn wingR(a: f32) -> vec2f { let p = (a - 0.72) / 0.50; var f = 0.0; if (p > 0.0) { f = 1.14 * sqrt(max(1.0 - p * p, 0.0)); } else { f = (0.70 + 0.44 * pow(max((a + 0.06) / 0.78, 0.0), 1.7)) * smoothstep(-0.16, -0.04, a); } let y = (a + 0.74) / 0.70; let t = (a + 1.02) / 0.08; let h = 0.86 * sqrt(max(1.0 - y * y * y * y, 0.0)) + 0.16 * exp(-t * t); return vec2f(max(f, h), step(h, f)); }
// two ribbons winding up round the moonbeam. y01: how far up, off: where across the ribbon. Every beat runs up them and swells them
fn helix(s: f32, y01: f32, off: vec2f) -> vec3f { let g = y01 * smoothstep(0.0, 4.2, G.wA.y + 0.7); let y = 0.12 + 2.45 * g; let an = s * PI + y * 2.7 + G.wA.y * 0.50; let r = 0.46 + 0.50 * (1.0 - g) * (1.0 - g) + 0.28 * g * g * g + 0.13 * kicked(0.03 + g * 0.55) + off.x; return vec3f(cos(an) * r, y + off.y, sin(an) * r); }
// when a butterfly takes its place in the great one: the body first, then the wings growing outward
fn gathered(w: vec2f, h: f32) -> f32 { let a = 5.6 + 2.3 * length(w) + 0.7 * h; return smoothstep(a, a + 1.5, G.wA.y) * (1.0 - G.wA.z); }
fn petal(k: u32, u: f32, v: f32) -> vec3f {         // a point on petal k: u from base to tip, v across. How it is bent is worked out once a frame in prep
  let A = aux[k]; let B = aux[k + 256u]; let X = aux[k + 512u]; let Y = aux[k + 768u]; let L = A.z; let ph = X.x + X.y * u; let sp = sin(ph); let cp = cos(ph);
  let r = L * (X.z - cp) / X.y; let y = L * (sp - X.w) / X.y; let w = 0.38 * L * pow(max(sin(PI * pow(clamp(u, 0.0, 1.0), 0.70)), 0.0), 0.78) * (1.0 - 0.10 * u); let cup = Y.z * v * v * w + 0.012 * sin(u * 9.0 + v * 4.0 + A.w * 30.0) * abs(v);
  let e = vec3f(Y.x, 0.0, Y.y); let tt = vec3f(-Y.y, 0.0, Y.x); let nn = vec3f(-Y.x * cp, sp, -Y.y * cp); return vec3f(B.x, Y.w, B.y) + (e * ((0.055 + 0.03 * (1.0 - A.y)) * mix(0.10, 1.0, B.w) + r) + tt * (v * w) + vec3f(0.0, y, 0.0) + nn * cup) * B.z;
}
`;
const prep = /* wgsl */`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; let A = aux[k]; let B = aux[k + 256u]; if (k >= 256u || A.z == 0.0) { return; } let lay = A.y;
  let main_ = B.w > 0.5; let dt = min(G.clock.w, 0.05); let new_ = G.world.y == 0.0; var ago = 0.02 + 0.26 * (1.0 - lay); if (!main_) { ago += length(B.xy) * 0.30; }
  // petals have weight. The sound pushes them and they swing out and settle; they never jump to where a note says, which used to look like shaking.
  // The little flowers adrift open to one note each, over about a second. S: hinge and its speed, tip and its speed   N: how open, how curled
  var S = aux[k + 8192u]; var N = aux[k + 8448u]; if (new_) { S = vec4f(0.0); N = vec4f(0.35, 0.0, 0.0, 0.0); }
  let note = heard(A.w, 0.0) * step(0.5, fract(B.x * 9.0)); N.x += (note - N.x) * (1.0 - exp(-dt / select(1.1, 0.45, note > N.x))); N.y += (heard(0.3 + 0.5 * A.w, 0.05) - N.y) * (1.0 - exp(-dt / 0.40));
  let h1_ = kicked(ago); let h2_ = kicked(ago + 0.09); let to = vec2f(h1_ * smoothstep(0.12, 0.60, h1_), h2_ * smoothstep(0.12, 0.60, h2_)) * 1.9; for (var j = 0; j < 3; j++) { let h = dt / 3.0; S.y += ((to.x - S.x) * 72.0 - S.y * 11.0) * h; S.x += S.y * h; S.w += ((to.y - S.z) * 58.0 - S.w * 9.5) * h; S.z += S.w * h; }
  aux[k + 8192u] = S; aux[k + 8448u] = N;
  var o = sat(G.wA.x * 1.40 - 0.40 * lay + (A.w - 0.5) * 0.10); if (!main_) { o = sat(0.20 + 0.60 * N.x + 0.30 * G.wA.x); } o = o * o * (3.0 - 2.0 * o);
  // a beat starts at the heart and runs outward: the inner petals are pushed open, the outer ones lift like wings, and each tip follows its petal like a whip
  let k1 = S.x; let k2 = S.z; let free_ = 0.45 + 0.55 * o; let way = mix(-0.17, 0.34, smoothstep(0.0, 0.55, lay)); let al = mix(0.84, mix(1.53, 0.62, lay), o) + way * k1 * free_ + 0.025 * sin(G.time.x * 0.9 + A.w * 20.0 + lay * 3.0); let ka = mix(-1.36, -0.62, o) - 0.10 * N.y + way * 0.9 * k2 * free_;
  let bob = 0.012 * sin(G.time.x * 0.8 + B.x * 3.0) + select(0.030 * S.x, 0.0, main_);
  aux[k + 512u] = vec4f(al, ka, cos(al), sin(al)); aux[k + 768u] = vec4f(cos(A.x), sin(A.x), 0.34 + 0.30 * (1.0 - o) - 0.10 * k2, bob + (0.075 * lay - 0.025) * B.z);
}
`;
const PADS = Array.from({ length: 9 }, (_, i) => { const a = i * 2.399 + 0.5, R = 1.15 + 0.155 * i; return [Math.cos(a) * R, Math.sin(a) * R, 0.20 + 0.16 * ((i * 0.618) % 1), a * 3]; });
const map = /* wgsl */`
const PAD = array<vec4f,9>(${PADS.map(p => `vec4f(${p.slice(0, 3).map(x => x.toFixed(5)).join(', ')}, 0.0)`).join(', ')}); const CUT = array<vec2f,9>(${PADS.map(p => `vec2f(${Math.cos(p[3]).toFixed(5)}, ${Math.sin(p[3]).toFixed(5)})`).join(', ')});
// the seed pod: one seed, then six, then twelve, each in its own cup. Distance to the nearest
fn seeds(p: vec3f) -> f32 { let r = length(p.xz); let k = min(floor(r / 0.038 + 0.5), 2.0); let sa = TAU / max(1.0, k * 6.0); let a = (fract(atan2(p.z, p.x) / sa + 0.5) - 0.5) * sa; return length(vec2f(r * cos(a) - k * 0.038, r * sin(a))); }
var<private> near_p: vec3f;       // the last place a ray looked. If that is straight ahead, the sky is being seen directly and not in the water
fn map(p: vec3f) -> f32 {
  near_p = p; let r = length(p.xz); var d = p.y - 0.12; if (p.y < 0.24) {
    var b = 1e2; var j = 0; for (var i = 0; i < 9; i++) { let l = length(p.xz - PAD[i].xy) - PAD[i].z; if (l < b) { b = l; j = i; } }          // only the nearest leaf matters
    let q = p.xz - PAD[j].xy; let S = PAD[j].z; let l = b + S; let along = dot(q, CUT[j]); let n = select(-l, along * 0.14 - abs(q.x * CUT[j].y - q.y * CUT[j].x) * 0.99, along > 0.0); let top = 0.010 + 0.035 * smoothstep(S * 0.86, S, l) + 0.006 * sin(G.time.x + f32(j)) + 0.030 * G.wD[j / 3]; d = max(max(b, n), abs(p.y - top) - 0.006) * 0.7;
  }
  let h = 0.185 + 0.02 * G.wD.w; let R = mix(0.035, 0.125, smoothstep(0.02, h, p.y)); if (r > 0.30) { return min(d, r - 0.13); } let sd = seeds(p); return min(d, smax(r - R, p.y - h - 0.006 * smoothstep(0.125, 0.0, r) + 0.012 * smoothstep(0.0125, 0.0100, sd) - 0.010 * sqrt(max(1.0 - sd * sd / 0.000049, 0.0)), 0.025) * 0.7);
}
fn surf(p: vec3f, n0: vec3f) -> Surf {
  var s: Surf; let r = length(p.xz); s.n = n0; s.metal = 0.0; s.film = 0.0; s.glit = 0.8; s.sss = 0.4; s.rough = 0.30; s.glow = vec3f(0.0);
  if (r < 0.2) { let k = G.hits.x; var sd = seeds(p); if (p.y < 0.168) { sd = 1.0; } let seed = smoothstep(0.0085, 0.0060, sd); let beat = kicked(r * 1.2); s.alb = ramp(0.62) * mix(0.45, 0.10, smoothstep(0.0125, 0.0100, sd) * (1.0 - seed)); s.glow = ramp(0.66) * (0.05 + 0.25 * k * k + 0.15 * G.bands.x) * smoothstep(0.02, 0.19, p.y) * smoothstep(0.0095, 0.0140, sd) + ramp(0.85) * seed * (0.35 + 1.8 * beat * beat + 0.8 * G.bands.x); return s; }
  // lily pads: dark glass leaves, their veins lit by what is playing
  var best = 9.0; var j = 0; for (var i = 0; i < 9; i++) { let l = length(p.xz - PAD[i].xy) / PAD[i].z; if (l < best) { best = l; j = i; } } let id = f32(j);
  let q = p.xz - PAD[j].xy; let an = atan2(q.y, q.x); let vein = pow(abs(cos(an * 9.0)), 60.0 * best + 4.0) + 0.5 * pow(abs(cos(an * 27.0 + 2.0 * sin(best * 9.0))), 24.0) * smoothstep(0.4, 0.8, best); let b = max(heard(fract(id * 0.37), best * 0.25), kicked(length(p.xz) * 0.40)); let t = n3(vec3f(p.x * 5.0, 1.0, p.z * 5.0)).w;
  s.alb = mix(ramp(0.10), vec3f(0.02, 0.05, 0.045), 0.55) * (0.30 + 0.5 * t); s.rough = 0.16; s.n = normalize(n0 + vec3f(cos(an), 0.0, sin(an)) * 0.10 * vein); s.glow = ramp(0.45 + 0.05 * id - 0.14 * (1.0 - G.wA.w)) * (vein * (0.035 + 0.9 * b * b) + smoothstep(0.93, 1.0, best) * mix(0.35, 1.0, n0.y * n0.y) * (0.06 + 0.5 * b * b)); return s;          // only the lip of the brim is lit, its side stays dark
}
fn stars(d: vec3f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 2; k++) { let s = 85.0 + 100.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.5) * step(0.962, r.z) * smoothstep(0.11, 0.0, f) * (0.3 + 1.6 * r.x * r.x) * (0.5 + ear[u32(r.y * 47.0)] * 1.3); } return c; }
fn sky(d: vec3f) -> vec3f {
  // black night. The only colour in it is a breath of light low down on the water, where the moon is
  let L = G.L0.xyz; let m = max(dot(d, L), 0.0); let side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(L.xz)); var c = vec3f(0.0004, 0.0005, 0.0014) + mix(ramp(0.24), vec3f(0.10, 0.16, 0.55), 0.35) * exp(-abs(d.y) * 9.0) * pow(side, 7.0) * 0.060 * (0.6 + 0.6 * G.hits.w);
  if (d.y > 0.0) { let q = vec3f(d.x, d.y * 2.2, d.z) * 1.5 + vec3f(G.time.x * 0.008, 0.0, 2.0); let n = n3(q).w * 0.55 + n3(q * 2.1).w * 0.3 + n3(q * 4.4).w * 0.15; c += mix(ramp(0.30), vec3f(0.16, 0.24, 0.9), n3(q * 0.6).x) * pow(sat(n * 2.3 - 1.0), 1.7) * 0.050 * smoothstep(0.0, 0.3, d.y) * (0.6 + 0.6 * G.hits.w); c += stars(d) * smoothstep(0.04, 0.3, d.y); }
  // the moon, and a halo of sound round it
  let ang = acos(min(m, 1.0)); let R0 = 0.115; let disc = smoothstep(R0, R0 - 0.0015, ang); if (dot(normalize(near_p - G.camPos.xyz), d) < 0.9999) { return c + G.key.rgb * 3.0 * exp(-ang * ang * 60.0) * smoothstep(0.60, 0.80, n3(vec3f(d.x, d.y * 4.0, d.z) * 46.0 + G.time.x * 0.25).w); }       // on the water it breaks into glints
  if (disc > 0.0) { let sea = 0.6 * n3(d * 17.0 + 1.7).x + 0.4 * n3(d * 41.0).w; c = mix(c, G.key.rgb * (0.52 + 0.70 * smoothstep(0.30, 0.66, sea)) * (0.62 + 0.38 * sqrt(max(1.0 - ang * ang / (R0 * R0), 0.0))), disc); } let b = heard(sat((ang - R0) * 1.5), 0.0); c += mix(ramp(0.60), G.key.rgb, 0.3) * step(R0, ang) * (0.12 * exp(-(ang - R0) * 14.0) + 0.05 * b * b * exp(-(ang - R0) * 4.0) * (0.5 + 0.5 * cos((ang - R0) * 130.0))) * (0.6 + 0.8 * G.hits.w); return c;
}
`;
const step = /* wgsl */`${petal}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let u = hf(i * 5u + 21u); let h = hf(i * 5u + 22u); let h1 = hf(i * 5u + 23u); let h2_ = hf(i * 5u + 24u); let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec); let f = ear[min(47u, u32(k.h * 48.0))]; let E = big(); let kick = G.drive.y; (*o).ct = 0.6 + (hf(i * 7u + 10u) - 0.5) * C.y;
  if (k.kind == 3u || u > 0.965) { (*p).vel = mix((*p).vel, curl((*p).pos * 0.6 + f32(i % 7u), t * 0.1) * 0.07 + vec3f(0.0, 0.015, 0.0), 1.0 - exp(-dt)); (*p).pos += (*p).vel * dt; if (first || (*p).pos.y > 2.2 || length((*p).pos.xz) > 3.2) { let a = R.x * TAU; let e = 3.0 * pow(R.z, 0.65); (*p).pos = vec3f(cos(a) * e, 0.03 + 2.0 * R.y * R.y, sin(a) * e); (*p).age = 0.0; } (*o).ct = 0.4 + 0.6 * h; (*o).glow = 0.10 + 1.6 * f * f; (*o).size = 1.1; return; }
  if (u < 0.36) {                                   // dew on the petals, drawn along the silent lines of the note
    let n = u32(h * h * 58.999); let A = aux[n]; let loose = E * 1.3 > A.w * 0.4 + h2_ * 0.6 && E > 0.01 && G.wA.z < 0.1 + 0.7 * h2_; if (!loose) {
      var q = vec2f(pow(h1, 0.8), (h2_ * 2.0 - 1.0) * 0.97); for (var j = 0; j < 4; j++) { let M = textureSampleLevel(modeT, samp, vec2f(q.y * 0.55, q.x * 0.95) / (2.0 * DOM) + 0.5, 0.0); var s = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5) * 0.8; s *= min(1.0, 0.10 / (length(s) + 1e-4)); q += vec2f(s.y / 0.95, s.x / 0.55); q = vec2f(clamp(q.x, 0.02, 0.995), clamp(q.y, -0.97, 0.97)); }
      let eu = select(0.02, -0.02, q.x > 0.9); let ev = select(0.04, -0.04, q.y > 0.9); let P0 = petal(n, q.x, q.y); let N = normalize(cross(petal(n, q.x + eu, q.y) - P0, petal(n, q.x, q.y + ev) - P0) * sign(eu * ev) + 1e-7); let to = P0 + N * (select(-1.0, 1.0, hf(i * 5u + 25u) > 0.35) * (k.r + 0.002)); let b = heard(sat(A.y * 0.8 + 0.1 * A.w), (1.0 - A.y) * 0.2 + q.x * 0.2);
      let d = to - (*p).pos; let l = length(d); if (first || l < 0.12) { (*p).vel = d / max(dt, 1e-3) * 0.6; (*p).pos = to; } else { (*p).vel = mix((*p).vel, d / l * min(l * 5.0, 2.4), 1.0 - exp(-dt * 5.0)); (*p).pos += (*p).vel * dt; } (*o).ct = 0.45 + 0.4 * q.x + (hf(i * 7u + 10u) - 0.5) * 0.2; (*o).glow = (0.10 + B.y * 0.6) * (0.10 + 1.7 * b * b + 2.2 * pow(kicked(0.03 + 0.36 * (1.0 - A.y) + 0.24 * q.x), 2.0)); (*o).size = 0.8 + 0.5 * b * b; return;
    }
    let join = smoothstep(7.0 + 1.6 * h, 9.0 + 1.6 * h, G.wA.y) * (1.0 - G.wA.z); if (join > 0.01) {      // draw the edges, the veins, the body and the feelers of the great butterfly
      let pick_ = hf(i * 5u + 27u); let j = hf(i * 5u + 28u); var w = vec2f(0.0); var thick = 0.014;
      if (pick_ < 0.44) { var a = 0.0; if (j < 0.34) { a = 0.72 + 0.50 * sin(h1 * PI * 0.5); } else if (j < 0.62) { a = mix(-0.12, 0.72, h1); } else { a = -0.74 + 0.70 * sin((h1 - 0.5) * PI); } w = vec2f(cos(a), sin(a)) * wingR(a).x * (1.0 - 0.03 * h2_ * h2_); }
      else if (pick_ < 0.88) { let a = (floor(h1 * 13.0) - 6.5) / 5.2; w = vec2f(cos(a), sin(a)) * wingR(a).x * (0.06 + 0.92 * h2_); if (j < 0.10) { let c = mix(-1.3, 1.1, h1); w = vec2f(cos(c), sin(c)) * wingR(c).x * 0.46; } }
      else if (pick_ < 0.96) { let y = h1 * 2.0 - 1.0; thick = 0.10 * sqrt(max(1.0 - y * y, 0.0)); w = vec2f(0.0, 0.40 * y); } else { w = vec2f(0.02 + 0.26 * h1 * sqrt(h1), 0.38 + 0.50 * h1); thick = 0.012 + 0.03 * smoothstep(0.93, 1.0, h1); }
      let sg = select(-1.0, 1.0, hf(i * 5u + 29u) > 0.5); let to = great(w, sg) + normalize(vec3f(hf(i * 5u + 30u), hf(i * 5u + 31u), hf(i * 5u + 32u)) - 0.5) * thick; let d = to - (*p).pos; let l = length(d); let near_ = smoothstep(0.8, 0.1, l); let b = heard(sat(length(w) * 0.8), length(w) * 0.35); let kk = kicked(length(w) * 0.5); (*p).vel = mix((*p).vel, d / (l + 1e-3) * min(l * 8.0, 2.6), (1.0 - exp(-dt * mix(3.0, 18.0, near_))) * join); (*p).pos += (*p).vel * dt; (*o).ct = 0.35 + 0.5 * length(w); (*o).glow = (0.35 + B.y * 0.4) * (0.25 + 1.6 * b * b + 1.8 * kk * kk) * near_ + 0.05; (*o).size = 0.95; return;
    }
    // before that, a trail of light along the ribbons the butterflies climb
    let y1 = fract(h2_ + G.wA.y * (0.09 + 0.03 * h1)); let sd = hf(i * 5u + 26u); let off = vec2f(cos(sd * 40.0), sin(sd * 40.0)) * 0.13 * hf(i * 5u + 27u) * hf(i * 5u + 28u); let to = helix(step(0.5, h), y1, off); let d = to - (*p).pos; let l = length(d); let q = (*p).pos.xz; if (l > 1.2 && y1 < 0.05 && G.wA.y > 3.0) { (*p).pos = to; (*p).age = 0.0; }
    let v = vec3f(-q.y, 0.23, q.x) + d * min(4.0, 1.9 / (l + 1e-3)); (*p).vel = mix((*p).vel, v, 1.0 - exp(-dt * 5.0)); (*p).pos += (*p).vel * dt; let kk = kicked(0.03 + y1 * 0.55); (*o).ct = 0.45 + 0.4 * y1; (*o).glow = (0.2 + B.y * 0.6) * (0.15 + 1.2 * f * f + 2.0 * kk * kk); (*o).size = 0.85 * smoothstep(1.0, 0.85, y1); return;
  }
  if (u < 0.56) {                                   // pollen: thrown up from the heart, turning slowly down on to the water
    let r = length((*p).pos.xz); if (first || (*p).age > 5.0 + 6.0 * h || ((*p).pos.y < 0.012 && (*p).age > 1.5 && R.x < dt * 0.5)) { let a = R.x * TAU; let e = 0.095 * sqrt(R.y); (*p).pos = vec3f(cos(a) * e, 0.20, sin(a) * e); let up_ = 0.35 + 0.9 * G.hits.w + 1.1 * G.bands.x * R.z + 1.5 * kick * R.w + 0.8 * E * R.z; (*p).vel = vec3f(cos(a) * (0.05 + 0.22 * R2.x), up_, sin(a) * (0.05 + 0.22 * R2.x)); (*p).age = 0.0; (*p).heat = 1.0; if (first) { (*p).age = 8.0 * R2.y; (*p).pos += vec3f(cos(a), 0.0, sin(a)) * 0.55 * sqrt(-log(R2.z + 1e-3)) - vec3f(0.0, 0.20 * log(R2.w + 1e-3), 0.0); (*p).vel = vec3f(0.0); } }
    else { (*p).vel.y -= 0.9 * dt * G.phys.x / 3.4; let q = (*p).pos.xz; (*p).vel += (vec3f(-q.y, 0.0, q.x) * 0.35 + curl((*p).pos * 1.4, t * 0.3) * 0.12 + vec3f(q.x, 0.0, q.y) * 0.10 - (*p).vel) * vec3f(1.0, 0.75, 1.0) * dt * (0.9 + 0.8 * h1); if ((*p).pos.y < 0.012) { (*p).pos.y = 0.010; (*p).vel = vec3f((*p).vel.x, 0.0, (*p).vel.z) * exp(-dt * 2.0); } (*p).pos += (*p).vel * dt; }
    (*o).ct = 0.72 + 0.25 * h - 0.06 * (*p).age * 0.5; (*o).glow = (0.16 + B.y * 0.8) * (0.14 + 1.1 * f * f + 1.8 * (*p).heat * (*p).heat); (*o).size = 0.62 + 0.4 * h1 * h1; return;
  }
  // on the water: the figure of the note, wide around the flower, thinning out into the dark at the edge of the pool
  let q = (*p).pos.xz / G.plate.y; let r = length((*p).pos.xz); let F = textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0); let M = textureSampleLevel(modeT, samp, q / (2.0 * DOM) + 0.5, 0.0); let node = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5) * smoothstep(2.5, 1.9, r);
  if (first || r > 2.8 || R2.y < dt * 0.05) { let a = R.x * TAU; let e = 0.25 + 2.5 * sqrt(R.y); (*p).pos = vec3f(cos(a) * e, 0.01, sin(a) * e); (*p).vel = vec3f(0.0); (*p).age = 0.0; }
  if ((*p).pos.y > F.x * G.plate.y + k.r * 0.6 + 0.0093 * min(G.clock.w * 60.0, 1.0)) { (*p).vel.y -= 2.2 * dt; } else { (*p).pos.y = F.x * G.plate.y + k.r * 0.6; let w = (node * (0.8 + 2.2 * G.drive.x)) * G.plate.y - F.yz * 0.05; let m = 1.0 - exp(-dt * 6.0); (*p).vel = vec3f(mix((*p).vel.x, w.x, m), 0.0, mix((*p).vel.z, w.y, m)); let kk = kicked(r * 0.40); if (kk > 0.3 && R.x < dt * 9.0 * kk) { (*p).vel = vec3f(D.x * 0.16 * R.z, (0.10 + 0.85 * R.y * R.y * R.y * R.y) * (0.4 + 0.6 * kk), D.z * 0.16 * R.z); (*p).heat = kk; } }
  (*p).pos += (*p).vel * dt; let b = heard(sat(r / 2.6), r * 0.15); (*o).ct = 0.35 + 0.35 * r / 2.6 + (hf(i * 7u + 10u) - 0.5) * 0.3; (*o).glow = (0.08 + B.y * 0.6) * (0.08 + 1.1 * b * b + 1.6 * (*p).heat); (*o).size = 0.85 * smoothstep(2.75, 2.15, r + 0.7 * (h - 0.6)) * mix(0.42, 1.0, smoothstep(0.7, 1.4, r)) * mix(1.0, 0.60, sat(M.x * M.x * 6.0) * (1.0 - sat((*p).heat * 2.0)));          // finer away from the lines, so the figure stands out on black water
}
`;
const head = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> S0: array<vec4f>;
@group(1) @binding(1) var<storage,read> S1: array<vec4f>;
override MIRROR = 0;
${petal}
fn place(p: vec3f) -> vec4f { if (MIRROR == 1) { return G.mirrorProj * vec4f(p, 1.0); } return G.viewProj * vec4f(p, 1.0); }
fn eyeP() -> vec3f { var c = G.camPos.xyz; if (MIRROR == 1) { c.y = 2.0 * G.world.w - c.y; } return c; }
`;
const petals = /* wgsl */`${head}
const NU = 22u; const NV = 10u;
struct V { @builtin(position) p: vec4f, @location(0) n: vec3f, @location(1) w: vec3f, @location(2) u: vec2f, @location(3) @interpolate(flat) a: vec4f, @location(4) @interpolate(flat) b: vec4f, @location(5) t: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let s = array<vec2u,6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u)); let q = s[vi % 6u]; let c = vi / 6u; let u = f32(c / NV + q.x) / f32(NU); let v = f32(c % NV + q.y) / f32(NV) * 2.0 - 1.0; var o: V; let e = 0.012;
  let w = petal(ii, u, v); let du = petal(ii, min(u + e, 0.999), v) - petal(ii, max(u - e, 0.002), v); let dv = petal(ii, clamp(u, 0.03, 0.97), v + 0.05) - petal(ii, clamp(u, 0.03, 0.97), v - 0.05); o.n = normalize(cross(dv, du) + 1e-7); o.t = normalize(dv + 1e-7); o.w = w; o.u = vec2f(u, v); o.a = aux[ii]; o.b = aux[ii + 256u]; o.p = place(w); if (MIRROR == 1 && w.y < G.world.w) { o.p.z = max(o.p.z, 0.0); } return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let main_ = v.b.w > 0.5; if (MIRROR == 1 && v.w.y < G.world.w) { discard; }
  // coming apart, scale by scale
  if (main_) { let E = big(); if (E > 0.01) { let sc = vec2f(v.u.x * 9.0, v.u.y * 3.2 + 0.5 * floor(v.u.x * 9.0)); let ce = floor(sc); let hh = h2(ce + v.a.w * 50.0); let g = length(fract(sc) - 0.5); let gone = sat((E * 1.5 - hh * 0.9 - 0.08) * 2.6); if (g > 0.78 * (1.0 - gone)) { discard; } } }
  let fw = max(fwidth(v.u.y), 1e-4); let across = abs(v.u.y); let cov = sat((1.0 - across) / fw + 0.3); if (cov < 0.05) { discard; }
  let Vd = normalize(eyeP() - v.w); var N = normalize(v.n); let inside = dot(N, Vd) > 0.0; if (!inside) { N = -N; }
  // fine veins run from the root to the tip, finer ones between them once you are close, and the skin is ribbed along them
  let grainy = n3(vec3f(v.u.y * 3.0, v.u.x * 1.2, v.a.w * 9.0) * 5.0); let x = (v.u.y + 0.045 * (n3(vec3f(v.u.y * 2.0, v.u.x * 5.0, v.a.w * 9.0)).x - 0.5)) * 6.5; let px = fw * 6.5; let n1 = sat(1.5 - px * 3.0); let n2 = sat(1.5 - px * 14.0); let v1 = smoothstep(0.030 + px, 0.0, abs(fract(x) - 0.5)) * n1; let x2 = x * 5.0 + 0.7 * (n3(vec3f(v.u.y * 9.0, v.u.x * 16.0, v.a.w * 9.0)).y - 0.5); let v2 = smoothstep(0.055 + px * 5.0, 0.0, abs(fract(x2) - 0.5)) * n2; let n4 = sat(1.5 - px * 60.0); let v3 = smoothstep(0.10 + px * 20.0, 0.0, abs(fract(x2 * 4.0) - 0.5)) * n4;
  let T = v.t - N * dot(v.t, N); N = normalize(N + T * (sin(x * TAU) * 0.13 * n1 + sin(x2 * TAU) * 0.09 * n2) + (grainy.xyx - 0.5) * 0.12 + T * sin(x2 * 4.0 * TAU) * 0.07 * n4 + (n3(v.w * 90.0).xyx - 0.5) * 0.14 * n4);
  // seam: from below you see only the keel of each petal, and it darkens where the next one covers it
  let q = vec2f(v.u.y * 0.55, v.u.x * 0.95) / (2.0 * DOM) + 0.5; let M = textureSampleLevel(modeT, samp, q, 0.0).x; let lay = v.a.y; let b = heard(sat(lay * 0.8 + 0.1 * v.a.w), (1.0 - lay) * 0.2 + v.u.x * 0.2); let kk = kicked(0.03 + 0.36 * (1.0 - lay) + 0.24 * v.u.x); let k2 = kk * kk; let L = G.L0.xyz; let sh = mix(0.35, 1.0, shade(v.w + N * 0.02)); let nl = max(dot(N, L), 0.0); let back = sat(-dot(N, L)) * 0.8 + 0.5 * pow(sat(dot(-Vd, L)), 2.0); let nv = max(dot(N, Vd), 0.02);
  let fire = select(G.wA.w, 0.0, inside); let cool = fire * (1.0 - G.wB.w);          // coral and aurora keep their second colour at the heart, and there it shines out through the backs of the petals
  let ct = 0.60 - 0.44 * smoothstep(0.05, 1.0, v.u.x) + 0.10 * lay + 0.10 * (grainy.w - 0.5) - select(select(0.08, 0.18, MIRROR == 1) * (1.0 - v.u.x) - fire * mix(0.32 * (1.0 - v.u.x) * (1.0 - v.u.x), 0.24 - 0.12 * v.u.x + 0.08 * v.u.x * (1.0 - v.b.w), G.wB.w), 0.0, inside); let col0 = ramp(ct); let col = max(mix(vec3f(lum(col0)), col0, 1.5), vec3f(0.0)) * (0.80 + 0.40 * v.a.w); let seam = across / (0.14 + 1.75 * v.u.x * v.u.x * v.u.x); let fold = 1.0 - select(select(0.48, 0.66, MIRROR == 1) * smoothstep(select(0.35, 0.62, MIRROR == 1), 1.12, seam), 0.45 * smoothstep(0.35, 0.92, across), inside); let ao = mix(0.30, 1.0, smoothstep(0.0, 0.55, v.u.x)) * mix(1.0, 0.75, lay * (1.0 - G.wA.x)) * fold * select(0.80, 1.0, inside); let around = glowAt(v.w + N * 0.03); let heart = exp(-length((v.w - vec3f(v.b.x, 0.15, v.b.y)) / v.b.z) * 2.6); let vein = 1.0 - 0.40 * v1 - 0.28 * v2 - 0.16 * v3;
  var c = col * (G.key.rgb * G.key.w * (0.13 * nl + 0.28 * back * vein * (0.75 + 0.25 * fold)) * sh * ao + G.bg1.rgb * 1.6 * ao + G.rim.rgb * G.rim.w * 0.05 * max(dot(N, G.L1.xyz), 0.0) + around * 0.8 * ao);
  c += (col * 1.25 + 0.03 + 0.45 * fire + (1.1 * (1.0 - v.u.x) * (1.0 - v.u.x) - 0.33) * cool) * ramp(0.74 + 0.08 * cool) * heart * (0.20 + 0.45 * G.bands.x + 0.6 * G.hits.x * G.hits.x) * select(mix(0.14 + 0.30 * fire, 0.60, lay * lay), 1.0, inside) * mix(1.0, vein, 0.8) * fold;
  c += ramp(0.70) * exp(-max(v.w.y - G.world.w, 0.0) / v.b.z * 60.0) * (0.06 + 0.22 * k2);          // where it meets the water
  // the figure of the note, and the light of a beat running out along every vein
  let line_ = exp(-M * M * 26.0); let fine = exp(-M * M * 300.0); c += ramp(ct + 0.22) * ((line_ * 0.30 + fine * 0.9) * (0.12 + 1.9 * b * b + 2.6 * k2) * (0.45 + 0.65 * G.hits.w) + (v1 * 0.55 + v2 * 0.25 + 0.10) * k2 * 1.1) * smoothstep(0.03, 0.30, nv) * smoothstep(0.02, 0.15, v.u.x) * select(0.6, 1.0, inside);
  // sheen: satin along the ribs, pearl where the petal turns away
  let H = normalize(L + Vd); c += (pow(max(dot(N, H), 0.0), 46.0) * G.key.w * 0.13 * sh + pow(max(dot(N, normalize(G.L1.xyz + Vd)), 0.0), 40.0) * G.rim.w * 0.12) * mix(vec3f(1.0), col, 0.55) * ao; c += env(reflect(-Vd, N), 0.35) * (0.015 + 0.22 * pow(1.0 - nv, 4.0)) * ao; let turn = pow(1.0 - nv, 2.5); let tint0 = ramp(0.77); let tint = max(mix(vec3f(lum(tint0)), tint0, 1.0 + 0.9 * cool), vec3f(0.0)); c += (col * 0.7 + film(nv, 0.30 + 0.10 * v.u.x + 0.10 * grainy.w) * lum(col) * 0.8) * turn * (0.10 + 0.22 * heart) * ao + tint * (0.08 * turn + (0.013 + 0.010 * cool) * smoothstep(0.50, 1.0, v.u.x)) * fire * fold;
  c += glitter(v.w, N, Vd, length(eyeP() - v.w), 0.35) * sh; c += col * smoothstep(0.90, 1.0, max(across, smoothstep(0.9, 1.0, v.u.x))) * (0.16 + 0.5 * b * b + 0.8 * k2);
  if (main_) { c += ramp(0.85) * big() * (1.0 - big()) * 1.2 * smoothstep(0.3, 0.8, h2(floor(vec2f(v.u.x * 9.0, v.u.y * 3.2 + 0.5 * floor(v.u.x * 9.0))) + v.a.w * 50.0)); } return vec4f(select(hush(c, v.w), c, MIRROR == 1) * G.world.z * cov, cov);
}
`;
const flyStep = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> S0: array<vec4f>;
@group(1) @binding(1) var<storage,read_write> S1: array<vec4f>;       // where, how big   speed, awake
${petal}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i * 2u >= arrayLength(&S0)) { return; } let A = S0[i * 2u]; let C = S0[i * 2u + 1u]; var a = S1[i * 2u]; var b = S1[i * 2u + 1u]; let dt = G.time.y; let t = G.time.x; let E = big(); let home = petal(u32(A.x), A.y, A.z); if (G.world.y == 0.0) { a = vec4f(home, 0.0); b = vec4f(0.0); }
  if (b.w < 0.5) { a = vec4f(home, max(a.w - dt * 4.0, 0.0)); if (E > 0.06 + 0.62 * A.w && G.wA.z < 0.01) { b = vec4f(normalize(home + vec3f(0.0, 0.25, 0.0)) * 0.35 + vec3f(0.0, 0.25, 0.0), 1.0); } }
  else {
    var grow = 1.0; if (E > 0.02 && G.wA.z <= C.x * 0.5) {
      let W = aux[1024u + i]; let join = gathered(W.xy, C.x); let y1 = fract(C.y + G.wA.y * 0.10); let sd = C.x * 251.0; let wide = 0.085 + 0.50 * pow(C.w, 9.0); let to = helix(f32(i / 2u % 2u), y1, vec2f(cos(sd), sin(sd)) * wide * fract(sd * 0.37)); let d = to - a.xyz; let l = length(d);
      if (join < 0.01) { if (l > 1.2 && y1 < 0.06 && G.wA.y > 3.0) { a = vec4f(to, 0.0); } grow = smoothstep(1.0, 0.90, y1); }      // those that reach the top begin again at the foot
      let v = vec3f(-a.z, 0.23, a.x) + d * min(3.2, 1.7 / (l + 1e-3)) + curl(a.xyz * 2.0 + C.x * 6.0, t * 0.9) * 0.10; let gd = great(W.xy, W.z) - a.xyz; let gl = length(gd); let vg = gd / (gl + 1e-3) * min(gl * 6.0, 2.2) + curl(a.xyz * 3.0 + C.x * 9.0, t * 1.5) * 0.03; b = vec4f(mix(b.xyz, mix(v, vg, join), 1.0 - exp(-dt * mix(4.0, 9.0, join * smoothstep(0.8, 0.1, gl)))), 1.0);
    } else { let d = home - a.xyz; let r = length(d); let v = d / (r + 1e-3) * min(r * 2.4 + 0.10, 1.7) + (vec3f(-a.z, 0.0, a.x) * 0.9 + curl(a.xyz * 1.6, t * 0.7) * 0.25) * smoothstep(0.05, 0.6, r); b = vec4f(mix(b.xyz, v, 1.0 - exp(-dt * 4.0)), 1.0); if (r < 0.05) { b.w = 0.0; } }
    a = vec4f(a.xyz + b.xyz * dt, min(a.w + dt * 1.6, grow)); a.y = max(a.y, 0.05);
  }
  S1[i * 2u] = a; S1[i * 2u + 1u] = b;
}
`;
const fly = /* wgsl */`${head}
struct V { @builtin(position) p: vec4f, @location(0) n: vec3f, @location(1) w: vec3f, @location(2) u: vec2f, @location(3) @interpolate(flat) a: vec4f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  var o: V; let a = S1[ii * 2u]; let b = S1[ii * 2u + 1u]; let A = S0[ii * 2u]; let C = S0[ii * 2u + 1u]; if (a.w < 0.01) { o.p = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let s = array<vec2f,6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)); let q = s[vi % 6u]; let sg = select(-1.0, 1.0, vi < 6u); let t = G.time.x; let sp = length(b.xyz); let W = aux[1024u + ii]; let bl = gathered(W.xy, C.x);
  // on the wing: climbing, and leaning into the turn, so you see their wings and not their edges
  var F = normalize(vec3f(b.x, abs(b.y) * 0.5 + 0.45 * sp, b.z) + vec3f(1e-4, 1e-4, 0.0)); var U = normalize(vec3f(-a.x, 0.75 * length(a.xz) + 0.02, -a.z));
  let w0 = t * (9.0 + 6.0 * C.w) + C.x * 80.0; let gl = smoothstep(0.55, 0.9, sin(t * 0.8 + C.y * 30.0)); let beat = kicked(0.03 + (a.y - 0.12) / 2.45 * 0.55); var fl = mix(0.35 + 0.70 * sin(w0), 0.25, max(gl, sat(beat * 1.5))) + 0.95 * beat - 0.10 * q.y * cos(w0) * (1.0 - gl);
  // in the great wing: laid like scales, heads outward, each opening and closing as the sound passes
  if (bl > 0.001) { let g0 = great(W.xy, W.z); let gx = great(W.xy + vec2f(0.03, 0.0), W.z) - g0; let gy = great(W.xy + vec2f(0.0, 0.03), W.z) - g0; let out_ = normalize(gx * W.x + gy * (W.y + 0.02) + 1e-6); var nn = normalize(cross(gx, gy) + 1e-7) * W.z; F = normalize(mix(F, out_ + nn * (0.20 + 0.25 * (C.w - 0.5)), bl)); U = normalize(mix(U, nn, bl)); let hum = heard(sat(length(W.xy) * 0.8), length(W.xy) * 0.35); fl = mix(fl, 0.18 + 0.16 * sin(t * (2.0 + 2.0 * C.w) + C.x * 40.0) + 0.7 * hum * hum + 0.6 * kicked(length(W.xy) * 0.5), bl); }
  let Sd = normalize(cross(F, U)); U = cross(Sd, F); let wing = Sd * sg * cos(fl) + U * sin(fl); let sz = C.z * a.w * 1.25 * mix(0.32 + 1.7 * smoothstep(0.76, 1.0, C.w), 1.0, bl); let wp = a.xyz + (wing * q.x + F * (q.y * 0.86 + 0.08)) * sz; o.n = normalize(cross(wing, F)); o.w = wp; o.u = q; o.p = place(wp);
  // a butterfly's colour: its own in the air, and in the great wing whatever its place there asks for: pale at the root, deep outward, a dark border with lights in it
  let e = W.w; let x = atan2(W.y, W.x) * 5.2; let lx = fract(x) - 0.5; let l = length(W.xy); let border = smoothstep(0.79, 0.84, e); let lights = border * smoothstep(0.075, 0.035, length(vec2f((e - 0.905) * 0.9, (abs(lx) - 0.5) / 5.2 * l))); o.a = vec4f(mix(0.24 + 0.50 * C.y, mix(0.80, 0.26, smoothstep(0.05, 0.85, e)) + 0.5 * lights + 0.10 * (C.y - 0.5), bl), (border * (1.0 - lights) * 0.85 + 0.45 * smoothstep(0.03, 0.01, abs(lx) / 5.2 * l) * (1.0 - border)) * bl, bl, C.x); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let q = v.u; let r = length(q); let an = atan2(q.y, q.x); let W = wingR(an); let e = select(r / max(W.x, 1e-3), 9.0, W.x < 0.02); let px = max(length(vec2f(dpdx(q.x), dpdy(q.x))), length(vec2f(dpdx(q.y), dpdy(q.y)))); let m0 = sat((1.0 - e) / clamp(fwidth(e), 1e-3, 0.35) + 0.5);
  let by = (q.y - 0.02) / 0.42; let body = sat((0.052 * sqrt(max(1.0 - by * by, 0.0)) - q.x) / px + 0.5) * step(abs(by), 1.0); let s = sat((q.y - 0.38) / 0.50); let feel = sat((0.009 + 0.018 * smoothstep(0.90, 1.0, s) - abs(q.x - 0.02 - 0.26 * s * sqrt(s)) * 0.85) / px + 0.5) * step(0.38, q.y) * step(q.y, 0.88) * sat(0.030 / px); let dark_ = max(body, feel); let m = max(m0, dark_); if (m < 0.06) { discard; }
  // veins fan out from the shoulder, a dark border with a row of lights in it, one eye on the hind wing
  let Vd = normalize(eyeP() - v.w); var N = normalize(v.n); if (dot(N, Vd) < 0.0) { N = -N; } let x = an * 5.2; let lx = abs(fract(x) - 0.5); let see = sat(0.045 / px); let vein = max(sat((0.011 - lx / 5.2 * r) / px + 0.5) * smoothstep(0.10, 0.25, r), sat((0.010 - abs(e - 0.46) * W.x) / px + 0.5)) * see; let rim_ = smoothstep(0.77, 0.83, e - 0.03 * cos(x * TAU)); let dots = smoothstep(0.036, 0.022, length(vec2f((e - 0.90) * W.x, (0.5 - lx) / 5.2 * r))) * see; let eye = length(q - vec2f(0.40, -0.40)); let ring = smoothstep(0.012, 0.004, abs(eye - 0.075)) * see; let pupil = smoothstep(0.060, 0.050, eye) * see;
  let b = heard(v.a.w, 0.0); let k = G.hits.x; let ct = v.a.x + 0.20 * (0.5 - e); let col0 = ramp(ct); let col = max(mix(vec3f(lum(col0)), col0, 1.35), vec3f(0.0)) * (1.0 - 0.80 * v.a.y); let fi = film(abs(dot(N, Vd)), 0.25 + 0.35 * v.a.w + 0.2 * e) * 1.5; let L = G.L0.xyz; let lit = abs(dot(N, L)) * 0.6 + 0.6 * pow(sat(dot(-Vd, L)), 2.0) + 0.25; let ink = (1.0 - 0.88 * max(rim_, pupil)) * (1.0 - 0.65 * vein) * (1.0 - 0.80 * dark_);
  var c = mix(col, col * fi + col * 0.25, 0.45) * (G.key.rgb * G.key.w * 0.19 * lit + G.bg1.rgb * 2.0 + glowAt(v.w) * 0.8) * ink; c += (ramp(v.a.x + 0.35) * (dots * 0.55 + ring * 0.5 + 0.8 * smoothstep(0.024, 0.014, eye) * see) + col * 0.16 * ink) * (0.40 + 1.5 * b * b + 1.0 * k * k) * (1.0 - 0.6 * v.a.y) * (1.0 - dark_);
  let H = normalize(L + Vd); c += (pow(max(dot(N, H), 0.0), 30.0) * G.key.w * 0.22 + pow(max(dot(N, normalize(G.L1.xyz + Vd)), 0.0), 30.0) * G.rim.rgb * G.rim.w * 0.18) * mix(vec3f(1.0), col, 0.5) * (1.0 - 0.7 * dark_); return vec4f(select(hush(c, v.w), c, MIRROR == 1) * G.world.z * m, m);
}
`;
// Keep the lens above the pod and the lifted edges of the nine pads, even at the top of a beat.
function ground(x, z) {
  let y = 0.06 + 0.21 * (1 - smooth(0.16, 0.40, Math.hypot(x, z)));
  for (const [a, b, r] of PADS) {
    const d = Math.hypot(x - a, z - b) - r;
    if (d < 0.20) y = Math.max(y, 0.14 - 0.08 * smooth(0.03, 0.20, d));
  }
  return y;
}

export default {
  id: 8, key: 'lotus', label: 'The Lotus', map, step, prep, prepN: 4, floor: 2.6, far: 16, amount: 0.9, melt: 0.25, aux: () => grow().aux,
  solids: [{ code: petals, data: () => grow().petals, count: d => d.length / 4, verts: 1320, mirror: true }, { code: fly, step: flyStep, data: () => grow().flies, count: d => d.length / 8, state: BN * 32, verts: 12, mirror: true }],
  place: { face: 3.457, big: [0.72, 1.42], c: [0, 0.42, 0], size: 1.4, floor: ground, near: [0.45, 0.45, 0.4], views: { top: { tgt: [0, 0.2, 0], dist: 6.4 }, front: { yaw: 3.457, pitch: 0.03, dist: 3.5, tgt: [0, 0.55, 0], fov: 43 }, low: { yaw: 3.3, pitch: 0.03, dist: 2.2, tgt: [0, 0.42, 0], fov: 52 } } },
  shots: [
    { name: 'whole', first: 1, yaw: [3.0, 3.8], pitch: [0.12, 0.26], dist: [3.2, 3.7], fov: 38, blur: 0.2, w: 4 }, { name: 'above', pitch: [0.70, 1.05], dist: [3.4, 3.9], fov: 38, blur: 0.15, y: -0.15, w: 2 }, { name: 'heart', pitch: [0.45, 0.7], dist: [1.1, 1.4], fov: 38, blur: 0.4, y: -0.12, w: 2 }, { name: 'petal', pitch: [0.10, 0.25], dist: [1.1, 1.4], fov: 40, blur: 0.5, r: 0.6, y: 0.02, w: 2 }, { name: 'water', yaw: [3.0, 3.8], pitch: [0.02, 0.05], dist: [2.3, 2.7], fov: 50, blur: 0.25, y: -0.05, w: 1 },
  ],
  across: { petals: 3, waterline: 3, 'little sister': 3, crane: 1.5 },
  films: [
    { name: 'moonrise', role: 'wide', secs: 14, a: { yaw: 3.457, pitch: 0.030, dist: 3.9, fov: 43, blur: 0, at: [0, 0.60, 0] }, b: { yaw: 3.457, pitch: 0.030, dist: 2.9, fov: 43, blur: 0, at: [0, 0.52, 0] }, w: 3 },
    { name: 'crane', role: 'wide', secs: 14, a: { yaw: 3.24, pitch: 0.02, dist: 3.1, fov: 42, blur: 0, at: [0, 0.52, 0] }, b: { pitch: 0.80, dist: 3.2, fov: 38, blur: 0, at: [0, 0.18, 0], turn: 0.80 }, w: 3 },
    { name: 'mandala', role: 'wide', secs: 13, a: { pitch: 1.5708, dist: 4.9, fov: 34, blur: 0, at: [0, 0.2, 0] }, b: { pitch: 1.5708, dist: 3.7, fov: 34, blur: 0, at: [0, 0.2, 0], turn: 0.6 }, w: 2 },
    { name: 'little sister', role: 'close', secs: 13, a: { yaw: 3.52, pitch: 0.02, dist: 1.05, fov: 44, blur: 0.12, at: [0.12, 0.19, -2.35] }, b: { yaw: 3.30, pitch: 0.05, dist: 0.80, fov: 44, blur: 0.12, at: [0.12, 0.19, -2.35] }, w: 2 },
    { name: 'heart', role: 'close', secs: 12, a: { pitch: 1.20, dist: 1.7, fov: 36, blur: 0, at: [0, 0.18, 0] }, b: { pitch: 0.80, dist: 1.15, fov: 36, blur: 0.1, at: [0, 0.20, 0], turn: 0.7 }, w: 2 },
    { name: 'petals', role: 'close', secs: 12, a: { yaw: 3.95, pitch: 0.42, dist: 0.95, fov: 34, blur: 0.25, at: [-0.42, 0.34, -0.42] }, b: { yaw: 3.45, pitch: 0.30, dist: 0.72, fov: 34, blur: 0.25, at: [-0.10, 0.38, -0.46] }, w: 2 },
    { name: 'waterline', role: 'close', secs: 13, a: { yaw: 3.72, pitch: 0.030, dist: 1.95, fov: 44, blur: 0.1, at: [0.10, 0.34, 0] }, b: { yaw: 3.20, pitch: 0.035, dist: 1.70, fov: 44, blur: 0.1, at: [0, 0.32, 0] }, w: 2 },
    { name: 'great wings', role: 'wide', secs: 15, a: { yaw: 3.25, pitch: 0.02, dist: 5.6, fov: 42, blur: 0, at: [0, 1.22, 0] }, b: { yaw: 3.55, pitch: 0.03, dist: 4.7, fov: 42, blur: 0, at: [0, 1.28, 0] }, w: 0, big: 3 },
    { name: 'among them', role: 'close', secs: 10, a: { yaw: 3.0, pitch: 0.02, dist: 1.75, fov: 46, blur: 0, at: [0, 1.10, 0] }, b: { yaw: 3.7, pitch: -0.08, dist: 1.55, fov: 46, blur: 0, at: [0, 1.35, 0] }, w: 0, big: 1.6 },
    { name: 'under the wings', role: 'wide', secs: 12, a: { yaw: 3.85, pitch: -0.14, dist: 4.3, fov: 46, blur: 0, at: [0, 1.45, 0] }, b: { yaw: 3.35, pitch: -0.20, dist: 3.9, fov: 46, blur: 0, at: [0, 1.55, 0] }, w: 0, big: 1.6 },
  ],
  tick(app, dt, f, E, m) {
    const want = f.idle > 0.6 ? 0.02 : Math.min(1, 0.30 + 0.55 * f.level + 0.45 * f.energy); m.o = (m.o ?? 0.25) + (want - (m.o ?? 0.25)) * Math.min(1, (app.dt0 ?? dt) * (want > (m.o ?? 0) ? 0.55 : 0.35));       // closing for the night takes its own time, however slow the rest has become
    m.n = (m.n || 0) + dt * (1 + 7 * f.high); while (m.n > 1) { m.n--; if (app.drops.length < 7) { const a = Math.random() * 6.283, r = 0.2 + 0.75 * Math.random(); app.drops.push([Math.cos(a) * r, Math.sin(a) * r, 0.012, -0.6 * (0.3 + f.level)]); } }
    // the show: T seconds since the petals came apart, home 0 to 1 as everyone flies back
    const b = app.big; if (b.on && m.b !== b.n) { m.b = b.n; m.yaw = app.cam.yaw; m.T = 0; } m.T = (m.T || 0) + dt; m.home = b.on ? 0 : Math.min(1, (m.home ?? 1) + dt / 2.4);
    m.yaw ||= 0; const off = Math.atan2(Math.sin(app.cam.yaw - m.yaw), Math.cos(app.cam.yaw - m.yaw)); m.yaw += off * Math.min(1, dt * (m.T < 5 ? 1.5 : 0.22)); const y = m.yaw;                    // the great butterfly turns, in its own time, to face you
    m.f = (m.f || 0) + dt * (1.5 + 1.2 * f.energy); const D = app.dt0 ?? dt, sway = (n, to, w, z) => { const q = (m.sp ||= {})[n] ||= [0, 0]; for (let i = 0; i < 3; i++) { q[1] += ((to - q[0]) * w * w - 2 * z * w * q[1]) * D / 3; q[0] += q[1] * D / 3; } return q[0]; }; m.k = sway('wing', f.kick * 1.8, 8, 0.75);       // the great wings beat, and each kick gives them a stroke. Everything that answers a beat does it with some weight
    m.h ||= new Float32Array(64); m.i = (m.i || 0) + (app.dt0 ?? dt) * 60; for (let q = m.j || 0; q <= m.i; q++) m.h[q & 63] = f.kick; m.j = Math.floor(m.i) + 1; const ago = s => { const x = m.i - s * 60, i = Math.floor(x); return m.h[i & 63] + (m.h[i + 1 & 63] - m.h[i & 63]) * (x - i); };       // the leaves ride the ring of a beat as it passes under them
    return { water: 0, clear: 2.4, deep: [0.0025, 0.0035, 0.0065], sky: 1, sun: [0.30, 0.200, 0.92], vbox: [0, 0.75, 0, 1.9], fog: [0.018, 2.4, 0, 0.6], fogC: [0.0002, 0.0003, 0.0009, 0.013], swell: 0.30, wA: [m.o, m.T, m.home, app.S.palette === 'rose' ? 0 : 1], wB: [0.30 + 0.42 * Math.sin(m.f) + 0.38 * m.k, Math.cos(m.f), 1.45 + 0.08 * Math.sin(m.f - 1.2), app.S.palette === 'coral' ? 1 : 0], wC: [Math.cos(y), -Math.sin(y), 0.62, 0], wD: [sway('a', ago(0.50) * 1.6, 9, 0.6), sway('b', ago(0.70) * 1.6, 9, 0.6), sway('c', ago(0.90) * 1.6, 9, 0.6), sway('pod', f.kick * 1.7, 11, 0.7)],
      powder: 0, beads: 0.35, motes: 1.5, grain: 0.9, bright: 0.050, wave: { from: [0, 0.10, 0], out: [0, -1.6, 0], speed: 2.5, throw: 0.055 * (1 - 0.8 * b.v), light: 0.7, reach: 2.4 } };
  },
  scenes: [['The Lotus', 'glass', 'diamond', 'pearl', 0.3, 'rose'], ['Fire Lotus', 'glass', 'gold', 'ember', 0.25, 'coral'], ['Moon Lotus', 'glass', 'stardust', 'ice', 0.3, 'aurora']],
};
