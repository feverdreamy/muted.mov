// The Clockwork: a planetary gear train that really meshes, locked to the beat. A ring of forty-eight pistons is the
// spectrum. Gold pours from the armillary's core, rides the turning gears, and falls through their teeth.
const NS = 24, NP = 18, NR = 60;
const map = /* wgsl */`
const MO = 0.04; const RS = 0.48; const RP = 0.36; const RC = 0.84; const RR = 1.20; const GY = 0.60; const GH = 0.030; const PR = 1.625; const CY = vec3f(0.0, 1.50, 0.0);
var<private> mid: i32;                              // which part the last call to map() found nearest
fn tooth(r: f32, a: f32, N: f32, R: f32, s: f32) -> f32 {
  let pitch = TAU / N; let b = (fract(a / pitch + 0.5) - 0.5) * pitch; let h = s * (r - R); let w = 0.0295 - h * 0.36;
  return min(h + MO * 1.12, max((abs(sin(b)) * r - w) * 0.94, h - MO * 0.92));
}
fn slab(d: f32, y: f32, h: f32) -> f32 { let q = vec2f(d + 0.004, abs(y) - h + 0.004); return min(max(q.x, q.y), 0.0) + length(max(q, vec2f(0.0))) - 0.004; }
fn fold(a: f32, n: f32) -> f32 { let s = TAU / n; return (fract(a / s + 0.5) - 0.5) * s; }
fn bandOf(n: f32) -> f32 { return 2.0 * min(n, 47.0 - n) / 47.0; }
fn lift(n: f32) -> f32 { return aux[u32(n)].x; }        // worked out once a frame, below: how high piston n stands, its note, the beat as it goes by
fn cyc() -> vec3f { return CY + vec3f(0.0, 0.86 * big(), 0.0); }
fn gimR(k: i32) -> f32 { return (0.50 + 0.105 * f32(k)) * (1.0 + 0.50 * big() + 0.05 * G.hits.x); }
fn rise(j: f32) -> f32 { return aux[48u + u32((i32(j) + 60) % 6)].x; }        // j counts from wherever the arms have turned to, so it can be well below nought
fn gim(p: vec3f, k: i32) -> vec3f { let q = p - cyc(); let i = 56u + 3u * u32(k); return vec3f(dot(aux[i].xyz, q), dot(aux[i + 1u].xyz, q), dot(aux[i + 2u].xyz, q)); }
fn take(d: ptr<function,f32>, e: f32, id: i32) { if (e < *d) { *d = e; mid = id; } }
fn map(p: vec3f) -> f32 {
  let r = length(p.xz); let y = p.y - GY; var d = 1e3; mid = 0;
  let up = length(p - cyc()); let ub = gimR(2) + 0.09; if (up < ub + 0.35) {      // a wide margin, or the empty air round a part would cast a shadow of its own
   
    for (var k = 0; k < 3; k++) { let q = gim(p, k); let l = length(q.xz) - gimR(k); let e = abs(vec2f(l, q.y)) - vec2f(0.010, 0.026 - 0.003 * f32(k)); take(&d, length(max(e, vec2f(0.0))) + min(max(e.x, e.y), 0.0) - 0.003, 7); }
    let g = p - cyc(); let g1 = rot2(G.wC.w) * g.xz; let ag = abs(vec3f(g1.x, g.y, g1.y)); let cr = 0.108 + 0.026 * G.hits.x; take(&d, max(dot(ag, vec3f(0.577)), max(max(ag.x + ag.y * 0.618, ag.y + ag.z * 0.618), ag.z + ag.x * 0.618) * 0.8507) - cr, 8);
  } else { d = up - ub; }
  let E = big(); if (y > 1.10 + 0.25 * E) { return min(d, length(vec2f(max(r - 1.80, 0.0), y - 0.74 - 0.25 * E))); }
  if (r > 1.95) { return min(d, length(vec2f(r - 1.765, max(y - 0.74 - 0.25 * E, 0.0)))); } let an = atan2(p.z, p.x);        // out past the rim there is nothing to feel for
  // the train, folded into one sixth
  let c0 = an - G.wA.y; let j = round(c0 / (TAU / 6.0)); let ca = c0 - j * TAU / 6.0; let q = vec2f(cos(ca), sin(ca)) * r; let pc = q - vec2f(RC, 0.0); let pr = length(pc); let pa = atan2(pc.y, pc.x);
  if (r < 1.52 && y > -0.30 && y < 0.30 + 0.80 * E) { let g = y - G.wD.y; let ro = rise(j); let py = g - ro;
    if (E > 0.001 && r > 0.5) { d = min(d, length(vec2f(r * abs(sin(TAU / 12.0 - abs(ca))) + 0.02, max(g - aux[49].y - 0.22, 0.0)))); mid = 0; }       // g: the whole movement jumps a little on a beat. The planet next door may have risen further than this one
    let sa = an - G.wA.x; let sh = fold(sa, 6.0); let hole = length(vec2f(cos(sh), sin(sh)) * r - vec2f(0.27, 0.0)) - 0.082; take(&d, slab(max(tooth(r, sa, 24.0, RS, 1.0), -hole), g, GH), 1);
    let ta = pa - (G.wA.z - G.wA.y); let ph = fold(ta + f32((i32(j) + 60) % 6) * 8.0 * TAU / 18.0, 5.0); let ho = length(vec2f(cos(ph), sin(ph)) * pr - vec2f(0.19, 0.0)) - 0.066; take(&d, slab(max(tooth(pr, ta, 18.0, RP, 1.0), -ho), py, GH), select(2, 3, (i32(j) & 1) == 0)); if (ro > 0.001) { take(&d, slab(pr - 0.030 + 0.010 * smoothstep(ro * 0.35, ro * 0.36, g) + 0.008 * smoothstep(ro * 0.68, ro * 0.69, g), g - ro * 0.5 + 0.06, ro * 0.5 + 0.06), 5); }
    take(&d, slab(max(tooth(r, an - G.wA.w, 60.0, RR, -1.0), r - 1.385), g, GH * 1.25), 4);
    take(&d, slab(pr - 0.062, py - 0.02, 0.055), 5); take(&d, length(vec3f(pc.x, py - 0.078 - 0.035 * E, pc.y)) - 0.044 * (1.0 + 0.7 * E), 6); take(&d, slab(r - 0.10, g - 0.02, 0.075), 5); take(&d, length(vec3f(p.x, max(g - 0.095, 0.0), p.z)) - 0.070, 6);
    let arm = max(abs(q.y) - 0.045 - 0.03 * sat(1.0 - r / RC), q.x - RC - 0.05); take(&d, slab(arm, g + 0.115, 0.018), 5); take(&d, slab(max(abs(r - 1.04) - 0.03, -1.0), g + 0.115, 0.018), 5);
  } else { take(&d, max(max(-y - 0.20, y - 0.24 - 0.80 * E), r - 1.39), 4); }
  // the piston ring, folded into forty-eighths
  if (r > 1.30) {
    let n = floor(fract(an / TAU + 0.5) * 48.0); let a48 = fold(an + TAU / 96.0, 48.0); let v = vec2f(cos(a48), sin(a48)) * r - vec2f(PR, 0.0); let vr = length(v); let top = lift(n);
    take(&d, slab(max(abs(r - PR) - 0.135, 0.066 - vr), y, 0.040), 9); take(&d, slab(abs(vr - 0.074) - 0.009, y - 0.040, 0.012), 5);
    let h2_ = max(vr - 0.046, max(p.y - top, 0.30 - p.y)); take(&d, h2_ * 0.9, 10); take(&d, slab(vr - 0.060, p.y - top, 0.016), 11);
    if (y > 0.05) { let i = u32(n); let hi = max(aux[(i + 47u) % 48u].x, aux[(i + 1u) % 48u].x) + 0.02; d = min(d, length(vec2f(r * sin(TAU / 96.0 - abs(a48)) + 0.040, max(p.y - hi, 0.0)))); }       // the piston next door may stand taller: never step past it, nor past the tallest of all
    d = min(d, length(vec2f(r * sin(TAU / 96.0 - abs(a48)) + 0.146, max(p.y - aux[48].y - 0.02, 0.0))));
    let l12 = fold(an, 12.0); take(&d, max(length(vec2f(cos(l12), sin(l12)) * r - vec2f(PR, 0.0)) - 0.016 - 0.03 * exp(-max(p.y, 0.0) * 14.0), p.y - GY), 5);
  } else { d = min(d, min(PR - 0.065 - r, length(vec2f(PR - 0.135 - r, max(abs(y) - 0.055, 0.0))))); }
  let st = 0.040 + 0.16 * exp(-max(p.y, 0.0) * 9.0) + 0.018 * exp(-pow((p.y - 0.30) * 18.0, 2.0)); take(&d, max(r - st, p.y - GY) * 0.8, 5); return d;
}
fn surf(p: vec3f, n0: vec3f) -> Surf {
  var s: Surf; let dd = map(p); let id = mid; var n = n0; let r = length(p.xz); let an = atan2(p.z, p.x); let y = p.y - GY; s.glow = vec3f(0.0); s.film = 0.0; s.sss = 0.0; s.glit = 0.25; s.metal = 1.0; s.rough = 0.24; let warm = mix(vec3f(0.95, 0.74, 0.44), ramp(0.62), 0.45); let rc = ramp(0.35); let cool = mix(mix(vec3f(0.56, 0.58, 0.62), rc, 0.16), rc * vec3f(0.80, 0.55, 0.75), 0.96 * sat(1.5 - 7.0 * rc.g / max(rc.r, 0.001))); /* a truly red palette dyes the steel itself; the others keep it silver */ s.alb = warm * 0.80;
  let top = smoothstep(0.7, 0.95, abs(n.y)); let k0 = kicked(r * 0.42); let v = G.hits.w; let see = normalize(G.camPos.xyz - p); let fp = length(G.camPos.xyz - p) / G.camPos.w; let w = max(0.0022, fp * 0.95);         // fp: the size of one pixel out here, so fine cuts melt away instead of shimmering
  if ((id <= 4 && id >= 1) || id == 9) {
    var c = vec2f(0.0); var R = RS; var spin = G.wA.x; if (id == 2 || id == 3) { let j = round((an - G.wA.y) / (TAU / 6.0)); let a = G.wA.y + j * TAU / 6.0; c = vec2f(cos(a), sin(a)) * RC; R = RP; spin = G.wA.z; } if (id == 4) { R = 1.29; spin = G.wA.w; } if (id == 9) { spin = 0.0; } let q = p.xz - c; let l = length(q); let t = q / max(l, 1e-4);
    // turned on a lathe: the fine grooves spread every lamp into two bright fans, and those sweep round as the wheel turns under them
    let H = normalize(G.L0.xyz + see); let lean = clamp(dot(H.xz, t) / max(H.y, 0.2), -0.9, 0.9); let ray_ = rot2(-spin) * t; let st = n3(vec3f(ray_.x * 23.0, 0.31 + 0.2 * f32(id), ray_.y * 23.0)).w - 0.5;
    let br = 0.45 * (vnoise(vec2f(l * 900.0, 3.0)) - 0.5) * sat(1.6 - fp * 1500.0) + 0.65 * (vnoise(vec2f(l * 2700.0, 5.0)) - 0.5) * sat(1.6 - fp * 4000.0) + 0.14 * (vnoise(vec2f(l * 260.0, 9.0)) - 0.5) * sat(1.6 - fp * 420.0); n = normalize(n + (vec3f(t.x, 0.0, t.y) * (lean * 0.80 * n.y + br * 0.13) + vec3f(-t.y, 0.0, t.x) * st * mix(0.030, 0.090, smoothstep(0.0004, 0.0016, fp))) * top);
    s.alb = select(select(warm * 0.92, cool * 0.80, id == 3), warm * vec3f(1.0, 0.59, 0.46) * 0.90, id == 2); if (id == 4) { s.alb = cool * 0.38; s.rough = 0.28; } if (id == 9) { s.alb = cool * 0.40; s.rough = 0.26; }
    var ln = 0.0;
    if (id == 9) {                                  // gold thread either side of the pistons, and a dial cut into the rim that lights as the beat goes round it
      ln = smoothstep(w, 0.0, abs(abs(r - PR) - 0.112)) * top; s.glow = ramp(0.7) * ln * (0.08 + 1.5 * k0 * k0);
      let z = 1.0 - abs(an) / PI; let tk = max(smoothstep(w, 0.0, abs(fold(an, 240.0)) * r) * step(abs(y - 0.010), 0.011), smoothstep(w * 1.3, 0.0, abs(fold(an, 48.0)) * r) * step(abs(y), 0.021)) * step(PR, r) * (1.0 - top); let b = heard(z, 0.0); let k = kicked(0.04 + 0.30 * z);
      s.glow += ramp(0.15 + 0.75 * z) * tk * (0.16 + 1.7 * b * b + 1.6 * k * k) * (0.3 + 0.7 * v); s.alb *= 1.0 - 0.6 * max(ln, tk);
    } else {                                        // engraved rings and graduations that light as each beat passes outward
      if (id == 4) { ln = smoothstep(w, 0.0, abs(l - 1.335)); let g = abs(fold(an - G.wA.w, 120.0)) * l; ln = max(ln, smoothstep(w, 0.0, g) * step(1.335, l) * step(l, 1.365)); } else { ln = max(smoothstep(w, 0.0, abs(l - R * 0.86)), smoothstep(w, 0.0, abs(l - R * 0.83))); if (id == 1) { ln = max(ln, smoothstep(w, 0.0, abs(l - R * 0.34))); } }
      ln *= top; let b = heard(sat(abs(an) / PI), r * 0.42); n = normalize(mix(n, n + vec3f(t.x, 0.0, t.y) * 0.4, ln)); s.glow = ramp(0.55 + 0.3 * r / 1.4) * ln * (0.10 + 2.4 * k0 * k0 + 1.6 * b * b) * (0.3 + 0.7 * v); s.alb *= 1.0 - 0.6 * ln;
      if (id < 3) { s.glow += warm * vec3f(1.0, 0.52, 0.22) * G.key.w * 0.012 * top; }       // gold stays warm in its own shadow, whatever colour the lamps behind it are
    }
  } else if (id == 5) { s.alb = warm * 0.80; s.rough = 0.14; }
  else if (id == 6) { let c = ramp(select(0.42 + 0.09 * f32((i32(round((an - G.wA.y) / (TAU / 6.0))) + 60) % 6), 0.70, r < 0.2)); s.metal = 0.0; s.rough = 0.03; s.alb = c * 0.25; s.glow = c * (0.05 + 0.5 * big() + 1.1 * k0 * k0 + 0.4 * G.bands.x * G.bands.x) * (0.35 + 0.65 * pow(max(dot(n, see), 0.0), 2.0)); }
  else if (id == 7) { s.alb = warm * 0.98; s.rough = 0.11; for (var k = 0; k < 3; k++) { let u = gim(p, k); let l = length(u.xz); if (abs(l - gimR(k)) < 0.02 && abs(u.y) < 0.032) { let a = atan2(u.z, u.x); let tick = smoothstep(w, 0.0, abs(fold(a, 72.0)) * l) * step(0.004, u.y) * step(u.y, 0.019); let b = heard(sat(abs(a) / PI), 0.15 * f32(k)); s.glow = ramp(0.5 + 0.2 * f32(k)) * tick * (0.12 + 2.6 * b * b); } } }
  else if (id == 8) { let c = ramp(0.58); s.metal = 0.0; s.rough = 0.02; s.alb = c * 0.2; s.film = 0.5; let f = pow(1.0 - max(dot(n, see), 0.0), 2.0); let fa = n3((p - cyc()) * 16.0 + n * 3.0); s.glow = c * (0.18 + 0.9 * G.bands.x + 1.9 * G.hits.x) * (0.22 + 0.78 * f) * (0.5 + 1.1 * fa.w); }
  else { let m = floor(fract(an / TAU + 0.5) * 48.0); let A = aux[u32(m)]; let b = A.y; let c = ramp(0.15 + 0.75 * bandOf(m)); if (id == 10) { s.alb = vec3f(0.78, 0.79, 0.82); s.rough = 0.07; s.glow = c * 0.25 * b * b * smoothstep(0.25, 0.0, A.x - p.y); }
    else { let a48 = fold(an + TAU / 96.0, 48.0); let vr = length(vec2f(cos(a48), sin(a48)) * r - vec2f(PR, 0.0)); let ring = smoothstep(w * 1.6, 0.0, abs(vr - 0.046)); s.metal = 0.3; s.alb = c * 0.35 * (1.0 - 0.7 * ring); s.rough = 0.08; s.glow = c * ((0.04 + 1.5 * b * b + 0.5 * A.z * A.z) * (0.30 + 0.70 * smoothstep(0.010, 0.060, vr)) + ring * (0.10 + 2.6 * b * b)); } }
  if (id != 7 && id != 8) { s.alb *= 1.0 - 0.7 * smoothstep(0.3, 0.9, -n0.y); } if (id == 5 && r < 0.3 && y < -0.13) { s.alb *= 0.30; }       // no lamp reaches under the deck
  if (p.y < -0.001) { s.alb *= 0.03; s.glow *= 0.0; }          // legs go down into black water
  s.n = n; return s;
}
fn sky(d0: vec3f) -> vec3f {                        // the heavens as a dial: black, a few sharp stars, and fine lines of light that keep the time
  let a = G.time.x * 0.006; let xz = rot2(a) * d0.xz; let d = vec3f(xz.x, d0.y, xz.y); var c = mix(G.bg1.rgb * 0.08, G.bg0.rgb * 0.40, smoothstep(0.0, 0.5, abs(d.y)));
  for (var k = 0; k < 2; k++) { let s = 90.0 + 100.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.5) * step(0.965, r.z) * smoothstep(0.10, 0.0, f) * (0.3 + 1.6 * r.x * r.x) * (0.5 + ear[u32(r.y * 47.0)] * 1.5); }
  let el = asin(clamp(d.y, -1.0, 1.0)); let az = atan2(d.z, d.x); let w = max(0.0009, 1.1 / G.camPos.w); for (var k = 0; k < 4; k++) { let e0 = 0.24 + 0.24 * f32(k); let x = az + a * (4.0 + 3.0 * f32(k)) * select(1.0, -1.0, (k & 1) == 1); let N = 72.0 - 12.0 * f32(k); let b = heard(f32(k) / 4.0 + 0.2 * abs(az) / PI, 0.1 * f32(k)); let rr = smoothstep(w, 0.0, abs(el - e0)); let up = el - e0;
    let tk = max(smoothstep(w, 0.0, abs(fold(x, N)) * cos(el)) * step(up, 0.026), smoothstep(w, 0.0, abs(fold(x, N * 5.0)) * cos(el)) * step(up, 0.010) * 0.6) * step(0.0, up); c += ramp(0.45 + 0.13 * f32(k)) * max(rr, tk) * (0.05 + 0.55 * b * b); }
  return c;
}
`;
const step = /* wgsl */`
fn turn(p: vec3f, own: f32) -> vec3f {                        // how fast the metal under this point is moving. No two grains leave it alike, or a hard hit would throw them up as one flat sheet
  let r = length(p.xz); let an = atan2(p.z, p.x); let q = vec2f(-p.z, p.x); if (r > 1.40) { return vec3f(0.0); } let up = min(G.wD.z, 0.75) * (0.25 + 0.75 * own * own); let j = round((an - G.wA.y) / (TAU / 6.0)); let a = G.wA.y + j * TAU / 6.0; let c = vec2f(cos(a), sin(a)) * RC; let l = p.xz - c;
  if (length(l) < RP + 0.03) { let v = vec2f(-c.y, c.x) * G.wB.y + vec2f(-l.y, l.x) * G.wB.z; return vec3f(v.x, up, v.y); } let w = q * select(G.wB.w, G.wB.x, r < 0.7); return vec3f(w.x, up, w.y);
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let u = hf(i * 5u + 21u); let h = hf(i * 5u + 22u); let h1 = hf(i * 5u + 23u); let h2_ = hf(i * 5u + 24u); let kick = G.drive.y; let g = 2.7 * G.phys.x / 3.4; let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec); let f = ear[min(47u, u32(k.h * 48.0))]; let beat = f * f;
  (*o).ct = 0.55 + (hf(i * 7u + 10u) - 0.5) * C.y; (*o).glow = (0.10 + B.y) * (0.04 + 0.7 * beat);
  if (k.kind == 3u || u > 0.975) { (*p).vel = mix((*p).vel, curl((*p).pos * 0.6 + f32(i % 5u), t * 0.1) * 0.06, 1.0 - exp(-dt)); (*p).pos += (*p).vel * dt; if (first || length((*p).pos.xz) > 4.6 || (*p).pos.y < 0.0 || (*p).pos.y > 4.4) { let e = vec3f(R.x + R2.x, R.y + R2.y, R.z + R2.z) - 1.0; let c = 1.0 + 0.5 * dot(e, e); (*p).pos = vec3f(e.x * 3.6 * c, 0.05 + abs(e.y) * 3.3 * c, e.z * 3.6 * c); (*p).age = 0.0; } (*o).ct = h; (*o).glow = 0.3 * beat; (*o).size = 1.0 - big() * sat(1.3 - 4.0 * beat); return; }       // while the machine blazes, the motes whose note is silent bow out, or they would pepper it with black dots
  if (u > 0.76) {                                   // rings of light in the armillary: each lane is a note
    let ki = i32(h * 2.9999); let b = heard(h1, 0.0); let R0 = gimR(ki) - 0.047 - 0.026 * big() + 0.030 * (1.0 + 2.8 * big()) * (h1 - 0.5); let w = (0.35 + 0.9 * G.hits.w) * select(1.0, -1.0, ki == 1) / R0; let a = h2_ * TAU + t * 0.30 * select(1.0, -1.0, ki == 1) + G.wD.x * select(1.0, -1.0, ki == 1) * (1.0 + 0.3 * h1); let ou = b * b * 0.055 * sin(a * (3.0 + 2.0 * f32(ki)) + t * 2.0) + (hf(i * 5u + 25u) - 0.5) * (0.010 + 0.032 * G.hits.w);
    let gi = 56u + 3u * u32(ki); let to = cyc() + aux[gi].xyz * cos(a) * R0 + aux[gi + 1u].xyz * ou + aux[gi + 2u].xyz * sin(a) * R0;
    if (first) { (*p).pos = to; } let hold = 1.0 - (*p).heat; let nv = (to - (*p).pos) * (9.0 + 25.0 * hold); (*p).vel = mix((*p).vel, nv, 1.0 - exp(-dt * (12.0 + 60.0 * hold)));       // they ride the metal, however hard it is kicked
    if (G.drive.z > 0.0) { (*p).vel += normalize(to - cyc()) * G.drive.z * 2.2 * R.x; (*p).heat = 1.0; } (*p).pos += (*p).vel * dt; (*o).ct = 0.25 + 0.6 * h1 + 0.15 * b; (*o).glow = (0.25 + B.y) * (0.10 + (1.5 - 0.95 * big()) * b * b + 0.8 * (*p).heat + 0.08 * big()); (*o).size = 0.9; return;
  }
  if (u > 0.50) {                                   // on the pistons: forty-eight fountains
    let n = floor(h * 47.9999); let a = (n + 0.5) / 48.0 * TAU - PI; let ax = vec2f(cos(a), sin(a)) * PR; let A = aux[u32(n)]; let tp = A.x + 0.018; let b = A.y;
    if (first || (*p).pos.y < 0.02 || (*p).age > 9.0 + 9.0 * h1) { let e = 0.056 * sqrt(R.x); let q = R.y * TAU; (*p).pos = vec3f(ax.x + cos(q) * e, tp + k.r + 0.03 * R.z * R.z, ax.y + sin(q) * e); (*p).vel = vec3f(0.0); (*p).age = 0.0; }
    let l = (*p).pos.xz - ax; let e = length(l); if (e < 0.060 && (*p).pos.y <= tp + k.r + 0.002 * min(G.clock.w * 60.0, 1.0) && (*p).pos.y > tp - 0.12) { (*p).pos.y = tp + k.r; (*p).vel = vec3f((*p).vel.x * 0.7, 0.0, (*p).vel.z * 0.7); let s = max(b, A.z); if (s > 0.12 && R.x < dt * (2.0 + 26.0 * s * s)) { let H = 0.02 + s * s * (0.27 + 0.10 * big()) * -log(1.0 - 0.975 * R.y) * exp(-e * e * 210.0); (*p).vel = vec3f(0.0, sqrt(2.0 * g * H), 0.0) + vec3f(D.x, 0.0, D.z) * (0.008 + 0.050 * R.z * R.z * s) + vec3f(l.x, 0.0, l.y) * 0.7 * R.w * R.w; (*p).heat = s; } } else { (*p).vel.y -= g * dt; if ((*p).pos.y > tp) { (*p).vel -= vec3f(l.x, 0.0, l.y) * dt * 4.5 * step(h1, 0.85); } if (R2.x < dt * 8.0 && (*p).pos.y < 0.5) { (*p).vel += D * 0.03; } }       // a plume, not a box: the middle flies highest and the edges spill
    (*p).pos += (*p).vel * dt; (*o).ct = 0.15 + 0.75 * bandOf(n) + (hf(i * 7u + 10u) - 0.5) * 0.14 + 0.1 * (*p).heat; (*o).glow = (0.16 + B.y) * (0.06 + 1.3 * (*p).heat * (*p).heat) * (1.0 + 0.8 * big()); return;
  }
  // the pour: down from the core, round on the gears, through the teeth, into the water
  let r = length((*p).pos.xz); let y = (*p).pos.y;
  if (first) { let a = h1 * TAU; if (h < 0.22) { (*p).pos = vec3f(cos(a) * 0.015, mix(0.72, 1.36, R.x), sin(a) * 0.015); (*p).vel = vec3f(0.0, -1.6, 0.0); } else if (h < 0.70) { let e = 1.15 * sqrt(R.y); (*p).pos = vec3f(cos(a) * e, GY + 0.05 + 0.1 * R.x, sin(a) * e); } else { let e = 2.0 * sqrt(R.y); (*p).pos = vec3f(cos(a) * e, 0.01, sin(a) * e); } (*p).age = 8.0 * R.w; }
  var again = (*p).age > 26.0 + 20.0 * h; let dir = (*p).pos.xz / (r + 1e-4);
  if (y > 0.013) {
    (*p).vel.y -= g * dt; (*p).vel += curl((*p).pos * 3.0, t * 0.5) * 0.05 * dt;
    if (y > 0.40 && y < 0.80 + 0.75 * big() && r < 1.75) {
      let d = map((*p).pos); if (d < k.r + 0.001) {
        let n = slope((*p).pos); let vs = turn((*p).pos, hf(i * 7u + 12u)); (*p).pos += n * (k.r + 0.001 - d); var v = (*p).vel - vs; let vn = dot(v, n); if (vn < 0.0) { v -= n * vn * 1.18; } let m = 1.0 - exp(-dt * 11.0);
        if (n.y > 0.7) { let slide = vec3f(dir.x, 0.0, dir.y) * (0.07 + 0.26 * G.drive.x) * (0.4 + 1.2 * h1); v = mix(v, slide, vec3f(m, 0.0, m)); if (R.x < dt * 16.0 * G.drive.x) { v.y += (0.12 + 0.55 * R.y * R.y) * G.drive.x; } if (kick > 0.05 && R.z < 0.5) { v.y += kick * (0.20 + 1.0 * R.w * R.w) * 0.6; (*p).heat = 1.0; } } (*p).vel = v + vs;
      }
    } else if (r < 0.10 && y < 0.40) { let d = map((*p).pos); if (d < k.r) { (*p).pos += vec3f(dir.x, 0.0, dir.y) * (k.r - d); } }
    if (G.drive.z > 0.0) { (*p).vel += (vec3f(dir.x, 1.3, dir.y) + D * 0.6) * G.drive.z * R.y * 1.3; (*p).heat = 1.0; }
    (*p).pos += (*p).vel * dt;
  } else {
    let q = (*p).pos.xz / G.plate.y; let F = textureSampleLevel(fieldT, samp, q / (2.0 * DOM) + 0.5, 0.0); let M = textureSampleLevel(modeT, samp, q / (2.0 * DOM) + 0.5, 0.0); let node = -(M.x - (h1 - 0.5) * 0.34) * M.yz / (dot(M.yz, M.yz) + 1.5);
    if ((*p).vel.y < -0.6 && R.x < 0.25) { (*p).vel = vec3f(D.x * 0.2, 0.4 + 0.8 * R.y, D.z * 0.2); (*p).pos.y = 0.015; (*p).heat = 1.0; } else { let w = (node * (0.6 + 1.7 * G.drive.x) + dir * 0.03) * G.plate.y; let m = 1.0 - exp(-dt * 6.0); (*p).vel = vec3f(mix((*p).vel.x, w.x, m), 0.0, mix((*p).vel.z, w.y, m)); (*p).pos.y = F.x * G.plate.y + k.r * 0.6; } (*p).pos += (*p).vel * dt; if (R2.y < dt * 0.10) { again = true; }
  }
  if (again || (*p).pos.y < -0.3 || (r > 2.12 && y < 0.02) || r > 3.0) { let a = R.x * TAU; let e = 0.020 * sqrt(R.y); (*p).pos = cyc() + vec3f(cos(a) * e, -0.125, sin(a) * e); let pr_ = big() * 0.6; if (R2.x < pr_) { let j = floor(R2.y * 5.999); let a2 = G.wA.y + j * TAU / 6.0; (*p).pos = vec3f(cos(a2) * RC + D.x * 0.05, GY + rise(j) + 0.26, sin(a2) * RC + D.z * 0.05); } (*p).vel = vec3f(-sin(a) * 0.05, -0.15 - 0.2 * R.z, cos(a) * 0.05) + D * 0.012; (*p).age = 0.2; (*p).heat = 0.8; }
  (*o).ct = 0.62 + (hf(i * 7u + 10u) - 0.5) * C.y + 0.12 * (*p).heat; (*o).glow = (0.10 + B.y) * (0.05 + 0.6 * beat) + 0.7 * (*p).heat * (*p).heat;
}
`;
const prep = /* wgsl */`
@compute @workgroup_size(1) fn main() {             // 48 pistons, 6 planets, 3 rings: the same for every ray, so once is enough
  let E = G.gmix.y; var tall = 0.0; var far_up = 0.0;
  for (var i = 0u; i < 48u; i++) { let z = 2.0 * f32(min(i, 47u - i)) / 47.0; let b = heard(z, 0.0); let k = kicked(0.03 + 0.30 * z); aux[i] = vec4f(0.65 + min(0.55 * b * b * (0.4 + 0.6 * b) + 0.24 * k * k * (1.0 - 0.45 * z), 0.66), b, k, z); tall = max(tall, aux[i].x); }       // on a beat a ripple of punches runs round from the deep end to the high end
  for (var i = 0u; i < 6u; i++) { let n = f32(i); let x = sat(E * 1.6 - 0.10 * n); aux[48u + i] = vec4f(x * x * (3.0 - 2.0 * x) * (0.12 + 0.105 * n), 0.0, 0.0, 0.0); far_up = max(far_up, aux[48u + i].x); }
  aux[48].y = tall; aux[49].y = far_up;
  for (var i = 0u; i < 3u; i++) { let A = G.wC[i]; let B = 0.5 + 1.05 * f32(i) + 0.3 * A; let c = cos(B); let s = sin(B); let e = cos(A); let f = sin(A); let o = 56u + 3u * i; aux[o] = vec4f(c, 0.0, -s, 0.0); aux[o + 1u] = vec4f(-f * s, e, -f * c, 0.0); aux[o + 2u] = vec4f(e * s, f, e * c, 0.0); }
}
`;
const TAU = Math.PI * 2, wrap = a => a - Math.floor(a / TAU) * TAU;
export default {
  id: 5, key: 'engine', label: 'The Clockwork', map, step, prep, prepN: 1, floor: 2.2, far: 14, amount: 1,
  place: { big: [0.65, 1.0, 0.07], bigFov: 31, bigDist: 7.15, bigAt: [0, 1.70, 0], c: [0, 0.95, 0], size: 1.75, floor: 0.06, near: [0.62, 0.735, 0.0], views: { front: { tgt: [0, 1.05, 0], dist: 6.5 }, angle: { tgt: [0, 0.88, 0], dist: 5.9 }, low: { tgt: [0, 1.10, 0], dist: 3.0 }, top: { tgt: [0, 0.6, 0], dist: 8.6 }, close: { tgt: [0.48, 0.63, 0], pitch: 0.55, dist: 0.62 } } },
  shots: [
    { name: 'whole', pitch: [0.22, 0.38], dist: [4.2, 4.7], fov: 38, blur: 0, w: 3 }, { name: 'dial', pitch: [1.05, 1.35], dist: [5.9, 6.3], fov: 36, blur: 0, y: -0.30, w: 2 }, { name: 'teeth', pitch: [0.34, 0.5], dist: [0.8, 1.05], fov: 36, blur: 0.35, r: 0.55, y: -0.28, w: 2 },
    { name: 'pistons', pitch: [0.10, 0.20], dist: [1.5, 1.9], fov: 40, blur: 0.25, r: 1.1, y: -0.05, w: 2 }, { name: 'core', pitch: [0.0, 0.2], dist: [2.0, 2.3], fov: 38, blur: 0.15, y: 0.52, w: 1 },
  ],
  across: { 'the row': 3, teeth: 3, 'the heart': 3 },
  films: [
    { name: 'arrival', role: 'wide', secs: 14, w: 3, big: 0.05, a: { pitch: 0.07, dist: 6.0, fov: 34, blur: 0, at: [0, 1.0, 0] }, b: { pitch: 0.44, dist: 4.9, fov: 34, blur: 0, at: [0, 0.98, 0], turn: 0.7 } },
    { name: 'the dial', role: 'wide', secs: 13, w: 2.5, big: 1, a: { pitch: 1.5708, dist: 8.4, fov: 28, blur: 0, at: [0, 0.6, 0] }, b: { pitch: 1.5708, dist: 7.7, fov: 28, blur: 0, at: [0, 0.6, 0], turn: 0.35 } },
    { name: 'from the water', role: 'wide', secs: 13, w: 2, big: 0.01, a: { pitch: -0.25, dist: 4.9, fov: 36, blur: 0, at: [0, 1.33, 0] }, b: { pitch: -0.12, dist: 4.4, fov: 36, blur: 0, at: [0, 1.13, 0], turn: 0.55 } },
    { name: 'movement', role: 'wide', secs: 13, w: 2, big: 0.01, a: { pitch: 0.95, dist: 4.0, fov: 38, blur: 0, at: [0.3, 0.95, 0.3] }, b: { pitch: 0.62, dist: 3.7, fov: 38, blur: 0, at: [-0.2, 1.05, 0.2], turn: 0.6 } },
    { name: 'the row', role: 'close', secs: 12, w: 2, a: { pitch: 0.14, dist: 1.35, fov: 36, blur: 0.15, at: [-0.55, 0.82, 1.35] }, b: { pitch: 0.24, dist: 1.25, fov: 36, blur: 0.15, at: [0.50, 0.80, 1.35], turn: 0.2 } },
    { name: 'teeth', role: 'close', secs: 11, w: 2, a: { pitch: 0.62, dist: 0.95, fov: 32, blur: 0.25, at: [0.10, 0.64, 0.66] }, b: { pitch: 0.44, dist: 0.62, fov: 32, blur: 0.35, at: [-0.10, 0.64, 0.60], turn: 0.5 } },
    { name: 'the heart', role: 'close', secs: 12, w: 2, a: { pitch: 0.02, dist: 2.5, fov: 36, blur: 0, at: [0, 1.46, 0] }, b: { pitch: 0.28, dist: 2.05, fov: 36, blur: 0, at: [0, 1.50, 0], turn: 0.8 } },
    { name: 'the pour', role: 'close', secs: 12, w: 1.5, a: { pitch: 0.10, dist: 1.38, fov: 44, blur: 0.1, at: [0, 1.0, 0] }, b: { pitch: 0.24, dist: 1.05, fov: 44, blur: 0.1, at: [0, 0.80, 0], turn: 0.5 } },
    { name: 'orrery', role: 'wide', secs: 14, w: 0, big: 3, a: { pitch: 0.03, dist: 6.6, fov: 34, blur: 0, at: [0, 1.72, 0] }, b: { pitch: 0.26, dist: 6.6, fov: 35, blur: 0, at: [0, 1.62, 0], turn: 0.8 } },
    { name: 'above it all', role: 'wide', secs: 13, w: 0, big: 1.5, a: { pitch: 1.0, dist: 6.6, fov: 36, blur: 0, at: [0, 1.40, 0] }, b: { pitch: 0.48, dist: 6.4, fov: 36, blur: 0, at: [0, 1.60, 0], turn: 0.7 } },
  ],
  tick(app, dt, f, E, m) {
    // one tooth per beat, arriving with a small mechanical overshoot
    if (m.s === undefined) Object.assign(m, { s: 0, v: 0, to: 0, c: 0, g: [0.4, 1.3, 2.2], gv: 0, z: 0, o: 0, h: 0, hv: 0 }); const live = 1 - f.idle, K = Math.max(E.kick, 0.55 * E.snare, 0.9 * E.hit ** 1.7);
    if (K > 0.25) { m.to += TAU / NS * (0.6 + 1.2 * K); m.gv += 1.9 * K; m.hv += 2.3 * K * K; } if (E.drop) m.to += TAU * 0.5; m.to += dt * (0.02 + 0.16 * f.level * live + 0.9 * app.big.v);
    const st = Math.max(1, Math.ceil(dt / 0.004)), h = dt / st; for (let i = 0; i < st; i++) { m.v += ((m.to - m.s) * 420 - m.v * 26) * h; m.s += m.v * h; m.hv -= (900 * m.h + 20 * m.hv) * h; m.h += m.hv * h; } m.gv *= Math.exp(-dt / 0.32); const wc = -0.22 * m.v; m.c += wc * dt;
    const th = m.s, ph = m.c, tp = ph + Math.PI - (Math.PI - NS * (ph - th)) / NP, tr = ph - (NP * (ph - tp) + Math.PI) / NR, wp = wc + NS * (wc - m.v) / NP, wr = wc - NP * (wc - wp) / NR;
    const go = dt * (0.10 + 0.45 * f.energy * f.level + m.gv); m.g[0] += go * 0.9; m.g[1] -= go * 0.7; m.g[2] += go * 0.5; m.z += dt * (0.3 + 1.6 * f.bass); m.o += dt * 1.1 * f.level * live;
    m.n = (m.n || 0) + dt * (3 + 16 * f.level); while (m.n > 1) { m.n--; if (app.drops.length < 7) { const a = Math.random() * 6.283, r = 0.28 + Math.random() * 0.3; app.drops.push([Math.cos(a) * r, Math.sin(a) * r, 0.016, -0.5 * f.level]); } }
    const tint = app.cur.rim; return { water: 0, clear: 16, deep: [0.0012, 0.0015, 0.0024], sky: 0.2, vbox: [0, 1.0, 0, 1.85], fog: [0.022, 1.5, 0, 0.8], fogC: [0.0005, 0.0005, 0.0008, 0.018], swell: 0.3, powder: 0.03, bright: 0.050 * (1 + 0.7 * app.big.v), rim: 0.45 - 0.2 * Math.max(0, tint[1] - tint[0]), key: 1 + 0.3 * app.big.v, wave: { from: [0, 1.5, 0], out: [0, -0.5, 0], speed: 3.4, throw: 0.045, light: 0.35, reach: 2.4 }, wA: [wrap(th), wrap(ph), wrap(tp), wrap(tr)], wB: [m.v, wc, wp, wr], wC: [...m.g.map(a => a - Math.floor(a / (TAU * 10)) * TAU * 10), wrap(m.z)], wD: [m.o, Math.max(-0.03, Math.min(0.07, m.h)), m.hv, 0] };
  },
  scenes: [['The Clockwork', 'brass', 'gold', 'diamond', 0.12, 'verdigris'], ['Moon Engine', 'steel', 'silver', 'stardust', 0.3, 'frost'], ['Ruby Movement', 'brass', 'copper', 'ember', 0.2, 'coral']],
};
