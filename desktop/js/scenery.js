// Solid scenery. A world describes itself as one distance function; this file walks rays through it, lights it,
// and lays still or rippling water across the bottom if the world has any. The grains bounce off the very same shapes.
import { COMMON, SHARED, EMIT, NB, HN, HS } from './core.js';

// Nothing solid in it, only light and grains: then there is nothing to feel for, and the card has a far shorter program to prepare.
export const hollow = w => /fn map\(p: vec3f\) -> f32 \{ return 100\.0; \}/.test(w.map);

export const scenery = w => /* wgsl */`${SHARED}
@group(1) @binding(0) var reflT: texture_2d<f32>;
@group(1) @binding(1) var coneT: texture_2d<f32>;
struct Surf { n: vec3f, alb: vec3f, metal: f32, rough: f32, glow: vec3f, glit: f32, film: f32, sss: f32 };
fn far_() -> f32 { return ${(w.far || 24).toFixed(1)} + G.camR.w; }          // how far to look: further when the camera backs away, so nothing is ever cut off
${w.map}
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { var o: V; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.uv = q * 2.0 - 1.0; o.p = vec4f(o.uv, 0.0, 1.0); return o; }
fn ray(uv: vec2f) -> vec3f { return normalize(G.camF.xyz + G.camR.xyz * uv.x * 0.5 * G.res.x / G.camPos.w + G.camU.xyz * uv.y * 0.5 * G.res.y / G.camPos.w); }
fn normal(p: vec3f, e: f32) -> vec3f { let k = vec2f(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e)); }
fn occl(p: vec3f, n: vec3f) -> f32 { var o = 0.0; var a = 1.0; for (var i = 0; i < 5; i++) { let h = 0.012 + 0.07 * f32(i * i) * 0.35; o += max(h - map(p + n * h), 0.0) / h * a; a *= 0.62; } return sat(1.0 - o * 0.42); }
fn lamp(p: vec3f, n: vec3f) -> f32 {                 // soft shadow of the scenery, times the shadow of the grains
  var s = 1.0; var t = 0.02; let L = G.L0.xyz; if (dot(n, L) < -0.1) { return 0.0; }
  for (var i = 0; i < 20; i++) { let d = map(p + n * 0.008 + L * t); s = min(s, 9.0 * d / t); if (s < 0.01) { break; } t += clamp(d, 0.02, 0.35); if (t > 5.0) { break; } }
  return smoothstep(0.0, 1.0, sat(s)) * mix(0.15, 1.0, shade(p + n * 0.05));
}
fn march(ro: vec3f, rd: vec3f, t0: f32, tm: f32, n: i32) -> f32 {
  var t = t0; for (var i = 0; i < n; i++) { let d = map(ro + rd * t); if (d < 0.0005 * t + 0.0001) { return t; } t += d; if (t > tm) { return -1.0; } } return select(-1.0, t, map(ro + rd * t) < 0.02 * t);
}
fn solid(p: vec3f, rd: vec3f, t: f32, full_: bool) -> vec3f {
  let e = max(0.0005, t * 0.8 / G.camPos.w); let s = surf(p, normal(p, e)); let v = -rd; let nv = max(dot(s.n, v), 0.02); let L = G.L0.xyz; let nl = max(dot(s.n, L), 0.0);
  var ao = 1.0; var sh = 0.6; if (full_) { ao = occl(p, s.n); sh = lamp(p, s.n); } let around = glowAt(p + s.n * 0.10);
  var f0 = mix(vec3f(0.045), s.alb, s.metal); if (s.film > 0.0) { f0 = mix(f0, film(nv, 0.25 + 0.4 * n3(p * 1.3).w) * 1.5 * (f0 + 0.12), s.film); } let fr = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - s.rough * 0.8);
  var c = s.alb * (1.0 - s.metal) * (G.key.rgb * G.key.w * 0.24 * nl * sh + (G.bg1.rgb * 1.5 + G.fogC.rgb * 0.6) * ao * (0.6 + 0.4 * s.n.y) + around * 1.25 * ao);
  c += s.alb * s.sss * G.key.rgb * G.key.w * 0.20 * pow(sat(dot(rd, L) * 0.5 + 0.5), 3.0) * mix(0.3, 1.0, sh);
  let R = reflect(rd, s.n); let up = mix(0.25, 1.0, ao); c += mix(env(R, s.rough), sky(R), G.sky1.w) * fr * up * mix(0.55, 1.0, sh) * (1.0 - 0.5 * s.rough);
  c += around * fr * 1.6; c += G.rim.rgb * G.rim.w * 0.10 * ao * (s.alb + 0.04) * (max(dot(s.n, G.L1.xyz), 0.0) + 0.7 * max(dot(s.n, G.L2.xyz), 0.0));
  c += pow(max(dot(s.n, normalize(L + v)), 0.0), mix(900.0, 12.0, sqrt(s.rough))) * G.key.rgb * G.key.w * sh * mix(1.4, 0.05, sqrt(s.rough)) * (fr + 0.05);
  if (full_) { c += glitter(p, s.n, v, t, s.glit) * mix(0.3, 1.0, sh) * ao; }
  return c + s.glow;
}
fn waves(p: vec2f, t: f32) -> vec3f {               // height and slope: the sounding pool in the middle, small wind waves beyond it
  let q = p / G.plate.y; let e = smoothstep(1.0, 0.72, length(q)); var h = vec3f(0.0); if (e > 0.0) { let F = textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0); h = vec3f(F.x * G.plate.y, F.yz) * e; }
  let near_ = 1.0 / (1.0 + t * 0.25); let a = n3(vec3f(p.x * 2.6 + G.time.x * 0.10, G.time.x * 0.16, p.y * 2.6)); let b = n3(vec3f(p.y * 7.0, G.time.x * 0.3, p.x * 7.0 - G.time.x * 0.2));
  return h + vec3f(0.0, (a.xy - 0.5) * 0.07 + (b.xy - 0.5) * 0.045 * near_) * (0.5 + 0.8 * G.hits.w);
}
fn glints(q: vec2f, px: f32) -> f32 {               // points of light on the water, round however near you are, each winking in its own time
  let i = floor(q); let r = h33(vec3f(i, 7.0)); let w = 0.10 + 0.08 * r.z; return smoothstep(w + px, w * 0.4, length(fract(q) - 0.5 - (r.xy - 0.5) * 0.55)) * pow(sat(sin(G.time.x * (1.5 + 4.0 * r.z) + r.x * 60.0)), 3.0) * 1.8 / (1.0 + px * 6.0);
}
fn pool(p: vec3f, rd: vec3f, t: f32, px: vec2f) -> vec3f {
  let W = waves(p.xz, t); let N = normalize(vec3f(-W.y, 1.0, -W.z)); let nv = max(dot(N, -rd), 0.02); let fr = 0.025 + 0.975 * pow(1.0 - nv, 5.0);
  var R = reflect(rd, N); R.y = abs(R.y) + 0.004; R = normalize(R); let hr = march(p + vec3f(0.0, 0.004, 0.0), R, 0.02, 9.0, 34); let h = p + R * hr; var rc = sky(R); if (hr > 0.0) { rc = solid(p + R * hr, R, t + hr, false); }
  let off = vec2f(dot(N - vec3f(0.0, 1.0, 0.0), G.camR.xyz), -dot(N - vec3f(0.0, 1.0, 0.0), G.camU.xyz)); let mr = textureSampleLevel(reflT, samp, clamp(px * G.res.zw + off * 0.22 / (0.6 + 0.35 * t) * smoothstep(vec2f(0.0), vec2f(0.12), min(px * G.res.zw, 1.0 - px * G.res.zw)), vec2f(0.002), vec2f(0.998)), 0.6).rgb;
  let seen = 1.0 - ${w.outside ? `select(0.0, ${w.outside}, hr > 0.0)` : '0.0'};       // grains behind a wall do not show in the water in front of it
  let D = refract(rd, N, 0.75); let hd = march(p - vec3f(0.0, 0.004, 0.0), D, 0.01, 2.4, 18); let dp = select(2.4, hd, hd > 0.0); let around = glowAt(p + vec3f(0.0, 0.05, 0.0));
  var under = G.sky2.rgb * (0.35 + 0.9 * G.hits.w * sat(W.x * 14.0 + 0.3)) + around * (G.sky2.rgb * 3.0 + 0.10) + mix(ramp(0.5 + W.x * 9.0), G.rim.rgb, 0.75) * pow(sat(0.3 + W.x * 16.0), 4.0) * 0.045 * G.sfB.w;
  if (hd > 0.0) { let s = surf(p + D * hd, vec3f(0.0, 1.0, 0.0)); let foc = 1.0 + 2.2 * pow(abs(1.0 - 2.0 * abs(n3(vec3f((p + D * hd).xz * 4.0 + W.yz * 0.8, G.time.x * 0.25)).x - 0.5)), 6.0); under = mix(under, (s.alb * (G.key.rgb * G.key.w * 0.12 * foc + around) + s.glow * 0.7) * (0.4 + G.sky2.rgb * 4.0), exp(-dp * G.sky2.w)); }
  rc = rc / (1.0 + 4.5 * lum(rc)); return under * (1.0 - fr) + (rc * 0.9 + mr * 2.0 * seen) * (fr * 0.95 + 0.05) + pow(max(dot(R, G.L0.xyz), 0.0), 1400.0) * glints(p.xz * 70.0, 70.0 * t / G.camPos.w) * exp(-dot(p.xz, p.xz) * 0.55) * G.key.rgb * G.key.w * 0.40 * shade(p + vec3f(0.0, 0.1, 0.0));
}
@fragment fn cone(v: V) -> @location(0) vec4f {${hollow(w) ? ' return vec4f(1000.0, 0.0, 0.0, 0.0); }' : `
  let rd = ray(v.p.xy * 16.0 / G.res.xy * vec2f(1.0, -1.0) + vec2f(-1.0, 1.0)); let ro = G.camPos.xyz; var t = 0.01; let k = 8.0 * 0.75 / G.camPos.w; for (var i = 0; i < 56; i++) { let d = map(ro + rd * t) - k * t; if (d < 0.0006) { break; } t += d; if (t > far_()) { break; } } return vec4f(max(t - 0.004, 0.005), 0.0, 0.0, 0.0);
}`}
struct O { @location(0) c: vec4f, @builtin(frag_depth) z: f32 };
@fragment fn fs(v: V) -> O {
  let rd = ray(v.uv); let ro = G.camPos.xyz; var o: O; ${hollow(w) ? 'let c = hushSky(sky(rd)); o.z = 1.0;' : `let t0 = textureLoad(coneT, vec2i(v.p.xy / 8.0), 0).x;
  var t = select(march(ro, rd, t0, far_(), 110), -1.0, t0 > far_()); var c: vec3f; var wet = false;
  if (G.sky2.w > 0.0) { let tw = (G.world.w - ro.y) / rd.y; if (tw > 0.0 && (t < 0.0 || tw < t) && tw < far_() * 2.0) { let w = waves((ro + rd * tw).xz, tw); let t2 = (G.world.w + w.x - ro.y) / rd.y; t = select(tw, t2, t2 > 0.0); wet = true; } }
  if (wet) { c = pool(ro + rd * t, rd, t, v.p.xy); c = mix(sky(rd), c, exp(-max(t - far_() * 0.45, 0.0) * 0.22)); } else if (t > 0.0) { c = solid(ro + rd * t, rd, t, true); } else { c = sky(rd); }
  if (t > 0.0) { c = hush(c, ro + rd * min(t, 8.0)); } else { c = hushSky(c); }
  if (t > 0.0) { let q = G.viewProj * vec4f(ro + rd * t, 1.0); o.z = clamp(q.z / q.w, 0.0, 0.999999); } else { o.z = 1.0; }`}
  if (G.world.z < 0.9 && G.world.z < 0.15 + 0.7 * fract(52.9829189 * fract(dot(v.p.xy, vec2f(0.06711056, 0.00583715))))) { o.z = 1.0; }       // not lit yet: grains on their way here fly in front of it, thinning out as it appears
  o.c = vec4f(max(c, vec3f(0.0)) * G.world.z, 1.0); return o;
}
`;

// How the grains of a world move. The world fills in what one grain does in one step.
export const motion = w => /* wgsl */`${SHARED}${EMIT}
struct Surf { n: vec3f, alb: vec3f, metal: f32, rough: f32, glow: vec3f, glit: f32, film: f32, sss: f32 };
struct Out { ct: f32, glow: f32, size: f32, shape: u32 };
var<private> R: vec4f; var<private> R2: vec4f; var<private> D: vec3f;      // fresh random numbers, and a random direction
${w.map}
fn slope(p: vec3f) -> vec3f { let e = 0.004; let k = vec2f(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e)); }
fn pull(q: ptr<function,Particle>, to: vec3f, k: f32, damp: f32, dt: f32) { let a = (to - (*q).pos) * k - (*q).vel * damp; (*q).vel += a * dt; (*q).pos += (*q).vel * dt; }
${w.step}
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x; if (f32(i) >= G.time.w) { return; } var p = P[i]; let k = grain(i); let s = pcg(i ^ (u32(G.time.z) * 2654435u));
  R = vec4f(hf(s), hf(s + 1u), hf(s + 2u), hf(s + 3u)); R2 = vec4f(hf(s + 4u), hf(s + 5u), hf(s + 6u), hf(s + 7u)); let z = 1.0 - 2.0 * hf(s + 8u); let a = hf(s + 9u) * TAU; D = vec3f(sqrt(max(0.0, 1.0 - z * z)) * cos(a), z, sqrt(max(0.0, 1.0 - z * z)) * sin(a));
  var o = Out(0.5, 0.0, 1.0, 0u); p.age = min(p.age + G.time.y, 900.0); p.heat *= exp(-G.time.y * 2.6);
  let first = G.world.y == 0.0 || f32(i) >= G.bend.y; if (first) { p.vel = vec3f(0.0); p.heat = 0.0; }
  step_(i, k, first, &p, &o);
  if (!(length(p.pos) < 60.0) || !(length(p.vel) < 200.0)) { p.pos = vec3f(0.0, -40.0, 0.0); p.vel = vec3f(0.0); p.age = 0.0; o.size = 0.0; }
  emit(i, p, k, o.ct, o.glow, o.size, o.shape);
}
`;

// Things worth working out once per frame instead of at every step of every ray.
export const prep = w => /* wgsl */`${COMMON}
@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(11) var<storage,read> ear: array<f32>;
@group(0) @binding(12) var<storage,read_write> aux: array<vec4f>;
fn past(c: u32, ago: f32) -> f32 { let x = G.clock.x - clamp(ago, 0.0, 4.1) * 60.0; let i = floor(x); let a = u32(i32(i) & ${HN - 1}); let b = u32(i32(i + 1.0) & ${HN - 1}); return mix(ear[${NB}u + a * ${HS}u + c], ear[${NB}u + b * ${HS}u + c], x - i); }
fn heard(band: f32, ago: f32) -> f32 { let x = sat(band) * 47.0; let i = u32(x); return mix(past(i, ago), past(min(i + 1u, 47u), ago), fract(x)); }
fn kicked(ago: f32) -> f32 { return past(48u, ago); }
${w.prep}
`;
