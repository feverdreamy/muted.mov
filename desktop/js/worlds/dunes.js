// Singing dunes under an eclipse. The corona is the spectrum. Sand smokes off every crest, each beat rolls outward through
// the ground as a swell and throws grains off its back, and in the hollow the dunes themselves settle into the pattern of the note.
const LAG = 0.42;                                   // seconds a beat needs to cross one unit of sand
// the same hills for the camera, so it can come right down to the sand anywhere and never dips under it
const hill = (x, y) => { const q = x * 0.30 + 0.24 * Math.sin(y * 0.50 + 0.6) + 0.09 * Math.sin(y * 1.15 + 2.0) + 0.18, c = Math.floor(q), f = q - c, r = f < 0.64 ? f / 0.64 : (1 - f) / 0.36; return r * (0.30 + 0.70 * r) * (0.60 + 0.40 * Math.sin(y * 0.62 + c * 2.4)); };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ground = (x, z) => { const r = Math.hypot(x, z), m = ss(0.80, 3.2, r); let h = (hill(x * 0.92 + z * 0.26, z * 0.92 - x * 0.26) * 0.74 - 0.05) * m + 0.015 * (1 - m); if (r > 4) { const a = x * 0.27 + 0.55, b = z * 0.27 + 0.2; h += hill(a * 0.80 - b * 0.6, b * 0.80 + a * 0.6) * 2.3 * ss(4, 12, r) * (1 - (z >= 0 ? 0 : 0.85 * Math.exp(-x * x * 0.05))); } return h; };
// from far out, low down, a big dune could stand in the way: rise until the hollow shows over it. In the big moment, sooner and a little higher
let grand = 0;
const over = (x, z) => { const r = Math.hypot(x, z), w = Math.max(ss(3.0, 4.4, r), grand * ss(2.4, 3.2, r)); let y = -9; if (w > 0) for (let s = 0.34; s < 1; s += 0.06) y = Math.max(y, 0.2 + 0.12 * grand + (ground(x * s, z * s) - 0.05) / s); return w > 0 ? y * w - 0.3 * (1 - w) : -9; };
const land = /* wgsl */`
const LAG = ${LAG};
fn ridge(w: vec2f) -> f32 {                         // one family of dunes: long windward slope, sharp crest, steep lee, each dune its own height
  let x = w.x * 0.30 + 0.24 * sin(w.y * 0.50 + 0.6) + 0.09 * sin(w.y * 1.15 + 2.0) + 0.18; let c = floor(x); let f = x - c; let r = select((1.0 - f) / 0.36, f / 0.64, f < 0.64); return r * (0.30 + 0.70 * r) * (0.60 + 0.40 * sin(w.y * 0.62 + c * 2.4));
}
fn near_dunes(p: vec2f) -> f32 { return ridge(vec2f(p.x * 0.92 + p.y * 0.26, p.y * 0.92 - p.x * 0.26)); }
fn land(p: vec2f) -> f32 {                          // the lie of the land, without the figure in the hollow and without the beat
  let r = length(p); let m = smoothstep(0.80, 3.2, r); var h = (near_dunes(p) * 0.74 - 0.05) * m + 0.015 * (1.0 - m);
  if (r > 4.0) { let q = p * 0.27 + vec2f(0.55, 0.2); h += ridge(vec2f(q.x * 0.80 - q.y * 0.6, q.y * 0.80 + q.x * 0.6)) * 2.3 * smoothstep(4.0, 12.0, r) * (1.0 - 0.85 * exp(-p.x * p.x * 0.05) * step(p.y, 0.0)); }
  return h;
}
fn lift(p: vec2f, r: f32) -> f32 { let c = p - G.camPos.xz; return 0.150 * exp(-r * 0.26) * smoothstep(5.2, 2.6, r) * (1.0 - 0.85 * exp(-dot(c, c) * 8.0) * smoothstep(1.1, 0.4, G.camPos.y)); }       // how high a beat raises the sand, this far out. It ducks under a camera that sits low
`;
// Once a frame: the shape of the beat's swell, the spectrum laid round the sun, and a small map of where the light falls on the sand.
const prep = /* wgsl */`${land}
fn onset(ago: f32) -> f32 { return max(kicked(ago) - 0.75 * kicked(ago + 0.09), 0.0); }       // only the arrival of a beat, not its ringing
fn swell0(ago: f32, w: f32) -> f32 { var s = 0.0; for (var j = 0; j < 12; j++) { let u = (f32(j) + 0.5) / 12.0; let q = sin(PI * u); s += onset(ago + w * (u - 0.42)) * q * q; } return min(s / 6.0 * 1.75, 1.2); }      // with its corners rounded off, so it rolls instead of stepping
fn lay(p: vec2f) -> f32 { let r = length(p); return land(p) + lift(p, r) * swell0(r * LAG, 0.24); }
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.x; if (n < 256u) { let a = f32(n) / 62.0; aux[n] = vec4f(swell0(a, 0.24), pow(swell0(a, 0.13), 1.5), 0.0, 0.0); return; }
  if (n < 2304u) { let k = n - 256u; let a = f32(k / 32u) / 63.0; let g = f32(k % 32u) / 31.0 * 1.2; var s = 0.0; var w = 0.0; for (var i = -3; i <= 3; i++) { for (var j = 0; j < 4; j++) { let v = exp(-f32(i * i) * 0.22); s += v * heard(abs(a + f32(i) * 0.024), g + f32(j) * 0.045); w += v; } } aux[n] = vec4f(s / w, 0.0, 0.0, 0.0); return; }
  if (n < 4096u || n >= 16196u) { return; }
  let k = n - 4096u; let p = (vec2f(f32(k % 110u), f32(k / 110u)) / 109.0 - 0.5) * 7.2; let h = lay(p); let e = 0.06; let gx = lay(p + vec2f(e, 0.0)) - lay(p - vec2f(e, 0.0)); let gz = lay(p + vec2f(0.0, e)) - lay(p - vec2f(0.0, e)); let L = G.L0.xyz; let N = normalize(vec3f(-gx, 2.0 * e, -gz));
  let f = L.xz / length(L.xz); let up = L.y / length(L.xz); var s = 1.0; for (var i = 1; i <= 14; i++) { let t = 0.05 * f32(i) + 0.012 * f32(i * i); s = min(s, 0.5 + (h + 0.01 + t * up - land(p + f * t)) / (t * 0.20)); }
  let q = 0.15; let c = h - 0.25 * (land(p + vec2f(q, 0.0)) + land(p - vec2f(q, 0.0)) + land(p + vec2f(0.0, q)) + land(p - vec2f(0.0, q)));
  aux[n] = vec4f(sat(s) * sat((dot(N, L) + 0.04) / 0.50), sat(c * 20.0), 0.0, 0.0);
}
`;
const map = /* wgsl */`${land}
fn row(at_: u32, x: f32) -> f32 { let i = u32(x); return mix(aux[at_ + i].x, aux[at_ + i + 1u].x, fract(x)); }
fn swell(r: f32) -> f32 { return row(0u, min(r * LAG * 62.0, 253.9)); }
fn crest(r: f32) -> f32 { let x = min(r * LAG * 62.0, 253.9); let i = u32(x); return mix(aux[i].y, aux[i + 1u].y, fract(x)) * exp(-r * 0.24); }       // the light that runs along its back
fn sung(band: f32, ago: f32) -> f32 { let x = sat(band) * 62.99; let i = u32(x); let g = clamp(ago / 1.2, 0.0, 1.0) * 30.99; return mix(row(256u + i * 32u, g), row(288u + i * 32u, g), fract(x)); }
fn lit(p: vec2f) -> vec2f { let x = clamp((p / 7.2 + 0.5) * 109.0, vec2f(0.0), vec2f(107.99)); let i = vec2u(x); let f = fract(x); let k = 4096u + i.y * 110u + i.x; return mix(mix(aux[k].xy, aux[k + 1u].xy, f.x), mix(aux[k + 110u].xy, aux[k + 111u].xy, f.x), f.y); }     // sunlight, crest
fn height(p: vec2f) -> f32 {
  let r = length(p); var h = land(p);
  if (r < 1.5) { let M = textureSampleLevel(modeT, samp, p / G.plate.y / (2.0 * DOM) + 0.5, 0.0).x; h += (0.085 * exp(-M * M * 7.0) - 0.02) * (1.0 - smoothstep(0.85, 1.45, r)) * G.wA.y; }
  return h + lift(p, r) * swell(r);
}
fn map(p: vec3f) -> f32 { if (p.y > 3.3) { return p.y - 3.1; } return (p.y - height(p.xz)) * mix(0.60, 0.46, sat(length(p.xz) * 0.2 - 0.5)); }       // the great dunes far out are steeper, so step with more care there
var<private> onSand: bool = false;                  // sand is far too rough to mirror the corona: it only takes on its warmth
fn haze(d: vec3f, ang: f32) -> vec3f { return ramp(0.50) * 0.11 * exp(-abs(d.y) * 9.0 - ang * 1.8) * (0.7 + 0.5 * G.bands.x) + ramp(0.22) * 0.010 * exp(-abs(d.y) * 5.0); }
fn surf(p: vec3f, n: vec3f) -> Surf {
  onSand = true; var s: Surf; let r = length(p.xz); let c = G.camPos.xyz - p; let d = length(c); let v = c / d; let foot = d / G.camPos.w / max(dot(n, v), 0.06);      // how much sand one pixel covers
  let w = n3(vec3f(p.x * 1.3, 0.0, p.z * 1.3)); let w2 = n3(vec3f(p.x * 4.1, 3.0, p.z * 4.1)); let a = p.x * 0.95 + p.z * 0.30; let ph = a * 95.0 + w.x * 34.0 + w2.x * 7.0; let ph2 = a * 31.0 + w.y * 15.0 + w2.y * 4.0; let top = smoothstep(0.5, 0.9, n.y);
  let q = (cos(ph) + 0.35 * cos(2.0 * ph + 0.7)) * 0.15 * smoothstep(0.028, 0.006, foot) + cos(ph2) * 0.07 * smoothstep(0.085, 0.020, foot);      // wind ripples, let go before they get too fine to draw
  let fine = n3(p * 130.0); s.n = normalize(n + vec3f(q, 0.0, 0.3 * q) * top + (n3(p * 30.0).xyx - 0.5) * 0.11 * smoothstep(0.06, 0.015, foot) + (fine.yxy - 0.5) * 0.16 * smoothstep(0.012, 0.003, foot));
  let t = n3(vec3f(p.x * 0.7, p.y * 2.0, p.z * 0.7)).w; s.alb = mix(ramp(0.10 + 0.28 * t + 0.34 * sat(p.y * 1.2)), vec3f(0.85, 0.82, 0.8), 0.04) * 0.28; s.metal = 0.0; s.rough = 0.90; s.film = 0.0; s.glit = 2.4; s.sss = 0.16;
  let M = textureSampleLevel(modeT, samp, p.xz / G.plate.y / (2.0 * DOM) + 0.5, 0.0).x; let line_ = exp(-M * M * 40.0) * (1.0 - smoothstep(0.8, 1.4, r));
  let speck = mix(1.0, 0.15 + 3.0 * smoothstep(0.45, 0.72, n3(p * 340.0).x), smoothstep(0.014, 0.005, foot));      // close up the light on the sand breaks into grains
  s.glow = ramp(0.74) * 0.11 * crest(r) * smoothstep(3.6, 1.9, r) * mix(0.3, 1.0, lit(p.xz).x) + ramp(0.66) * line_ * 0.8 * mix(0.10, 1.0, smoothstep(0.6, 2.4, d)) * speck * G.hits.w * (0.2 + heard(0.3 + 0.3 * r, r * 0.2));
  let far = smoothstep(11.0, 26.0, d); if (far > 0.0) { s.alb *= 1.0 - far; s.n = normalize(mix(s.n, normalize(v + vec3f(0.0, 0.85, 0.0)), far)); s.rough = mix(s.rough, 1.0, far); s.glit *= 1.0 - far; s.sss *= 1.0 - far; s.metal = far; s.glow += haze(-v, acos(clamp(dot(-v, G.L0.xyz), -1.0, 1.0))) * far; } return s;       // the last dunes sink into the dusk
}
fn stars(d: vec3f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 3; k++) { let s = 80.0 + 90.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.4) * step(0.955, r.z) * smoothstep(0.11, 0.0, f) * (0.3 + 1.7 * r.x * r.x) * (0.6 + 0.4 * sin(G.time.x * (1.0 + 4.0 * r.x) + r.y * 40.0) + ear[u32(r.y * 47.0)]); } return c; }
fn sky(d: vec3f) -> vec3f {
  let L = G.L0.xyz; let ang = acos(clamp(dot(d, L), -1.0, 1.0)); var c = haze(d, ang); let t = G.time.x;
  if (onSand) { return c + mix(ramp(0.60), G.key.rgb, 0.06) * (0.36 * exp(-ang * 2.8) + 1.5 * exp(-ang * ang * 14.0)) * smoothstep(-0.25, 0.05, d.y); }
  let R0 = 0.128; let px = 1.2 / G.camPos.w; let edge = smoothstep(R0 - px, R0 + px, ang); let A = normalize(cross(vec3f(0.0, 1.0, 0.0), L)); let B = cross(L, A); let at_ = vec2f(dot(d, A), dot(d, B)); let th = atan2(at_.x, at_.y);
  if (edge > 0.0) {
    let mw = n3(vec3f(d.x * 1.6, d.y * 2.6 + d.x * 1.1, d.z * 1.6) + 4.0); let band_ = exp(-pow((d.y - 0.45 - d.x * 0.5) * 3.2, 2.0)); c += G.bg0.rgb * 0.5 + (ramp(0.3 + 0.5 * mw.x) * pow(mw.w, 3.0) * 0.26 * band_ + stars(d) * (0.6 + band_)) * smoothstep(0.0, 0.25, d.y) * smoothstep(0.15, 0.6, ang);
    // corona: fine threads, each its own length, thinning to nothing. The angle picks the note, distance out is how long ago it sounded
    let o = max(ang - R0, 0.0); if (o < 1.0) {
      let q0 = vec2f(cos(th), sin(th)); let tb = th + (n3(vec3f(q0 * 1.4, 3.0 + t * 0.02)).x - 0.5) * o * 1.5; let q = vec2f(cos(tb), sin(tb)); let plume = n3(vec3f(q * 2.3, t * 0.04)).w; let ray_ = smoothstep(0.32, 0.76, n3(vec3f(q * 11.0, t * 0.05 + 2.0)).x); let hair = smoothstep(0.30, 0.70, n3(vec3f(q * 38.0, t * 0.03 + 5.0 + o * 0.8)).x);
      let b = sung(abs(th) / PI, o * 1.4); let hit = row(0u, min(o * 1.5 * 62.0, 253.9)); let calm = 1.0 - 0.45 * big(); let reach = (0.06 + 0.16 * plume + 0.16 * ray_ * ray_ + 0.09 * hair * ray_ + (0.42 * b * b + 0.06 * hit) * (0.25 + 0.60 * ray_ + 0.30 * hair)) * calm; let x = sat(o / reach);
      let thread = mix(0.26, 1.05, pow(ray_, 1.0 + 1.5 * x)) * mix(1.0 - 0.75 * sat(x * 2.5), 1.25, pow(hair, 1.0 + x)); let fire = pow(1.0 - x, 1.9) * thread * (0.40 + 1.3 * b + 0.8 * hit);
      let flame = smoothstep(0.60, 0.74, n3(vec3f(q0 * 5.0, t * 0.03 + 9.0)).x) * exp(-o * 150.0); c += mix(ramp(0.95), G.key.rgb, 0.55) * (exp(-o * 80.0) * 2.8 + 0.22 * exp(-o * 15.0)) + mix(ramp(0.92 - 0.55 * x), G.key.rgb, 0.4 * exp(-o * 14.0)) * fire * 1.05 * calm + ramp(0.42) * flame * 1.6;
    }
  }
  c *= edge; let j = at_ - R0 * vec2f(0.783, 0.622); let j2 = vec2f(j.x * 0.783 + j.y * 0.622, j.y * 0.783 - j.x * 0.622); let D = length(j); let fl = 0.35 + 1.0 * row(0u, 0.0);      // the diamond on the ring: the last bead of sun
  return c + G.key.rgb * fl * (9.0 * exp(-D * D * 26000.0) + 0.55 * exp(-D * 46.0) * edge + 1.5 * (exp(-abs(j2.y) * 900.0 - abs(j2.x) * 26.0) + exp(-abs(j2.x) * 900.0 - abs(j2.y) * 40.0)) * edge);
}
`;
const step = /* wgsl */`
const W = vec3f(0.957, 0.0, 0.290);
fn crown(i: u32, h: f32) -> vec3f {                 // this grain's place in the great figure around the sun: slide from home onto the nearest silent line
  let L = G.L0.xyz; let A = normalize(cross(vec3f(0.0, 1.0, 0.0), L)); let U = cross(L, A); let see = smoothstep(0.2, 0.7, dot(G.camF.xyz, L)); let C = mix(vec3f(0.0, 1.95, -1.9), G.camPos.xyz + L * 5.1, see); let rr = sqrt(mix(0.11, 1.0, hf(i * 5u + 25u))); let a = h * TAU + G.time.x * 0.03; var q = vec2f(cos(a), sin(a)) * rr;
  if (hf(i * 5u + 30u) < 0.13) { q = vec2f(cos(a), sin(a)); }       // the rim that holds it together
  else { for (var n = 0; n < 5; n++) { let M = textureSampleLevel(modeT, samp, q * 0.94 / (2.0 * DOM) + 0.5, 0.0); var s = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5) * 0.75; s *= min(1.0, 0.10 / (length(s) + 1e-4)); q += s; let l = length(q); q *= clamp(l, 0.41, 1.0) / max(l, 1e-3); } }
  let j = (vec2f(hf(i * 5u + 26u), hf(i * 5u + 27u)) - 0.5) * 0.012; let l = length(q); let kk = kicked(l * 0.5); return C + (A * (q.x + j.x) + U * (q.y + j.y)) * 1.82 - L * (0.10 * kk * kk + 0.03 * (hf(i * 5u + 28u) - 0.5));
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let u = hf(i * 5u + 21u); let h = hf(i * 5u + 22u); let e3 = hf(i * 5u + 23u); let gust = G.wA.x * (0.65 + 0.7 * n3(vec3f((*p).pos.xz * 0.5 - W.xz * t * 0.5, t * 0.05)).x); let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let C = select(G.grC, G.grF, sec); let f = ear[min(47u, u32(k.h * 48.0))]; let beat = f * f; let r = length((*p).pos.xz); let eye_ = distance((*p).pos, G.camPos.xyz); let nose = smoothstep(0.50, 0.12, eye_) * (0.3 + 0.7 * G.wA.z); let gem_ = 1.15 + 0.50 * smoothstep(0.24, 0.07, eye_) * G.wA.z;       // down among the grains every one of them is a whole gem again, and a beat throws more of them past the lens
  let spread_ = (hf(i * 7u + 10u) - 0.5) * C.y; (*o).ct = 0.55 + spread_ * 0.8; (*o).glow = B.y * (0.05 + 0.8 * beat);
  if (k.kind == 3u) { (*p).vel = mix((*p).vel, W * 0.35 * gust + curl((*p).pos * 0.6, t * 0.1) * 0.08, 1.0 - exp(-dt)); (*p).pos += (*p).vel * dt; if (first || (*p).pos.x > 3.5 || (*p).pos.y < 0.0 || (*p).pos.y > 2.6) { (*p).pos = vec3f(select(-3.4, (R.x - 0.5) * 7.0, first || R2.x > 0.5), 0.1 + 2.0 * R.y * R.y, (R.z - 0.5) * 6.0); (*p).age = 0.0; } (*o).ct = 0.5 + 0.5 * h; (*o).glow = beat; return; }
  if (u < 0.10) {                                   // three whirling ropes of glowing dust: low, middle and high. Three strands wind up each one and fray out at the top
    let j = floor(h * 2.9999); let lv = G.wB[u32(j)]; let a0 = j * 2.094 + t * (0.05 + 0.02 * j); let c = vec2f(cos(a0), sin(a0)) * (1.70 + 0.25 * sin(t * 0.13 + j)); let e4 = hf(i * 5u + 24u); let e5 = hf(i * 5u + 26u); let top = (0.30 + 1.75 * lv) * (0.30 + 0.70 * e4); let gy = height(c);
    var y = (*p).pos.y - gy + (0.12 + 1.1 * lv) * (0.6 + 0.8 * e3) * dt; if (first) { y = top * R.x; } else if (y > top) { y = 0.0; (*p).age = 0.0; } y = max(y, 0.0); let v = y / top; let tall = y / 2.05;
    let loose = e5 * e5 * e5; let s = floor(h * 47.0) % 3.0; let up = row(0u, min((0.02 + y * 0.30) * 62.0, 253.9)); let over_ = smoothstep(0.75, 0.97, -G.camF.y); let wide = (1.0 + (0.4 + 2.0 * e5) * over_) * (0.016 + 0.17 * pow(tall, 1.35) + 0.035 * up) * (0.75 + 1.3 * loose) + 0.22 * over_ * sqrt(e4); let ang = s * 2.094 + (e3 - 0.5) * (0.5 + 4.0 * loose + 2.5 * over_) + 9.0 * pow(tall + 0.02, 0.6) - t * 5.5; let lean = vec2f(sin(y * 2.3 - t * 0.9 + j * 2.0), cos(y * 1.9 - t * 0.7 + j)) * 0.09 * y;
    var to = vec3f(c.x + lean.x + cos(ang) * wide, gy + y, c.y + lean.y + sin(ang) * wide); to.y = max(to.y, height(to.xz) + 0.004); var vel = (to - (*p).pos) / max(dt, 0.004); vel *= min(1.0, 2.6 / (length(vel) + 1e-3)); if (first || (*p).age <= 0.0) { vel = vec3f(0.0); } (*p).pos = to; (*p).vel = vel;
    (*o).ct = 0.56 + 0.24 * v + 0.25 * (e5 - 0.5) + 0.2 * up; (*o).glow = (0.07 * lv + 0.025 + 0.05 * beat + 0.11 * up) * mix(0.12, 1.0, smoothstep(0.0, 0.40, tall)) * mix(1.0, 0.10 * smoothstep(0.05, 0.40, tall), over_)       /* seen from above it is only a faint loose swirl */; (*o).size = 0.95 - 0.80 * smoothstep(0.30, 1.0, v); (*o).shape = 3u; return;
  }
  if (big() > 0.004 && u > 0.12 && u < 0.56 && big() * 1.25 > hf(i * 5u + 29u)) {
    let to = crown(i, h); let go = G.wC.xyz * smoothstep(0.2, 0.7, dot(G.camF.xyz, G.L0.xyz)); (*p).pos += go * smoothstep(1.2, 0.1, distance(to - go, (*p).pos));       // the figure rides with the camera, so it stays round the sun even across a cut
    let d = to - (*p).pos; let l = length(d); let near_ = smoothstep(1.2, 0.1, l); let sp = min(l * 5.0, 2.6 + 1.6 * R.x); let sw = cross(d / (l + 1e-3), G.L0.xyz) * 0.9 * (1.0 - near_); (*p).vel = mix((*p).vel, d / (l + 1e-3) * sp + sw + vec3f(0.0, 0.5 * (1.0 - near_), 0.0), 1.0 - exp(-dt * mix(2.4, 12.0, near_))); (*p).pos += (*p).vel * dt; (*p).pos.y = max((*p).pos.y, height((*p).pos.xz) + 0.004); let rr = hf(i * 5u + 25u); let b = heard(rr, 0.2 * rr); (*o).ct = 0.45 + 0.4 * rr + (hf(i * 7u + 10u) - 0.5) * 0.2; (*o).glow = (0.50 + 0.4 * B.y) * (0.60 + 2.0 * b * b + 2.2 * pow(kicked(0.5 * sqrt(rr)), 2.0)); (*o).size = 1.35; (*p).heat = 0.5; return;
  }
  if (big() > 0.0 && u > 0.12 && u < 0.56 && abs((*p).heat * exp(dt * 2.6) - 0.5) < 0.001 && (*p).pos.y > height((*p).pos.xz) + 0.2) { (*p).vel += D * (0.15 + 0.45 * R.w); (*p).pos += (*p).vel * dt * R2.w * 2.0; }       // let go by the wheel: each grain leaves in its own direction
  let lim = 2.25 + 1.0 * sqrt(e3);                 // every grain has its own edge of the world, so the field thins out instead of stopping
  if (first) { let a = R.x * TAU; let e = select(lim, 1.30, u > 0.70) * sqrt(R.y); (*p).pos = vec3f(cos(a) * e, 0.0, sin(a) * e); (*p).pos.y = height((*p).pos.xz) + 0.003 + 0.2 * R.z * R.z * R.z; }
  let hh = height((*p).pos.xz); let g = 2.6 * G.phys.x / 3.4; let low = (*p).pos.y <= hh + k.r + 0.002 * min(G.clock.w * 60.0, 1.0); let kk = swell(r); let out = vec3f((*p).pos.x, 0.0, (*p).pos.z) / (r + 0.05);
  if (u > 0.70) {                                   // the hollow: sand dances into the figure
    let q = (*p).pos.xz / G.plate.y; let M = textureSampleLevel(modeT, samp, q / (2.0 * DOM) + 0.5, 0.0); let a = abs(M.x); let node = -M.x * M.yz / (dot(M.yz, M.yz) + 1.5); let e = G.drive.x * smoothstep(0.03, 1.1, a);
    if (low) { (*p).pos.y = hh + k.r; if (R.x < 1.0 - exp(-dt * (4.0 + 12.0 * G.drive.x)) && e > 0.01) { let vy = sqrt(2.0 * g * 0.055 * e) * (0.2 + 0.8 * R.y * R.y); let T = max(0.06, 2.0 * vy / g); var s = node * (0.35 + 0.4 * R.w); s *= min(1.0, 0.14 / (length(s) + 1e-4)); (*p).vel = vec3f(s.x * G.plate.y / T, vy, s.y * G.plate.y / T); (*p).heat = max((*p).heat, e); } else { let w = node * 2.4 * G.drive.x * smoothstep(0.02, 0.2, a) * G.plate.y; let m = 1.0 - exp(-dt * 10.0); (*p).vel = vec3f(mix((*p).vel.x, w.x, m), 0.0, mix((*p).vel.z, w.y, m)); }
      if (kk > 0.25 && R2.x < dt * (3.0 + 14.0 * nose) * kk) { (*p).vel = out * 0.20 + D * 0.12 + vec3f(0.0, (0.30 + 1.30 * (1.0 - sqrt(R2.y))) * kk, 0.0); (*p).heat = 1.0; } if (G.drive.z > 0.0) { (*p).vel.y += G.drive.z * (0.6 + 2.0 * R2.z * R2.z); (*p).heat = 1.0; } }
    else { (*p).vel.y -= g * dt; (*p).vel *= exp(-dt * 0.5); }
    (*p).pos += (*p).vel * dt; if (r > 1.28 + 0.45 * e3 * e3 || (*p).pos.y < -1.0) { let a2 = R.x * TAU; let e2 = 1.30 * sqrt(R.y); (*p).pos = vec3f(cos(a2) * e2, 0.0, sin(a2) * e2); (*p).pos.y = height((*p).pos.xz) + 0.3 * R.z; (*p).vel = vec3f(0.0); (*p).age = 0.0; } (*p).pos.y = max((*p).pos.y, height((*p).pos.xz) + k.r * 0.7); let line_ = exp(-a * a * 22.0); let roll = crest(r); (*o).ct = mix(0.12, 0.66, line_) + spread_ * 0.6 + 0.20 * (*p).heat + 0.2 * sat(roll * 1.6); (*o).ct = min((*o).ct, 0.84); (*o).glow = (*o).glow * mix(0.35, 1.0, line_) + 0.45 * line_ * G.hits.w + 0.35 * (*p).heat * (*p).heat + 0.65 * roll; (*o).size = mix(mix(0.72, 1.05, line_), gem_, nose); return;
  }
  // wind: grains skip up the long slopes, then the ground drops away and they keep going
  let sun = lit((*p).pos.xz); let air = smoothstep(0.02, 0.22, (*p).pos.y - hh); let day = mix(sun.x, 0.62, air); let roll = crest(r);
  if (low) {
    (*p).pos.y = hh + k.r * 0.8; let run = W * (0.05 + 0.30 * gust); let m = 1.0 - exp(-dt * 9.0); (*p).vel = mix((*p).vel, run, m); if (R.x < dt * (2.0 + 9.0 * gust) * (0.5 + 2.6 * sun.y)) { (*p).vel += vec3f(0.0, 0.08 + 0.42 * R.y * R.y * (0.4 + gust) * (0.40 + 1.2 * sun.y), 0.0) + W * 0.35 * gust * R.z; (*p).heat = max((*p).heat, 0.35); }
    if (kk > 0.25 && R2.x < dt * (2.4 + 10.0 * nose) * kk) { (*p).vel += out * 0.45 * kk + D * 0.16 + vec3f(0.0, (0.30 + 1.60 * (1.0 - sqrt(R2.y))) * kk, 0.0); (*p).heat = 1.0; } if (G.drive.z > 0.0 && R2.z < 0.5) { (*p).vel.y += G.drive.z * 1.4 * R2.w; }
  } else { let own = hf(i * 7u + 12u); let above = (*p).pos.y - hh; let wv = W * (0.25 + 1.25 * gust) * (0.6 + 0.6 * smoothstep(0.0, 0.2, above)) + curl((*p).pos * vec3f(1.5, 2.5, 1.5) - W * t * 0.5, t * 0.4) * 0.12 * gust; (*p).vel += (wv - (*p).vel) * vec3f(1.0, 0.35, 1.0) * dt * (1.4 + 2.0 * own) * (1.0 - 0.6 * (*p).heat); (*p).vel.y -= g * dt * (0.30 + 0.25 * own + 0.55 * (*p).heat); }
  (*p).pos += (*p).vel * dt; let gh = height((*p).pos.xz); if ((*p).pos.y < gh + k.r * 0.7) { (*p).pos.y = gh + k.r * 0.7; }
  if (r > lim) { let s = (R.x * 2.0 - 1.0) * 0.98; let e = -W.xz * sqrt(1.0 - s * s) + vec2f(-W.z, W.x) * s; (*p).pos = vec3f(e.x, 0.0, e.y) * lim * 0.99; (*p).pos.y = height((*p).pos.xz) + 0.01; (*p).vel = vec3f(0.0); (*p).age = 0.0; }
  (*o).ct = 0.02 + 0.42 * day * day + spread_ * (0.20 + 0.45 * day) + 0.16 * (*p).heat + 0.45 * sat(roll * 1.8); (*o).ct = min((*o).ct, 0.84); (*o).glow = (*o).glow * (0.25 + 0.75 * day) + 0.12 * (*p).heat * (*p).heat + 1.6 * roll; (*o).size = mix(select(0.62, 0.36, sec), select(1.0, 0.80, sec), max(day, sat(roll * 2.0))) * mix(0.55, 1.0, smoothstep(0.9, 1.6, r)); (*o).size = mix((*o).size, gem_, nose);
}
`;
export default {
  id: 4, key: 'dunes', label: 'Eclipse Dunes', map, step, prep, prepN: 64, bank: 'round', floor: 1.35, far: 30, amount: 1.1,
  place: { face: 0, big: [0.42, 1.0, -0.10, null, 1.16], c: [0, 0.25, 0], size: 1.9, bigDist: 3.3, bigFov: 56, back: 7.0, floor: (x, z) => Math.max(over(x, z), ground(x, z), ground(x + 0.12, z), ground(x - 0.12, z), ground(x, z + 0.12), ground(x, z - 0.12)) + 0.11 + 0.035 * Math.exp(-(x * x + z * z) * 0.5), near: [0.5, 0.12, 0.4], views: { top: { tgt: [0, 0, 0], dist: 5.2 }, front: { yaw: 0, pitch: 0.045, dist: 3.4, tgt: [0, 0.80, 0], fov: 46 }, low: { yaw: 0.1, pitch: 0.02, dist: 2.2, tgt: [0, 0.45, -0.2], fov: 56 } } },
  shots: [
    { name: 'eclipse', first: 1, yaw: [-0.25, 0.25], pitch: [0.02, 0.06], dist: [3.0, 3.5], fov: 50, blur: 0.05, tgt: [0, 0.82, 0], w: 5 }, { name: 'hollow', yaw: [-0.4, 0.4], pitch: [0.35, 0.55], dist: [2.4, 2.9], fov: 42, blur: 0.2, tgt: [0, 0.15, 0], w: 2 },
    { name: 'crest', yaw: [-0.55, -0.25], pitch: [0.01, 0.05], dist: [1.7, 2.1], fov: 50, blur: 0.1, tgt: [0.7, 0.85, -0.9], w: 2 }, { name: 'above', yaw: [-0.4, 0.4], pitch: [0.8, 1.1], dist: [3.6, 4.2], fov: 42, blur: 0.1, tgt: [0, 0, 0], w: 1 },
  ],
  across: { skim: 3, 'first light': 3, grains: 3, totality: 2, 'the long crest': 2 },
  films: [
    { name: 'totality', role: 'wide', secs: 14, w: 3, big: 0.3, a: { yaw: 0, pitch: 0.055, dist: 3.5, fov: 46, blur: 0, at: [0, 0.92, 0] }, b: { pitch: 0.03, dist: 2.75, fov: 46, at: [0, 0.86, 0], turn: 0 } },
    { name: 'the descent', role: 'wide', secs: 15, w: 3, oneway: true, a: { yaw: 0.5, pitch: 1.15, dist: 3.5, fov: 42, blur: 0, at: [0, 0.05, 0] }, b: { pitch: 0.04, dist: 3.2, fov: 46, at: [0, 0.95, 0], turn: -0.45 } },
    { name: 'above', role: 'wide', secs: 12, w: 2, a: { yaw: 0, pitch: 1.5708, dist: 5.0, fov: 34, blur: 0, at: [0, 0, 0] }, b: { pitch: 1.5708, dist: 4.1, fov: 34, at: [0, 0, 0], turn: 0.5 } },
    { name: 'first light', role: 'wide', secs: 13, w: 2, oneway: true, a: { yaw: 0.85, pitch: 0.20, dist: 3.4, fov: 46, blur: 0, at: [-0.1, 0.40, -0.4] }, b: { pitch: 0.04, dist: 3.1, fov: 46, at: [0, 0.95, -0.2], turn: -0.62 } },
    { name: 'skim', role: 'close', secs: 12, w: 3, a: { yaw: -0.30, pitch: 0.10, dist: 1.45, fov: 52, blur: 0.1, at: [-0.30, 0.36, 0.1] }, b: { pitch: 0.07, dist: 1.10, fov: 52, at: [0.25, 0.38, 0], turn: 0.45 } },
    { name: 'grains', role: 'close', secs: 11, w: 2, a: { yaw: 0.35, pitch: 0.34, dist: 0.62, fov: 30, blur: 0.3, at: [0.50, 0.06, 0.25] }, b: { pitch: 0.26, dist: 0.40, fov: 30, at: [0.36, 0.07, 0.16], turn: -0.3 } },
    { name: 'the long crest', role: 'close', secs: 13, w: 2, a: { yaw: 0.10, pitch: 0.05, dist: 2.7, fov: 43, blur: 0, at: [-1.7, 0.86, -2.6] }, b: { pitch: 0.02, dist: 2.1, fov: 42, at: [-1.1, 0.86, -2.6], turn: -0.12 } },
    { name: 'the wheel', role: 'wide', secs: 14, w: 0, big: 3, a: { yaw: 0, pitch: -0.07, dist: 3.6, fov: 58, blur: 0, at: [0, 1.12, 0] }, b: { pitch: -0.10, dist: 3.0, fov: 53, at: [0, 1.16, 0], turn: 0 } },
    { name: 'under the wheel', role: 'close', secs: 13, w: 0, big: 2, a: { yaw: 0.35, pitch: -0.06, dist: 2.2, fov: 62, blur: 0, at: [0, 0.82, 0] }, b: { pitch: -0.08, dist: 2.7, fov: 58, at: [0, 1.02, 0], turn: -0.40 } },
  ],
  tick(app, dt, f, E, m) {
    const e = (k, v, a, b) => (m[k] = (m[k] ?? 0) + (v - (m[k] ?? 0)) * Math.min(1, dt * (v > (m[k] ?? 0) ? a : b)));
    e('g', 0.18 + 0.58 * f.energy * f.level + 0.4 * f.air + (E.drop ? 2 : 0), 2, 0.7); e('p', 0.35 + 0.75 * f.level, 0.8, 0.5); e('a', f.bass * (1 - f.idle), 5, 1.1); e('b', f.mid * (1 - f.idle), 5, 1.1); e('c', f.high * (1 - f.idle), 5, 1.1);
    const p = app.cam.eye || [0, 9, 0], down = 1 - ss(0.19, 0.28, p[1] - ground(p[0], p[2])), was = m.eye || p; m.eye = [...p];       // is the camera down among the grains?
    grand = app.cam.held && !app.cam.view ? 0 : app.big.v;       // never once you have placed the camera yourself
    return { water: null, sky: 0.93, sun: [0.02, 0.185, -0.98], vbox: [0, 0.75, 0, 3.3], fog: [0.055, 3.0, 0.02, 0.5 - 0.4 * app.big.v], fogC: [0.002, 0.0015, 0.002, 0.05], wA: [m.g, m.p, down, 0], wB: [m.a, m.b, m.c, 0], wC: [p[0] - was[0], p[1] - was[1], p[2] - was[2], 0], powder: 0, beads: 0.25, bright: 0.037, key: 1.3, rim: 0.45, dark: 0.36,
      wave: { from: [0, 0.1, 0], out: [0, -5, 0], speed: 1 / LAG, throw: 0.030, light: 0.12, reach: 2.4 } };
  },
  scenes: [['Eclipse Dunes', 'stone', 'gold', 'diamond', 0.2, 'coral'], ['Moonlit Dunes', 'stone', 'silver', 'stardust', 0.25, 'frost'], ['Violet Sands', 'stone', 'opal', 'stardust', 0.3, 'violet']],
};
