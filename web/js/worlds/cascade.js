// Three singing plates on one stem. Sand dances on each, runs down the creases of its pattern,
// and pours off exactly where they meet the edge, onto the next plate and at last into the pool.
const map = /* wgsl */`
const TY = vec3f(1.78, 1.12, 0.46); const TR = vec3f(0.36, 0.74, 1.18);
fn deck(k: i32) -> f32 { return TY[k] + G.wA[k]; }                      // where plate k is right now: every beat knocks it down and it springs back
fn tone(k: i32, q: vec2f) -> vec4f { let u = rot2(f32(k) * 0.7) * q; let M = textureSampleLevel(modeT, samp, u / (2.0 * DOM) + 0.5, 0.0); let g = M.yz * rot2(f32(k) * 0.7); return vec4f(M.x, g, M.w); }
fn dish(k: i32, q: vec2f) -> f32 {                  // height of plate k at q (in plate units): shallow, with a lip that dips at every crease
  let r = length(q); let U = tone(k, q / max(r, 1e-3) * min(r, 0.97)).x; let c = exp(-U * U * 6.0);
  let F = textureSampleLevel(fieldT, samp, (rot2(f32(k) * 0.7) * q) / (2.0 * DOM) + 0.5, 0.0).x * smoothstep(1.05, 0.8, r);
  return TR[k] * (0.10 * r * r + 0.034 * smoothstep(0.70, 1.02, r) * (1.0 - 1.5 * c) + F * 0.9);
}
fn mirrorY() -> f32 { let e = 1.0 - big(); return 2.12 + 3.4 * e * e; }
fn map(p: vec3f) -> f32 { let d = map0(p); if (big() < 0.004) { return d; } let y = 2.0 * mirrorY() - p.y; return min(d, select(max(map0(vec3f(p.x, y, p.z)), -y - 0.02), y - 2.2, y > 2.4)); }
fn map0(p: vec3f) -> f32 {
  let r = length(p.xz); let y = p.y; var d = 1e3;
  let s = 0.030 + 0.05 * exp(-abs(y - 0.0) * 9.0) + 0.028 * exp(-pow((y - 0.24) * 16.0, 2.0)) + 0.024 * exp(-pow((y - 0.80) * 18.0, 2.0)) + 0.020 * exp(-pow((y - 1.46) * 20.0, 2.0)) + 0.012 * cos(y * 21.0) * step(y, 1.7);
  d = max(r - s, y - 1.80 - min(G.wA.x, 0.0)) * 0.8;
  for (var k = 0; k < 3; k++) {
    let R = TR[k]; let b = max(abs(y - deck(k) - 0.05) - 0.16 * R - 0.02, r - R * 1.08); if (b > 0.06) { d = min(d, b); continue; }
    let q = p.xz / R; let h = deck(k) + dish(k, q); let th = 0.007 + 0.05 * exp(-r * 9.0) + 0.012 * exp(-pow((r / R - 0.97) * 22.0, 2.0)); let cy = h - th * 0.9;
    let w = vec2f(max(r - R * 1.0, 0.0), y - cy); d = min(d, (length(vec2f(w.x, max(abs(w.y) - th, 0.0))) - 0.005 + min(max(w.x - 0.0, abs(w.y) - th), 0.0)) * mix(0.55, 0.30, smoothstep(0.62, 0.86, r / R)));        // smaller steps near the lip, whose notches are steep
  }
  return d;
}
fn surf(p0: vec3f, n: vec3f) -> Surf {
  var p = p0; if (big() > 0.004 && p.y > mirrorY()) { p.y = 2.0 * mirrorY() - p.y; }
  var s: Surf; s.n = n; let an = atan2(p.z, p.x); let r = length(p.xz); let brush = vnoise(vec2f(r * 700.0, an * 6.0)) - 0.5; s.n = normalize(n + vec3f(p.x, 0.0, p.z) / (r + 1e-3) * brush * 0.10 * G.sfC.x);
  s.metal = G.sfA.x; s.rough = max(G.sfA.y, 0.06); s.alb = mix(vec3f(G.sfC.y), ramp(0.55 + 0.2 * sin(p.y * 3.0)), G.sfC.z) * mix(1.0, G.sfC.y * 3.0, G.sfC.z); let warm = ramp(0.55); s.alb *= mix(vec3f(1.0), warm / max(warm.x, max(warm.y, warm.z)), 0.50 * s.metal * G.sfC.z); s.film = G.sfA.z; s.glit = 0.5; s.glow = vec3f(0.0); s.sss = 0.0;
  let e = heard(0.05, max(1.8 - p.y, 0.0) * 0.35 + r * 0.25); let kk = kicked(max(1.8 - p.y, 0.0) * 0.14); s.glow = ramp(0.6) * pow(sat(1.0 - abs(n.y)), 3.0) * (e * e + 0.7 * kk * kk) * 0.05 * G.sfB.w;
  return s;
}
fn sky(d: vec3f) -> vec3f {                         // nothing but black, so the sand has it all to itself, and a few far stars that each listen to one note
  var c = G.bg0.rgb * 0.10;
  for (var k = 0; k < 2; k++) { let s = 95.0 + 100.0 * f32(k); let w = d * s; let i = floor(w); let r = h33(i); let f = length(fract(w) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.5) * step(0.97, r.z) * smoothstep(0.11, 0.0, f) * (0.2 + 1.3 * r.x * r.x) * (0.4 + ear[u32(r.y * 47.0)] * 1.4); } return c;
}
`;
const step = /* wgsl */`
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  if (big() > 0.004 && hf(i * 5u + 26u) < 0.46 && k.kind != 3u) {         // these live in the reflection
    let m = 2.0 * mirrorY(); let mv = m - (2.0 * (2.12 + 3.4)); (*p).pos.y = clamp(m - (*p).pos.y, -0.1, 3.4); if ((*p).pos.y >= 3.39) { (*p).pos.y = 1.9; (*p).vel = vec3f(0.0); } (*p).vel.y = -(*p).vel.y; step0(i, k, first, p, o); (*p).pos.y = m - (*p).pos.y; (*p).vel.y = -(*p).vel.y; return;
  }
  step0(i, k, first, p, o);
}
// one grain of a jet: on a beat the sand leaps from the spouts, and only there. All the way round the rim it made a thin wall you could see through
fn crown(dir: vec2f, S: f32, hit: f32, tip: f32) -> vec3f { let u = 0.30 + 0.70 * sqrt(R.w); let q = R2.w * TAU; let w = 0.16 * sqrt(R2.x) * (1.15 - u); let o = (0.10 + 0.40 * hit) * (0.40 + 0.60 * S) * (0.45 + 0.55 * u) + w * sin(q); let s = w * cos(q); return vec3f(dir.x * o - dir.y * s, (0.10 + 1.55 * hit) * (0.80 + 0.28 * S) * u * (0.55 + 0.45 * tip), dir.y * o + dir.x * s); }
// the spout nearest to a chance place on the rim of plate j: the best of a few tries
fn spout(i: u32, j: i32) -> f32 { var bc = -1.0; var ba = 0.0; for (var n = 0u; n < 7u; n++) { let a = hf(i * 13u + n * 7u + u32(G.time.z) * 101u) * TAU; let U = tone(j, vec2f(cos(a), sin(a)) * 0.97).x; let c = exp(-U * U * 14.0); if (c > bc) { bc = c; ba = a; } } return ba; }
fn step0(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let g = G.phys.x * 0.9; let h1 = hf(i * 5u + 21u); let h2_ = hf(i * 5u + 22u); let drive = G.drive.x; let kick = G.drive.y;
  if (k.kind == 3u) { let v = curl((*p).pos * 0.6 + f32(i % 7u), t * 0.1) * 0.05; (*p).vel = mix((*p).vel, v + vec3f(0.0, 0.02, 0.0), 1.0 - exp(-dt)); (*p).pos += (*p).vel * dt; if (first || (*p).pos.y > 3.9 || length((*p).pos - vec3f(0.0, 1.0, 0.0)) > 3.0) { let q = D * 2.9 * pow(R.x, 0.6); (*p).pos = vec3f(q.x, abs(q.y + 1.0) + 0.04, q.z); (*p).age = 0.0; } (*o).ct = h1; return; }
  var born = false;
  if (first) {                                      // already in full flow when you arrive: sand on every plate, streams in mid air, rings on the pool
    let a = h2_ * TAU; let c = vec2f(cos(a), sin(a)); if (h1 < 0.45) { let j = select(select(2, 1, h1 < 0.18), 0, h1 < 0.04); let q = c * sqrt(R.x) * 0.98; (*p).pos = vec3f(q.x * TR[j], deck(j) + dish(j, q) + k.r + 0.004 * R.y, q.y * TR[j]); } else if (h1 < 0.52) { let l = 1.25 + 1.2 * R.x * R.x; (*p).pos = vec3f(c.x * l, 0.01, c.y * l); } else { born = true; }
    (*p).age = 10.0 * R.w;
  }
  let r = length((*p).pos.xz); var wet = false; var falling = true; var ground = -9.0; let dir = (*p).pos.xz / (r + 1e-4);
  // which plate are we over
  for (var j = 0; j < 3; j++) {
    let S = TR[j]; if (r > S * 1.01) { continue; } let y0 = deck(j); if ((*p).pos.y < y0 - 0.05 - (max(-(*p).vel.y, 0.0) + abs(G.wC[j])) * dt || (*p).pos.y > y0 + 0.12 * S + 0.04) { continue; }
    let q = (*p).pos.xz / S; let M = tone(j, q); let U = M.x; let a = abs(U); let node = -U * M.yz / (dot(M.yz, M.yz) + 1.5); let crease = exp(-a * a * 26.0);
    let bank = hf(i * 5u + 16u) * 0.020 * exp(-a * a * 10.0); let rest = y0 + dish(j, q) + k.r + bank * S; ground = rest; let e = drive * smoothstep(0.03, 1.1, a);
    if ((*p).pos.y <= rest + 0.003 * min(G.clock.w * 60.0, 1.0) + select(0.0, max(-G.wC[j], 0.0) * dt * 1.6, hf(i * 5u + 28u) < 0.88)) {        // most of the sand rides the plate down, the rest is left hanging in the air for a moment
      falling = false; (*p).pos.y = rest; (*p).vel.y = max((*p).vel.y, 0.0); let ra = R.z * TAU; let rd = vec2f(cos(ra), sin(ra));
      if (e > 0.012 && R.x < 1.0 - exp(-dt * (5.0 + 16.0 * drive))) {
        let vy = sqrt(2.0 * g * 0.05 * e) * (0.2 + 0.8 * R.y * R.y); let T = max(0.05, 2.0 * vy / g); var s = node * (0.35 + 0.4 * R.w); s *= min(1.0, 0.16 / (length(s) + 1e-4)); s += rd * min(a, 1.4) * 0.016 * drive + dir * 0.014;
        (*p).vel = vec3f(s.x * S / T, vy, s.y * S / T); (*p).heat = max((*p).heat, min(1.0, e * 1.2));
      } else {
        let R1 = r / S; var way = dir; var go = crease * (0.26 + 0.95 * drive) * (1.0 + 1.6 * big()) * smoothstep(0.15, 0.9, R1) + select(0.045, 0.30, j == 0);
        let stay = hf(i * 5u + 30u); if (j > 0 && stay < 0.5) { let home = 0.10 + 1.15 * fract(stay * 14.0 + t * 0.10); if (home < 1.0) { go = clamp((home - R1) * 1.4, -0.30, 0.30); way -= M.yz * dot(dir, M.yz) / (dot(M.yz, M.yz) + 1.5) * 0.85; } }        // half of it wanders in along the creases toward the stem and slowly back out, so the floor is never bare
        let run = way * go;
        let want = (node * (1.2 + 3.4 * drive) * smoothstep(0.02, 0.2, a) + run + vec2f(-dir.y, dir.x) * 0.02) * S; let m = 1.0 - exp(-dt * 12.0); (*p).vel.x = mix((*p).vel.x, want.x, m); (*p).vel.z = mix((*p).vel.z, want.y, m);
      }
      let hit = G.wB[j]; if (hit > 0.02) {          // the beat lands on this plate: the middle hops, the rim throws up a crown
        if (r / S > 0.80 && crease > 0.55 && R.y < 0.55 * (hit - 0.20)) { (*p).vel = crown(dir, S, hit, crease); (*p).heat = 0.25 + 0.45 * hit; (*p).age = 500.0; } else if (R.y < 0.10 + 0.40 * hit) { (*p).vel.y = hit * (0.10 + min(a, 1.5) * 0.35 + 0.35 * R.w * R.w); (*p).heat = max((*p).heat, 0.7 * hit); }
      }
      if (r / S > 0.90) { let vn = dot((*p).vel.xz, dir); let lim = mix(0.32, 9.0, big()); if (vn > lim) { (*p).vel.x -= dir.x * (vn - lim); (*p).vel.z -= dir.y * (vn - lim); } }
      if (r / S > 0.955 && crease < 0.24 - 0.12 * big()) { let vn = dot((*p).vel.xz, dir); if (vn > 0.0) { (*p).vel.x -= dir.x * vn * 1.4; (*p).vel.z -= dir.y * vn * 1.4; } }       // the lip holds everything except where a crease cuts it
      if (r / S > 0.985 && crease >= 0.24 - 0.12 * big()) { let v = 0.16 + 0.10 * R2.x; let over = (r + v * dt - S * 1.01) / max(v * dt, 1e-6); (*p).vel = vec3f(dir.x * v, 0.05 + 0.26 * (R2.z - 0.6) - g * dt * max(over, 0.0), dir.y * v); if (over > 0.0) { ground = -9.0; } (*p).heat = max((*p).heat, 0.6); }        // it starts to fall the instant it crosses the edge, not on the next frame, so a stream never beads
    }
    break;
  }
  if (falling && (*p).pos.y > 0.012) {
    let d = map0((*p).pos); if (d < k.r + 0.002 && (*p).pos.y > 0.05 && r < 0.2) { let n = slope((*p).pos); let vn = dot((*p).vel, n); if (vn < 0.0) { (*p).vel -= n * vn * 1.3; } (*p).pos += n * (k.r + 0.002 - d); }
    (*p).vel.y -= g * dt; let air = 0.25 + 1.2 * smoothstep(1.6, 0.5, k.r / G.size.x); (*p).vel *= exp(-dt * air * 0.8); (*p).vel += curl((*p).pos * 3.0, t * 0.5) * 0.10 * G.phys2.z * dt * air;
  }
  var cr = -1;
  if ((*p).pos.y <= 0.012 && r > 0.10) {            // landed in the pool: gathers into rings that widen slowly over the dark water
    wet = true; let F = textureSampleLevel(fieldT, samp, (*p).pos.xz / G.plate.y / (2.0 * DOM) + 0.5, 0.0);
    if ((*p).vel.y < -0.5) { (*p).heat = 0.45; if (R.x < 0.16) { let a = R.y * TAU; let e = 0.25 + 0.75 * R.w; (*p).vel = vec3f(cos(a) * 0.50, 0.35 + 0.75 * R.z * R.z, sin(a) * 0.50) * e; (*p).pos.y = 0.014; wet = false; } else { (*p).vel.y = 0.0; } }
    if (wet && G.wB.w > 0.20 && R.x < 0.16 * G.wB.w) { (*p).vel = vec3f(dir.x * 0.25, 0.25 + 0.75 * G.wB.w * R.w, dir.y * 0.25); (*p).pos.y = 0.014; (*p).heat = 1.0; wet = false; }
    if (wet) { let out = 0.075 + 0.13 * sin(r * 29.0 - t * 2.17) + 0.10 * drive; let side = (hf(i * 5u + 29u) - 0.5) * 0.55; let want = dir * out + vec2f(-dir.y, dir.x) * side - F.yz * 0.05; let m = 1.0 - exp(-dt * 6.0); (*p).vel = vec3f(mix((*p).vel.x, want.x, m), 0.0, mix((*p).vel.z, want.y, m)); (*p).pos.y = F.x * G.plate.y + k.r * 0.6; }
    let c = i32(min(R2.z * 3.0, 2.0)); if (G.wB[c] > 0.25 && R2.w < 0.70 * (G.wB[c] - 0.15)) { cr = c; born = true; }
    if (r > 2.7 || R2.y < dt * (0.60 + 1.9 * big() + 1.6 * smoothstep(1.6, 2.6, r))) { born = true; }
  }
  (*p).pos += (*p).vel * dt; (*p).pos.y = max((*p).pos.y, ground);       // never seen poking out underneath, however fast it lands
  let air = (*p).age - 500.0; var thin = 1.0; if (air >= 0.0) { thin = 1.0 - smoothstep(0.30, 0.62, air); if (thin <= 0.0 || (air > 0.05 && !falling)) { born = true; } }       // a crown melts away at its tips, so the streams below stay clean
  if (born || (*p).pos.y < -0.2 || r > 3.0) {       // back to the top: a soft fountain over the first plate
    let lip = hf(i * 5u + 27u);
    if (cr >= 0) { let a = spout(i, cr); let c = vec2f(cos(a), sin(a)); let S = TR[cr]; let U = tone(cr, c * 0.97).x; (*p).pos = vec3f(c.x * S * 1.012, deck(cr) + dish(cr, c) + k.r, c.y * S * 1.012); (*p).vel = crown(c, S, G.wB[cr], exp(-U * U * 5.0)); (*p).pos += (*p).vel * dt * R2.z; (*p).age = 500.0; (*p).heat = 0.25 + 0.45 * G.wB[cr]; }
    else if (lip < 0.56) { let j = select(select(2, 1, lip < 0.26), 0, lip < 0.085); let ba = spout(i, j);
      let c = vec2f(cos(ba), sin(ba)); let S = TR[j]; let kl = kicked(f32(j) * 0.09); let v = 0.12 + 0.12 * R2.x + 0.34 * kl * kl * (0.4 + 0.6 * R2.z); (*p).pos = vec3f(c.x * S * 1.012, deck(j) + dish(j, c * 1.0) + k.r + 0.012 * R2.y, c.y * S * 1.012); (*p).vel = vec3f(c.x * v, 0.10 * R2.w, c.y * v); let part = 0.075 * R.y; (*p).pos += (*p).vel * part - vec3f(0.0, 0.5 * g * part * part, 0.0); (*p).vel.y -= g * part; (*p).age = 0.15; (*p).heat = 0.35 + 0.65 * kl; } else {        // the spring on top: one tall jet and twelve that fall over around it, leaping on every beat
    let core = R.y < 0.20; let up = 0.95 + 0.60 * G.hits.w + 0.20 * G.bands.x + select(0.08, 0.60, core) * G.hits.x; let a = (floor(R.x * 12.0) + 0.5) / 12.0 * TAU + (R2.x + R2.y - 1.0) * 0.10; let c = vec2f(cos(a), sin(a)); let s = select(0.270 + 0.020 * (R2.z + R2.w - 1.0), 0.026 * R2.z, core); let q = (R.w - 0.5) * 0.008;
      (*p).pos = vec3f(c.x * (select(0.012, 0.004, core) + q), 1.84 + G.wA.x, c.y * (select(0.012, 0.004, core) + q)); (*p).vel = vec3f(c.x * s, up * select(0.80 + 0.04 * R.z, 0.80 + 0.30 * R.z, core), c.y * s); let part = dt * fract(R.w * 97.0); (*p).vel.y -= g * part; (*p).pos += (*p).vel * part; (*p).age = 0.15; (*p).heat = select(0.10, 0.25, core) + 0.30 * G.hits.x; }
    if (first) { let tf = 0.55 * R2.y; (*p).pos += vec3f((*p).vel.x, (*p).vel.y - 0.5 * g * tf, (*p).vel.z) * tf; (*p).vel.y -= g * tf; }
  }
  let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec); let f = ear[min(47u, u32(k.h * 48.0))]; let beat = f * f;
  (*o).ct = 0.50 + (hf(i * 7u + 10u) - 0.5) * C.y + 0.16 * sin((*p).pos.y * 2.2 + r * 2.0 - t * 0.2) + 0.20 * (*p).heat; let ago = max(1.85 - (*p).pos.y, 0.0) * 0.16; let fk = kicked(ago); let calm = 1.0 / (1.0 + 1.1 * B.y); (*o).glow = (0.10 + B.y) * (0.05 + calm * (0.9 * (*p).heat * (*p).heat + 0.8 * beat * (0.3 + 0.7 * G.hits.w))) * 1.5 + select(0.0, 0.10 + 0.8 * calm * fk * fk, falling && !wet) * (1.0 - 0.6 * smoothstep(1.75, 1.90, (*p).pos.y));
  if (air >= 0.0) { (*o).glow += (0.25 + 0.55 * calm) * thin; }
  (*o).size = select(1.0, 0.85 * smoothstep(2.65, 2.15, r), wet) * thin;
}
`;
const LAG = [0, 0.085, 0.18, 0.28], HEFT = [1.35, 1.8, 2.05], PLY = [16, 14.5, 13];       // when the beat reaches each plate and the pool, how hard it lands, how stiff the plate is
export default {
  id: 1, key: 'cascade', label: 'Cascade', map, step, floor: 2.4, far: 12, amount: 1.35,
  place: { big: [0.94, 1.8, 0.10, 1.8], bigDist: 5.2, bigAt: [0, 2.05, 0], bigFov: 34, c: [0, 1.0, 0], size: 1.5, floor: 0.06, near: [0.55, 0.62, 0.55], back: 9, views: { top: { tgt: [0, 0.5, 0] }, front: { dist: 5.2, tgt: [0, 1.22, 0] }, low: { yaw: 0.2, pitch: -0.30, dist: 2.9, tgt: [0, 1.16, 0], fov: 58 } } },
  shots: [
    { name: 'whole', pitch: [0.10, 0.24], dist: [4.3, 4.9], fov: 38, blur: 0, y: -0.05, w: 3 }, { name: 'above', pitch: [0.55, 0.80], dist: [4.6, 5.1], fov: 36, blur: 0, y: -0.05, w: 2 },
    { name: 'curtain', pitch: [0.02, 0.14], dist: [1.7, 2.1], fov: 36, blur: 0.12, y: -0.1, w: 3 }, { name: 'edge', pitch: [0.18, 0.32], dist: [0.8, 1.1], fov: 34, blur: 0.25, r: 0.72, y: 0.15, w: 2 }, { name: 'pool', pitch: [0.10, 0.18], dist: [2.6, 3.0], fov: 40, blur: 0.1, y: -0.72, w: 1 },
  ],
  tick(app, dt, f, E, m) {
    m.n = (m.n || 0) + dt * (4 + 20 * f.level); while (m.n > 1) { m.n--; if (app.drops.length < 7) { const a = Math.random() * 6.283, r = 0.5 + Math.random() * 0.06; app.drops.push([Math.cos(a) * r, Math.sin(a) * r, 0.018, -0.5 * f.level]); } }
    // when the music stops, so does time: every falling grain hangs where it was
    if (E.fall) m.ask = 0.7; if (m.ask > 0) { m.ask -= app.dt0; if (m.ask <= 0 && f.level > 0.12 && f.idle < 0.1 && !(app.audio.echo > 0.02)) m.hang = 8; } m.mute = f.level < 0.05 ? (m.mute || 0) + app.dt0 : 0; if (m.mute > 0.5 || f.idle > 0.15) m.hang = 0; if (E.drop || E.kick > 0.6) m.hang = 0; m.hang = Math.max(0, (m.hang || 0) - dt); m.sl = (m.sl ?? 1) + ((m.hang > 0 ? 0.03 : 1) - (m.sl ?? 1)) * Math.min(1, dt * (m.hang > 0 ? 2.5 : 6)); if (app.fake?.slow) m.sl = app.fake.slow;
    // a beat falls down the fountain: it strikes the top plate at once, then each one below, and the pool last. Every plate is a real spring.
    const k = f.kick, rise = k - (m.was || 0); m.since = (m.since ?? 9) + dt; m.was = k; m.q ||= []; m.x ||= [0, 0, 0]; m.v ||= [0, 0, 0]; const hit = [0, 0, 0, 0]; if (rise > 0.07 && (m.since > 0.2 || k > 0.5)) { m.q.push([0, m.since > 0.2 ? k : rise * 0.7]); m.since = 0; }
    for (const e of m.q) { LAG.forEach((d, i) => { if (e[0] <= d && e[0] + dt > d) { hit[i] = Math.max(hit[i], e[1]); if (i < 3) m.v[i] -= HEFT[i] * e[1] ** 1.4; } }); e[0] += dt; } m.q = m.q.filter(e => e[0] < 0.5);
    for (let n = 0; n < 4; n++) for (let i = 0; i < 3; i++) { const h = dt / 4; m.v[i] += (-PLY[i] * PLY[i] * m.x[i] - 0.60 * PLY[i] * m.v[i]) * h; m.x[i] = Math.max(-0.15, Math.min(0.10, m.x[i] + m.v[i] * h)); }
    return { slow: m.sl, water: 0, clear: 1.2, deep: [0.0010, 0.0013, 0.0020], sky: 0.15, vbox: [0, 1.0, 0, 1.65], fog: [0.05, 1.6, 0, 0.8], fogC: [0.0001, 0.0001, 0.00015, 0.006], swell: 0.55, powder: 0.04, bright: 0.070, key: 1.25, rim: 1.35,
      wA: [...m.x, 0], wB: hit, wC: [...m.v.map(v => v / Math.max(m.sl, 0.05)), 0], wave: { from: [0, 2.0, 0], out: [0, -1.2, 0], speed: 7.5, throw: 0.018, light: 0.30, reach: 3.0 } };
  },
  across: { lip: 3, sand: 3, 'behind the falls': 3, curtain: 2.5 },
  films: [
    { name: 'whole', role: 'wide', secs: 13, w: 3, a: { pitch: 0.08, dist: 6.3, fov: 31, at: [0, 1.22, 0] }, b: { pitch: 0.17, dist: 5.2, fov: 31, at: [0, 1.20, 0], turn: 0.55 } },
    { name: 'from the water', role: 'wide', secs: 13, w: 3, a: { pitch: -0.30, dist: 2.9, fov: 58, at: [0, 1.12, 0] }, b: { pitch: -0.08, dist: 3.5, fov: 50, at: [0, 1.20, 0], turn: 0.5 } },
    { name: 'crane', role: 'wide', secs: 14, w: 2, big: -1, a: { pitch: 1.15, dist: 5.4, fov: 34, at: [0, 0.62, 0] }, b: { pitch: 0.34, dist: 5.2, fov: 34, at: [0, 1.10, 0], turn: 0.9 } },
    { name: 'flower', role: 'wide', secs: 12, w: 2, big: -1, a: { pitch: 1.5708, dist: 6.9, fov: 30, at: [0, 0.5, 0] }, b: { pitch: 1.5708, dist: 5.7, fov: 30, at: [0, 0.5, 0], turn: 0.55 } },
    { name: 'curtain', role: 'close', secs: 12, w: 3, a: { pitch: 0.10, dist: 2.0, fov: 34, at: [0, 0.95, 0] }, b: { pitch: 0.03, dist: 1.75, fov: 34, at: [0, 0.80, 0], turn: 0.6 } },
    { name: 'lip', role: 'close', secs: 11, w: 2, a: { pitch: 0.30, dist: 0.95, fov: 36, blur: 0.2, at: [0.25, 0.52, 1.05] }, b: { pitch: 0.16, dist: 0.75, fov: 36, blur: 0.2, at: [-0.10, 0.50, 1.10], turn: 0.4 } },
    { name: 'sand', role: 'close', secs: 11, w: 2, a: { pitch: 0.42, dist: 1.0, fov: 40, blur: 0.15, at: [0.30, 0.50, 0.55] }, b: { pitch: 0.26, dist: 0.68, fov: 40, blur: 0.15, at: [0.05, 0.52, 0.66], turn: 0.45 } },
    { name: 'spring', role: 'close', secs: 11, w: 2, a: { pitch: 0.36, dist: 1.75, fov: 38, at: [0, 1.98, 0] }, b: { pitch: 0.10, dist: 1.45, fov: 38, at: [0, 2.06, 0], turn: 0.7 } },
    { name: 'behind the falls', role: 'close', secs: 12, w: 1, a: { pitch: -0.05, dist: 1.0, fov: 50, at: [0.45, 0.17, 0] }, b: { pitch: -0.03, dist: 0.85, fov: 50, at: [0.35, 0.17, -0.15], turn: 0.5 } },
    { name: 'two fountains', role: 'wide', secs: 14, w: 0, big: 3, a: { pitch: 0.02, dist: 9.4, fov: 35, at: [0, 2.12, 0] }, b: { pitch: 0.06, dist: 8.5, fov: 35, at: [0, 2.14, 0], turn: 0.55 } },
    { name: 'where they meet', role: 'wide', secs: 12, w: 0, big: 1.6, a: { pitch: 0.16, dist: 3.3, fov: 46, at: [0, 2.05, 0] }, b: { pitch: 0.0, dist: 2.7, fov: 46, at: [0, 2.12, 0], turn: 0.7 } },
  ],
  scenes: [['The Cascade', 'brass', 'gold', 'diamond', 0.12, 'honey'], ['Midnight Cascade', 'glass', 'stardust', 'opal', 0.3, 'violet'], ['Jade Cascade', 'oxide', 'plankton', 'pearl', 0.25, 'lagoon']],
};
