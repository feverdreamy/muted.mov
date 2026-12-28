// The black hole. Every ray of light is bent on its way past, so the far side of the disc rises over the top and the stars
// smear into arcs. The disc is the spectrum: deep notes far out, high ones at the brink. On a drop it swallows itself,
// and what comes back out is a galaxy.
const map = /* wgsl */`
// G.wA: size of the hole, galaxy, ignition, compression   G.wB: how far the disc has turned, and since the galaxy was born, and how far a pale palette leans on its colour
const IN = 0.62; const OUT_ = 2.55;
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
fn stars(d: vec3f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 3; k++) { let s = 80.0 + 90.0 * f32(k); let q = d * s; let i = floor(q); let r = h33(i); let f = length(fract(q) - 0.5 - (r - 0.5) * 0.6); c += mix(vec3f(1.0), ramp(r.y), 0.45) * step(0.955, r.z) * smoothstep(0.12, 0.0, f) * (0.25 + 1.8 * r.x * r.x) * (0.5 + ear[u32(r.y * 47.0)] * 1.4); } return c; }
fn heavens(d: vec3f) -> vec3f { let l = dot(d, vec3f(0.3512, 0.8027, -0.4816)); return stars(d) * (0.7 + 1.2 * exp(-l * l * 9.0)); }       // black, with one lane where the stars crowd together
fn ringed(r: f32, late: f32) -> f32 { let ago = max(r - IN, 0.0) * 0.42 + late; let k = 0.5 * (kicked(ago) + kicked(ago + 0.035)); return k * k; }       // a beat leaves the brink the moment you hear it and runs outward as one ring. late: how ragged its front is
fn behind(r: f32) -> f32 { let x = (r - IN) / (OUT_ - IN); let C = G.camPos.xyz; let D = length(C); return smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.8, x) * (1.0 - smoothstep(2.4, 4.6, D) * (1.0 - smoothstep(0.13, 0.27, abs(C.y) / D))) * (1.0 - G.wA.y); }       // how well the disc hides what lies behind it: from afar and side on the ring shines through from below, up close or from above it must not
fn clearOf(b: f32, r: f32, p: vec3f) -> f32 { let u = (b - 1.0) * 0.585; let v = r - 0.66; let k = 0.13 * smoothstep(0.02, 0.28, dot(p, normalize(G.camPos.xyz))); return 0.5 * (u + v + sqrt((u - v) * (u - v) + k * k)); }       // above 0 where the last bit of disc before the brink may show: beside the black (b: how far out this ray passes, 1 at its edge), never over it, and with no sharp corner where the near rim meets it
fn beam(g: f32) -> f32 { let q = g * g * g; return 1.13 * q / (1.0 + 0.13 * q); }       // the side turning toward you is brighter, but never burnt out
fn gas(p: vec3f, d: vec3f, b1: f32) -> vec4f {    // the glowing disc where a ray passes through it. b1: how far out the ray passes, 1 at the edge of the black
  let r = length(p.xz) / max(1.0 - G.wA.w * G.wA.w, 0.02); let x = (r - IN) / (OUT_ - IN); if (x < -0.19 || x > 1.0) { return vec4f(0.0); } let th = atan2(p.z, p.x); let om = 1.0 / pow(r, 1.5); var n = 0.0;
  for (var k = 0; k < 2; k++) { let f = fract(G.wB.x * 0.10 + 0.5 * f32(k)); let a = th - om * (f - 0.5) * 10.0; let w = 1.0 - abs(2.0 * f - 1.0); let q = vec3f(cos(a) * r * 2.2, r * 9.0 + 7.0 * f32(k), sin(a) * r * 2.2); n += w * (0.55 * n3(q).w + 0.45 * n3(q * vec3f(2.7, 3.1, 2.7)).w); }
  let b = heard(1.0 - sat(x), 0.0); let kk = ringed(r, 0.09 * sat(n)); let prof = smoothstep(-0.19, -0.13, x) * (0.45 + 0.55 * smoothstep(-0.06, 0.06, x)) * pow(1.0 - sat(x), 1.3) * smoothstep(-0.02, 0.02, clearOf(b1, length(p.xz), p)); let v = normalize(vec3f(-p.z, 0.0, p.x)); let g = 1.0 / (1.0 + 0.50 / sqrt(r) * dot(v, d)); let den = prof * pow(sat(n * 1.7 - 0.36), 1.7);
  let e = den * (0.35 + 2.4 * b * b + (1.4 + 2.4 * smoothstep(0.0, 0.5, x)) * kk) * beam(g) * (0.6 + 1.2 * G.hits.w); return vec4f(ramp(0.89 - G.wB.z * smoothstep(0.02, 0.35, x) - 0.65 * pow(sat(x), 0.75) + 0.10 * (g - 1.0) + 0.16 * kk) * e * 1.25, max(sat(den * 1.2), 1.2 * behind(r)));
}
fn sky(d0: vec3f) -> vec3f {
  let rs = G.wA.x; var p = G.camPos.xyz; var d = d0; var c = vec3f(0.0); var T = 1.0; let gone = G.wA.y; let fl = G.wA.z; let b0 = length(cross(p, d0));
  if (rs > 0.004) {
    let D = length(p); if (D > 5.0) { let b = dot(p, d); let q = b * b - (D * D - 25.0); if (q > 0.0 && b < 0.0) { p += d * (-b - sqrt(q)); } else { return heavens(d); } }
    let L2 = dot(cross(p, d), cross(p, d)); var dead = false; let b1 = sqrt(L2 * (1.0 / (6.75 * rs * rs) + rs / (D * D * D)));
    for (var i = 0; i < 90; i++) {
      let r2 = dot(p, p); let r = sqrt(r2); if (r < rs * 1.01 || (L2 < 6.7 * rs * rs && r < 0.37 && dot(p, d) < 0.0)) { dead = true; break; } if (r > 5.2 && dot(p, d) > 0.0) { break; }
      var h = clamp((r - rs * 0.7) * 0.14, 0.012, 0.40); if (abs(d.y) > 1e-4) { let ty = -p.y / d.y; if (ty > 0.0) { h = min(h, max(ty * 1.02, 0.012)); } } d += -1.5 * rs * L2 * p / (r2 * r2 * r) * h; let q = p + d * h;
      if (p.y * q.y < 0.0) { let g = gas(mix(p, q, p.y / (p.y - q.y)), normalize(d), b1); let visible = (1.0 - gone) * mix(1.0, smoothstep(0.91, 1.06, b1), smoothstep(0.0, 0.13, gone));
        c += T * g.rgb * visible; T *= 1.0 - g.a * 0.75 * visible; }
      p = q;
    }
    if (dead) { T = 0.0; } d = normalize(d);
  }
  c += T * heavens(d);
  // Light stays on the last orbit until the shadow has closed. No screen-space blast.
  let core = max(0.0, b0 - 2.6 * rs);
  let exposed = smoothstep(2.45 * rs, 2.78 * rs + 0.001, b0);
  c += exposed * ramp(0.78) * fl * (0.32 * exp(-core * 4.0) + 0.24 * exp(-core * core * 145.0));
  c += ramp(0.92) * gone * (1.0 - smoothstep(0.0, 0.05, rs)) * (0.10 * exp(-b0 * 3.0) + 0.55 * exp(-b0 * b0 * 40.0)) * (0.5 + 1.3 * G.bands.x);
  return c;
}
`;
const step = /* wgsl */`
fn offHole(p: vec3f, rs: f32) -> f32 {             // 0 for a thing hanging in front of the hole as you see it, 1 anywhere else
  let C = G.camPos.xyz; let D = length(C); let v = p - C; let z = dot(v, -C) / D; if (rs < 0.004 || z <= 0.0 || z > D) { return 1.0; } return smoothstep(1.02, 1.25, length(v + C * (z / D)) / z * D / (2.6 * rs));
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let u = hf(i * 5u + 21u); let h = hf(i * 5u + 22u); let h1 = hf(i * 5u + 23u); let h2_ = hf(i * 5u + 24u); let h3 = hf(i * 5u + 25u); let h4 = hf(i * 5u + 26u); let B = select(G.grB, G.grE, isSecond(i)); let gone = G.wA.y; let col = G.wA.w; let T = G.wB.x; let rs = G.wA.x; let C = G.camPos.xyz; let D = length(C); let clear = mix(0.27, 1.0, smoothstep(0.25, 0.85, max(G.grB.z, G.grE.z)));       // see-through grains add up where solid ones hide each other, so they need less light each
  let since = G.wB.w; let ga = sqrt(-2.0 * log(max(h3, 1e-4))); let g1 = ga * cos(h4 * TAU); let g2 = ga * sin(h4 * TAU); var A = vec3f(0.0); var glow = 0.0; var ct = 0.5; var size = 0.9; let far_star = u > 0.93;
  // Fix the winding number once per crossing. Taking the shortest arc every
  // frame would make a grain jump sides as its two orbits pass opposition.
  var discAngle = 0.0; var discRef = 0.0;
  if (u < 0.80) {                                   // the disc, fraying at its rim
    let x0 = pow(h, 1.25); let x = 1.11 * x0 - 0.11 + 0.13 * x0 * x0 * x0 * g2; var r = IN + (OUT_ - IN) * x; let b = heard(1.0 - x, 0.0); let kk = ringed(r, 0.12 * h2_ * h2_ + 0.03 * h1) / (1.0 + 0.25 * r); let w = 1.0 / pow(r, 1.5); var a = h1 * TAU + T * 1.25 * w;
    a += 0.03 * g1 + (0.34 - 0.20 * smoothstep(0.7, 1.05, x)) * sin(3.0 * (a - 4.2 * w + r - T * 0.22));       // three standing arms that the grains stream through, so they never wind themselves up
    r = mix(r + 0.09 * kk, 0.03, col * col); a += col * col * 3.2 / (r + 0.42);
    discAngle = a; discRef = h1 * TAU + G.wD.x * 1.25 * w; A = vec3f(cos(a) * r, 0.0, sin(a) * r); let near = smoothstep(0.35, 1.3, length(A - C));
    A.y = (1.0 - col) * (g1 * 0.010 * r + b * b * 0.13 * r * h2_ * h2_ * h2_ * sign(g2) * smoothstep(1.0, 0.55, x) * near + kk * mix(0.25, 1.0, smoothstep(0.0, 0.8, r - IN)) * (0.12 * mix(0.3, 1.0, near) + (0.06 * g1 + 0.28 * h2_ * h2_ * h2_ * h2_ * smoothstep(0.5, 1.4, r - IN)) * near));       // the ring lifts the disc as it passes and throws up a little spray, lower by the brink so the black stays clear, and never into the lens
    let v = vec3f(-sin(a), 0.0, cos(a)); let g = 1.0 / (1.0 + 0.50 / sqrt(max(r, 0.5)) * dot(v, normalize(A - C)));
    ct = 0.95 - G.wB.z * smoothstep(0.02, 0.35, x) - 0.70 * pow(max(x, 0.0), 0.75) + 0.032 * g1 + 0.22 * kk; glow = clear * (0.16 + 0.55 * B.y) * (0.10 + 1.9 * b * b + (1.4 + 3.0 * smoothstep(0.0, 0.5, x)) * kk + 0.9 * col) * beam(g) * max(1.15 - 0.7 * x, 0.2); size = 0.85 + 0.25 * b;
    if (r < 0.66 && rs > 0.004) { let v = A - C; let zz = max(dot(v, -C) / D, 1e-3); let be = length(v + C * (zz / D)) / zz; let te = 2.0 * G.bend.x * max(zz - D, 0.0) / (D * zz); let e0 = select(0.0, -0.013, zz < D); size *= smoothstep(e0, e0 + 0.03 + e0 * 0.3, clearOf(0.5 * (be + sqrt(be * be + 4.0 * te)) * D / (2.6 * G.bend.x), r, A)); }       // the last ones to fall in fill the gap beside the black, and never cover it
  } else {                                          // dust and far companions, for the hole to smear. The beat goes on out through them
    let r = 2.4 + 3.6 * h; let kk = ringed(r, 0.15 * h2_); let z = 2.0 * h1 - 1.0; let a = h2_ * TAU + T * 0.35 / r;
    discAngle = a; discRef = h2_ * TAU + G.wD.x * 0.35 / r; let s = sqrt(1.0 - z * z); A = vec3f(cos(a) * s, z * 0.8, sin(a) * s) * r * (1.0 - select(0.8, 0.0, far_star) * col) * (1.0 + 0.03 * kk); let f = ear[min(47u, u32(k.h * 48.0))]; let m = h4 * h4 * h4 * h4; ct = h3; glow = (0.06 + 0.3 * B.y) * (0.08 + 1.4 * f * f + 1.2 * kk) * (0.35 + 2.2 * m);
    size = (0.45 + 0.55 * m) * smoothstep(0.5, 1.3, length(A - C)) * offHole(A, G.bend.x);       // none of it may drift across the black, or past the end of your nose
  }
  if (gone > 0.0 && !far_star) {                                 // the galaxy that comes out: two long arms, a bright heart, everything still flying outward. The arms start all the way round the heart, so it stays a ball
    var r = 0.10 - log(1.0 - h * 0.965) * 0.92; let ex = 1.0 - 0.78 * exp(-since * (0.94 + 0.82 * h2_ * h2_));
    var armAngle = h4 * TAU; var armRef = armAngle; var P_ = vec3f(0.0); var gg = 0.0; var gc = 0.0; if (h1 < 0.17) { let z = 2.0 * h2_ - 1.0; let s = sqrt(1.0 - z * z); let q = 0.42 * pow(h, 1.6); P_ = vec3f(cos(h4 * TAU) * s, z * 0.75, sin(h4 * TAU) * s) * q; gg = 0.8 + 1.2 * G.bands.x; gc = 0.95 - 0.3 * h; }
    else { let pick = hf(i * 5u + 27u); let arm = floor(h2_ * 2.0) * PI + select(0.0, 1.25, pick < 0.16); let sp = select(select(0.36, 1.0, pick > 0.52), 1.7, pick > 0.84) * (0.30 + 0.70 * h) * (0.85 + 0.22 * sin(h * 60.0)) + 2.2 * exp(-9.0 * (r - 0.10)); let base = arm + log(r / 0.10) * 1.75 + g1 * sp * 0.55;
      let speed = 0.14 / (0.35 + 0.25 * r); let a = base - G.wB.y * speed;
      armAngle = a; armRef = base - G.wD.y * speed; let b = heard(sat(r / 3.2), 0.0); let late = 0.12 * h2_ * h2_ + r * 0.36; let k0 = 0.5 * (kicked(late) + kicked(late + 0.035)); let kk = k0 * k0; let R_ = r + 0.07 * kk; P_ = vec3f(cos(a) * R_, g2 * (0.016 + 0.05 * exp(-r * 1.4)) + kk * (0.07 + 0.04 * g1), sin(a) * R_); gg = 0.55 + 2.2 * b * b + 2.6 * kk; gc = 0.90 - G.wB.z * smoothstep(0.1, 0.6, r) - 0.24 * r + 0.35 * step(0.90, pick) + 0.15 * kk; }
    // Inner orbits lead. The two streams fold into the plane of the galaxy
    // while they are still visible, then lose their extra heat from inside out.
    let travel = gone * (1.0 - gone);
    let g = gone + travel * (0.86 - 1.58 * h - 0.16 * h2_) * G.wD.z;
    let arc = 4.0 * g * (1.0 - g);
    if (gone < 1.0) {
      let theta = mix(discAngle, armAngle + TAU * round((discRef - armRef) / TAU), g)
                + arc * (1.05 - 0.76 * h) * G.wD.z;
      let radius = mix(length(A.xz), length(P_.xz) * ex, g) * (1.0 - 0.16 * arc);
      A = vec3f(cos(theta) * radius, mix(A.y, P_.y * ex, g), sin(theta) * radius);
    } else { A = P_ * ex; }
    let trail = 0.15 * g * ex * exp(-since * 0.9) * (0.4 + h2_);
    A += vec3f(g1, g2, sin(h4 * 50.0)) * trail;
    let ax = G.wC.xyz; let w = G.wC.w * gone;
    A = A * cos(w) + cross(ax, A) * sin(w) + ax * dot(ax, A) * (1.0 - cos(w));
    let ember = G.wA.z * exp(-22.0 * (g - 0.60) * (g - 0.60));
    glow = mix(glow, clear * (0.7 + 0.9 * clear) * (0.22 + 0.5 * B.y) * gg, g)
         * (1.0 + 0.48 * ember + 0.45 * G.wA.z * g);
    ct = mix(ct, gc, g) + 0.10 * ember;
    size = mix(size, 0.9, g) * mix(1.0, offHole(A, G.bend.x), smoothstep(0.0, 0.10, gone));
  }
  if (G.bend.x > 0.004 && G.bend.x < 0.2) { let v = lensed(i, A) - C; let z = dot(v, -C) / D; if (z > D) { size *= smoothstep(0.94, 1.02, length(v + C * (z / D)) / z * D / (2.6 * G.bend.x)); } }       // while the hole is still growing, light from behind it does not yet bend all the way round: that part stays dark
  let to = A; let nv = (to - (*p).pos) / max(dt, 1e-3); let jump_ = first || length(nv) > 14.0; (*p).vel = select(nv, vec3f(0.0), jump_); (*p).pos = to; (*o).ct = ct; (*o).glow = glow; (*o).size = size * smoothstep(0.0, 0.10, length(to - C) - 0.05);
  if (h4 < 0.14 && rs > 0.004) { let f = to - C * (dot(to, C) / (D * D)); let q = dot(f, G.camU.xyz); let s2 = q * q / (dot(f, f) + 1e-6); let y2 = C.y * C.y / (D * D); let e = lensed(i, to); let t = C.y / (C.y - e.y + 1e-6); let q3 = C + (e - C) * t; let hid = select(0.0, behind(length(q3) + 0.10) * smoothstep(0.0, 0.2, dot(q3, C) / D), t > 0.0 && t < 1.0); (*o).size *= mix(1.0, smoothstep(0.03, 0.22, abs(dot(to, C) / D)) * sqrt(y2 + (1.0 - y2) * s2) * (1.0 - 0.9 * hid), smoothstep(0.004, 0.10, rs)); }       // the few seen the long way round make the thin bright ring: spread evenly along it, and hidden while they change sides or pass behind the disc
}
`;
export default {
  id: 7, key: 'horizon', label: 'Event Horizon', map, step, floor: 2.0, far: 8, amount: 1, pool: false,
  under(app, x, y) {                            // the mouse on the disc: it glows but has no surface to measure, so its plane is worked out
    const e = app.cam.eye, d = app.cam.ray(x, y, innerWidth, innerHeight), k = -e[1] / d[1]; if (!(k > 0)) return null; const p = [e[0] + d[0] * k, 0.02 * Math.sign(e[1]), e[2] + d[2] * k], r = Math.hypot(p[0], p[2]); return r > 0.62 && r < 2.8 ? p : null;
  },
  place: { big: [0, 1.12], c: [0, 0, 0], size: 2.0, floor: -9, hole: 1.55, near: [0.9, 0.05, 0.9], views: { front: { pitch: 0.10, dist: 5.6, fov: 36 }, top: { dist: 10.4, fov: 30 }, low: { pitch: 0.035, dist: 3.2, fov: 58 }, inside: { tgt: [0.95, 0.03, 0.6], pitch: 0.10, dist: 0.4, fov: 60 } } },
  shots: [
    { name: 'whole', pitch: [0.08, 0.17], dist: [5.0, 5.7], fov: 36, blur: 0.05, w: 4 }, { name: 'high', pitch: [0.45, 0.75], dist: [5.2, 5.9], fov: 38, blur: 0.05, w: 2 }, { name: 'brink', pitch: [0.05, 0.10], dist: [2.4, 2.9], fov: 46, blur: 0.15, w: 2 }, { name: 'plane', pitch: [0.03, 0.06], dist: [3.4, 3.9], fov: 52, blur: 0.15, r: 0.5, w: 1 },
  ],
  // no fixed side: every shot may start from anywhere around it
  across: { skim: 3, river: 3, brink: 3, portrait: 1.5 },
  films: [
    { name: 'the eye opens', role: 'wide', secs: 14, w: 3, a: { pitch: 0.045, dist: 5.3, fov: 34 }, b: { pitch: 0.60, dist: 5.7, turn: 0.45 } },
    { name: 'portrait', role: 'wide', secs: 14, w: 3, a: { pitch: 0.11, dist: 6.2, fov: 32 }, b: { pitch: 0.13, dist: 4.5, turn: 0.40 } },
    { name: 'crown', role: 'wide', secs: 13, w: 2, a: { pitch: 0.92, dist: 6.8, fov: 34 }, b: { pitch: 0.36, dist: 5.2, turn: 0.75 } },
    { name: 'from above', role: 'wide', secs: 13, w: 1.5, big: 1, a: { pitch: 1.5708, dist: 10.4, fov: 30 }, b: { pitch: 1.5708, dist: 9.0, turn: 0.55 } },
    { name: 'passing by', role: 'wide', secs: 13, w: 2, a: { pitch: 0.20, dist: 4.6, fov: 38, at: [1.15, 0, 0] }, b: { pitch: 0.13, dist: 3.9, at: [0.45, 0.05, 0], turn: 0.45 } },
    { name: 'brink', role: 'close', secs: 12, w: 2, a: { pitch: 0.09, dist: 2.7, fov: 36, at: [0.30, 0.16, 0] }, b: { pitch: 0.06, dist: 2.0, at: [0.42, 0.10, 0], turn: 0.35 } },
    { name: 'skim', role: 'close', secs: 12, w: 2, a: { pitch: 0.07, dist: 3.0, fov: 52, at: [0, 0.12, 0] }, b: { pitch: 0.06, dist: 1.75, at: [0, 0.16, 0], turn: 0.5 } },
    { name: 'arch', role: 'close', secs: 12, w: 1.5, a: { pitch: 0.12, dist: 3.4, fov: 24, at: [-0.25, 0.42, 0] }, b: { pitch: 0.10, dist: 3.0, at: [0.25, 0.42, 0], turn: 0.35 } },
    { name: 'river', role: 'close', secs: 11, w: 2, a: { pitch: 0.27, dist: 0.90, fov: 34, blur: 0.25, at: [1.50, 0, 0.80] }, b: { pitch: 0.21, dist: 0.60, blur: 0.3, at: [1.12, 0, 0.52], turn: 0.3 } },
    { name: 'galaxy', role: 'wide', secs: 15, w: 0, big: 3, a: { pitch: 0.12, dist: 6.0, fov: 38 }, b: { pitch: 0.34, dist: 6.8, turn: 0.55 } },
    { name: 'into the arms', role: 'close', secs: 13, w: 0, big: 1, a: { pitch: 0.30, dist: 3.9, fov: 38, at: [0.4, 0, 0.3] }, b: { pitch: 0.16, dist: 2.7, at: [0.2, 0, 0.2], turn: 0.6 } },
  ],
  tick(app, dt, f, E, m) {
    if (m.T === undefined) Object.assign(m, { T: 0, T0: 0, rs: 0.225, g: 0, n: 0, tip: 0, yaw: 0, th: 0 }); const b = app.big, on = b.on && b.n > 0, t = b.t, S = Math.max(app.cur.gB[2], app.cur.hB[2]);       // S: how solid the grains are. See-through ones shine more, and need less help
    m.T += dt * (0.55 + 1.5 * f.energy * f.level + 0.8 * f.kick);
    // The approach takes a little under one second. At the musical accent
    // the shadow starts to close and the two spiral arms catch its light.
    const ease = x => {
      const u = Math.max(0, Math.min(x, 1 - x));
      const y = u * u * u * (10 + u * (6 * u - 15));
      return x > 0.5 ? 1 - y : y;
    };
    if (on && m.n !== b.n) {
      m.n = b.n; m.T0 = m.T; m.anchor = m.T + 1.65; m.direction = 1;
      const q = app.cam.pose || app.cam.cur;
      m.yaw = q.yaw; m.tip = Math.max(0, 0.95 - Math.abs(q.pitch));
    }
    const elapsed = Math.max(0, t - (m.lastT ?? t)); m.lastT = t;
    if (on && m.direction === 1) m.u = Math.min(1, Math.max(0, (t - 0.42) / 1.63));
    else {
      if (!on && m.u === 1) { m.anchor = m.T + 2.15; m.direction = -1; }
      m.u = Math.min(1, Math.max(0, (m.u || 0) + elapsed * (on ? 0.67 : -0.32)));
    }
    m.g = ease(m.u);
    const opening = m.direction === 1 && on;
    const col = opening ? 0.54 * ease(t / 1.10) * (1 - ease((t - 1.05) / 1.0)) : 0;
    const fl = opening ? ease((t - 0.57) / 0.76) * (1 - ease((t - 1.33) / 1.28)) : 0;
    m.rs = opening ? (0.225 + 0.058 * ease(t / 0.94)) * (1 - ease((t - 0.86) / 0.91))
                   : 0.225 * (1 - ease((m.u - 0.06) / 0.88));
    m.th += (f.kick * f.kick - m.th) * Math.min(1, dt * (f.kick * f.kick > m.th ? 40 : 9)); const rs = m.rs * (1 + 0.05 * m.th * (1 - col));       // the hole itself gives a small heave on a beat
    const pc = app.cur.ramp[11], pale = Math.min(1, Math.max(0, (Math.min(...pc) / Math.max(...pc, 1e-3) - 0.5) * 4));       // 1 for a palette whose bright end is nearly white, like frost
    const D2 = app.cam.eye ? app.cam.eye.reduce((s, x) => s + x * x, 0) : 30, L2 = 6.75 * rs * rs / (1 + 6.75 * rs ** 3 / D2 ** 1.5), bend = rs * Math.min(1.35, Math.sqrt(D2 / Math.max(D2 - L2, 0.2 * D2)));       // from close by the black looks a touch bigger, and the grains keep to its edge
    return { water: null, sky: 0, sun: [0.2, 0.9, 0.4], vbox: [0, -40, 0, 0.5], fog: [0, 0, 0, 0], fogC: [0, 0, 0, 0], wA: [rs, m.g, fl, col], wB: [m.T, m.T - m.T0, 0.13 * pale, Math.max(0, t - 0.74)],
      wD: [m.anchor || 0, (m.anchor || 0) - m.T0, m.direction || 1, 0], bend, wC: [Math.cos(m.yaw), 0, -Math.sin(m.yaw), m.tip], wave: { throw: 0, light: 0 }, powder: 0, beads: 0.1, motes: 0.5, grain: 0.85, bright: 0.032 + 0.008 * S, key: 0.5, bloom: 0.28 + 0.52 * S, dark: 0.0 };
  },
  scenes: [['Event Horizon', 'ink', 'stardust', 'plankton', 0.35, 'furnace'], ['Violet Singularity', 'ink', 'stardust', 'plankton', 0.3, 'violet'], ['Cold Horizon', 'ink', 'stardust', 'plankton', 0.2, 'frost']],
};
