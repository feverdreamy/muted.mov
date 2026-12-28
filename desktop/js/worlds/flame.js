// Silk. A fractal flame that lives on the skin of a ball in four dimensions, where infinity is a place like any other.
const map = /* wgsl */`
fn map(p: vec3f) -> f32 { return 100.0; }
fn surf(p: vec3f, n: vec3f) -> Surf { var s: Surf; s.n = n; return s; }
fn sky(d: vec3f) -> vec3f { return vec3f(0.0); }
`;
// ---- the mathematics, shared by the grains and by the pass that decides which threads are worth drawing ----
// A thread is a knot wound round the ball. Every map twists the ball, turns it, and pushes all of it toward one point, circles staying circles.
// The address of a thread says how many times it goes through the small map and then through the large one: feathers made of feathers.
const silk = /* wgsl */`
const LEN = 512u; const BUN = 256u; const SLOTS = 208u;
struct Thread { ia: u32, ib: u32, tn: vec2f, v: f32, r: vec2f, tw: vec2f, ph: vec2f, u0: f32, du: f32, share: f32, h: f32, hair: f32, flip: f32, fan: f32, loose: f32, run: f32 };
// with two screens every other group of threads belongs to the second one's camera, so that each has silk laid out for its own eye
fn both() -> bool { return aux[246].x > 0.5; }
fn other(g: u32) -> bool { return both() && (((g >> 5u) + g) & 1u) == 1u; }
fn cm(a: vec2f, t: f32) -> vec2f { let c = cos(t); let s = sin(t); return vec2f(a.x * c - a.y * s, a.x * s + a.y * c); }
fn four(o: u32, x: vec4f) -> vec4f { return aux[o] * x.x + aux[o + 1u] * x.y + aux[o + 2u] * x.z + aux[o + 3u] * x.w; }
fn fwd(o: u32, x0: vec4f) -> vec4f { let q = aux[o + 5u]; let n = aux[o + 4u]; let x = four(o, vec4f(cm(x0.xy, q.z * dot(x0.zw, x0.zw)), cm(x0.zw, q.w * dot(x0.xy, x0.xy)))); let d = dot(n, x); return (x + n * ((q.x - 1.0) * d + q.y)) / (q.x + q.y * d); }
fn knot(o: u32, u: f32, v: f32, e: vec2f) -> vec4f { let A = aux[o]; let B = aux[o + 1u]; let a = B.x + B.y * (v - 0.5) + e.x; let t = u * TAU; return vec4f(cos(a) * cm(vec2f(1.0, 0.0), A.x * t + B.z * v - A.y * e.y), sin(a) * cm(vec2f(1.0, 0.0), A.y * t + B.w * v + A.x * e.y)); }
// what the ears heard a moment ago, already made smooth: row 80 four voices from low to high, row 144 kick, snare, hat, and the kick again as a swell
fn told(o: u32, ago: f32) -> vec4f { let x = clamp(ago, 0.0, 0.98) * 60.0 + aux[4].w; let i = u32(x); let f = x - f32(i); let g = 1.0 - f; return (aux[o + i - 1u] * (g * g * g) + aux[o + i] * (3.0 * f * f * f - 6.0 * f * f + 4.0) + aux[o + i + 1u] * (3.0 * g * g * g - 6.0 * g * g + 4.0) + aux[o + i + 2u] * (f * f * f)) / 6.0; }
fn voice(v: f32, ago: f32) -> f32 { let t = told(80u, ago); let x = sat(v) * 3.0; return dot(t, max(vec4f(0.0), 1.0 - abs(vec4f(0.0, 1.0, 2.0, 3.0) - x))); }
fn away(u: f32) -> f32 { return abs(fract(u) * 2.0 - 1.0); }      // how far along the thread, both ways from its middle
fn along(t: Thread, u: f32, v: f32) -> vec4f {
  let p1 = t.ph.x + u * TAU * t.tw.x; let p2 = t.ph.y + u * TAU * t.tw.y; let un = aux[12].z * t.loose * told(144u, 0.3 * away(u)).y; var e = t.r.x * (1.0 + un) * vec2f(cos(p1), sin(p1)) + t.r.y * (1.0 + 0.3 * un) * vec2f(cos(p2), sin(p2));       // a thread is a rope of finer ones, and those are ropes too. A snare unravels them
  let h = voice(v, 0.9 * away(u)); e.x += aux[11].y * h;       // each thread belongs to one note, and what that note just did runs along it
  var x = knot(5u, u, v, e); if (aux[9].x > 0.0) { x = normalize(mix(x, knot(7u, u, v, e), aux[9].x)); }
  for (var k = i32(t.ib) - 1; k >= 0; k--) { x = fwd(60u + 6u * min(u32(k), 2u), x); } for (var k = i32(t.ia) - 1; k >= 0; k--) { x = fwd(16u + 6u * min(u32(k), 6u), x); }
  x = four(0u, x); let beat = told(144u, 0.26 * (0.5 + 0.5 * x.w)).w; let q = aux[4].z * beat; let g = cosh(q); let s = sinh(q); let k = g + s * x.w; x = vec4f(x.xyz, g * x.w + s) / k;       // a beat opens it, the middle first and the rim a quarter of a second later
  let yz = cm(x.yz, t.flip * mix(aux[5].w, aux[7].w, aux[9].x) * PI); let xy = cm(vec2f(x.x, yz.x), aux[13].x * beat + t.fan * aux[12].w);
  return vec4f(cm(xy, mix(t.tn.x, t.tn.y, aux[9].x) * TAU + 0.5 * PI), yz.y, x.w);
}
// out of four dimensions into the room. What lies toward infinity comes ever closer to the rim and never passes it
fn reach(x: vec4f) -> f32 { return aux[4].y * length(x.xyz) / max((1.0 - x.w) * aux[4].x, 1e-5); }
fn flat3(x: vec4f) -> vec3f { let q = aux[4].y / aux[4].x; return aux[4].y * vec3f(x.x, x.z, x.y) / sqrt((1.0 - x.w) * (1.0 - x.w) + q * q * dot(x.xyz, x.xyz) + 1e-9); }
fn geo(r: f32, q: f32, n: u32) -> vec2f { let z = (1.0 - q) / (1.0 - pow(q, f32(n) + 1.0)); var a = 0.0; for (var k = 0u; k <= n; k++) { let s = z * pow(q, f32(k)); a += s; if (r < a || k == n) { return vec2f(f32(k), s); } } return vec2f(0.0, z); }       // a small number, and how likely it was
// a closer look at one ribbon, however close: cords laid side by side, each plaited from four threads. Two sizes at a time, the finer one coming in as the coarser goes, so there is always more to fly into.
// where cord thread g lies (u where its piece begins, how long that is, v, how strongly it shows) and what it is called
fn weave(g_: u32) -> vec4f {
  let g = select(g_, g_ >> 1u, both()); let row = select(128.0, 64.0, both());
  let P = aux[59]; let D = aux[78]; let x = log2(P.w * 0.08); let l = floor(x) + f32(1u - (g & 1u)); let f = fract(x); let sp = exp2(l); let du = exp2(l + D.x); let lane = f32((g >> 3u) & (u32(row) - 1u)); let seg = f32((g >> 1u) & 3u); let J = lane + row * round((P.y / sp - 0.5 - lane) / row); let I = seg + 4.0 * round((P.x / du - 0.5 - seg) / 4.0); 
  let v = (J + 0.5 + 0.7 * (hf(u32(J + 90000.0) * 53u + u32(l + 60.0)) - 0.5)) * sp; let w = select(1.0 - f, f, (g & 1u) == 0u) * smoothstep(1.0, 0.75, abs(J + 0.5 - P.y / sp) / (0.5 * row)) * smoothstep(2.0, 1.5, abs(I + 0.5 - P.x / du)) * step(abs(v - 0.5), 0.5 * pow(aux[12].x, D.y)); return vec4f(I * du, du, v, w);
}
// which thread bundle j draws. Eight bundles go together. n = 0: their own ribbon, evenly woven. After that, a short piece of thread they could weave into any of the same ribbons instead, for when their own is out of sight
fn pick(j: u32, n: u32) -> Thread {
  var t: Thread; let g = j / 8u; let e = j % 8u; let ns = aux[5].z; var id = 0u; var c = 0.0; var parts = 1u;
  if (n == 500u) {
    let W = weave(g); let P = aux[59]; let D = aux[78]; let l = floor(log2(P.w * 0.08)) + f32(1u - (g & 1u)); let sp = exp2(l); let k = u32(round(W.z / sp * 8.0) + 9000.0) * 977u + u32(l + 60.0) * 131u + 77u; let ply = f32(e & 3u); let A = aux[5]; let B = aux[6]; let ca = cos(B.x); let sa = sin(B.x); let td = normalize(vec2f(A.x * ca, A.y * sa)); let sl = B.z * ca * td.y - B.w * sa * td.x;
    t.ia = u32(aux[58].z); t.ib = u32(D.z); t.tn = vec2f(aux[58].w); t.flip = 0.0; t.fan = 0.0; t.share = 1.0; t.v = W.z; t.du = W.y / 2.0; t.u0 = W.x + f32(e / 4u) * t.du; t.run = 0.0; t.hair = select(0.0, 0.14, ply == 3.0); t.h = hf(k + 1u); t.loose = 0.2; t.ph = vec2f((ply / 4.0 + hf(k + 2u)) * TAU, 0.0); t.r = vec2f(min((0.30 + 0.25 * t.h) * sp * sqrt(B.y * B.y + sl * sl), 0.006), 0.0); t.tw = vec2f(round(3.0 / W.y), 0.0); return t;
  }
  if (n == 0u) {
    let S = aux[SLOTS + (g & 31u)]; let m = f32((g >> 5u) * u32(S.w) + u32(S.z)); t.ia = u32(S.x); t.ib = u32(S.y); t.share = S.w / 32.0; let lv = t.ia + t.ib; parts = select(1u, 2u, lv < 3u);
    let w = fract(vec4f(0.8566748838545029, 0.733891856627126, 0.6287067210378087, 0.5385972572236101) * m + f32(t.ia) * 0.37 + f32(t.ib) * 0.61); id = g * 8u + e / parts + 77u;
    t.tn = (floor(w.x * vec2f(ns, aux[7].z)) + 0.5) / vec2f(ns, aux[7].z); t.flip = floor(w.z * 2.0); c = fract(w.w + (f32(e / parts) + 0.7 * hf(id + 2u)) * f32(parts) / 8.0); t.u0 = f32(e % parts); t.run = 0.0;
  } else {
    id = g * 977u + n * 104729u + 77u; let S = aux[SLOTS + min(u32(hf(id + 11u) * 32.0), 31u)]; t.ia = u32(S.x); t.ib = u32(S.y); t.share = S.w / 32.0; parts = 8u << (n % 7u);
    let w = hf(id); t.tn = (floor(w * vec2f(ns, aux[7].z)) + 0.5) / vec2f(ns, aux[7].z); t.flip = floor(hf(id + 9u) * 2.0); c = hf(id + 2u); t.u0 = floor(hf(id + 7u) * f32(parts)) + f32(e); t.run = select(0.0, 1.0, parts > 8u);
  }
  let lv = t.ia + t.ib; let s = 0.5 - 0.5 * cos(c * PI); t.fan = floor(hf(id + 10u) * 2.0) - 0.5; let hair = n == 0u && hf(id + 8u) < aux[12].y; t.v = 0.5 + select(mix(c, s, 0.6) - 0.5, (c - 0.5) * 3.2, hair) * pow(aux[12].x, f32(lv)); t.hair = select(0.0, 1.0, hair); t.h = hf(id + 3u);
  let f = floor(hf(id + 4u) * 5.0); t.ph = vec2f(f / 5.0 + 0.13 * c, hf(id + 5u)) * TAU; t.r = aux[9].w * vec2f(0.75, 0.32 * sqrt(hf(id + 6u))) * (0.35 + 0.65 * t.h) * mix(1.0, 0.25, t.hair); t.loose = select(1.0, 0.35, n > 0u) * mix(1.0, 0.2, t.hair); t.tw = vec2f(31.0, select(137.0, 53.0, n == 0u));
  t.du = 1.0 / f32(parts); t.u0 = t.u0 * t.du; return t;
}
`;
// before the grains move: every eight bundles look for a thread the camera can see, so that flying in finds more silk and not less
const prep = /* wgsl */`${silk}
fn show(p: vec3f, o: bool) -> vec2f { let q = vec4f(p, 1.0); var c = G.viewProj * q; if (o) { c = four(240u, q); } if (c.w > 0.004) { return vec2f(1.2 - max(abs(c.x), abs(c.y)) / c.w, c.w); } return vec2f(-9.0, 1e3); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let g = gid.x; if (f32(g * 8u * LEN) >= G.time.w || BUN + g >= arrayLength(&aux)) { return; } var fade = 1.0; var fade_ = 1.0; var got = 999u; var w = 0.0;
  let o = other(g); let foc = select(G.camPos.w, aux[244].w, o); let tall = select(G.res.y, aux[246].y, o); let close = select(aux[58].y, 0.0, o); let wv = select(0.0, weave(g).w * smoothstep(0.5, 1.0, close), g < 1024u); let rest = select(1.0, smoothstep(0.5, 0.0, close), g < 1024u);       // right before the eye most of them give up looking and weave the ribbon that is being looked at
  for (var n = 0u; n < 200u; n++) {
    if (n == 1u && g < 1024u) { fade *= rest; if (close > 0.5) { if (wv > 0.0) { got = 500u; w = fade_ * wv; } break; } }
    if (n > 0u) { let t = pick(g * 8u, n); let A = flat3(along(t, t.u0, t.v)); let B = flat3(along(t, t.u0 + t.du * 4.0, t.v)); let C = flat3(along(t, t.u0 + t.du * 8.0, t.v)); let a = show(A, o); let b = show(B, o); let c = show(C, o); let w = max(min(a.y, min(b.y, c.y)), 0.02); if (min(a.y, min(b.y, c.y)) > 900.0 || max(a.x, max(b.x, c.x)) < -1.2 * (length(A - B) + length(B - C)) * foc / w / tall) { continue; } }       // nowhere near the picture: on to the next
    var s = -9.0; var l = 0.0; var near = 1e3; var was = vec3f(0.0); let m = select(3u, 5u, n == 0u);
    for (var e = 0u; e < 8u; e++) { let t = pick(g * 8u + e, n); for (var k = 0u; k < m; k++) { let p = flat3(along(t, t.u0 + t.du * (f32(k) + 0.5) / f32(m), t.v)); if (e + k > 0u) { l += length(p - was); } was = p; let c = show(p, o); s = max(s, c.x); near = min(near, c.y); } if (n == 0u && s > 0.25) { break; } }
    if (n > 0u) { let px = l * 0.13 / f32(LEN) * foc / near; s = min(s, min(log2(px / 0.5), log2(9.0 / px)) * 0.4); }
    s *= 5.0; if (s > 0.0) { got = n; w = fade * smoothstep(0.0, 1.0, s); break; } fade *= smoothstep(0.0, 1.0, -s); if (n == 0u) { fade_ = fade; }
  }
  aux[BUN + g] = vec4f(f32(got), w, 0.0, 0.0);
}
`;
const step = /* wgsl */`${silk}
// how much silk hangs between the eye and here. The lamp stands behind the eye, so the shadow it casts is exactly what the nearer ribbons cover
fn veil(p: vec3f) -> f32 {
  let L = G.L0.xyz; let A = normalize(cross(vec3f(0.0, 1.0, 0.02), L)); let B = cross(L, A); let V = G.camPos.xyz - p; let d = length(V); let v = V / d; var s = 0.0; var a = 0.06;
  for (var k = 0; k < 5; k++) { if (a >= d) { break; } let b = min(a * 2.2 + 0.02, d); let q0 = (p + v * a - G.vbox.xyz) / G.vbox.w; let q1 = (p + v * b - G.vbox.xyz) / G.vbox.w; let m = (q0 + q1) * 0.5; let c = vec2f(dot(m, A), dot(m, B)) * 0.5 + 0.5;
    s += textureSampleLevel(shadT, samp, vec3f(c, 0.5 - 0.5 * dot(q0, L)), 0.0).x - textureSampleLevel(shadT, samp, vec3f(c, 0.5 - 0.5 * dot(q1, L)), 0.0).x; a = b; }
  return max(s, 0.0);
}
fn step_(i: u32, k: Kind, first: bool, p: ptr<function,Particle>, o: ptr<function,Out>) {
  let j = i / LEN; let ot = other(j / 8u); var E0 = G.camPos; var E1 = G.camF; var E2 = G.camR; var E3 = G.camU; var tall = G.res.y; if (ot) { E0 = aux[244]; E1 = aux[245]; E2 = aux[247]; E3 = aux[248]; tall = aux[246].y; }
  let ch = aux[BUN + j / 8u]; if (ch.x > 900.0) { (*o).size = 0.0; (*p).vel = vec3f(0.0); return; } let n = u32(ch.x); let t = pick(j, n); let lv = t.ia + t.ib; let C = aux[10]; let S = aux[11]; let N = aux[9]; let own = select(0.0, 1.0, n == 0u); let hi = hf(i * 13u + 3u); let gem = (i & 3u) == 1u; let q = i % LEN; let SPUN = f32(LEN) * 0.75;
  let fl = fract(select((f32(q / 4u * 3u + max(q & 3u, 1u) - 1u) + hf(i * 5u + 21u) * select(0.35, 0.05, n == 500u)) / SPUN, hf(i * 5u + 21u), gem) + S.x * (0.6 + 0.8 * t.h) * select(1.0, -1.0, t.h > 0.5)); let u = t.u0 + t.du * fl; let v = t.v;
  let x4 = along(t, u, v); let a = flat3(x4); let e = min(0.0015, t.du * 0.05); let Tu = (flat3(along(t, u + e, v)) - a) / e; let Tv = (flat3(along(t, u, v + 0.002 * select(1.0, -1.0, v > 0.5))) - a) / 0.002 * pow(aux[12].x, f32(lv));
  // ribbons on their way to infinity, the deepest steps of a calm figure, and the ends of a borrowed thread all go the same way: they thin out into scattered dust, and nothing is ever cut off
  let run = (f32(j % 8u) + fl) / 8.0; let ahead = max(dot(a - E0.xyz, E1.xyz), 0.02); var there = smoothstep(2.5, 0.9, reach(x4)) * mix(1.0, smoothstep(0.0, 0.3, run) * smoothstep(1.0, 0.7, run), t.run); there *= mix(1.0, sat(aux[14].x + 1.0 - f32(t.ia)) * sat(aux[14].y + 1.0 - f32(t.ib)), own);
  if (hi > select(sqrt(there) * 8.0, there * 1.05, gem)) { (*o).size = 0.0; (*p).pos = a; (*p).vel = vec3f(0.0); return; }
  let wide = 1.0 + aux[13].w; let ra = length(a) / wide; let gap = length(Tu) * t.du / SPUN; let sp = gap / (wide * wide); let join = smoothstep(54.0, 27.0, gap * E0.w / ahead * 1440.0 / tall);       // so near that the grains of a thread no longer touch, it melts away and the finer ones take over
  let across = length(cross(Tu, Tv)) / max(length(Tu), 1e-5); var cov = length(Tu) * max(across, 0.006) / (t.share * G.time.w / mix(aux[5].z, aux[7].z, N.x)) / (N.y * N.y); if (both()) { cov *= 2.0; } if (n > 0u) { cov = 1.0; }       // how much silk each grain has to cover
  let B = select(G.grB, G.grE, isSecond(i)); let far_ = away(u); let hit = told(144u, 0.05 * f32(lv) + 0.50 * far_); let pulse = hit.x; let h = voice(v, 0.9 * far_);
  let eye = exp(-aux[14].z * veil(a));
  var ct = C.x + C.y * 2.2 * (1.0 - exp(-0.6 * f32(t.ia))) + C.z * f32(t.ib) + C.w * (v - 0.5) * pow(0.8, f32(lv)) + 0.05 * sin(u * TAU * 2.0);
  ct += 0.55 * t.hair + t.fan * S.w * 0.36; ct = abs(fract(ct * 0.5) * 2.0 - 1.0);       // the loose hairs cross in another colour
  let light = 0.55 + 1.3 * h * h + S.z * pulse;
  let V = normalize(E0.xyz - a); let Td = Tu / max(length(Tu), 1e-5); let H = normalize(V + normalize(E3.xyz * 0.9 + E2.xyz * 0.45 - E1.xyz * 0.35)); let th = dot(Td, H); let sheen = pow(max(1.0 - th * th, 0.0), 40.0); let dep = clamp(0.5 - dot(a, E1.xyz) / 3.4, 0.0, 1.0);       // silk shines where it lies square to the lamp, and what is further back is dimmer
  let far1 = smoothstep(0.9, 2.6, length(a - E0.xyz)); let fine = mix(1.0, aux[13].z + (1.0 - aux[13].z) * smoothstep(0.1, 1.2, ra), far1);
  let edge = pow(clamp(1.6 * abs(dot(normalize(cross(Tu, Tv) + 1e-9), V)), 0.08, 1.0), 0.4);       // seen on edge a ribbon piles all its silk into one line: hold it back, or it would burn white
  let great = select(select(select(0.03, 0.25, lv < 4u), 1.0, lv < 3u), 3.2, lv < 2u);
  let light2 = light * edge * mix(aux[14].w, 1.0, eye) * (1.0 + 1.1 * aux[13].w) * (0.45 + 1.6 * sheen) * mix(mix(0.45, 0.10, S.w), 1.25, dep) * mix(1.0, 0.6 - 0.45 * aux[58].x, t.hair) * mix(1.0, great * smoothstep(-0.1, 0.9, ra), S.w * own);       // while it is enormous the great ribbons carry it and the small ones step back
  (*p).pos = a; (*p).vel = Tu * t.du / SPUN / G.lens2.z * select(1.9, 1.35, n == 500u); (*p).vel *= max(1.0, 0.0105 / max(length((*p).vel), 1e-9)); (*o).ct = ct + 0.10 * pulse; (*o).glow = (0.16 + 0.55 * B.y) * N.z * light2 * clamp(pow(cov, 0.4), 0.02, 3.0) * smoothstep(0.14, 0.03, sp) * ch.y * select(there * join, 1.0, gem);
  (*o).glow /= fine * fine; (*o).size = 0.95 * fine * mix(1.0, min(1.0, 0.25 + 0.75 * great), S.w * own * far1) * pow(k.r / G.size.x, -0.45) * smoothstep(0.18, 0.06, sp) * clamp(pow(cov, 0.25), 0.25, 1.0) * sqrt(ch.y) * select(sqrt(sqrt(there * join)), 1.0, gem) * smoothstep(0.0, 0.08, length(a - E0.xyz) - 0.02);
  if (gem) {       // one grain in four gives no light of its own: it is a cut stone sewn onto the thread, dark until one of its faces turns to the lamp. A hi-hat runs along the thread and turns them as it goes, a snare turns them all
    let c1 = hf(i * 17u + 3u); let c2 = hf(i * 17u + 4u); let c3 = hf(i * 17u + 5u); let W = aux[15]; let turn = c1 + (W.x + 0.35 * h + dot(a, vec3f(c2 - 0.5, c3 - 0.5, c1 - 0.5)) * 5.0) * (0.4 + c2);
    let run_ = told(144u, 0.55 * abs(far_ - 0.5 * c3)); let face = pow(0.5 + 0.5 * cos(TAU * turn), mix(W.y, W.y * 0.35, sat(run_.z + 0.6 * run_.y))); let lit = face * (0.30 + 1.6 * run_.z + 0.8 * run_.y + 0.9 * h + 0.5 * pulse) * (0.35 + 1.1 * sheen) * mix(0.15, 1.0, eye) * mix(0.5, 1.1, dep) * W.z * mix(1.0, min(1.0, great * 1.3), S.w * own);
    if (lit < select(0.03, 0.12 + 0.5 * c3, n == 500u)) { (*o).size = 0.0; return; } (*p).vel = vec3f(0.0); (*o).shape = 3u; let l1 = min(lit, 1.0); let star = hf(i * 7u + 11u) < (0.03 + 0.04 * aux[58].x) * G.lens.z; (*o).glow = select(0.30 + 1.9 * l1 * l1 * (0.25 + 1.2 * c2 * c2), 6.0 * sat(lit * 1.6), star) * ch.y; (*o).size *= (0.55 + 0.75 * c3 * c3) * (0.55 + 0.6 * sqrt(l1)) * W.w; (*o).ct = mix(ct, floor(c2 * 7.0) / 6.0, step(0.72, c3));       // and one stone in four is cut from another colour
  }
  let px = tall / 1440.0 * ahead / (E0.w * k.r); let cap = select(1.5, select(2.4, 0.75 + 2.0 * pow(hf(i * 17u + 5u), 4.0), gem), own > 0.5) * px;       // however near the eye comes, a grain stays a grain
  if ((*o).size > cap) { let near16 = max(round(cap * 16.0), 1.0) / 16.0; (*o).glow *= clamp(cap / min(near16, 2.4 * px), 0.4, 1.5); (*o).size = near16 + 0.002; }       // sizes are kept in sixteenths: ask for the nearest, and for at least one, or it would vanish. The world's own limit (fine) then keeps it thin
  if (!gem && n > 0u) { (*o).glow *= clamp(gap / k.r / min((*o).size, 2.4 * px) * 1.2, 0.06, 1.0) * 0.8; }
  if (!gem && n == 500u) { let front = 0.5 + 0.5 * cos(t.ph.x + u * TAU * t.tw.x); (*o).glow *= (0.05 + 0.55 * front * front * front) * (0.35 + 0.9 * t.h * t.h); (*o).glow = 1.25 * (*o).glow / (1.0 + (*o).glow * 3.0); (*o).ct = clamp((*o).ct + 0.10 * (front - 0.5), 0.0, 1.0); }       // a plait has a front and a back: the strand on top catches the light, the one beneath goes dark
  if (aux[246].z > 0.5) {       // the two screens look from different places: what was laid out for one eye only, or would fall apart into dashes right before the other, is left out there
    var F0 = aux[244]; var F1 = aux[245]; var tl = aux[246].y; if (ot) { F0 = G.camPos; F1 = G.camF; tl = G.res.y; } let z = max(dot(a - F0.xyz, F1.xyz), 0.02);
    if (n > 0u || (!gem && hi * 0.98 > smoothstep(54.0, 27.0, gap * F0.w / z * 1440.0 / tl))) { (*o).shape += select(512u, 256u, ot); }
  }
}
`;
// ---- four-dimensional turning, on the processor's side ----
const I4 = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];                     // columns
export const mul4 = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const turn = (i, j, t) => { const m = I4(), c = Math.cos(t), s = Math.sin(t); m[i * 4 + i] = c; m[j * 4 + j] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; return m; };
const mix = (a, b, t) => a + (b - a) * t, ease = (dt, tau) => 1 - Math.exp(-dt / tau), unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
// the collection. Many thousands were rolled as dice, the most open of them looked at from every side, the best of those had children, and these are the ones that took the breath away.
// They stand in the order in which one melts most gracefully into the next, all the way round.
// how the thread winds (p, q), the symmetry, mirrored or not, where the ribbon lies and how wide, its slant, the view, the lens | colour: where it starts, per step in, per large step, across | the small map and the large one: turns, where to, how far, twist
const kin = [
  [0,1,3,0,1.106,0.235,-0.393,-1.445,-2.944,1.12, [0.019,0.207,0.256,0.456], [3.124,-0.92,0.769,0.948,0.834,-0.062,0.012,0.549,0.421,0,0], [2.487,2.145,0.771,-0.681,-0.479,0.571,0.651,0.144,1.588,0.842,-0.589]],       // 0 ribbons round a dancer: three gold fans over a knot
  [0,1,3,0,1.151,0.11,-0.919,-1.451,0.352,1.35, [0.30,0.24,0.353,0.45], [2.578,0.685,0.216,-0.145,0.624,-0.686,0.276,-0.253,0.141,-1.33,0.846], [0.078,-0.625,-0.293,0.057,0.927,0.301,-0.219,0.052,1.118,0,1.469]],       // 1 iris: blades closing round an opening
  [1,1,3,0,1.045,0.255,-0.056,-0.474,2.025,1.12, [0.019,0.207,0.256,0.456], [-0.314,-2.994,0.508,-0.759,-0.632,-0.609,0.374,-0.301,0.631,0,0], [1.427,0.406,-0.521,0.547,0.829,-0.506,0.214,0.104,1.398,0,0]],       // 2 three ribbons tossed in the air
  [1,1,2,0,1.158,0.186,1.57,1.702,0.177,1.12, [0.343,0.12,0.431,0.42], [0.892,3.24,1.093,0.222,0.538,-0.765,0.297,-0.192,0.32,0,0], [-2.255,-2.493,0.465,0.171,0.099,-0.741,0.663,-0.03,1.409,-0.327,0.034]],       // 3 ribbon dancer, the barest of them all
  [1,1,2,0,1.154,0.1,0.494,1.666,0.639,1.12, [0.10,0.18,0.431,0.42], [0.468,2.926,1.406,0.529,0.584,-0.6,0.524,-0.159,0.317,0,0], [-2.005,-2.33,0.132,-0.228,0.042,-0.584,0.719,-0.373,1.483,-0.327,0.034]],       // 4 a swing and its echo
  [0,1,2,0,1.413,0.272,1.908,2.992,1.603,1.12, [0.019,0.207,0.256,0.456], [1.768,1.21,-0.822,0.572,-0.538,-0.445,0.715,-0.033,0.304,0,0], [2.399,2.948,-0.389,0.882,-0.732,-0.237,-0.585,0.258,0.576,0,0]],       // 5 whirlpool: everything leans the same way
  [0,1,2,0,1.311,0.261,-1.271,-0.132,-2.479,1.12, [0.019,0.207,0.256,0.456], [1.085,-2.607,-0.801,-0.471,0.095,-0.802,-0.402,0.432,0.407,0,0], [1.594,1.358,0.707,-0.606,-0.04,0.335,0.574,-0.746,0.697,0.642,-0.532]],       // 6 heart, with a parting down the middle
  [1,-1,2,0,1.172,0.26,0.332,-1.604,1.187,1.2, [0.30,0.055,0.30,0.42], [2.538,1.382,0.267,-0.563,-0.528,0.153,0.738,-0.391,0.114,-0.226,1.239], [-0.97,2.527,0.332,-0.693,0.91,-0.265,-0.282,-0.147,1.73,0,0]],       // 7 calla: two great sheets that hold each other
  [1,-1,3,0,1.256,0.316,0.002,-1.135,0.615,1.2, [0.018,0.128,0.447,0.208], [2.473,1.299,0.007,-0.818,-0.788,-0.003,0.555,-0.266,0.139,-0.226,0.046], [-0.934,2.484,0.288,-0.835,0.874,-0.462,0.007,-0.152,1.632,1.886,0]],       // 8 carnival: broad sashes and small rings
  [1,-1,3,0,1.284,0.054,1.622,-0.997,0,1.12, [0.16,0.207,0.382,0.40], [-2.059,0.516,0.235,-0.263,-0.869,0.493,-0.005,-0.049,0.348,0,0.149], [-1.084,0.908,-0.186,0.303,0.359,-0.753,-0.237,-0.498,0.569,0,0]],       // 9 lotus: three great petals and the small ones between
  [1,-1,3,0,1.362,0.114,1.124,-1.655,-0.071,1.12, [0.019,0.207,0.256,0.456], [-0.958,-0.263,0.321,-0.034,0.499,0.103,-0.794,0.33,0.508,0,-0.51], [-2.166,1.516,0.142,-0.559,-0.787,-0.083,0.609,0.048,0.842,0,0]],       // 10 fountain: six ribbons rise and fall
  [1,-1,3,0,1.497,0.05,1.6,-1.445,0.209,1.12, [0.08,0.26,0.382,0.40], [-1.942,0.763,0.139,-0.008,-0.858,0.41,-0.181,-0.25,0.404,0,0.149], [-1.195,1.135,-0.105,0.241,0.151,-0.902,-0.069,-0.398,0.628,0,-2.063]],       // 11 stamens: long thin loops through one point
  [1,-1,3,0,1.345,0.04,0.983,-1.381,0.194,1.12, [0.70,0.26,0.382,0.40], [-2.019,0.217,-0.197,-0.631,-0.484,0.726,-0.109,0.476,0.434,0,0.149], [-1.206,0.773,-0.055,0.32,0.122,-0.904,0.316,-0.261,0.285,0,0.015]],       // 12 bright hoops thrown through each other
  [1,-1,3,0,1.143,0.269,-0.303,-0.392,-2.73,1.12, [0.019,0.207,0.256,0.456], [1.536,0.107,0.969,-0.734,0.304,0.062,-0.931,0.192,0.385,0,0], [2.058,2.716,0.648,0.359,-0.84,0.394,-0.349,0.136,1.487,0,0]],       // 13 six sails
  [1,1,3,0,1.305,0.297,2.014,-0.832,-2.101,1.12, [0.019,0.207,0.256,0.456], [0.511,2.796,0.01,0.942,-0.383,-0.757,-0.316,-0.426,0.449,0,-0.751], [0.412,-0.666,0.642,-0.405,-0.603,0.75,0.019,-0.271,1.169,-1.479,0]],       // 14 peony: a full flower that turns
].map(([p, q, ns, di, a0, aw, f1, f2, t, d, col, ...M]) => ({ p, q, ns, di, a0, aw, f1, f2, t, d, col, maps: M.map(x => ({ r: x.slice(0, 4), n: x.slice(4, 8), b: x[8], s: x.slice(9) })) }));
// how the grains are shared out, thirty-two lots: so many small steps, so many large ones, how many lots
const table = [[0, 0, 5], [1, 0, 4], [2, 0, 3], [3, 0, 2], [4, 0, 1], [5, 0, 1], [0, 1, 4], [1, 1, 3], [2, 1, 2], [3, 1, 1], [4, 1, 1], [0, 2, 2], [1, 2, 1], [2, 2, 1], [3, 2, 1]].flatMap(([a, b, n]) => Array.from({ length: n }, (_, i) => [a, b, i, n]));
const steps = table.filter(q => q[2] === 0 && q[0] + q[1] < 5).map(q => [q[0], q[1]]);
const first = { silk: 0, quetzal: 4, orchid: 10 };       // which of them each colour opens with
// a turn may go either way round: take the shorter one, so a glide never spins
const near = (A, Z) => { const w = (a, z) => z + 2 * Math.PI * Math.round((a - z) / (2 * Math.PI)); return { ...Z, t: w(A.t, Z.t), maps: Z.maps.map((q, k) => ({ ...q, r: q.r.map((x, i) => w(A.maps[k].r[i], x)) })) }; };
// The same mathematics once more, by hand, for one point at a time: ia small steps, ib large ones, along (u) and across (v). Leaves the point in X, H, Z before it is turned to its own petal, and how far toward infinity it lies in FAR
let X = 0, H = 0, Z = 0, FAR = 0;
const sheet = (a, ia, ib, u, v) => {
  const { sin, cos } = Math, t = u * 2 * Math.PI, g = a[36]; let h = a[24] + a[25] * (v - 0.5), p = a[20] * t + a[26] * v, q = a[21] * t + a[27] * v, x = cos(h) * cos(p), y = cos(h) * sin(p), z = sin(h) * cos(q), w = sin(h) * sin(q);
  if (g > 0) { h = a[32] + a[33] * (v - 0.5); p = a[28] * t + a[34] * v; q = a[29] * t + a[35] * v; x = mix(x, cos(h) * cos(p), g); y = mix(y, cos(h) * sin(p), g); z = mix(z, sin(h) * cos(q), g); w = mix(w, sin(h) * sin(q), g); const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l; }
  for (let k = ib + ia; k >= 0; k--) {
    const o = k ? (k > ia ? 60 + 6 * Math.min(k - ia - 1, 2) : 16 + 6 * Math.min(k - 1, 6)) * 4 : 0; if (k) { const e = a[o + 22] * (z * z + w * w), f = a[o + 23] * (x * x + y * y), c = cos(e), s = sin(e), d = cos(f), r = sin(f); p = x * c - y * s; y = x * s + y * c; x = p; p = z * d - w * r; w = z * r + w * d; z = p; }
    const A = a[o] * x + a[o + 4] * y + a[o + 8] * z + a[o + 12] * w, B = a[o + 1] * x + a[o + 5] * y + a[o + 9] * z + a[o + 13] * w, C = a[o + 2] * x + a[o + 6] * y + a[o + 10] * z + a[o + 14] * w, D = a[o + 3] * x + a[o + 7] * y + a[o + 11] * z + a[o + 15] * w; x = A; y = B; z = C; w = D;
    if (k) { const n = o + 16, d = x * a[n] + y * a[n + 1] + z * a[n + 2] + w * a[n + 3], e = (a[o + 20] - 1) * d + a[o + 21], l = 1 / (a[o + 20] + a[o + 21] * d); x = (x + a[n] * e) * l; y = (y + a[n + 1] * e) * l; z = (z + a[n + 2] * e) * l; w = (w + a[n + 3] * e) * l; }
  }
  const b = 7.8 * (1 + w) + a[19], i = Math.floor(b), beat = mix(a[576 + i * 4 + 3], a[580 + i * 4 + 3], b - i), G = Math.cosh(a[18] * beat), S = Math.sinh(a[18] * beat), l = 1 / (G + S * w); w = (G * w + S) * l; x *= l; y *= l; z *= l;
  const r = a[52] * beat, c = cos(r), n = sin(r), Q = a[17] / a[16], L = a[17] / Math.sqrt((1 - w) * (1 - w) + Q * Q * (1 - w * w) + 1e-9); X = (x * c - y * n) * L; Z = (x * n + y * c) * L; H = z * L; FAR = Math.sqrt(Math.max(0, 1 - w * w)) * a[17] / Math.max((1 - w) * a[16], 1e-5);
};
// the eye as one petal sees it: then every petal can be looked for among the points of the first
const eyeOf = (c, n, ns) => { const t = (n + 0.5) / ns * 2 * Math.PI + 0.5 * Math.PI, C = Math.cos(t), S = Math.sin(t), q = v => [v[0] * C + v[2] * S, v[1], v[2] * C - v[0] * S], d = (p, w) => p[0] * w[0] + p[1] * w[1] + p[2] * w[2]; return { C, S, r: q(c.r), u: q(c.u), f: q(c.f), er: d(c.eye, c.r), eu: d(c.eye, c.u), ef: d(c.eye, c.f) }; };
// and back again: that point turned to its own petal
const own = E => [X * E.C - Z * E.S, H, X * E.S + Z * E.C];
// how far beside the wanted spot (x, y in the picture, in units of its depth) the point lies, and how deep. Slide along and across the ribbon until it lies right under it
const off = (E, x, y) => { const z = X * E.f[0] + H * E.f[1] + Z * E.f[2] - E.ef; return [(X * E.r[0] + H * E.r[1] + Z * E.r[2] - E.er) / z - x, (X * E.u[0] + H * E.u[1] + Z * E.u[2] - E.eu) / z - y, z]; };
const slide = (a, b, E, x, y, N) => {
  const w = 0.49 * 0.78 ** (b.ia + b.ib), at = (u, v) => { sheet(a, b.ia, b.ib, u, v); const s = off(E, x, y); return s[2] > 0.004 && FAR < 1.8 ? s : null; }, cl = (t, m) => Math.max(-m, Math.min(m, t)); let s = null;
  for (let k = 0; k <= N; k++) { s = at(b.u, b.v); if (!s || k === N) break; const h = 1e-4, p = at(b.u + h, b.v), q = at(b.u, b.v + h); if (!p || !q) return null; const A = (p[0] - s[0]) / h, B = (q[0] - s[0]) / h, C = (p[1] - s[1]) / h, D = (q[1] - s[1]) / h, e = 1e-6 + 1e-3 * (A * A + B * B + C * C + D * D), aa = A * A + C * C + e, bb = B * B + D * D + e, ab = A * B + C * D, g = A * s[0] + C * s[1], j = B * s[0] + D * s[1], det = aa * bb - ab * ab; b.u -= cl((g * bb - j * ab) / det, 0.04); b.v = 0.5 + cl(b.v - cl((j * aa - g * ab) / det, 0.3) - 0.5, w); b.gu = Math.hypot(A, C); b.gv = Math.hypot(B, D); }
  return s;
};
// the nearest ribbon that lies there, or else the one that comes closest to it
const seek = (a, c, x, y, near) => {
  const ns = a[22], L = [], E = Array.from({ length: ns }, (_, n) => eyeOf(c, n, ns)), B = E.map(() => null);
  for (const [ia, ib] of steps) { B.fill(null); const w = 0.32 * 0.78 ** (ia + ib); for (let q = -1; q < 2; q++) for (let i = 0; i < 56; i++) { sheet(a, ia, ib, i / 56, 0.5 + q * w); if (FAR < 1.5) for (let n = 0; n < ns; n++) { const s = off(E[n], x, y); if (s[2] > 0.004) { const e = Math.hypot(s[0], s[1]); if (!B[n] || e < B[n].e) B[n] = { e, u: i / 56, v: 0.5 + q * w, ia, ib, n }; } } } for (const b of B) if (b) L.push(b); }
  let best = null; for (const b of L.sort((p, q) => p.e - q.e).slice(0, 10)) { const s = slide(a, b, E[b.n], x, y, 7); if (!s) continue; const miss = Math.hypot(s[0], s[1]) / near, k = Math.max(0, miss - 0.01) * 12 + s[2] * 0.3; if (!best || k < best.k) { sheet(a, b.ia, b.ib, b.u, b.v); const e = E[b.n]; best = { ...b, k, miss, z: s[2], P: own(e) }; } }
  return best;
};
// The silk under the mouse, so that the wheel always flies to a ribbon and never into the dark between two
const under = (app, x, y) => { const m = app.mem, c = app.cam; if (!m?.aux || app.big.on) return null; const t = c.win?.th ?? Math.tan((c.pose || c.cur).fov * Math.PI / 360), k = 2 * t / innerHeight, o = c.win?.off, q = m.spot = [(x - innerWidth / 2 * (1 - (o?.x || 0))) * k, (innerHeight / 2 * (1 + (o?.y || 0)) - y) * k], b = seek(m.aux, c, ...q, t); return b && b.miss < 0.6 ? b.P : null; };
export default {
  under,
  id: 11, key: 'flame', figure: true, fine: 2.4, label: 'Silk', map, step, prep, prepN: 24, floor: 2.0, far: 8, amount: 2, pool: false,
  across: { 'into the middle': 3, 'from above': 2, 'the whole flower': 1.5, 'crown': 1.5, 'fountain': 1 },
  place: { big: [0, 1.22], c: [0, 0, 0], size: 1.97, floor: -9, near: [0.85, 0.2, 0.2], nearest: 0.07, views: { front: { pitch: 0.12, dist: 6.4, fov: 34, blur: 0 }, angle: { blur: 0 }, low: { yaw: 1.05, pitch: 0.02, dist: 4.5, blur: 0 }, close: { blur: 0 }, inside: { blur: 0 } } },
  shots: [{ name: 'whole', pitch: [0.25, 0.5], dist: [6.2, 6.9], fov: 36, blur: 0, w: 4 }, { name: 'top', pitch: [1.5708, 1.5708], dist: [8.0, 8.7], fov: 28, blur: 0, w: 2 }, { name: 'side', pitch: [0.05, 0.15], dist: [5.8, 6.5], fov: 38, blur: 0, w: 2 }, { name: 'near', pitch: [0.1, 0.5], dist: [1.0, 2.2], fov: 38, blur: 0, r: 0.9, w: 2 }],
  films: [
    { name: 'the whole flower', role: 'wide', secs: 14, w: 3, a: { pitch: 0.30, dist: 7.3, fov: 36 }, b: { pitch: 0.58, dist: 6.3, turn: 0.55 } },
    { name: 'from above', role: 'wide', secs: 14, w: 2.5, big: 1.5, a: { pitch: 1.5708, dist: 8.6, fov: 28 }, b: { pitch: 1.5708, dist: 7.9, turn: 0.55 } },
    { name: 'fountain', role: 'wide', secs: 14, w: 2, a: { pitch: 0.06, dist: 7.6, fov: 34 }, b: { pitch: 0.12, dist: 6.6, turn: 0.8 } },
    { name: 'crown', role: 'wide', secs: 13, w: 2, a: { pitch: 1.12, dist: 7.6, fov: 34 }, b: { pitch: 0.55, dist: 6.6, turn: 0.7 } },
    { name: 'spiral eye', role: 'close', secs: 13, w: 2, a: { pitch: 0.10, dist: 2.5, fov: 38, at: [0.95, 0, 0] }, b: { pitch: 0.20, dist: 1.35, at: [0.95, 0.05, 0], turn: 0.45 } },
    { name: 'along the silk', role: 'close', secs: 13, w: 2.5, a: { pitch: 0.50, dist: 1.10, fov: 36, at: [0.85, 0.2, 0.2] }, b: { pitch: 0.32, dist: 0.55, at: [1.0, 0.1, 0.2], turn: 0.5 } },
    { name: 'among the threads', role: 'close', secs: 13, w: 2.5, a: { pitch: 0.34, dist: 0.40, fov: 40, at: [0.8, 0.1, 0.0] }, b: { pitch: 0.20, dist: 0.10, at: [1.05, 0.1, 0.0], turn: 0.5 } },
    { name: 'over the rim', role: 'close', secs: 12, w: 1.5, a: { pitch: 0.90, dist: 2.4, fov: 38, at: [0.5, 0.8, 0] }, b: { pitch: 0.55, dist: 1.4, at: [0.7, 0.7, 0], turn: 0.5 } },
    { name: 'into the middle', role: 'close', secs: 13, w: 1.5, a: { pitch: 1.5708, dist: 4.2, fov: 36 }, b: { pitch: 1.5708, dist: 2.1, turn: 0.6 } },
    { name: 'inside out', role: 'wide', secs: 17, w: 0, big: 3, a: { pitch: 0.24, dist: 7.4, fov: 40 }, b: { pitch: 0.52, dist: 6.4, turn: 0.6 } },
    { name: 'swept over', role: 'close', secs: 16, w: 0, big: 1.5, a: { pitch: 0.42, dist: 4.4, fov: 46 }, b: { pitch: 0.16, dist: 3.2, at: [0.3, 0.1, 0], turn: 0.7 } },
  ],
  tick(app, dt, f, E, m) {
    if (!m.a) { Object.assign(m, { T: 0, flow: 0, mix: 0, i: 0, j: 0, g: new Float32Array(9), gv: new Float32Array(9), w: new Float32Array(256), k: new Float32Array(256), sm: new Float32Array(8), phase: 0, due: 0, at: 0, to: 0, home: '', a: kin[0], b: kin[0] }); }
    const cam = app.cam.pose || app.cam.cur, see = Math.min(1, cam.dist * Math.tan(cam.fov * Math.PI / 360) / 1.8), nr = Math.min(1, see * Math.min(2.2, see ** -0.3)), snug = 1 - Math.max(0, Math.min(1, (see - 0.15) / 0.55));       // the closer the eye, the smaller the steps: on the screen a beat stays one graceful sway and never sweeps the whole picture away
    const live = 1 - f.idle, seed = app.S.fg || app.S.fl; if (seed !== undefined && m.seed !== seed) { m.seed = seed; m.a = m.b = typeof seed === 'number' ? kin[seed % kin.length] : seed; m.at = m.to = typeof seed === 'number' ? seed % kin.length : 0; m.mix = m.go = 0; }
    if (m.home !== app.S.palette) { const o = first[app.S.palette]; if (o !== undefined && seed === undefined) { m.at = m.to = o; m.a = m.b = kin[o]; m.mix = m.go = 0; } m.home = app.S.palette; }
    // a new part of the song: glide to the next of the family. Also when it has been loud for long enough. Someone who has flown right into the silk keeps the ribbon they are looking at until they come out again
    m.due += dt * f.energy * live; if (m.at === m.to && !app.big.on && ((E.change && m.due > 5 || m.due > 26) && !(app.cam.held && snug >= 1) || app.S.fnext)) { m.to = (m.at + 1) % kin.length; m.b = near(m.a, kin[m.to]); m.due = 0; app.S.fnext = 0; }
    if (m.at !== m.to) { m.go = Math.min(1, (m.go || 0) + dt / (7) * (0.35 + 0.65 * live)); const g = m.go; m.mix = g * g * g * (g * (g * 6 - 15) + 10); if (g >= 1) { m.at = m.to; m.a = m.b; m.mix = m.go = 0; m.due = 0; } }
    // the big moment: everything pours up through the middle, over infinity and back in from outside. Half way round it is inside out
    const b = app.big, two = 2 * Math.PI, S3 = u => { u = Math.max(0, Math.min(1, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
    if (b.on && !m.was) { m.t0 = 0; m.o0 = m.open || 0; m.f0 = m.fan || 0; m.p0 = m.phase; m.p2 = m.phase > 3.6 ? 3 * Math.PI : Math.PI; } if (!b.on && m.was) { m.t1 = 0; m.p1 = m.phase; m.p2 = two * Math.ceil(m.phase / two); } m.was = b.on;
    if (b.on) { m.t0 += dt; m.phase = m.p0 + (m.p2 - m.p0) * S3(m.t0 / 6.5) + Math.max(0, m.t0 - 4.5) * 0.05; } else if (m.phase > 0) { m.t1 += dt; m.phase = m.p1 + (m.p2 - m.p1) * S3(m.t1 / 6); if (m.t1 >= 6) m.phase = 0; }
    // and while it pours it opens wide, silk sweeping past the eye, and every petal parts into two of different colour, so what comes back is a far richer flower
    const T1 = b.on ? m.t0 : 99, T2 = b.on || !m.phase ? 0 : m.t1; m.open = b.on ? (m.o0 + (1 - m.o0) * S3(T1 / 3.6)) * (1 - 0.30 * S3((T1 - 4.4) / 4)) : (m.open || 0) * (1 - S3(T2 / 5) * Math.min(1, dt * 4)); m.fan = b.on ? m.f0 + (1 - m.f0) * S3((T1 - 2) / 5) : m.phase ? (m.fan || 0) * (1 - S3(T2 / 5) * Math.min(1, dt * 4)) : (m.fan || 0) * Math.exp(-dt * 4);
    m.T += dt * nr * (0.02 + live * (0.10 + 0.8 * f.energy * f.level)); m.flow += dt * Math.sqrt(nr) * (0.002 + live * (0.01 + 0.06 * f.energy * f.level + 0.10 * (m.open || 0)));
    // each step of the fractal has its own ear: deep notes move the large shapes, high ones the finest. Springs, so nothing ever jitters
    const B = app.audio.bands; for (let k = 0; k < 9; k++) { let s = 0; for (let b = 0; b < 5; b++) s += B[Math.min(47, k * 5 + b)]; s = Math.min(1, s / 5) * live; m.gv[k] += ((s - m.g[k]) * 90 - m.gv[k] * 14) * dt; m.g[k] += m.gv[k] * dt; }
    m.i += dt * 60; for (let q = m.j; q <= m.i; q++) { const K = f.kick * (0.4 + 0.6 * f.kick); /* a beat opens fast and closes slowly */ m.swell = Math.max(K, (m.swell || 0) * 0.971); for (let k = 0; k < 4; k++) { const x = [K, f.snare, f.hat, m.swell][k] * live, y = m.sm; y[k + 4] += ((x - y[k]) * [900, 900, 1600, 180][k] - y[k + 4] * [42, 42, 60, 20][k]) / 60; y[k] += y[k + 4] / 60; } m.w.copyWithin(4, 0, 252); m.w.set([(m.g[0] + m.g[1]) / 2, (m.g[2] + m.g[3]) / 2, (m.g[4] + m.g[5]) / 2, (m.g[6] + m.g[7] + m.g[8]) / 3]); m.k.copyWithin(4, 0, 252); m.k.set(m.sm.subarray(0, 4)); } m.j = Math.floor(m.i) + 1; 
    // what the kick just did, read between its sixty steps a second, so that it glides however fast the screen is
    const lag = m.i - Math.floor(m.i), ago = s => { const x = s * 60 + 2 - lag, i = Math.floor(x), f = x - i, g = 1 - f, K = q => m.k[q * 4 + 3]; return (K(i - 1) * g * g * g + K(i) * (3 * f * f * f - 6 * f * f + 4) + K(i + 1) * (3 * g * g * g - 6 * g * g + 4) + K(i + 2) * f * f * f) / 6; };
    const A = m.a, Z = m.b, x = m.mix, a = new Float32Array(249 * 4), put = (o, ...v) => a.set(v, o * 4), W = (i, r, p) => 0.16 * r * Math.sin(m.T * [0.31, 0.23, 0.17, 0.13][i] * 2 + p);
    const F = mul4(turn(2, 3, mix(A.t, Z.t, x) + m.phase), turn(0, 1, 0)); a.set(F, 0);
    const V2 = app.R.view2, how = app.spans(), c2 = how === 'pair' ? app.cam2 : app.cam; if (how !== 'off' && c2.eye && c2.f) { const M = c2.matrices(V2.w, V2.h, 0, app.S.lens, how === 'wide' ? app.spread()[1] : null); a.set(M.VP, 960); put(244, ...c2.eye, M.focal); put(245, ...M.F, 0); put(246, 1, V2.h, how === 'pair' ? 1 : 0, 0); put(247, ...c2.r, 0); put(248, ...c2.u, 0); }       // the second screen's eye
   put(4, mix(1.95, 2.55, m.open), mix(0.84, 1.22, m.open), 1.12 * nr, 2 - lag); put(14, 3.5, 2, 5, 0.02); put(15, m.flow * 9 + app.tm * 0.03, 60, 2.6, 1.7); table.forEach((q, i) => put(208 + i, ...q)); put(13, 0.42 * nr, 0.7, 0.5, m.open || 0); put(58, snug, 0, 0, 0);
    put(5, A.p, A.q, A.ns, A.di); put(6, A.a0, A.aw, A.f1, A.f2); put(7, Z.p, Z.q, Z.ns, Z.di); put(8, Z.a0, Z.aw, Z.f1, Z.f2); put(9, x, 0.004, 4.2, 0.0015); a.set(A.col.map((c, i) => mix(c, Z.col[i], x)), 40); put(11, m.flow, 0.03 * live * nr, 2.0, m.fan); put(12, 0.78, 0.12, 2.2, m.fan * Math.PI / mix(A.ns, Z.ns, x));
    const lay = (o, k, pos, lv) => { const P = A.maps[k], Q = Z.maps[k], g = m.g[lv] * nr, b = ago(0.03 + 0.055 * lv) * nr, r = P.r.map((q, i) => mix(q, Q.r[i], x) + W(i, k ? 0.8 : 1, k * 2 + i) + [0.10, 0.14, 0, 0.05][i] * g); a.set(mul4(mul4(turn(0, 1, r[0]), turn(2, 3, r[1])), mul4(turn(0, 2, r[2]), turn(1, 3, r[3]))), o * 4); a.set(unit(P.n.map((q, i) => mix(q, Q.n[i], x))), o * 4 + 16); const be = mix(P.b, Q.b, x) * (1 - 0.10 * b); put(o + 5, Math.cosh(be), Math.sinh(be), mix(P.s[0], Q.s[0], x) + 0.35 * b, mix(P.s[1], Q.s[1], x) - 0.35 * g); };
    for (let k = 0; k < 7; k++) lay(16 + 6 * k, 0, k, Math.min(k, 8)); for (let k = 0; k < 3; k++) lay(60 + 6 * k, 1, k, 3 + 2 * k);
    a.set(m.w, 320); a.set(m.k, 576); m.aux = a;
    // very near, keep a finger on the ribbon in the middle of the picture, so that most of the grains can weave it as finely as the eye can see
    let hold = 0; const eye = app.cam, Q = eye.held && m.spot || [0, 0], tt = Math.tan(cam.fov * Math.PI / 360), D = m.pt; m.pw = m.pw || 0; m.pn = (m.pn || 0) - dt;
    if (snug > 0 && eye.f && !b.on && m.mix === 0) { let s = null; if (D) {
        const E = eyeOf(eye, D.n, A.ns); sheet(a, D.ia, D.ib, D.u, D.v); const now = own(E);       // held this near, the eye rides along with the silk it is looking at: a beat still sways it, but it never swings past the eye
        if (D.P && eye.held) { const k = 0.6 * m.pw * Math.max(0, Math.min(1, (0.7 - (D.z ?? 1)) / 0.4)), d = now.map((q, i) => (q - D.P[i]) * k); if (Math.hypot(...d) < 0.05) for (const t of [eye.cur.tgt, eye.want.tgt, eye.eye]) for (let i = 0; i < 3; i++) t[i] += d[i]; }
        s = slide(a, D, eyeOf(eye, D.n, A.ns), Q[0], Q[1], 2); if (s) { D.z = s[2]; sheet(a, D.ia, D.ib, D.u, D.v); D.P = own(E); } else D.P = null;
      } const lost = !s || Math.hypot(s[0], s[1]) > 0.7 * tt; if (m.pn < 0 || lost && m.pn < 0.3) { m.pn = 0.5; const q = seek(a, eye, Q[0], Q[1], tt); if (q && q.miss < 1.2) { if (!D || q.ia !== D.ia || q.ib !== D.ib || q.n !== D.n || Math.abs(q.v - D.v) > 0.3) m.pq = q; else m.pq = null; } else m.pq = null; } hold = D && !lost && !m.pq ? 1 : 0; }
    m.pw += Math.max(-dt * 4, Math.min(dt * 4, hold - m.pw)); if (m.pq && m.pw <= 0) { m.pt = m.pq; m.pq = null; } if (D && !hold && m.pw <= 0 && !m.pq) m.pt = null; 
    if (D) { const hu = tt / Math.max(D.gu, 1e-6), hv = tt / Math.max(D.gv, 1e-6), k = Math.log2(hu * 4 / (hv * 0.08)); if (D.K === undefined || Math.abs(k - D.K) > 1.2 && m.pw <= 0) D.K = Math.round(k); else if (Math.abs(k - D.K) > 1.2) m.pw = Math.max(0, m.pw - dt * 8); const u = D.u - Math.floor(D.u); put(58, snug, m.pw * Math.max(0, Math.min(1, (0.95 - D.z) / 0.5)), D.ia, (D.n + 0.5) / A.ns); put(59, u, D.v, hu, hv); put(78, D.K, D.ia + D.ib, D.ib, 0); }
    app.R.d.queue.writeBuffer(app.R.auxBuf, 0, a);
    return { water: null, sky: 0, sun: app.cam.f ? app.cam.f.map(q => -q) : [0, 0.2, 1], vbox: [0, 0, 0, 1.9], fog: [0, 0, 0, 0], fogC: [0, 0, 0, 0], wA: [0, 0, 0, 0], wave: { throw: 0, light: 0 }, powder: 0, beads: 0, motes: 0.2, grain: 0.75, bright: 0.032 * (1 + 0.25 * snug), key: 0.04 * (1 - 0.9 * snug), rim: 0.03 * (1 - 0.85 * snug) / (0.65 + 0.5 * f.level + 0.8 * f.snare + 0.5 * f.kick), bloom: 0.4, dark: 0.0 };
  },
  scenes: [['Silk and Fire', 'ink', 'stardust', 'plankton', 0.3, 'silk'], ['Quetzal', 'ink', 'stardust', 'plankton', 0.3, 'quetzal'], ['Ghost Orchid', 'ink', 'stardust', 'plankton', 0.2, 'orchid']],
};
