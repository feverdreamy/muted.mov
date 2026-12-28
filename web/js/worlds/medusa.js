import { clamp, smooth } from '../util.js';
// The deep. One great jellyfish swims on the beat; sound runs down its tentacles. The plankton lights up as each kick
// passes through the water. And when the music drops, the plankton turns out to be something much larger.
const map = /* wgsl */`
// G.wA: centre, contraction   G.wB: lean, how fast it is contracting   G.wC: the whale, its heading   G.wD: its swimming phase
const SQ = 0.48;                                     // how far the margin closes on a full stroke
fn bellR(s: f32, th: f32) -> vec2f {                // radius and height of the bell at s (0 crown, 1 margin); the squeeze runs from crown to margin; the scallops live only at the margin, so a squeezed bell stays round from above
  let c = sat(G.wA.w - G.wB.w * 0.10 * s); let a = s * 1.66; let s8 = s * s * s * s * s * s * s * s; let r = 0.80 * (1.0 - SQ * c * s * s) * pow(sin(a), 0.92) * (1.0 + 0.035 * cos(16.0 * th) * s8 * s8); return vec2f(r, 0.54 * (1.0 + 0.28 * c) * cos(a) - 0.05 * s * s * c);
}
fn lean(q: vec3f) -> vec3f { return vec3f(q.x + G.wB.x * q.y, q.y, q.z + G.wB.y * q.y); }
fn bellAt(s: f32, th: f32) -> vec3f { let b = bellR(s, th); return G.wA.xyz + lean(vec3f(cos(th) * b.x, b.y, sin(th) * b.x)); }
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
fn skin(q: vec3f, d: vec3f, k: f32) -> vec3f {      // light from one crossing of the glassy bell
  let H = 0.54 * (1.0 + 0.28 * G.wA.w); let rho = length(q.xz); let a = atan2(rho / 0.80, q.y / H); let s = a / 1.66; if (s > 1.0) { return vec3f(0.0); }
  let th = atan2(q.z, q.x); let n = normalize(vec3f(q.x / 0.64, q.y / (H * H), q.z / 0.64)); let nd = abs(dot(n, d)); let edge = min(0.055 / (nd + 0.035), 1.0); let tex = n3(vec3f(q.x, q.y, q.z) * 7.0).w;
  let canal = pow(abs(cos(8.0 * th)), 160.0 * s + 8.0) * smoothstep(0.16, 0.30, s); let fine = pow(abs(cos(48.0 * th + 3.0 * tex)), 30.0) * smoothstep(0.5, 0.9, s); let ring = exp(-pow((s - 0.955) * 85.0, 2.0)) + 0.5 * exp(-pow((s - 0.985) * 130.0, 2.0)); let clover = 0.30 * (1.0 + 0.42 * cos(4.0 * th)); let gx = s - clover; let gon = (exp(-pow((gx - 0.030) * 110.0, 2.0)) + exp(-pow((gx + 0.030) * 110.0, 2.0)) + 0.40 * smoothstep(0.034, 0.024, abs(gx)) * pow(abs(cos(70.0 * th + 40.0 * gx)), 5.0)) * smoothstep(0.05, 0.12, s);
  let b = heard(s * 0.7, s * 0.28); let kk = kicked(s * 0.34); let lip = smoothstep(1.0, 0.985, s);
  var c = ramp(0.30 + 0.35 * s) * edge * (0.22 + 0.5 * b * b) * (0.6 + 0.8 * tex); c += ramp(0.62) * canal * (0.04 + 0.36 * b * b + 0.60 * kk * kk) * (0.25 + 0.75 * edge); c += ramp(0.75) * fine * 0.05 * (0.4 + 2.0 * b); c += ramp(0.90) * ring * (0.06 + 0.45 * kk * kk + 0.2 * b); c += ramp(0.80) * gon * (0.05 + 0.35 * G.bands.x * G.bands.x + 0.30 * G.hits.x);
  return c * k * lip * (1.0 - 0.45 * big());
}
fn sky(d: vec3f) -> vec3f {
  // black water, with only a breath of colour far above: the creatures are the light down here
  let up = sat(d.y); var c = G.bg0.rgb * 0.5 + ramp(0.24) * 0.016 * up * up * up;
  // the bell itself: where the view crosses it, outside and in
  let ro = G.camPos.xyz - G.wA.xyz; let b = dot(ro, d); let cc = dot(ro, ro) - 1.10; let disc = b * b - cc; if (disc > 0.0) {
    let H = 0.54 * (1.0 + 0.28 * G.wA.w); let t0 = max(-b - sqrt(disc), 0.0); let t1 = -b + sqrt(disc); let ds = (t1 - t0) / 22.0; var e0 = 9.0; var i0 = 9.0; if (t1 > 0.0) { for (var i = 0; i <= 22; i++) {
      let tt = t0 + ds * f32(i); var q2 = ro + d * tt; q2 = vec3f(q2.x - G.wB.x * q2.y, q2.y, q2.z - G.wB.y * q2.y); let rho = length(q2.xz); let s = sat(atan2(rho / 0.80, q2.y / H) / 1.66); let sq = 1.0 - SQ * sat(G.wA.w - G.wB.w * 0.10 * s) * s * s; let e = length(vec2f(rho / (0.80 * sq), q2.y / H)); let e1 = e - 1.0; let i1 = e - 0.84;
      if (i > 0 && e1 * e0 < 0.0) { let f = e0 / (e0 - e1); var h = ro + d * (tt - ds * (1.0 - f)); h = vec3f(h.x - G.wB.x * h.y, h.y, h.z - G.wB.y * h.y); h = vec3f(h.x / sq, h.y, h.z / sq); c += skin(h, d, 1.0); }
      if (i > 0 && i1 * i0 < 0.0) { let f = i0 / (i0 - i1); var h = ro + d * (tt - ds * (1.0 - f)); h = vec3f(h.x - G.wB.x * h.y, h.y, h.z - G.wB.y * h.y); h = vec3f(h.x / sq, h.y, h.z / sq) / 0.84; c += skin(h, d, 0.4); }
      if (e1 < 0.0 && s < 0.98) { c += ramp(0.55) * ds * (0.035 + 0.30 * G.bands.x * G.bands.x + 0.35 * G.hits.x) * exp(-rho * 3.0); } e0 = e1; i0 = i1; } }
  }
  return c;
}
`;
const step = /* wgsl */`
fn little(s: f32, th: f32, c: f32) -> vec3f {
  let r = sin(s * 1.6) * (1.0 - 0.36 * c * s);
  return vec3f(cos(th) * r, 0.75 * cos(s * 1.6) * (1.0 + 0.2 * c), sin(th) * r);
}
fn stroke(ago: f32) -> f32 { return 0.25 * (kicked(max(ago - 0.15, 0.0)) + kicked(max(ago - 0.05, 0.0)) + kicked(ago + 0.05) + kicked(ago + 0.15)); }      // a beat with its corners rounded, so a string bends as it passes and never kinks
fn swell(nt: f32, ago: f32) -> f32 { var a = 0.0; for (var j = 0; j < 6; j++) { a += heard(nt, ago + 0.085 * f32(j)); } return 1.0 - exp(-a / 6.0 * 1.3); }      // how loud a note has been over the last half second: slow enough to bend a string with, where the raw sound would only shake it
fn girth(s: f32) -> f32 { return 1.85 * pow(s, 0.42) * pow(1.0 - s, 0.95) + 0.075; }
fn beat_(s: f32) -> f32 { return (0.08 + 0.62 * s * s) * sin(G.wD.x - s * 3.1); }
struct Skin { p: vec3f, n: vec3f, s: f32, line_: f32 };
fn whale(i: u32) -> Skin {                          // one grain's place on a humpback made of light
  var o: Skin; let a = hf(i * 5u + 31u); let b = hf(i * 5u + 32u); let c = hf(i * 5u + 33u); let e = hf(i * 5u + 34u); let cp = cos(G.wD.y); let sp = sin(G.wD.y); let F = vec3f(cos(G.wC.w) * cp, sp, sin(G.wC.w) * cp); let S0 = vec3f(-sin(G.wC.w), 0.0, cos(G.wC.w)); let U0 = vec3f(-cos(G.wC.w) * sp, cp, -sin(G.wC.w) * sp); let cr = cos(G.wD.z); let sr = sin(G.wD.z); let S = S0 * cr + U0 * sr; let U = U0 * cr - S0 * sr; let L = 5.9; let sg = select(-1.0, 1.0, b > 0.5); let l0 = fract(b * 2.0);
  if (a < 0.70) {
    let s = 1.0 - pow(1.0 - b, 0.62); var ph = c * TAU; let belly = step(3.6, ph) * step(ph, 5.82) * step(s, 0.34 + 0.24 * sqrt(hf(i * 5u + 38u)) * (1.0 - abs(ph - 4.71) * 0.35)); if (belly > 0.5 && e < 0.72) { ph = 3.6 + (floor((ph - 3.6) / 2.22 * 24.0) + 0.5) / 24.0 * 2.22; o.line_ = 1.0; } let g = girth(s); let jaw = 1.0 + 0.24 * sat(1.0 - pow((ph - 4.71) / 1.25, 2.0)) * max(sin(PI * s / 0.56), 0.0);
    if (hf(i * 5u + 35u) < 0.12) { let k = floor(hf(i * 5u + 36u) * 4.0); ph = 0.75 + 0.55 * k + 0.22 * sin(s * 9.0 + k * 2.0); o.line_ = 1.0; }
    let back = exp(-pow((ph - 0.5 * PI) * 5.0, 2.0)) * smoothstep(0.585, 0.655, s) * smoothstep(0.735, 0.66, s); o.n = S * cos(ph) + U * sin(ph); o.p = -F * (s - 0.42) * L + S * cos(ph) * g * 0.50 + U * (sin(ph) * g * 0.46 * jaw + beat_(s) + 0.17 * back); o.s = s;
  } else if (a < 0.735) {                           // the mouth, curving down to the corner, and the bright eye just behind it
    let s = 0.004 + 0.205 * l0; let q = l0 * l0; let ph = 0.30 - 0.62 * q * q; let g = girth(s); o.p = -F * (s - 0.42) * L + S * sg * cos(ph) * g * 0.506 + U * (sin(ph) * g * 0.47 + beat_(s)); o.n = S * sg; o.s = s; o.line_ = 1.0;
    if (c < 0.05) { let ez = c * 40.0 - 1.0; let g2 = girth(0.225); o.p = -F * (0.225 - 0.42) * L + S * sg * g2 * 0.49 + U * (-0.10 * g2 + beat_(0.225)) + vec3f(sqrt(1.0 - ez * ez) * cos(hf(i) * TAU), ez, sqrt(1.0 - ez * ez) * sin(hf(i) * TAU)) * 0.030 * sqrt(e); o.line_ = 3.0; }
  } else if (a < 0.89) {                            // the long wings: thick in front, thin behind, knuckled along the leading edge
    let l = 1.0 - pow(1.0 - l0, 1.25); let f = c * TAU; let tip = sqrt(max(1.0 - pow(l, 5.0), 0.0)); let w = (0.60 - 0.30 * l) * (0.55 + 0.45 * smoothstep(0.0, 0.22, l)) * tip; let x = cos(f); let th = 0.085 * (1.0 - 0.75 * l) * tip * (0.55 - 0.45 * x); let nub = 0.028 * sin(l * 34.0) * smoothstep(0.4, 1.0, -x) * smoothstep(0.1, 0.3, l) * tip;
    let fl = 0.80 + 0.27 * sin(G.wD.x * 0.5 + 0.8 - 1.3 * l) - 0.16 * l * l; let out_ = S * sg * cos(fl) - U * sin(fl); let up = S * sg * sin(fl) + U * cos(fl);
    o.p = -F * ((0.30 - 0.42) * L + 0.35 * l + 0.60 * l * l + w * x * 0.5 - nub) + S * sg * 0.32 + U * (beat_(0.31) - 0.26) + out_ * l * 2.25 + up * sin(f) * th; o.n = normalize(up * sin(f) + F * -x * 0.35); o.s = 0.31 + 0.25 * l; o.line_ = select(-1.0, 1.0, e < 0.20 && abs(x) > 0.93);
    if (e > 0.88) { let r = floor(c * 5.0); let x2 = -0.6 + 0.3 * r; o.p = -F * ((0.30 - 0.42) * L + 0.35 * l + 0.60 * l * l + w * x2 * 0.5) + S * sg * 0.32 + U * (beat_(0.31) - 0.26) + out_ * l * 2.25 + up * th * 0.9; o.line_ = 1.0; }
  } else {                                          // the tail: two swept blades that meet in a notch, tips curling up a little so it never lines up into one straight stick
    let l = 1.0 - pow(1.0 - l0, 1.3); let lead = 0.78 * pow(l, 1.45); let trail = mix(0.34 + 0.18 * smoothstep(0.0, 0.16, l) + 0.22 * l, 0.80, pow(l, 6.0)) + 0.012 * sin(l * 44.0) * (1.0 - l); var x = c; o.line_ = -1.0; if (e < 0.22) { x = select(0.0, 1.0, c < 0.5); o.line_ = 1.0; } else if (e < 0.34) { x = (floor(c * 4.0) + 1.0) / 5.0; o.line_ = 1.0; }
    let y = mix(lead, max(trail, lead), x); let tilt = beat_(1.0) * 0.21 - 0.42 * cos(G.wD.x - 3.35) - 0.04; let back = -F * cos(tilt) + U * sin(tilt); let wide_ = 1.36 * l * (1.0 - 0.06 * l); o.p = -F * 0.565 * L + U * beat_(0.985) + back * y + S * sg * wide_ + (U * cos(tilt) + F * sin(tilt)) * (0.24 * l * l + 0.035 * (hf(i) - 0.5) * (1.0 - l)); o.n = U; o.s = 0.95 + 0.05 * l;
  }
  o.p += G.wC.xyz; return o;
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let dt = G.time.y; let t = G.time.x; let h = hf(i * 5u + 22u); let h1 = hf(i * 5u + 23u); let h2_ = hf(i * 5u + 24u); let h3 = hf(i * 5u + 25u); let sec = isSecond(i); let B = select(G.grB, G.grE, sec); let u = hf(i * 5u + 21u); let f = ear[min(47u, u32(k.h * 48.0))]; let E = big(); let j = (vec3f(hf(i * 5u + 26u), hf(i * 5u + 27u), hf(i * 5u + 28u)) - 0.5);
  var to = vec3f(0.0); var tight = 0.04; (*o).ct = 0.5; (*o).glow = 0.0; let C = G.wA.xyz;
  if (u < 0.17 && k.kind != 3u) {                   // the skin of the bell
    let s = pow(h, 0.62); var th = h1 * TAU; var ln = 0.0; if (h2_ < 0.55) { th = (floor(h1 * 16.0) + 0.0) / 16.0 * TAU + (h3 - 0.5) * 0.035 / (0.1 + s); ln = 1.0; } else if (h2_ < 0.70) { th = (floor(h1 * 96.0)) / 96.0 * TAU; } var sr = s; if (h2_ > 0.88) { sr = 0.955 + 0.05 * h3; ln = 1.0; }
    to = bellAt(sr, th) + j * 0.008; let b = heard(sr * 0.7, sr * 0.28); let kk = kicked(sr * 0.34); (*o).ct = 0.30 + 0.52 * sr + 0.14 * ln + j.x * 0.2; (*o).glow = (0.12 + B.y * 0.5) * (0.05 + (0.3 + 0.4 * ln) * b * b + 0.8 * kk * kk * ln) * (1.0 - 0.5 * E); (*o).size = 0.72 + 0.3 * ln; tight = 0.02;
  } else if (u < 0.42 && k.kind != 3u) {            // tentacles: forty strings, each one note, the sound running down them
    let n = floor(h * 40.0); let j5 = n % 5.0;      // two scallops per five strings: one on each rib, thirds in one bay, halves in the next
    let th = (2.0 * floor(n / 5.0) + select(j5 / 3.0, 1.5, j5 > 3.0)) * (TAU / 16.0);
    let l = h1; let free = smoothstep(0.0, 0.24, l); let ago = l * 1.5; let len = 1.5 + 1.3 * fract(n * 0.618); let b = heard(fract(n * 0.38), ago); let bs = swell(fract(n * 0.38), ago); let m = bellR(1.0, th); let sway_ = 0.10 * l * sin(t * 0.7 + n * 0.5 - l * 2.4); let A = free * (0.010 + 0.100 * l) * (0.45 + 1.35 * bs); let kk = kicked(l * 0.95 + 0.06); let w1 = sin(l * 10.5 - t * 2.3 + n * 2.4); let w2 = cos(l * 8.0 - t * 1.8 + n * 1.7);
    // Start on the actual moving lip. Only the trailing part remembers the earlier stroke.
    let trail = 0.80 * (1.0 - 0.27 * stroke(l * 1.15 + 0.10));
    let rr = mix(m.x, trail, smoothstep(0.08, 0.68, l)) * (1.0 - 0.42 * smoothstep(0.0, 0.7, l)) + sway_ + A * w2 * 0.6; let R_ = vec3f(cos(th), 0.0, sin(th)); let T_ = vec3f(-sin(th), 0.0, cos(th)); let bead = smoothstep(0.92, 1.0, cos(l * len * 60.0)); to = C + lean(R_ * rr + T_ * (A * w1 + 0.12 * l * sin(t * 0.35 + n)) + vec3f(0.0, m.y - l * len * (1.0 - 0.10 * G.wA.w) + G.wB.z * smoothstep(0.0, 0.6, l), 0.0)) + j * (0.007 + 0.010 * l);
    (*o).ct = 0.25 + 0.55 * fract(n * 0.38) + 0.2 * kk; (*o).glow = (0.14 + B.y * 0.8) * (0.05 + 0.62 * b * b + 1.7 * kk * kk) * (1.0 - 0.45 * l) * (1.0 - 0.45 * E); (*o).size = (0.85 + 0.5 * bead + 0.35 * kk) * (1.0 - 0.5 * l * l); tight = mix(0.02, 0.05 + 0.10 * l, free);
  } else if (u < 0.55 && k.kind != 3u) {            // the frilled arms
    let n = floor(h * 5.0); let l = pow(h1, 0.8); let w = h2_ * 2.0 - 1.0; let a = n / 5.0 * TAU + 0.9 * l + 0.35 * sin(l * 3.0 - t * 0.8 + n); let c0 = 0.07 + 0.16 * l + 0.05 * sin(l * 4.0 - t * 1.1 + n * 2.0); let wd = 0.13 * (1.0 - 0.75 * l) * smoothstep(0.0, 0.12, l); let ru = sin(l * 46.0 + w * 3.0 - t * 1.6 + n) * 0.055 * w * w * (1.0 - 0.5 * l); let R_ = vec3f(cos(a), 0.0, sin(a)); let T_ = vec3f(-sin(a), 0.0, cos(a));
    to = C + lean(R_ * (c0 + ru) + T_ * (w * wd + ru * 0.5) + vec3f(0.0, 0.12 - l * 1.75 + G.wB.z * l + 0.03 * sin(l * 30.0 + w * 9.0) * abs(w), 0.0)) + j * 0.010; let ago = l * 1.1; let b = heard(0.08 + 0.25 * abs(w), ago); (*o).ct = 0.66 + 0.25 * abs(w) - 0.25 * l; (*o).glow = (0.12 + B.y * 0.7) * (0.06 + 1.0 * b * b + 0.8 * pow(kicked(l * 0.8 + 0.05), 2.0)) * (0.4 + 0.9 * w * w); (*o).size = 0.85 - 0.35 * l; tight = 0.06 + 0.10 * l;
  } else if (u < 0.70 && k.kind != 3u) {            // a drift of small ones, each keeping its own time
    let n = floor(h * 11.0); let nh = fract(n * 0.618); let sc = 0.12 + 0.15 * fract(n * 0.377); let oa = n * 2.4 + t * 0.022 * (1.0 + nh); let od = 1.7 + 1.9 * nh; let b = heard(nh, 0.0); let kk = kicked(od * 0.42); let c = min(pow(0.5 + 0.5 * sin(t * (1.1 + nh) + n * 3.0), 2.0) * 0.6 + 0.3 * swell(nh, 0.08) + 0.75 * stroke(od * 0.42 + 0.15), 1.3); let cen = vec3f(cos(oa) * od, 0.2 + 1.5 * sin(n * 1.7 + t * 0.05) + 0.05 * sin(t * (1.1 + nh) + n * 3.0 - 1.0) + 0.05 * kicked(od * 0.42 + 0.08), sin(oa) * od); let ln = 0.1 * (fract(n * 0.71) - 0.5);
    if (h1 < 0.62) { let s = pow(h1 / 0.62, 0.6); var th = h2_ * TAU; if (h3 < 0.5) { th = floor(h2_ * 8.0) / 8.0 * TAU; } to = cen + sc * little(s, th, c); (*o).ct = 0.3 + 0.6 * nh + 0.1 * s; }
    else {
      let l = h3; let th = floor(h2_ * 8.0) / 8.0 * TAU; let lip = little(1.0, th, c);
      let tail = vec2f(cos(th), sin(th)) * (0.8 - 0.3 * l);
      let xz = mix(lip.xz, tail, smoothstep(0.0, 0.55, l)) + 0.15 * l * vec2f(sin(l * 8.0 - t * 3.0 + th * 3.0), cos(l * 7.0 - t * 2.6 + th));
      to = cen + sc * vec3f(xz.x, lip.y - l * 2.6, xz.y); (*o).ct = 0.5 + 0.4 * nh; }
    to += j * 0.006; (*o).glow = (0.10 + B.y * 0.5) * (0.12 + 1.1 * b * b + 0.9 * kk * kk); (*o).size = 0.62 * mix(1.0, smoothstep(0.5, 1.5, distance(cen, G.camPos.xyz)), G.wD.w); tight = 0.05;      // none may drift across the lens, unless you flew up to it yourself
  } else {                                          // plankton, and what it becomes
    if (E > 0.004 && E * 1.2 > h3 * 0.8 && k.kind != 3u) {
      let w = whale(i); let V_ = normalize(G.camPos.xyz - w.p); let rim_ = pow(1.0 - abs(dot(w.n, V_)), 2.5); let b = heard(fract(w.s * 1.7), w.s * 1.3); let kk = kicked(w.s * 1.1); (*o).ct = 0.30 + 0.45 * w.s + 0.2 * step(0.5, w.line_) + j.x * 0.15; (*o).glow = (0.25 + 0.4 * B.y) * (0.07 + 0.85 * rim_ + step(0.5, w.line_) * (0.25 + 1.6 * b * b) + 1.8 * kk * kk + step(2.5, w.line_) * 2.2) * E * select(1.0, 0.55, w.line_ < 0.0); (*o).size = 0.95 + 0.35 * step(0.5, w.line_);
      let home = w.p + j * 0.012; let d = home - (*p).pos; let l = length(d); if ((*p).age < 800.0 || l > 1.0) { (*p).age = 800.0; } else { (*p).age = min((*p).age - dt * smoothstep(0.3, 1.5, l), 850.0); } let hold = sat(((*p).age - 800.0) / 0.9);       // once it has arrived it takes hold, and from then on goes exactly where the whale goes
      if (hold < 1.0) { let near_ = smoothstep(1.0, 0.1, l); let want = d / (l + 1e-3) * min(l * 7.0, 3.4 + 1.6 * smoothstep(1.5, 4.0, l)) + curl((*p).pos * 1.5, t) * 0.3 * (1.0 - near_); (*p).vel = mix((*p).vel, want, 1.0 - exp(-dt * mix(2.6, 16.0, near_))); (*p).pos += (*p).vel * dt; (*p).pos = mix((*p).pos, home, 1.0 - exp(-dt * 14.0 * hold * hold / (1.001 - hold))); } else { (*p).vel = (home - (*p).pos) / max(dt, 1e-4); (*p).pos = home; } return;
    }
    if ((*p).age >= 800.0) { (*p).age = 9.0; }
    if (first || length((*p).pos - vec3f(0.0, -0.2, 0.0)) > 4.3 || R2.x < dt / 14.0) { (*p).pos = D * 4.2 * pow(R.x, 0.42) * vec3f(1.0, 0.78, 1.0) - vec3f(0.0, 0.2, 0.0); (*p).vel = vec3f(0.0); (*p).age = select(0.0, 9.0, first); }      // a round cloud, always mixing, thinning out toward its edge
    let d = (*p).pos - C; let r = length(d) + 1e-3; let under_ = exp(-dot(d.xz, d.xz) * 2.2) * smoothstep(0.3, -0.2, d.y) * exp(min(d.y, 0.0) * 0.5); let kk = kicked(r * 0.42);
    let v = curl((*p).pos * 0.55, t * 0.12) * 0.07 + vec3f(0.0, -0.035, 0.0) + vec3f(d.x * 0.5, -1.0, d.z * 0.5) * under_ * max(G.wB.w, 0.0) * 0.5 + d / r * (kk - kicked(r * 0.42 + 0.24)) * 1.3 * exp(-r * 0.40); (*p).vel = mix((*p).vel, v, 1.0 - exp(-dt * mix(1.6, 9.0, sat(kk * 2.0)))); (*p).pos += (*p).vel * dt;      // each stroke pushes the water out, and it falls back
    let veil = smoothstep(0.42, 0.68, n3((*p).pos * 1.1 + vec3f(0.0, t * 0.02, 0.0)).w); let far1 = smoothstep(4.2, 1.6, length((*p).pos)); let rare = h2_ * h2_ * h2_ * h2_;
    (*o).ct = 0.25 + 0.6 * h; (*o).glow = (0.10 + B.y * 0.5) * (0.02 + 0.10 * veil + 0.5 * f * f * step(0.8, h1) + 2.8 * kk * kk * exp(-r * 0.42)); (*o).size = (0.22 + 0.36 * veil + 0.8 * rare + 0.55 * kk * exp(-r * 0.3)) * far1; if (k.kind == 3u) { (*o).glow = 0.4 * f * f; (*o).size *= 1.4; } return;
  }
  if (first) { (*p).pos = to; (*p).vel = vec3f(0.0); } let nv = (to - (*p).pos) / tight; let sp = length(nv); (*p).vel = nv * min(1.0, 5.0 / (sp + 1e-3)); (*p).pos += (*p).vel * min(dt, tight * 0.9); (*p).vel *= 0.4;      // short streaks: the outline stays crisp even on a hard stroke
}
`;
export default {
  id: 6, key: 'medusa', pool: false, label: 'The Deep', map, step, floor: 2.0, far: 8, amount: 1.05,
  place: { big: [0.75, 1.5, 0.04], c: [0, -0.15, 0], size: 1.45, floor: -9, back: 9, near: [0.45, 0.1, 0.55], views: { top: { tgt: [0, 0.3, 0], dist: 5.4 }, front: { tgt: [0, -0.36, 0], dist: 6.4, pitch: 0.05 }, angle: { tgt: [0, -0.45, 0], dist: 5.6, pitch: 0.45 }, low: { pitch: -0.55, dist: 2.9, tgt: [0, 0.1, 0], fov: 52 }, inside: { tgt: [0, -0.05, 0], pitch: -0.7, dist: 0.5, fov: 70 } } },
  shots: [
    { name: 'whole', pitch: [-0.10, 0.16], dist: [4.5, 5.2], fov: 40, blur: 0, y: -0.22, w: 4 }, { name: 'under', pitch: [-0.75, -0.45], dist: [2.6, 3.1], fov: 50, blur: 0, y: 0.15, w: 2 }, { name: 'bell', pitch: [0.05, 0.4], dist: [1.9, 2.3], fov: 42, blur: 0.1, y: 0.40, w: 2 }, { name: 'strings', pitch: [-0.1, 0.1], dist: [1.1, 1.5], fov: 42, blur: 0.3, r: 0.35, y: -0.75, w: 1 }, { name: 'crown', pitch: [0.95, 1.3], dist: [2.9, 3.4], fov: 40, blur: 0.05, y: 0.5, w: 1 },
  ],
  across: { strings: 3, cathedral: 2.5, climb: 1.5 },
  films: [
    { name: 'portrait', role: 'wide', secs: 14, w: 3, a: { pitch: -0.05, dist: 6.9, fov: 34, at: [0, -0.58, 0] }, b: { pitch: 0.07, dist: 5.9, fov: 34, at: [0, -0.48, 0], turn: 0.45 } },
    { name: 'beneath', role: 'wide', secs: 13, w: 2, a: { pitch: -0.88, dist: 3.7, fov: 50, at: [0, -0.10, 0] }, b: { pitch: -0.50, dist: 3.1, fov: 50, at: [0, 0.05, 0], turn: 0.6 } },
    { name: 'climb', role: 'close', secs: 14, w: 3, oneway: true, a: { pitch: -0.04, dist: 1.9, fov: 40, blur: 0, at: [0, -1.12, 0] }, b: { pitch: 0.16, dist: 2.5, fov: 40, blur: 0, at: [0, 0.54, 0], turn: 0.7 } },      // always up the strings to the bell, never away from it
    { name: 'crown', role: 'wide', secs: 12, w: 1.5, a: { pitch: 1.5708, dist: 5.6, fov: 30, at: [0, 0.3, 0] }, b: { pitch: 1.5708, dist: 4.3, fov: 30, at: [0, 0.3, 0], turn: 0.4 } },
    { name: 'strings', role: 'close', secs: 12, w: 2, a: { pitch: 0.05, dist: 1.05, fov: 38, blur: 0.12, at: [0.4, -0.35, 0.45] }, b: { pitch: -0.08, dist: 0.8, fov: 38, blur: 0.12, at: [-0.1, -0.80, 0.45], turn: 0.3 } },
    { name: 'cathedral', role: 'close', secs: 12, w: 2, a: { pitch: -1.15, dist: 1.5, fov: 66, blur: 0, at: [0, 0.25, 0] }, b: { pitch: -0.75, dist: 1.15, fov: 66, blur: 0, at: [0, 0.32, 0], turn: 0.7 } },
    { name: 'shoal', role: 'wide', secs: 14, w: 2, a: { pitch: 0.42, dist: 8.2, fov: 34, at: [0, -0.35, 0] }, b: { pitch: 0.16, dist: 6.8, fov: 34, at: [0, -0.45, 0], turn: 0.6 } },
    { name: 'the giant', role: 'wide', secs: 15, w: 0, big: 3, a: { pitch: 0.05, dist: 8.0, fov: 38, at: [-0.6, 0.22, 0] }, b: { pitch: -0.03, dist: 7.6, fov: 38, at: [0, 0.36, 0], turn: 0.18 } },      // both look a little to the left at first, where the whale comes in, so its tail is never cut off
    { name: 'over the giant', role: 'wide', secs: 14, w: 0, big: 1.5, a: { pitch: 0.34, dist: 8.8, fov: 38, at: [-0.7, 0.40, 0] }, b: { pitch: 0.20, dist: 8.4, fov: 38, at: [0, 0.55, 0], turn: 0.35 } },
  ],
  tick(app, dt, f, E, m) {
    // it swims: a quick squeeze on the beat, a slow opening, and each stroke lifts it a little. m.s: where the ends of the tentacles still are
    if (m.c === undefined) Object.assign(m, { c: 0, q: 0, y: 0.35, v: 0, s: 0.35, a: 0, t: 0, w: 0, yaw: 0, n: 0, h: 1 }); m.t += dt; m.h += ((app.cam.held ? 0 : 1) - m.h) * Math.min(1, dt / 0.4); m.r = Math.max(0, (m.r || 0) - dt); if (E.kick && !m.r) { m.q = Math.max(m.q, 0.55 + 0.45 * E.kick); m.r = 0.36; } m.q *= Math.exp(-dt / 0.24); const calm = Math.max(0, Math.sin(m.t * 1.25)) ** 4 * 0.7 * (1 - Math.min(1, f.energy * 1.2)); const go = Math.max(m.q, calm), c0 = m.c; m.g = (m.g || 0) + (go - (m.g || 0)) * (1 - Math.exp(-dt / (go > (m.g || 0) ? 0.045 : 0.16))); m.c += (m.g - m.c) * (1 - Math.exp(-dt / (m.g > m.c ? 0.065 : 0.26)));      // something this big and soft cannot snap: it gathers, closes and drifts open, and in very fast music it takes every other beat
    const dc = (m.c - c0) / Math.max(dt, 1e-3);
    m.a = clamp(m.a + (m.y - 0.35) * dt * 0.7, -0.5, 0.8); m.v += ((0.35 - m.a - m.y) * 2.4 - m.v * 2.1 + Math.max(dc, 0) * 0.65) * dt; m.y += m.v * dt; const Y = m.y + 0.06 * (m.c - 0.25); m.s += (Y - m.s) * Math.min(1, dt / 0.38); const lx = 0.13 * Math.sin(m.t * 0.23), lz = 0.13 * Math.cos(m.t * 0.19);
    // the whale crosses behind it, from left to right as you were looking when it began, climbing a little, turning toward you, and rolling to show its belly
    if (app.big.on && m.n !== app.big.n) { m.n = app.big.n; m.yaw = app.cam.yaw; m.w = 0; } m.w += dt * (1.7 + 0.9 * f.energy); const y = m.yaw, at = k => { const a = -3.0 + 6.3 * k, z = 4.1 - 2.2 * k; return [Math.cos(y) * a - Math.sin(y) * z, 1.66 + 0.10 * k, -Math.sin(y) * a - Math.cos(y) * z]; }, k = Math.min(app.big.t / 20, 2.4), W = at(k), N = at(k + 0.01);
    return { water: null, sky: 0, sun: [0.12, 0.96, -0.2], vbox: [0, 0, 0, 2.4], fog: [0.016, 0.0, -9, 0.6], fogC: [0, 0, 0, 0.002], wA: [0.10 * Math.sin(m.t * 0.17), Y, 0.10 * Math.cos(m.t * 0.13), m.c], wB: [lx, lz, m.s - Y, dc], wC: [...W, Math.atan2(N[2] - W[2], N[0] - W[0])], wD: [m.w, Math.atan2(N[1] - W[1], Math.hypot(N[0] - W[0], N[2] - W[2])), 0.20 + 0.18 * smooth(5, 10, app.big.t) * (1 - smooth(13, 18, app.big.t)), m.h], wave: { from: [0, 0.35, 0], speed: 2.4, throw: 0, light: 0.2, reach: 2.4 }, powder: 0, beads: 0, motes: 0.35, grain: 0.82, bright: 0.031, key: 0.7, bloom: 1.0 };
  },
  scenes: [['The Deep', 'lagoon', 'plankton', 'stardust', 0.3, 'aurora'], ['Violet Medusa', 'ink', 'stardust', 'plankton', 0.35, 'violet'], ['Ghost Light', 'lagoon', 'plankton', 'stardust', 0.2, 'lagoon']],      // both grains must let light through: opaque ones pepper the glass with dark dots
};
