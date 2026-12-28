// GPU code every scene shares: the globals block, light, volumes of shadow and glow, what a grain is,
// and how grains are drawn, from specks of dust to cut crystals you can fly between.
export const GLOBALS = [
  ['viewProj', 'm'], ['mirrorProj', 'm'],
  'camPos', 'camR', 'camU', 'camF',   // camPos.w = focal length in pixels   camU.w = the most pixels a grain may cover, 0 for no limit
  'res', 'lens', 'lens2',             // lens: focus distance, blur px, star amount, max blur px   lens2: sharp zone, near limit, shutter seconds, shadow strength
  'time',                             // t, dt, frame, particle count
  'bands', 'hits', 'tone',            // bass mid high air | kick snare hat level | centroid flat width energy
  'clock',                            // history head, beat phase, slow phase, real seconds since the last picture (time.y stands almost still in silence)
  'drive',                            // drive, kick impulse, burst, idle
  'stage',                            // from, to, progress, seconds
  'plate',                            // rim exponent, floor scale, liquid, wave height
  'ctr',                              // sculpture centre y, radius, turn angle, swing
  'phys', 'phys2', 'size',
  'grA', 'grB', 'grC', 'grD', 'grE', 'grF', 'gmix', 'gem1', 'gem2',   // two grain materials, how they mix, their crystal shape
  'sfA', 'sfB', 'sfC',                // surface material
  'bg0', 'bg1', 'key', 'rim', 'L0', 'L1', 'L2',
  'post', 'post2', 'misc',
  'world',                            // id, seconds here, veil, water height
  'wA', 'wB', 'wC', 'wD',             // each world uses these its own way
  'vbox',                             // centre and half size of the shadow and glow volumes
  'morph', 'bend',                    // flying between places: progress, light on the grains, dissolve, speed   the lens of a black hole: size
  'pulse', 'heart',                   // the beat running through the grains: where it starts, how fast it travels   which way is out, how far it throws
  'pulse2',                           // light it leaves, how far it reaches, gentle light
  'wake',                             // how far the waking wave has run, how deeply the place rests, width of the wave, its strength
  'fog', 'fogC',                      // density, height falloff, base height, glow   colour, sun shafts
  'sky1', 'sky2',
  ['ramp', 'v', 16], ['vol', 'v', 4], ['drops', 'v', 8],
];
export const SV = [256, 256, 32], GV = 56, NB = 48, HN = 256, HS = 52;

export const COMMON = /* wgsl */`
struct Globals {
${GLOBALS.map(g => typeof g === 'string' ? `  ${g}: vec4f,` : g[1] === 'm' ? `  ${g[0]}: mat4x4f,` : `  ${g[0]}: array<vec4f,${g[2]}>,`).join('\n')}
};
struct Particle { pos: vec3f, age: f32, vel: vec3f, heat: f32 };
struct Old { pos: vec3f, q: u32 };     // where a grain was, and how it looked, when the last place was left
const PI = 3.14159265; const TAU = 6.2831853;
const DOM = 1.1;                       // field textures cover -DOM..DOM in plate units
const DG = 640u;                       // density grid
const SX = ${SV[0]}u; const SZ = ${SV[2]}u; const GV = ${GV}u;

fn pcg(n: u32) -> u32 { var x = n * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return (x >> 22u) ^ x; }
fn hf(n: u32) -> f32 { return f32(pcg(n) >> 8u) / 16777216.0; }
fn h2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(12.9898, 78.233))) * 43758.5453); }
fn h33(p: vec3f) -> vec3f { var q = vec3u(vec3i(p) + 32768); q = q * 1664525u + 1013904223u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> vec3u(16u); q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; return vec3f(q >> vec3u(8u)) / 16777216.0; }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn rot2(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2f(1, 0)), u.x), mix(h2(i + vec2f(0, 1)), h2(i + vec2f(1, 1)), u.x), u.y);
}
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = 0.5; var s = 0.0; for (var i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }
fn curl(p: vec3f, t: f32) -> vec3f {              // cheap swirling air
  let a = vec3f(sin(p.z * 2.1 + t) + cos(p.y * 1.7), sin(p.x * 1.9 - t * 0.8) + cos(p.z * 2.3), sin(p.y * 2.0 + t * 0.6) + cos(p.x * 1.6));
  let q = p * 3.3 + a * 0.4; let b = vec3f(sin(q.z - t) + cos(q.y), sin(q.x + t * 1.3) + cos(q.z), sin(q.y) + cos(q.x - t * 0.7));
  return a * 0.6 + b * 0.4;
}
`;

const WAKE = /* wgsl */`
fn asleep(p: vec3f) -> f32 { if (G.wake.y <= 0.0) { return 0.0; } return G.wake.y * (1.0 - smoothstep(0.0, G.wake.z, G.wake.x - length(p - G.pulse.xyz))); }
fn dawn(p: vec3f) -> f32 { if (G.wake.w <= 0.0) { return 0.0; } let x = (G.wake.x - length(p - G.pulse.xyz)) / G.wake.z; return G.wake.w * smoothstep(-0.30, 0.10, x) * exp(-max(x, 0.0) * 1.5); }
`;

export const LIGHT = /* wgsl */`
fn ramp(t: f32) -> vec3f { let x = sat(t) * 15.0; let i = min(14, i32(x)); return mix(G.ramp[i].rgb, G.ramp[i + 1].rgb, x - f32(i)); }
// While nothing plays a place rests: softer light, paler colour, hardly a glint. The first sound wakes it, from the heart outwards, and the edge of that wave is bright.
fn hushSky(c: vec3f) -> vec3f { let r = G.wake.y * (1.0 - smoothstep(0.0, 6.0, G.wake.x)); if (r <= 0.0) { return c; } return mix(c, mix(vec3f(lum(c)), c, 0.62) * 0.40, r); }      // what lies behind everything wakes all together: a wave drawn on the dark would only show as a disc
fn hush(c: vec3f, p: vec3f) -> vec3f { let r = asleep(p); let w = dawn(p); if (r + w <= 0.0) { return c; } return mix(c, mix(vec3f(lum(c)), c, 0.62) * 0.40, r) * (1.0 + 1.5 * w) + ramp(0.62) * 0.020 * w * sat(lum(c) * 25.0 - 0.2); }
fn rimR(p: vec2f) -> f32 { let e = G.plate.x; let a = abs(p) + 1e-6; return pow(pow(a.x, e) + pow(a.y, e), 1.0 / e); }
fn boxl(r: vec3f, d: vec3f, hw: f32, hh: f32, s: f32) -> f32 {
  let z = dot(r, d); if (z <= 0.001) { return 0.0; }
  let rt = normalize(cross(vec3f(0.0, 1.0, 0.0001), d)); let up = cross(d, rt);
  let x = abs(dot(r, rt)) / z; let y = abs(dot(r, up)) / z;
  return (1.0 - smoothstep(hw - s, hw + s, x)) * (1.0 - smoothstep(hh - s, hh + s, y));
}
// A dark studio: one big softbox, two long strips, a ring of small lamps, coloured gloom around them.
fn env(r: vec3f, rough: f32) -> vec3f {
  let s = 0.03 + rough * 0.8; let k = 1.0 / (1.0 + rough * rough * 5.0);
  var c = mix(G.bg0.rgb, G.bg1.rgb, smoothstep(-0.25, 0.95, r.y)) * (0.8 + 0.5 * rough);
  let kd = max(dot(r, G.L0.xyz), 0.0); c += G.key.rgb * G.key.w * k * boxl(r, G.L0.xyz, 0.5, 0.3, max(s, 0.10)) * (0.25 + 0.75 * pow(kd, 14.0));
  c += G.rim.rgb * G.rim.w * k * (boxl(r, G.L1.xyz, 0.09, 1.1, s) + 0.8 * boxl(r, G.L2.xyz, 0.13, 0.9, s));
  c += G.bg1.rgb * 5.0 * pow(sat(r.y), 3.0) + ramp(0.35 + 0.3 * r.x) * 0.22 * smoothstep(0.55, 0.0, abs(r.y - 0.18));
  let a = atan2(r.z, r.x) + G.L0.w; let ring = exp(-pow((r.y - 0.72) / (0.05 + rough * 0.3), 2.0));
  let lamp = pow(0.5 + 0.5 * cos(a * 9.0), mix(24.0, 2.0, rough));
  c += ramp(0.5 + 0.5 * sin(a)) * ring * lamp * 2.2 * k * (0.5 + G.bands.z);
  return c;
}
fn film(cosT: f32, d: f32) -> vec3f {   // thin-film interference, d in micrometres
  let ph = 4.0 * PI * 1.45 * d * sqrt(max(0.0, 1.0 - (1.0 - cosT * cosT) / 2.1));
  return 0.5 - 0.5 * cos(ph / vec3f(0.65, 0.54, 0.45));
}
fn spectral(h: f32) -> vec3f { return clamp(abs(fract(h + vec3f(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0)); }
`;

const PAST = WAKE + `fn past(c: u32, ago: f32) -> f32 {
  let x = G.clock.x - clamp(ago, 0.0, 4.1) * 60.0; let i = floor(x); let a = u32(i32(i) & ${HN - 1}); let b = u32(i32(i + 1.0) & ${HN - 1});
  return mix(ear[${NB}u + a * ${HS}u + c], ear[${NB}u + b * ${HS}u + c], x - i);
}
fn kicked(ago: f32) -> f32 { return past(48u, ago); }
`;

// Everything readable by every pass, bound once.
export const SHARED = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var rep: sampler;
@group(0) @binding(3) var fieldT: texture_2d<f32>;
@group(0) @binding(4) var modeT: texture_2d<f32>;
@group(0) @binding(5) var sphT: texture_2d<f32>;
@group(0) @binding(6) var densT: texture_2d<f32>;
@group(0) @binding(7) var poolT: texture_2d<f32>;
@group(0) @binding(8) var noiseT: texture_3d<f32>;
@group(0) @binding(9) var shadT: texture_3d<f32>;
@group(0) @binding(10) var glowT: texture_3d<f32>;
@group(0) @binding(11) var<storage,read> ear: array<f32>;      // 48 bands now, then the last 4 seconds of bands and hits
@group(0) @binding(12) var<storage,read> aux: array<vec4f>;    // whatever a world works out once per frame
${LIGHT}
// What was playing a moment ago. Lets a sound travel: up a tree, down a waterfall, out across the sand.
fn big() -> f32 { return G.gmix.y; }             // 0 to 1 while the place is transformed   G.gmix.z: seconds since it began
${PAST}fn heard(band: f32, ago: f32) -> f32 { let x = sat(band) * 47.0; let i = u32(x); return mix(past(i, ago), past(min(i + 1u, 47u), ago), fract(x)); }
fn snared(ago: f32) -> f32 { return past(49u, ago); }
fn level(ago: f32) -> f32 { return past(51u, ago); }

fn n3(p: vec3f) -> vec4f { return textureSampleLevel(noiseT, rep, p * 0.125, 0.0); }     // r,g: smooth noise   b: cells   a: rough
fn sn(p: vec3f) -> f32 { return n3(p).x * 2.0 - 1.0; }
fn svUV(p: vec3f) -> vec3f {
  let L = G.L0.xyz; let A = normalize(cross(vec3f(0.0, 1.0, 0.02), L)); let B = cross(L, A); let q = (p - G.vbox.xyz) / G.vbox.w;
  return vec3f(dot(q, A), dot(q, B), -dot(q, L)) * 0.5 + 0.5;
}
fn shade(p: vec3f) -> f32 {                       // how much light still gets through the grains between here and the lamp
  let u = svUV(p); if (any(u < vec3f(0.0)) || any(u > vec3f(1.0))) { return 1.0; }
  return exp(-textureSampleLevel(shadT, samp, u - vec3f(0.0, 0.0, 1.75 / f32(SZ)), 0.0).x * G.lens2.w);
}
fn glowAt(p: vec3f) -> vec3f {                    // light the glowing grains throw on what is around them
  let q = (p - G.vbox.xyz) / G.vbox.w; let e = max(abs(q.x), max(abs(q.y), abs(q.z)));
  return textureSampleLevel(glowT, samp, q * 0.5 + 0.5, 0.0).rgb * smoothstep(1.0, 0.8, e);
}
// Sparkle on a solid surface: tiny facets, each catching a lamp for an instant.
fn glitter(p: vec3f, n: vec3f, v: vec3f, dist: f32, amt: f32) -> vec3f {
  if (amt <= 0.0) { return vec3f(0.0); }
  let lod = max(log2(dist * 900.0 / G.camPos.w * 1.6), -2.0); let l0 = floor(lod); let H0 = normalize(G.L0.xyz + v); let H1 = normalize(G.L1.xyz + v); var o = vec3f(0.0);
  for (var k = 0; k < 2; k++) {
    let sc = 420.0 * exp2(-(l0 + f32(k))); let c = floor(p * sc); let r = h33(c); let w = select(1.0 - fract(lod), fract(lod), k == 1);
    let f = normalize(n * 1.15 + (r * 2.0 - 1.0) * 0.95 + 0.06 * sin(G.time.x * (1.0 + 3.0 * r.z) + r * 40.0));
    let d = length(fract(p * sc) - 0.5 - (r - 0.5) * 0.4); let dot_ = smoothstep(0.5, 0.18, d);
    let b = ear[u32(r.x * 47.0)]; let e = pow(max(dot(f, H0), 0.0), 260.0) * G.key.w + pow(max(dot(f, H1), 0.0), 200.0) * G.rim.w * 1.4;
    o += mix(vec3f(1.0), ramp(0.3 + 0.7 * r.y) * 1.6, 0.55) * e * dot_ * w * (0.35 + 2.2 * b * b);
  }
  return o * amt * 4.0;
}
`;

// What grain number i is. Same answer everywhere.
export const GRAIN = /* wgsl */`
struct Kind { r: f32, kind: u32, h: f32 };     // 0 sand, 1 powder, 2 bead, 3 mote
fn grain(i: u32) -> Kind {
  var k: Kind; let u = hf(i * 7u + 1u); k.h = hf(i * 7u + 2u); let c = hf(i * 7u + 3u);
  let par = 0.62 * pow(1.0 - u * 0.985, -0.33);          // many fine, few coarse
  var s = pow(par, G.size.y); k.kind = 0u;
  if (c < G.size.w) { k.kind = 3u; s = 0.8 + 1.2 * u; }
  else if (c < G.size.w + G.size.z) { k.kind = 2u; s = 2.6 + 3.2 * u * u; }
  else if (k.h < G.phys2.y) { k.kind = 1u; s = s * 0.62; }
  k.r = G.size.x * s; return k;
}
fn isSecond(i: u32) -> bool { return hf(i * 7u + 5u) < G.gmix.x; }
// Between two places every grain flies from where it was to where it is going, each in its own time, in one great swirl.
struct Seen { pos: vec3f, vel: vec3f, ct: f32, glow: f32, size: f32, s: f32 };
fn prog() -> f32 { return G.morph.x; }
fn unq(q: u32) -> vec3f { let g = f32((q >> 8u) & 255u) / 255.0; return vec3f(f32(q & 255u) / 255.0, g * g * 6.0, f32((q >> 16u) & 63u) / 16.0); }
fn seen(i: u32, pos: vec3f, vel: vec3f, q: u32, o: Old) -> Seen {
  let n = unq(q); var r = Seen(pos, vel, n.x, n.y, n.z, 1.0); let go = prog(); if (go >= 1.0) { return r; }
  let h = hf(i * 5u + 61u); let x = sat(go * 1.5 - 0.5 * h); let s = x * x * x * (x * (x * 6.0 - 15.0) + 10.0); if (s >= 1.0) { return r; }
  let m = unq(o.q); let a = select(o.pos, pos, m.z < 0.03); let b = select(pos, o.pos, n.z < 0.03); let w = 4.0 * s * (1.0 - s); var p = mix(a, b, s); let k = hf(i * 5u + 62u);
  let c = rot2(w * (0.55 + 0.75 * k)) * p.xz; p = vec3f(c.x, p.y + w * (0.42 * k - 0.05), c.y); p += curl(p * 0.75 + 3.0, G.time.x * 0.35) * 0.20 * w;
  let ds = 30.0 * x * x * (1.0 - x) * (1.0 - x) * 1.5 * G.morph.w; r.pos = p; r.vel = vel * s + (b - a) * ds; r.ct = mix(m.x, n.x, s); r.glow = mix(m.y, n.y, s) + w * 0.10; r.size = mix(m.z, n.z, s); r.s = s; return r;
}
// Near a black hole, light bends: this is where a thing appears to be from here.
fn lensed(i: u32, P0: vec3f) -> vec3f {
  let rs = G.bend.x; if (rs < 0.004) { return P0; } let h = hf(i * 5u + 25u); let h2_ = hf(i * 5u + 26u); let C = G.camPos.xyz; let D = length(C); let a = -C / D; let v = P0 - C; let z = dot(v, a); let dl = z - D; if (dl <= 0.0 || z < 0.1) { return P0; }
  let pe = v - a * z; let l = length(pe) + 1e-5; let be = l / z; let te = 2.0 * rs * dl / (D * z); let q = sqrt(be * be + 4.0 * te); let lim = 2.60 * rs / D * (1.0 + 0.10 * h * h); var th = max((be + q) * 0.5, lim); var s = 1.0; if (h2_ < 0.14) { th = max((q - be) * 0.5, lim); s = -1.0; } return mix(P0, C + a * z + pe / l * (s * th * z), smoothstep(0.0, 0.2, rs));
}
// Every beat sets off a wave that runs out through the grains: they are thrown by it as it passes, and it lights them.
fn shock(v0: Seen) -> Seen {
  var v = v0; if (G.pulse2.x + G.heart.w <= 0.0) { return v; } let r = length(v.pos - G.pulse.xyz); if (G.wake.w > 0.0) { let w = dawn(v.pos); let d = v.pos - G.heart.xyz; v.pos += d / (length(d) + 1e-4) * w * G.heart.w * 1.6; v.glow += w * 0.9; } let k = kicked(r / G.pulse.w); if (k < 0.02) { return v; }
  let a = k * k * exp(-r / G.pulse2.y); let d = v.pos - G.heart.xyz; v.pos += d / (length(d) + 1e-4) * a * G.heart.w; v.glow += a * G.pulse2.x; return v;
}
// blur circle in pixels: nothing at all inside the sharp zone, then growing gently
fn blurPx(z: f32) -> f32 { return min(max(abs(1.0 - G.lens.x / z) - G.lens2.x, 0.0) * G.lens.y, G.lens.w); }
`;

// The end of every motion step: store the grain, sort it for drawing, let it block and give light.
export const EMIT = /* wgsl */`
@group(1) @binding(0) var<storage,read_write> P: array<Particle>;
@group(1) @binding(1) var<storage,read_write> Q: array<u32>;
@group(1) @binding(2) var<storage,read_write> dens: array<atomic<u32>>;
@group(1) @binding(3) var<storage,read_write> svA: array<atomic<u32>>;
@group(1) @binding(4) var<storage,read_write> glA: array<atomic<u32>>;
@group(1) @binding(5) var<storage,read> X: array<Old>;
${GRAIN}
// ct: place on the palette   glow: own light   size: multiplies the grain's radius   shape: 0 grain, 1 droplet, 2 soft dust, 3 spark
// add 256 to the shape and the first screen's camera leaves this grain out, 512 and the second one does
fn emit(i: u32, p: Particle, k: Kind, ct: f32, glow: f32, size: f32, shape_: u32) {
  let shape = shape_ & 3u;
  P[i] = p; let r = k.r * size * select(1.0, 14.0, shape == 2u); var q = u32(sat(ct) * 255.0) | (u32(sqrt(sat(glow / 6.0)) * 255.0) << 8u) | (u32(clamp(size * 16.0, 0.0, 63.0)) << 16u) | (shape << 22u) | ((shape_ >> 8u) << 30u);
  Q[i] = q; let v0 = seen(i, p.pos, p.vel, q, X[i]); var v = shock(v0); v.glow = mix(v0.glow, v.glow, 0.35);
  if ((i & 1u) == 0u && shape < 2u) { let u = svUV(v.pos); if (all(u > vec3f(0.0)) && all(u < vec3f(1.0))) { let c = vec3u(u * vec3f(f32(SX), f32(SX), f32(SZ))); let w = r / G.size.x; atomicAdd(&svA[(c.z * SX + c.y) * SX + c.x], u32(32.0 * min(w * w, 30.0) + 0.5)); } }
  if ((i & 3u) == 1u && v.glow > 0.01) {
    let u = (v.pos - G.vbox.xyz) / G.vbox.w * 0.5 + 0.5; if (all(u > vec3f(0.0)) && all(u < vec3f(1.0))) { let c = vec3u(u * f32(GV)); let w = r / G.size.x; let e = ramp(v.ct) * min(v.glow * w * w, 40.0) * 24.0; let o = ((c.z * GV + c.y) * GV + c.x) * 3u; atomicAdd(&glA[o], u32(e.x)); atomicAdd(&glA[o + 1u], u32(e.y)); atomicAdd(&glA[o + 2u], u32(e.z)); }
  }
}
`;

// Which grains can this camera see, and how should each be drawn? Lists them by kind, always in the same order,
// so the graphics card only ever touches the ones that will show. One run per camera.
export const SORT = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read> P: array<Particle>;
@group(0) @binding(2) var<storage,read> Q: array<u32>;
@group(0) @binding(3) var<storage,read> X: array<Old>;
@group(0) @binding(4) var<storage,read_write> C: array<u32>;       // what each grain turned out to be
@group(0) @binding(5) var<storage,read_write> N: array<u32>;       // how many of each kind per block of 256, then per 256 blocks
@group(0) @binding(6) var<storage,read_write> L: array<u32>;       // the lists
@group(0) @binding(7) var<storage,read_write> A: array<u32>;       // draw orders: small, crystal, soft, star, mirrored small, mirrored soft
@group(0) @binding(8) var<storage,read> ear: array<f32>;
${PAST}${GRAIN}
const TOP = ${Math.ceil(6e6 / 256) * 6}u;
var<workgroup> bits: array<atomic<u32>, 48>;
fn classify(i: u32, pos: vec3f, vel: vec3f, r: f32, solid: f32, shape: u32, mirror: bool) -> u32 {
  if (mirror && pos.y < G.world.w) { return 0u; }
  var vp = G.viewProj; if (mirror) { vp = G.mirrorProj; }
  let c = vp * vec4f(pos, 1.0); let z = c.w; if (z < G.lens2.y || abs(c.x) > z * 1.12 || abs(c.y) > z * 1.12) { return 0u; }
  let rp = r * G.camPos.w * select(1.0, 0.5, mirror) / z; let coc = blurPx(z) * select(1.0, 0.5, mirror);
  if (shape >= 2u || (shape == 1u && rp > 1.2) || solid < 0.5 || coc > rp * 0.55 + 0.75) { return select(3u, 0u, rp > select(0.045, 0.16, shape == 2u) * G.res.y); }        // nothing soft may fill the screen
  if (rp > 2.2 && shape == 0u && !mirror) { return 2u; }
  return select(1u, 3u, rp < 0.65 + 0.5 * hf(i * 7u + 13u));          // finer than a pixel it is part see-through, so it must not block what lies behind it
}
// a small grain moving fast leaves a see-through streak: it belongs with the soft ones, which never block what lies behind them
fn dash(pos: vec3f, was: vec3f, r: f32, mirror: bool) -> bool {
  var vp = G.viewProj; if (mirror) { vp = G.mirrorProj; } let a = vp * vec4f(pos, 1.0); let b = vp * vec4f(was, 1.0); if (a.w < G.lens2.y || b.w < G.lens2.y) { return false; }
  let h = select(1.0, 0.5, mirror); let rp = r * G.camPos.w * h / a.w; return rp < 3.6 && length((a.xy / a.w - b.xy / b.w) * 0.5 * G.res.xy) * h > max(2.0, rp * 0.6);
}
fn mark(k: u32, j: u32) { if (k < 6u) { atomicOr(&bits[k * 8u + (j >> 5u)], 1u << (j & 31u)); } }
@compute @workgroup_size(256) fn count(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) j: u32, @builtin(workgroup_id) w: vec3u) {
  let i = gid.x; var c = vec3u(7u);
  if (f32(i) < G.time.w) {
    let q = Q[i]; let v = shock(seen(i, P[i].pos, P[i].vel, q, X[i]));
    if (v.size > 0.03 && ((q >> 30u) & u32(G.camF.w)) == 0u) {
      let k = grain(i); let shape = (select(q, X[i].q, v.s < 0.5) >> 22u) & 3u; var solid = select(G.grB.z, G.grE.z, isSecond(i)); if (k.kind == 1u) { solid *= 0.16; } if (k.kind == 3u) { solid = 0.0; } let r = k.r * v.size * select(1.0, 14.0, shape == 2u);
      let at = lensed(i, v.pos); let fast = dot(v.vel, v.vel) > 1e-4; let was = v.pos - v.vel * G.lens2.z * select(1.0, 2.2, shape == 1u); var a = classify(i, at, vec3f(0.0), r, solid, shape, false); if (a == 1u && fast) { if (dash(at, lensed(i, was), r, false)) { a = 3u; } } if (a > 0u) { c.x = a - 1u; if (hf(i * 7u + 11u) < 0.02 * G.lens.z) { c.y = 3u; } }
      if (G.misc.y > 0.5 && f32(i) < G.time.w * 0.6) { var b = classify(i, v.pos, vec3f(0.0), r, solid, shape, true); if (b == 1u && fast) { if (dash(v.pos, was, r, true)) { b = 3u; } } if (b > 0u) { c.z = select(4u, 5u, b == 3u); } }
    }
  }
  C[i] = c.x | (c.y << 3u) | (c.z << 6u); mark(c.x, j); mark(c.y, j); mark(c.z, j); workgroupBarrier();
  if (j < 6u) { var n = 0u; for (var b = 0u; b < 8u; b++) { n += countOneBits(atomicLoad(&bits[j * 8u + b])); } N[w.x * 6u + j] = n; }
}
@compute @workgroup_size(6) fn add(@builtin(local_invocation_index) k: u32, @builtin(workgroup_id) w: vec3u) {
  let nb = u32(ceil(G.time.w / 256.0)); var s = 0u; for (var b = w.x * 256u; b < min((w.x + 1u) * 256u, nb); b++) { let n = N[b * 6u + k]; N[b * 6u + k] = s; s += n; } N[TOP + w.x * 6u + k] = s;
}
@compute @workgroup_size(1) fn total() {
  let ng = u32(ceil(ceil(G.time.w / 256.0) / 256.0)); var s = 0u;
  for (var k = 0u; k < 6u; k++) { let a = s; for (var g = 0u; g < ng; g++) { let n = N[TOP + g * 6u + k]; N[TOP + g * 6u + k] = s; s += n; } A[k * 4u] = (s - a) * 3u; A[k * 4u + 1u] = 1u; A[k * 4u + 2u] = a * 3u; A[k * 4u + 3u] = 0u; }
}
fn place(k: u32, j: u32, w: u32, i: u32) {
  if (k > 5u) { return; } var n = N[TOP + (w >> 8u) * 6u + k] + N[w * 6u + k]; for (var b = 0u; b < (j >> 5u); b++) { n += countOneBits(atomicLoad(&bits[k * 8u + b])); }
  n += countOneBits(atomicLoad(&bits[k * 8u + (j >> 5u)]) & ((1u << (j & 31u)) - 1u)); if (n < arrayLength(&L)) { L[n] = i; }
}
@compute @workgroup_size(256) fn deal(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) j: u32, @builtin(workgroup_id) w: vec3u) {
  let c = C[gid.x]; let k = vec3u(c & 7u, (c >> 3u) & 7u, (c >> 6u) & 7u); mark(k.x, j); mark(k.y, j); mark(k.z, j); workgroupBarrier(); place(k.x, j, w.x, gid.x); place(k.y, j, w.x, gid.x); place(k.z, j, w.x, gid.x);
}
`;
// Remember where every grain is and how it looks, just before leaving for somewhere else.
export const SNAP = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read> P: array<Particle>;
@group(0) @binding(2) var<storage,read> Q: array<u32>;
@group(0) @binding(3) var<storage,read_write> X: array<Old>;
@group(0) @binding(4) var<storage,read> ear: array<f32>;
${PAST}${GRAIN.replace('return G.morph.x', 'return G.bend.w')}       // as far along as the last flight had got
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= arrayLength(&Q)) { return; } if (f32(i) >= G.bend.y) { X[i] = Old(vec3f(0.0), 0u); return; } let q = Q[i]; let v = seen(i, P[i].pos, vec3f(0.0), q, X[i]);
  X[i] = Old(v.pos, u32(sat(v.ct) * 255.0) | (u32(sqrt(sat(v.glow / 6.0)) * 255.0) << 8u) | (u32(clamp(v.size * 16.0, 0.0, 63.0)) << 16u) | (select(q, X[i].q, v.s < 0.5) & 0xC00000u));
}
`;

// Shadow through clouds of grains, and light spreading out from the glowing ones.
export const VOLUMES = /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage,read_write> sv: array<u32>;
@group(0) @binding(2) var shOut: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var<storage,read_write> gl: array<u32>;
@group(0) @binding(4) var glIn: texture_3d<f32>;
@group(0) @binding(5) var glOut: texture_storage_3d<rgba16float, write>;
fn at(x: i32, y: i32, z: u32) -> f32 { let m = i32(SX) - 1; return f32(sv[(z * SX + u32(clamp(y, 0, m))) * SX + u32(clamp(x, 0, m))]); }
@compute @workgroup_size(8, 8) fn sum(@builtin(global_invocation_id) id: vec3u) {
  let x = i32(id.x); let y = i32(id.y); let cell = 2.0 * G.vbox.w / f32(SX); let u = 2.0 * PI * G.size.x * G.size.x / (cell * cell) / 32.0 * 2.5; var s = 0.0;
  for (var z = 0u; z < SZ; z++) {
    let c = (at(x, y, z) * 4.0 + 2.0 * (at(x - 1, y, z) + at(x + 1, y, z) + at(x, y - 1, z) + at(x, y + 1, z)) + at(x - 1, y - 1, z) + at(x + 1, y - 1, z) + at(x - 1, y + 1, z) + at(x + 1, y + 1, z)) / 16.0;
    s += c * u; textureStore(shOut, vec3u(id.xy, z), vec4f(s, c * u, 0.0, 0.0));
  }
}
@compute @workgroup_size(64) fn wipe(@builtin(global_invocation_id) id: vec3u) { let n = arrayLength(&sv); let a = id.x + id.y * 65535u * 64u; if (a < n) { sv[a] = 0u; } }
fn L(p: vec3i) -> vec3f { let m = i32(GV) - 1; if (any(p < vec3i(0)) || any(p > vec3i(m))) { return vec3f(0.0); } return textureLoad(glIn, p, 0).rgb; }
@compute @workgroup_size(4, 4, 4) fn spread(@builtin(global_invocation_id) id: vec3u) {
  let p = vec3i(id); let o = ((id.z * GV + id.y) * GV + id.x) * 3u; let cell = 2.0 * G.vbox.w / f32(GV);
  let inj = vec3f(f32(gl[o]), f32(gl[o + 1u]), f32(gl[o + 2u])) / 24.0 * 4.0 * G.size.x * G.size.x / (cell * cell) * 1.6; gl[o] = 0u; gl[o + 1u] = 0u; gl[o + 2u] = 0u;
  let n = (L(p + vec3i(1, 0, 0)) + L(p - vec3i(1, 0, 0)) + L(p + vec3i(0, 1, 0)) + L(p - vec3i(0, 1, 0)) + L(p + vec3i(0, 0, 1)) + L(p - vec3i(0, 0, 1))) / 6.0;
  textureStore(glOut, id, vec4f(min(mix(L(p), n, 0.86) * 0.955 + inj, vec3f(50.0)), 1.0));
}
`;

export const NOISE = /* wgsl */`
@group(0) @binding(0) var o: texture_storage_3d<rgba8unorm, write>;
fn h(p: vec3i, m: i32) -> vec3f { let a = ((p % m) + m) % m; var q = vec3u(a) + vec3u(7u, 131u, 911u) * u32(m); q = q * 1664525u + 1013904223u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> vec3u(16u); q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; return vec3f(q >> vec3u(8u)) / 16777216.0; }
fn per(x: vec3f, m: i32) -> f32 {
  let i = vec3i(floor(x)); let f = fract(x); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var r = array<f32,8>();
  for (var k = 0; k < 8; k++) { let c = vec3i(k & 1, (k >> 1) & 1, k >> 2); r[k] = dot(normalize(h(i + c, m) * 2.0 - 1.0), f - vec3f(c)); }
  return mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z);
}
fn cell(x: vec3f, m: i32) -> f32 { let i = vec3i(floor(x)); let f = fract(x); var d = 9.0; for (var k = 0; k < 27; k++) { let c = vec3i(k % 3, (k / 3) % 3, k / 9) - 1; let q = vec3f(c) + h(i + c, m) - f; d = min(d, dot(q, q)); } return sqrt(d); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let u = (vec3f(id) + 0.5) / 128.0; let a = per(u * 8.0, 8); let b = per(u.yzx * 8.0 + 0.37, 8);
  let r = a * 0.5 + per(u * 16.0, 16) * 0.3 + per(u * 32.0, 32) * 0.2;
  textureStore(o, id, vec4f(sat01(a * 0.85 + 0.5), sat01(b * 0.85 + 0.5), sat01(cell(u * 8.0, 8)), sat01(r * 1.2 + 0.5)));
}
fn sat01(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
`;

export const DRAW = /* wgsl */`${SHARED}
@group(1) @binding(0) var<storage,read> P: array<Particle>;
@group(1) @binding(1) var<storage,read> Q: array<u32>;
@group(1) @binding(2) var<storage,read> X: array<Old>;
@group(1) @binding(3) var<storage,read> L: array<u32>;
@group(2) @binding(0) var coreT: texture_depth_2d;       // how far away the solid heart of the nearest close-up stone is
override CORE = 0; override MIRROR = 0; override CLS = 1;        // 1 small and solid, 2 close enough to be a real crystal, 3 soft or glowing, 4 lens stars
${GRAIN}
struct V {
  @builtin(position) p: vec4f, @location(0) uv: vec2f,
  @location(1) @interpolate(flat) col: vec4f, @location(2) @interpolate(flat) a: vec4f,      // a: px radius, half length, softness, star angle or rough
  @location(3) @interpolate(flat) base: vec4f, @location(4) @interpolate(flat) w: vec4f,     // base: colour, metal   w: light, occlusion, glint, flash
  @location(5) @interpolate(flat) cen: vec4f, @location(6) @interpolate(flat) rot: vec4f, @location(7) @interpolate(flat) id: vec2u,
};
struct Mat { A: vec4f, B: vec4f, C: vec4f, D: vec4f };
fn hop() -> V { var o: V; o.p = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
fn quat(ax: vec3f, a: f32) -> vec4f { return vec4f(ax * sin(a * 0.5), cos(a * 0.5)); }
fn qr(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

@group(2) @binding(0) var seenT: texture_depth_2d;       // the finished picture's depth, for the lens stars
fn far(d: f32) -> f32 { return G.lens2.y * 60.0 / max(60.0 - d * (60.0 - G.lens2.y), 1e-6); }
@vertex fn vs(@builtin(vertex_index) vi: u32) -> V { return draw_(vi); }
// a lens star is light in the lens, not a thing in the world: it shows whole if its grain can be seen, and not at all if it cannot
@vertex fn vstar(@builtin(vertex_index) vi: u32) -> V {
  var o = draw_(vi); if (o.p.x == 2.0 && o.p.y == 2.0) { return o; } let dim = vec2i(textureDimensions(seenT)); let at = vec2i((o.cen.xy * vec2f(0.5, -0.5) + 0.5) * G.res.xy); var see = 0.0;
  for (var k = 0; k < 5; k++) { let q = at + array<vec2i,5>(vec2i(0, 0), vec2i(2, 0), vec2i(-2, 0), vec2i(0, 2), vec2i(0, -2))[k]; see += select(0.0, 0.2, far(textureLoad(seenT, clamp(q, vec2i(0), dim - 1), 0)) > o.cen.z * 0.985 - 0.02); }
  if (see < 0.3) { return hop(); } o.col = vec4f(o.col.rgb * see, 0.0); return o;
}
fn draw_(vi: u32) -> V {
  let i = L[vi / 3u]; let c = vi % 3u; let q = Q[i]; let p = P[i]; let k = grain(i); let e_ = shock(seen(i, p.pos, p.vel, q, X[i])); let shape = (select(q, X[i].q, e_.s < 0.5) >> 22u) & 3u; var size = e_.size; let ct = e_.ct; let glow = e_.glow;
  var wp = e_.pos; if (MIRROR == 0) { wp = lensed(i, wp); } var vp = G.viewProj; if (MIRROR == 1) { vp = G.mirrorProj; } let clip = vp * vec4f(wp, 1.0); let z = clip.w; let half = select(1.0, 0.5, MIRROR == 1);
  if (G.camU.w > 0.0) { size = min(size, G.camU.w * max(z, 0.001) / (G.camPos.w * k.r)); }       // in a place made of fine threads a grain stays a grain, however near either eye comes
  let r = k.r * size * select(1.0, 14.0, shape == 2u); let rp = r * G.camPos.w * half / z; let coc = blurPx(z) * half; var rt = sqrt(rp * rp + coc * coc); let soft = smoothstep(0.6, 2.2, coc / (rp + 0.7));

  let second = isSecond(i); var m: Mat; if (second) { m = Mat(G.grD, G.grE, G.grF, G.gem2); } else { m = Mat(G.grA, G.grB, G.grC, G.gem1); }
  let powder = k.kind == 1u; let mote = k.kind == 3u; let solid = m.B.z * select(1.0, 0.16, powder) * select(1.0, 0.0, mote || shape >= 2u);
  // out-of-focus grains become large soft discs; draw fewer and brighter so they stay distinct and cheap
  var gain = 1.0; let keep = clamp(14.0 / (rt * rt), 0.012, 1.0);
  if (CLS == 3 && rt > 3.7 && k.kind != 2u && shape != 2u) { let h = hf(i * 7u + 6u); if (h > keep) { return hop(); } gain = min(1.0 / keep, 40.0) * smoothstep(0.0, 0.25, 1.0 - h / keep); }

  let flash = ear[min(47u, u32(pow(k.h, select(0.8, 1.6, k.kind == 2u)) * 48.0))]; let beat = flash * flash;
  // facet: turns as the grain travels, trembles where it is shaken, and drifts very slowly on its own so the light keeps moving
  let s1 = hf(i * 7u + 8u); let s2 = hf(i * 7u + 9u);
  let tum = dot(wp, vec3f(s1 - 0.5, 0.8, s2 - 0.5)) * 130.0 * m.C.x + s1 * 40.0 + sin(G.time.x * (0.35 + 1.1 * s2) + s1 * 60.0) * 0.32 + sin(G.time.x * (17.0 + 20.0 * s2) + s1 * 60.0) * 0.10 * G.drive.x * (0.3 + p.heat);
  if (CORE == 1) {                                  // only the heart of a close-up stone, and only if it is fully solid
    if (max(smoothstep(0.0, 0.35, p.age), 1.0 - e_.s) * G.morph.y * select(1.0, smoothstep(-2.9, -1.0, wp.y), G.world.x < 0.5) < 0.999) { return hop(); }
    var h: V; h.id = vec2u(i, u32(second)); h.cen = vec4f(wp, r); let rc = rp * select(0.74, 1.02, k.kind == 2u) * max(1.0, m.D.y) + 0.7; h.a = vec4f(rp, rc * rc * 1.2, 0.0, 0.0); h.rot = quat(normalize(vec3f(s1 - 0.5, s2 - 0.5, hf(i * 7u + 13u) - 0.5) + 1e-4), tum * 0.5);
    h.uv = array<vec2f,3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0))[c] * rc;
    h.p = vec4f((clip.xy / z + h.uv * 2.0 / (G.res.xy * half)) * z, clip.z, z); return h;
  }
  let z1 = 1.0 - 2.0 * s2; let rz = sqrt(max(0.0, 1.0 - z1 * z1)); var Nf = vec3f(rz * cos(tum), z1, rz * sin(tum)); let tl = tum * 0.61 + 1.7; Nf = vec3f(Nf.x, Nf.y * cos(tl) - Nf.z * sin(tl), Nf.y * sin(tl) + Nf.z * cos(tl));
  var cam = G.camPos.xyz; if (MIRROR == 1) { cam.y = 2.0 * G.world.w - cam.y; } let Vd = normalize(cam - wp); if (dot(Nf, Vd) < 0.0) { Nf = -Nf; }

  // what the grain is lying in, and what stands between it and the light
  let flat_ = G.world.x < 0.5 && G.stage.y < 0.5 && e_.s > 0.97; var Ns = Nf; var sh = 1.0; var ao = 1.0;
  if (flat_) {
    let uv = wp.xz / G.plate.y / (2.0 * DOM) + 0.5; let F = textureSampleLevel(fieldT, samp, uv, 0.0); let D = textureSampleLevel(densT, samp, uv, 0.0); let pk = G.phys2.x * 0.11 * exp(-D.x * 0.11);
    Ns = normalize(vec3f(-F.y - D.y * pk, 1.0, -F.z - D.z * pk));
    let L = G.L0.xyz; let hs = G.phys2.x * (1.0 - exp(-D.x * 0.11)); let stack = hf(i * 5u + 16u); let me = max(hs * stack, wp.y - F.x);
    for (var j = 1; j <= 4; j++) { let d = 0.006 * f32(j * j); let D2 = textureSampleLevel(densT, samp, uv + L.xz * d / (2.0 * DOM), 0.0).x; let h2_ = G.phys2.x * (1.0 - exp(-D2 * 0.11)); sh *= 1.0 - 0.55 * smoothstep(0.0, 0.012, h2_ - me - d * L.y * 0.9); }
    let air = smoothstep(0.02, 0.10, abs(wp.y - F.x)); sh = mix(sh, 1.0, air); ao = mix(mix(0.32, 1.0, mix(1.0, stack, sat(D.x * 0.22))), 1.0, air);
  } else if (G.world.x < 0.5) { let sc = wp - vec3f(0.0, G.ctr.x, 0.0); Ns = normalize(sc + 1e-4); ao = 0.45 + 0.55 * smoothstep(0.1, 1.0, length(sc) / G.ctr.y); }
  else { Ns = normalize(Nf + vec3f(0.0, 0.7, 0.0)); }
  sh *= mix(0.12, 1.0, shade(wp + G.L0.xyz * 0.01)); let around = glowAt(wp);

  let tint = ramp(ct); var alb = mix(vec3f(m.C.w), tint, m.C.z) * mix(1.0, 0.75 + 0.5 * s2, 0.8);
  let nv = clamp(dot(Nf, Vd), 0.0, 1.0); let film3 = film(nv, 0.22 + 0.5 * s1) * 1.8; alb = mix(alb, film3 * (0.35 + 0.65 * alb), m.B.x);
  var nl = max(dot(normalize(mix(Ns, Nf, 0.45)), G.L0.xyz), 0.0); if (!flat_) { nl = 0.5 + 0.6 * max(dot(Ns, G.L0.xyz), 0.0) + 0.4 * max(dot(Ns, G.L1.xyz), 0.0); }
  var lit = alb * (G.key.rgb * G.key.w * 0.20 * nl * sh + (G.bg1.rgb * 1.6 + G.rim.rgb * 0.05) * ao + around * 0.9) * (1.0 - 0.25 * m.A.x);
  let f = mix(vec3f(0.05), alb, m.A.x); let fr = f + (1.0 - f) * pow(1.0 - nv, 5.0);
  lit += env(reflect(-Vd, Nf), m.A.y * 0.5) * fr * mix(0.35, 1.0, sh) * ao * 0.62;

  // glints: a facet lines up with a lamp for an instant
  var gz = 0.0; let sharpn = m.A.w;
  gz += pow(max(dot(Nf, normalize(G.L0.xyz + Vd)), 0.0), sharpn) * G.key.w * mix(0.15, 1.0, sh); gz += pow(max(dot(Nf, normalize(G.L1.xyz + Vd)), 0.0), sharpn) * G.rim.w; gz += pow(max(dot(Nf, normalize(G.L2.xyz + Vd)), 0.0), sharpn) * G.rim.w;
  gz *= m.A.z * (0.45 + 1.8 * beat + 1.4 * G.hits.z * step(0.6, s2)) * mix(0.4, 1.0, ao);
  let gc = mix(mix(vec3f(1.0), tint * 1.5, 0.42), spectral(s1 + nv * 2.0) * 1.7 + 0.12, m.B.x * 0.6 + 0.22 * m.C.z);
  if (powder) { lit = lit * 0.38 + tint * (0.05 + 0.26 * G.hits.w * (0.4 + beat)); }
  if (mote) { lit = tint * (0.10 + 0.9 * beat); }
  var col = lit + tint * glow; var star = gz * 11.0;
  if (shape == 1u) {                                // water: mostly the light behind it, a bright rim, a hard little highlight
    let e = env(refract(-Vd, Nf, 0.75), 0.1) * 0.55 + around * 1.4; let fw = 0.02 + 0.98 * pow(1.0 - nv, 5.0); col = (e * mix(vec3f(0.9), tint, 0.55) + env(reflect(-Vd, Nf), 0.02) * fw + tint * (G.key.rgb * 0.16 * sh + 0.02) * G.key.w * 0.5) + tint * glow; star *= 0.55;
  }
  if (shape == 2u) { col = (tint * (G.key.rgb * G.key.w * 0.10 * sh + around * 0.8 + G.bg1.rgb) + tint * glow); star = 0.0; }
  if (shape == 3u) { col = tint * glow * 2.0; star = glow * 2.0; }

  if (G.wake.y + G.wake.w > 0.0) { if (MIRROR == 0) { col = hush(col, wp); } star *= (1.0 - 0.92 * asleep(wp)) * (1.0 + 2.5 * dawn(wp)); }
  let nearF = select(1.0, smoothstep(1.0, 0.55, rp / (select(0.045, 0.16, shape == 2u) * G.res.y)), CLS == 3);
  let fade = nearF * max(smoothstep(0.0, 0.35, p.age), 1.0 - e_.s) * G.morph.y * select(1.0, smoothstep(-2.9, -1.0, wp.y), G.world.x < 0.5);
  let T = array<vec2f,3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0)); let e = T[c]; let R = G.res.xy * half;
  var o: V; o.id = vec2u(i, u32(second)); o.w = vec4f(sh, ao, gz, beat); var ctr = clip.xy / z; var ax = vec2f(1.0, 0.0); var len = 0.0;
  if (CLS == 4) {
    let b = star * fade; if (b < 7.0 || coc > 5.0) { return hop(); }                 // the brightest few get a lens star
    let K = clamp(G.camPos.w * select(G.vbox.w, 2.6, G.vbox.y < -20.0) / (z * G.res.y * 0.66), 0.25, 1.0); if (hf(i * 7u + 15u) > 0.74 * K * K) { return hop(); }          // from far away there is room for fewer, smaller ones
    let l = (8.0 + 26.0 * pow(hf(i * 7u + 12u), 3.0) + 6.5 * sqrt(min(b, 90.0))) * G.res.y / 1440.0 * mix(0.5, 1.0, K); rt = l; o.col = vec4f(gc * min(b, 40.0) * 0.045, 0.0); o.a = vec4f(l, 0.0, s1, 0.0); o.cen = vec4f(ctr, z, 0.0);
  } else {
    // moving grains leave the short streak an open shutter would see
    if (CLS != 2) {
      let sh2 = G.lens2.z * select(1.0, 2.2, shape == 1u); var was = e_.pos - e_.vel * sh2; let flip = G.bend.x >= 0.004 && hf(i * 5u + 26u) < 0.14 && dot(was, G.camPos.xyz) * dot(e_.pos, G.camPos.xyz) < 0.0; if (MIRROR == 0) { was = lensed(i, was); } let c1 = vp * vec4f(was, 1.0); if (c1.w > G.lens2.y && !flip) { let d = (ctr - c1.xy / c1.w) * 0.5 * R; let L = length(d); if (L > max(1.0, rt * 0.6)) { len = min(L, 16.0 + 26.0 * rt) * 0.5 * (1.0 - 0.9 * soft); ax = d / L; ctr -= ax * len * 2.0 / R; } }
    }
    let cov = min(1.0, (rp * rp) / (rt * rt) * gain); let small = min(1.0, rt / 0.75); rt = max(rt, 0.75); let spread = pow(rt / (rt + len), 0.55);
    let fl = cov * small * small * fade * spread * (1.0 + 0.4 * sat(len)) * select(1.0, 0.09, shape == 2u);
    o.col = vec4f((col + gc * min(star, 18.0) * (1.0 + 0.6 * soft)) * fl, fl * solid); o.a = vec4f(rt, len, soft + select(0.0, 2.0, shape == 2u), m.A.y); o.base = vec4f(alb, m.A.x); if (shape == 1u && CLS == 3) { o.cen = vec4f(0.0, 0.0, 0.0, smoothstep(1.3, 3.2, rt) * (1.0 - soft)); }
    if (CLS == 2) { rt = rp * 1.42 * max(1.0, m.D.y); o.cen = vec4f(wp, r); let nr = vp * vec4f(wp - G.camF.xyz * r * 1.42 * max(1.0, m.D.y), 1.0); o.a = vec4f(rp, select(0.0, nr.z / nr.w, nr.w > G.lens2.y), (rt + 0.7) * (rt + 0.7) * 1.25, m.A.y); o.col = vec4f(tint * glow, fade);
      let ax3 = normalize(vec3f(s1 - 0.5, s2 - 0.5, hf(i * 7u + 13u) - 0.5) + 1e-4); o.rot = quat(ax3, tum * 0.5); }
  }
  let ext = vec2f(rt + len + 0.7, rt + 0.7); let l = e * ext; o.uv = l;
  o.p = vec4f((ctr + (ax * l.x + vec2f(-ax.y, ax.x) * l.y) * 2.0 / R) * z, clip.z, z); return o;
}

@fragment fn fs(v: V) -> @location(0) vec4f {
  let r = v.a.x;
  if (CLS == 4) {                                   // four fine spikes, two faint ones, colour splitting toward the tips
    let u = v.uv / r; let d = length(v.uv); var s = vec3f(0.0);
    for (var j = 0; j < 4; j++) { let a = 0.42 + f32(j) * PI / 4.0; let ax = abs(dot(u, vec2f(cos(a), sin(a)))); let ay = abs(dot(u, vec2f(-sin(a), cos(a)))); let main = select(0.35, 1.0, (j & 1) == 0); let t = vec3f(1.0 - ax / (main * vec3f(1.0, 0.92, 0.84))); s += pow(max(t, vec3f(0.0)), vec3f(3.2)) * exp(-ay * r * 1.15) * main; }
    s += vec3f(exp(-d * d / (r * 0.28)) * 0.7 + 0.02 * pow(max(0.0, 1.0 - length(u)), 2.0)); return vec4f(v.col.rgb * s * smoothstep(1.0, 0.75, length(u)), 0.0);
  }
  let d = length(vec2f(max(abs(v.uv.x) - v.a.y, 0.0), v.uv.y));
  if (v.a.z > 1.5) { let q = d / r; if (q > 1.0) { discard; } let nz = n3(vec3f(v.uv / r * 1.6, f32(v.id.x & 255u) * 0.7 + G.time.x * 0.12)); let g = pow(1.0 - q * q, 2.0) * smoothstep(0.30, 0.75, nz.w); return vec4f(v.col.rgb * g, v.col.a * g); }
  var m = 1.0 - smoothstep(r - 0.5, r + 0.5, d); if (v.a.y > 1.0) { m *= mix(1.0, smoothstep(-1.15, 0.75, v.uv.x / v.a.y), smoothstep(0.5, 2.0, v.a.y / r)); } if (m <= 0.003) { discard; }       // only a real streak has a tail: a big soft disc that moves a little stays round
  if (CLS == 1 && v.a.y > 1.0 && m < 0.2) { discard; }       // the faint end of a streak must not block what is behind it
  if (CLS == 3 && v.cen.w > 0.0) {                  // a drop near enough to see is clear water: you look through its middle, and its edges and one thin line catch the light
    let y = v.uv.y / r; let q = min(d / r, 1.0); let q2 = q * q; let hl = exp(-pow((y + 0.42) * 7.0, 2.0)); return vec4f(v.col.rgb * mix(1.0, 0.15 + 0.42 * q2 * q2 + 0.85 * hl, v.cen.w), v.col.a * mix(1.0, 0.20 + 0.34 * q2 * q2, v.cen.w)) * m;
  }
  var c = v.col; if (v.a.z > 0.5) { let q = d / r; c = vec4f(c.rgb * (0.72 + 0.6 * q * q * q * q), c.a) * 0.75; }
  return vec4f(c.rgb * m, c.a * m);
}

// ---- close up: each grain is a small cut stone, traced per pixel ----
const SL = array<vec3f,13>(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), vec3f(0.577, 0.577, 0.577), vec3f(-0.577, 0.577, 0.577), vec3f(0.577, -0.577, 0.577), vec3f(0.577, 0.577, -0.577),
  vec3f(0.707, 0.707, 0.0), vec3f(0.707, -0.707, 0.0), vec3f(0.707, 0.0, 0.707), vec3f(0.707, 0.0, -0.707), vec3f(0.0, 0.707, 0.707), vec3f(0.0, 0.707, -0.707));
fn cut(k: i32, side: f32, seed: u32) -> f32 { let j = hf(seed + u32(k) * 2u + u32(side > 0.0)); return select(select(0.80, 0.72, k > 2) + 0.24 * j, 0.80 + 0.20 * j, k > 6); }
struct Hit { tn: f32, tf: f32, n: vec3f, m: vec3f };
fn poly(ro: vec3f, rd: vec3f, seed: u32, ns: i32) -> Hit {
  var h: Hit; h.tn = -1e9; h.tf = 1e9;
  for (var k = 0; k < ns; k++) {
    let n = SL[k]; let o = dot(n, ro); var d = dot(n, rd); d = select(d, 1e-5, abs(d) < 1e-5); let s = sign(d);
    let t1 = (-s * cut(k, -s, seed) - o) / d; let t2 = (s * cut(k, s, seed) - o) / d;
    if (t1 > h.tn) { h.tn = t1; h.n = -s * n; } if (t2 < h.tf) { h.tf = t2; h.m = s * n; }
  }
  return h;
}
fn soften(p: vec3f, seed: u32, ns: i32, e: f32) -> vec3f { var s = vec3f(0.0); for (var k = 0; k < ns; k++) { let n = SL[k]; let x = dot(n, p); s += n * sign(x) * pow(sat(abs(x) / cut(k, sign(x), seed)), e); } return normalize(s); }
// the wide soft light a small object sees around the hard lamps
fn fill(r: vec3f) -> vec3f { return G.key.rgb * G.key.w * (0.04 + 0.16 * smoothstep(-0.3, 0.9, dot(r, G.L0.xyz))) + G.rim.rgb * G.rim.w * (0.07 * smoothstep(0.0, 1.0, dot(r, G.L1.xyz)) + 0.07 * smoothstep(0.0, 1.0, dot(r, G.L2.xyz))); }
struct Gem { @location(0) c: vec4f, @builtin(frag_depth) z: f32 };
// Finding out what a stone looks like takes real work, so first mark where the nearest solid ones are: nothing behind them needs any.
@fragment fn core(v: V) -> @builtin(frag_depth) f32 {
  var st1 = G.gem1.y; if (v.id.y == 1u) { st1 = G.gem2.y; } let seed = v.id.x * 31u + 5u; let thin = 0.625 / v.a.x; let R = sqrt(select(0.5184, 0.998, grain(v.id.x).kind == 2u) - thin * thin); if (dot(v.uv, v.uv) > v.a.y) { discard; }          // the largest ball that fits inside it and is solid all the way across
  let s = (v.p.xy * G.res.zw * 2.0 - 1.0) * vec2f(1.0, -1.0); let rdw = normalize(G.camF.xyz + G.camR.xyz * s.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * s.y * 0.5 * G.res.y / G.camPos.w);
  let iq = vec4f(-v.rot.xyz, v.rot.w); let st = vec3f(1.0, mix(1.0, st1, hf(seed + 90u)), 1.0); let ro = qr(iq, (G.camPos.xyz - v.cen.xyz) / v.cen.w) / st; let rd = normalize(qr(iq, rdw) / st);
  let b = dot(ro, rd); let q = b * b - dot(ro, ro) + R * R; if (q <= 0.0) { discard; }
  let cp = G.viewProj * vec4f(v.cen.xyz + qr(v.rot, (ro + rd * (-b - sqrt(q))) * st) * v.cen.w, 1.0); return clamp(cp.z / cp.w, 0.0, 1.0);
}
@fragment fn gem(v: V) -> Gem {
  let front = textureLoad(coreT, vec2i(v.p.xy), 0); if (v.a.y > front || dot(v.uv, v.uv) > v.a.z) { discard; }          // wholly behind a solid one
  var m = Mat(G.grA, G.grB, G.grC, G.gem1); if (v.id.y == 1u) { m = Mat(G.grD, G.grE, G.grF, G.gem2); } let seed = v.id.x * 31u + 5u; let k = grain(v.id.x); let bead = k.kind == 2u;
  let s = (v.p.xy * G.res.zw * 2.0 - 1.0) * vec2f(1.0, -1.0); let rdw = normalize(G.camF.xyz + G.camR.xyz * s.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * s.y * 0.5 * G.res.y / G.camPos.w);
  let iq = vec4f(-v.rot.xyz, v.rot.w); let st = vec3f(1.0, mix(1.0, m.D.y, hf(seed + 90u)), 1.0); let ro = qr(iq, (G.camPos.xyz - v.cen.xyz) / v.cen.w) / st; var rd = qr(iq, rdw) / st; let rl = length(rd); rd /= rl;
  let ns = select(7, 13, m.D.x < 20.0); var h: Hit; var N: vec3f; var pin: vec3f;
  if (bead) { let b = dot(ro, rd); let q = b * b - dot(ro, ro) + 1.0; if (q <= 0.0) { discard; } let sq = sqrt(q); h.tn = -b - sq; h.tf = -b + sq; pin = ro + rd * h.tn; N = pin; }
  else { h = poly(ro, rd, seed, ns); if (h.tn >= h.tf) { discard; } pin = ro + rd * h.tn; N = soften(pin, seed, ns, m.D.x); }
  let edge = sat((h.tf - h.tn) * v.a.x * 0.8); let wp = v.cen.xyz + qr(v.rot, pin * st) * v.cen.w; let cp = G.viewProj * vec4f(wp, 1.0); let zd = clamp(cp.z / cp.w, 0.0, 1.0); if (zd > front) { discard; }
  // fine pits and scratches, only once you are close enough to see them
  let clean = N; let near = smoothstep(14.0, 60.0, v.a.x); if (near > 0.0) { let q = n3(pin * 21.0 + f32(seed & 255u)); let q2 = n3(pin * 6.0 + f32(seed & 127u)); N = normalize(N + ((q.xyx - 0.5) * 0.5 + (q2.xyx - 0.5)) * near * (0.02 + 0.42 * m.A.y)); }
  let Nw = normalize(qr(v.rot, N / st)); let V_ = -rdw; let nv = clamp(dot(Nw, V_), 0.02, 1.0); let sh = v.w.x; let ao = v.w.y;
  var alb = v.base.rgb; if (m.B.x > 0.01) { let fl = film(nv, 0.20 + 0.45 * hf(seed + 70u) + 0.12 * pin.y) * 1.8; alb = mix(alb, fl * (0.35 + 0.65 * alb), m.B.x * 0.8); }
  let f0 = mix(vec3f(0.05 + 0.08 * m.D.z), alb, m.A.x); let fr = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0); let tame = smoothstep(4.0, 36.0, v.a.x); var around = glowAt(wp); around /= 1.0 + tame * 0.8 * lum(around);          // right up close a stone keeps its shading, however hard its neighbours glow
  // light from above reaches the top of a grain, its neighbours darken the bottom
  let cave = ao * mix(0.35, 1.0, sat(0.5 + 0.7 * Nw.y));
  let rr = reflect(rdw, Nw);
  var c = (env(rr, m.A.y * 0.55) * mix(0.4, 1.0, sh) + fill(rr) * mix(0.35, 1.0, sh) + around * 1.5) * fr * cave * 1.05;
  let nl = max(dot(Nw, G.L0.xyz), 0.0); let diff = alb * (G.key.rgb * G.key.w * 0.26 * nl * sh + (G.bg1.rgb * 2.0 + G.rim.rgb * G.rim.w * 0.03) * cave + around * 1.2);
  c += diff * (1.0 - 0.8 * m.A.x) * (1.0 - 0.85 * m.D.z);
  if (m.D.z > 0.01 || bead) {                       // clear stones: follow the light in, bounce once, split it on the way out
    let clear = max(m.D.z, select(0.0, 0.75, bead) * (1.0 - m.A.x)); let ior = 1.0 / m.D.w; var dir = refract(rd, select(clean, N, bead), ior); if (dot(dir, dir) < 0.5) { dir = rd; } var q = pin; var path = 0.0; var thr = 1.0; var outc = vec3f(0.0);
    let turns = select(1, 3, v.a.x > 5.0); for (var b = 0; b < turns; b++) {
      var t = 0.0; var ex = vec3f(0.0); if (bead) { t = max(-2.0 * dot(q, dir), 0.0); ex = normalize(q + dir * t); } else { let e = poly(q - dir * 0.001, dir, seed, ns); t = max(e.tf, 0.0); ex = e.m; }
      q += dir * t; path += t; let on = refract(dir, -ex, m.D.w); let tint = pow(max(alb, vec3f(0.03)), vec3f(0.35 + 0.55 * path));
      if (dot(on, on) > 0.5) { let w = normalize(qr(v.rot, on / st)); let sp = normalize(qr(v.rot, (on - ex * 0.09) / st)); let c1 = env(w, 0.03) + fill(w) * 1.3; var c2 = c1; if (v.a.x > 9.0) { c2 = env(sp, 0.03) + fill(sp) * 1.3; } outc += vec3f(c1.r, mix(c1.g, c2.g, 0.5), c2.b) * tint * thr * 1.25; thr *= 0.22; }
      else { thr *= 0.86; }
      dir = reflect(dir, ex);
    }
    outc += alb * around * 0.7; c += outc * (1.0 - fr) * clear * mix(0.45, 1.0, sh) * mix(0.55, 1.0, ao) * 0.8;
  }
  c += v.col.rgb * mix(1.0, 0.30, tame) * (0.35 + 0.65 * pow(1.0 - nv, 1.5) + 0.9 * pow(nv, 6.0) * m.B.y * 0.4);
  c /= 1.0 + tame * 0.22 * lum(c);
  // a hard spark where a facet mirrors a lamp straight at you
  let H = normalize(G.L0.xyz + V_); let H1 = normalize(G.L1.xyz + V_); let sp = pow(max(dot(Nw, H), 0.0), m.A.w * 0.5) * G.key.w * sh + pow(max(dot(Nw, H1), 0.0), m.A.w * 0.5) * G.rim.w; c += mix(vec3f(1.0), alb, m.A.x * 0.7) * sp * m.A.z * (0.9 + 1.4 * v.w.w);
  c = hush(c, wp); var o: Gem; o.z = zd; let a = edge * v.col.a; o.c = vec4f(c * a, a); return o;
}
`;
