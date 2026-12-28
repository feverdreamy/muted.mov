// The camera. Left alone, it is a patient operator that drifts through shots and changes them on musical moments.
// The moment you drag, zoom, fly or choose a view it is yours, and it stays exactly where you leave it.
// In cinematic mode a director (director.js) places it instead.
import { add, clamp, cross, dot, ease, len, mix, mix3, mul, norm, perspective, rand, scale, sub, viewFrom } from './util.js';

const UP = Math.PI / 2;
export const VIEWS = { top: 'Top down', angle: 'Three-quarter', front: 'Front', low: 'Low', close: 'Close up', inside: 'Among the grains' };
// pitch, distance (in sizes of the thing being looked at), field of view, weight, height of the target, distance of the target from the middle
export const SHOTS = {
  plate: [
    { name: 'three-quarter', first: 1, pitch: [0.52, 0.72], dist: [2.80, 3.15], fov: 38, blur: 0.1, w: 3 }, { name: 'overhead', pitch: [1.3, 1.5], dist: [3.1, 3.4], fov: 40, blur: 0, w: 3 },
    { name: 'high', pitch: [0.85, 1.05], dist: [2.95, 3.25], fov: 40, blur: 0.1, w: 3 }, { name: 'skim', pitch: [0.16, 0.26], dist: [1.5, 1.9], fov: 34, blur: 0.4, r: 0.15, w: 2 },
    { name: 'macro', pitch: [0.38, 0.6], dist: [0.5, 0.75], fov: 32, blur: 0.5, r: 0.45, w: 2 }, { name: 'falling', pitch: [-0.02, 0.10], dist: [2.7, 3.1], fov: 40, blur: 0.1, y: -0.32, w: 2 },
    { name: 'underneath', pitch: [-0.42, -0.28], dist: [2.7, 3.1], fov: 38, blur: 0, y: 0.05, w: 1 },
  ],
  sculpture: [
    { name: 'portrait', pitch: [0.04, 0.2], dist: [3.3, 3.9], fov: 38, blur: 0, w: 3 }, { name: 'above', pitch: [0.4, 0.62], dist: [3.2, 3.6], fov: 38, blur: 0, w: 2 },
    { name: 'close', pitch: [0.05, 0.4], dist: [1.75, 2.1], fov: 40, blur: 0.3, w: 2 }, { name: 'under', pitch: [-0.24, -0.08], dist: [2.9, 3.3], fov: 42, blur: 0, w: 1 },
  ],
};
// near: where Close up and Among the grains look, on the skin of the ball
const PLACE = { plate: { c: [0, 0.02, 0], size: 1.06, floor: -2.5, big: [0.70, 1.46, 0.07, 1.20] }, sculpture: { c: [0, 1.12, 0], size: 1.02, floor: 0.05, big: [0, 1.40, 0.24, 1.36, 1.80], near: [0.27, 1.50, 0.65], views: { inside: { dist: 0.30 } } } };

export class Camera {
  constructor() {
    this.cur = { yaw: 0.6, pitch: 0.6, dist: 3.4, tgt: [0, 0, 0], fov: 38, blur: 0.5 }; this.want = { ...this.cur }; this.focus = 3; this.held = false; this.view = '';
    this.t = 99; this.life = 0; this.kind = null; this.spin = 0.05; this.shake = 0; this.keys = {}; this.shotList = SHOTS.plate; this.place = PLACE.plate; this.tau = 1.5; this.film = null; this.pose = null; this.gl = null;
  }
  // travel from wherever the camera is now to wherever it should be, however far that is
  glideFrom(dur) { if (this.pose) this.gl = { from: { ...this.pose, tgt: [...this.pose.tgt] }, t: 0, dur }; }
  farthest() { return (this.place.back || this.place.size * 5.5) * (this.widen || 1); }       // back far enough to see all of it, not so far that it is a speck
  // ---- your hands ----
  hold() { if (!this.held) { this.held = true; if (this.pose) { this.gl = null; this.film = null; this.cur = { ...this.pose, tgt: [...this.pose.tgt] }; } this.want = { ...this.cur, tgt: [...this.cur.tgt] }; this.onhold?.(); } this.view = ''; this.tau = 0.09; }
  grab(dx, dy) { this.hold(); const w = this.want; w.yaw -= dx * 0.0045; w.pitch = clamp(w.pitch + dy * 0.0040, -UP, UP); }
  pan(dx, dy, h) { this.hold(); const w = this.want, k = 2 * w.dist * Math.tan(w.fov * Math.PI / 360) / h; w.tgt = add(w.tgt, add(scale(this.r, -dx * k), scale(this.u, dy * k))); }
  wheel(d, at) {                                // zoom toward whatever is under the mouse
    this.hold(); const w = this.want, k = Math.exp(clamp(d, -240, 240) * 0.0013), n = clamp(w.dist * k, this.place.nearest || 0.012, Math.max(this.farthest(), w.dist)), r = n / w.dist; w.dist = n;
    if (at && r < 1) w.tgt = mix3(w.tgt, at, clamp(1 - r)); else if (r > 1) w.tgt = mix3(w.tgt, this.place.c, clamp((r - 1) * (this.place.nearest ? 1.2 * Math.min(1, w.dist / this.place.size) : 0.35)));       // from very deep inside it first comes straight back out
    if (this.place.hole) {                      // a black hole: aim straight at it and you stop in front of it, or it would swallow the whole picture. Beside it you can go in as far as you like
      const v = sub(w.tgt, this.place.c), cp = Math.cos(w.pitch), f = [-Math.sin(w.yaw) * cp, -Math.sin(w.pitch), -Math.cos(w.yaw) * cp], s = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], b = Math.hypot(...sub(v, scale(f, s))), x = clamp((0.8 - b) / 0.25), lim = this.place.hole * x * x * (3 - 2 * x), q = lim * lim - b * b;
      if (q > 0) w.dist = Math.max(w.dist, s + Math.sqrt(q));
    }
  }
  fly(dt) {
    const k = this.keys, f = (k.w || 0) - (k.s || 0), s = (k.d || 0) - (k.a || 0), v = (k.e || 0) - (k.q || 0); if (!f && !s && !v) return;
    this.hold(); const w = this.want, sp = dt * clamp(w.dist, this.place.nearest || 0.06, 4) * (k.shift ? 1.8 : 0.6); w.tgt = add(w.tgt, add(add(scale(this.f, f * sp), scale(this.r, s * sp)), [0, v * sp, 0]));
  }
  set(v, held = true) { if (held && !this.held && this.pose) { this.gl = null; this.film = null; this.cur = { ...this.pose, tgt: [...this.pose.tgt] }; } this.want = this.asked = { ...this.cur, ...v, shape: v.shape, tgt: v.tgt ? [...v.tgt] : [...this.cur.tgt] }; let dy = this.want.yaw - this.cur.yaw; this.want.yaw -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; this.held = held; this.tau = 0.45; this.t = 0; }
  look(name) {                                  // a named view, framed to fit and exactly square on
    const p = this.place, own = p.views?.[name] || {}, c = own.tgt || p.home || p.c, s = p.size, fit = f => s / Math.sin(f * Math.PI / 360) * (this.widen || 1);
    const y0 = p.yaw || 0; const v = { top: { yaw: y0, pitch: UP, fov: 24, dist: fit(24) * 1.0, blur: 0 }, angle: { yaw: (p.face ?? y0) + 0.6, pitch: 0.62, fov: 34, dist: fit(34) * 0.92, blur: 0.25 }, front: { yaw: y0, pitch: 0.12, fov: 34, dist: fit(34) * 0.95, blur: 0.25 }, low: { yaw: y0 + 0.35, pitch: 0.10, fov: 46, dist: s * 1.5, blur: 0.4 }, close: { yaw: y0 + 0.4, pitch: 0.5, fov: 34, dist: s * 0.42, blur: 0.4 }, inside: { yaw: y0 + 0.4, pitch: 0.34, fov: 50, dist: 0.07, blur: 0.3 } }[name];
    if (!v) return; const at = name === 'close' || name === 'inside' ? p.near || [0.3 * s, p.c[1], 0.3 * s] : c; this.set({ tgt: at, ...v, ...own }); this.view = name;
  }
  release() { this.held = false; this.view = ''; this.tau = 1.5; this.next(); this.glideFrom(2.2); }
  snapshot() { const w = this.want; return { yaw: w.yaw, pitch: w.pitch, dist: w.dist, tgt: [...w.tgt], fov: w.fov, blur: w.blur, view: this.view, ...this.place.keep?.(w) }; }
  // ---- its own ideas ----
  arrive(kind, place, shots) {                  // somewhere new: either carry your chosen angle over, or find a fresh shot. A place with a front (face) is always met from the front
    const old = this.place, was = this.kind; this.kind = kind; this.place = place || PLACE[kind]; this.shotList = shots || SHOTS[kind]; if (was === null) { if (!this.held) this.next(); return; } this.glideFrom(2.6);
    if (this.held) { if (this.view) { const v = this.view; this.look(v); this.jump(); } else if (was !== kind) { const w = this.want, q = this.place.face; let yaw = w.yaw; if (q !== undefined) { const d = yaw - q; yaw = q + clamp(d - Math.round(d / 6.2831853) * 6.2831853, -0.5, 0.5); } if (w.dist < old.size * 0.5) { this.look('angle'); this.view = ''; } else this.set({ ...w, yaw, tgt: this.place.c, dist: clamp(w.dist * this.place.size / old.size, this.place.size * 0.9, this.farthest()) }); this.jump(); }       // your angle comes along, but never a nose pressed against something that is no longer there
     } else { this.next(was !== kind && this.shotList.find(s => s.first)?.name); if (was !== kind) this.jump(); }
  }
  jump() { this.cur = { ...this.want, tgt: [...this.want.tgt] }; }
  next(name) {
    const L = this.shotList, list = L.length > 1 ? L.filter(s => s.name !== this.shot) : L; let s = name && L.find(x => x.name === name);
    if (!s) { let r = Math.random() * list.reduce((a, x) => a + (x.w || 1), 0); s = list[list.length - 1]; for (const x of list) { r -= x.w || 1; if (r <= 0) { s = x; break; } } }
    this.shot = s.name; this.t = 0; const a = Math.random() * 6.283, r = (s.r || 0) * (0.6 + 0.6 * Math.random()), c = s.tgt || [this.place.c[0] + Math.cos(a) * r, this.place.c[1] + (s.y || 0), this.place.c[2] + Math.sin(a) * r];
    this.want = { yaw: s.yaw ? rand(...s.yaw) : this.cur.yaw, pitch: rand(...s.pitch), dist: rand(...s.dist) * (s.fixed ? 1 : (this.widen || 1) ** 1.4), tgt: [...c], fov: s.fov, blur: s.blur ?? 0.4 };
    if (s.yaw) this.want.yaw += Math.round((this.cur.yaw - this.want.yaw) / 6.2832) * 6.2832;
    this.spin = (Math.random() < 0.5 ? -1 : 1) * rand(0.03, 0.065) * (s.spin ?? 1); this.push = rand(-0.012, -0.004); this.life = rand(17, 30); this.arc = s.yaw ? s.yaw : null; this.tau = 1.5;
  }
  update(dt, aud, ev, o) {
    this.t += dt; this.fly(dt); const w = this.want, c = this.cur;
    if (!this.held) {
      if ((this.t > this.life && !o.still) || (this.t > 10 && (ev.drop || ev.change))) this.next();
      if (!o.still) w.dist *= 1 + this.push * dt; w.yaw += this.spin * dt * o.speed * (0.6 + 0.9 * aud.energy); if (this.arc) { const m = (this.arc[0] + this.arc[1]) / 2, h = (this.arc[1] - this.arc[0]) / 2 + 0.05, q = w.yaw - Math.round((w.yaw - m) / 6.2832) * 6.2832 - m; if (Math.abs(q) > h && q * this.spin > 0) this.spin *= -1; }
    } else if (o.orbit) w.yaw += 0.10 * dt * o.orbit;
    const k = ease(dt, this.held ? this.tau : this.t < 6 ? 1.3 : 2);
    if (this.held && this.tau > 0.3 && this.t > 2.5) this.tau = 0.09;
    c.yaw = mix(c.yaw, w.yaw, this.held ? k : ease(dt, 0.9)); c.pitch = mix(c.pitch, w.pitch + (this.held ? 0 : 0.03 * Math.sin(this.t * 0.21)), k); const d0 = c.dist; c.dist = Math.exp(mix(Math.log(d0), Math.log(w.dist), k)); c.tgt = mix3(c.tgt, w.tgt, this.held && Math.abs(w.dist / d0 - 1) > 0.001 ? clamp((c.dist - d0) / (w.dist - d0)) : k);       // the aim travels with the distance, so from deep inside it comes straight back out instead of sliding along the surface
    c.fov = mix(c.fov, w.fov * (this.held ? 1 : 1), k); c.blur = mix(c.blur, w.blur ?? 0.4, k);
    if (this.held && Math.abs(w.pitch) === UP && Math.abs(c.pitch - w.pitch) < 0.0006) c.pitch = w.pitch;       // truly square on, not nearly
    this.shake = Math.max(this.shake * Math.exp(-dt / 0.20), aud.kick);
    // for something enormous it steps back to fit it in: on its own, and in a named view you have not moved, but never once you have placed it yourself
    const g = this.film ? 0 : this.held ? (this.view === 'front' || this.view === 'angle' || this.view === 'low' || this.view === 'top' ? this.big || 0 : 0) : this.big || 0, bg = this.place.big || [0, 1.12], punch = 1 - 0.022 * this.shake * o.speed * (this.held ? 0 : 1);
    const F = g > 0 && this.view === 'low' && this.place.views?.front, z = F ? { ...c, pitch: mix(c.pitch, F.pitch ?? c.pitch, g), dist: mix(c.dist, F.dist ?? c.dist, g), tgt: mix3(c.tgt, F.tgt || this.place.c, g), fov: mix(c.fov, F.fov ?? c.fov, g) } : c;       // the low view stands too near for something enormous, so it borrows the front view's framing
    let q = this.film && !this.held ? { ...this.film, tgt: [...this.film.tgt] } : { yaw: c.yaw, pitch: mix(z.pitch, this.held && this.view !== 'front' && this.view !== 'low' ? z.pitch : bg[2] ?? z.pitch, g), dist: mix(z.dist, !this.held && this.place.bigDist ? this.place.bigDist : Math.max(z.dist, bg[2] !== undefined ? this.place.bigDist ?? this.place.size * 2.4 : 0), g) * (1 + ((this.held ? (this.view === 'top' && bg[4]) || (bg[3] ?? bg[1]) : bg[1]) - 1) * g), tgt: this.place.bigAt && !this.held ? mix3(z.tgt, this.place.bigAt, g) : [z.tgt[0], z.tgt[1] + bg[0] * g, z.tgt[2]], fov: this.place.bigFov && (!this.held || this.view === 'front' || this.view === 'low') ? mix(z.fov, this.place.bigFov, g) : z.fov, blur: this.held ? 0 : c.blur };
    if (this.gl) { const G = this.gl; G.t += dt; const x = clamp(G.t / G.dur), e = x * x * x * (x * (x * 6 - 15) + 10), a = G.from; let dy = q.yaw - a.yaw; dy -= Math.round(dy / 6.28318) * 6.28318; const D = Math.exp(mix(Math.log(a.dist), Math.log(q.dist), e)), far = Math.max(a.dist / q.dist, q.dist / a.dist); q = { yaw: q.yaw - dy * (1 - e), pitch: mix(a.pitch, q.pitch, e), dist: D, tgt: mix3(a.tgt, q.tgt, far > 4 ? clamp((D - a.dist) / (q.dist - a.dist)) : e), fov: mix(a.fov, q.fov, e), blur: mix(a.blur, q.blur, e) }; if (x >= 1) this.gl = null; }
    this.pose = q; const cp = Math.cos(q.pitch), sp = Math.sin(q.pitch), sy = Math.sin(q.yaw), cy = Math.cos(q.yaw), tg = q.tgt, d = q.dist * punch;
    this.f = [-sy * cp, -sp, -cy * cp]; this.r = [cy, 0, -sy]; this.u = cross(this.r, this.f); this.eye = sub(tg, scale(this.f, d));
    const fl = this.place.floor; if (typeof fl === 'function') { const y = fl(this.eye[0], this.eye[2]); if (this.eye[1] < y) this.eye[1] = y; } else if (this.eye[1] < fl) this.eye[1] = fl;
    // close to a plate the eye rides on it like a boat: quickly up with a wave, gently down again
    const gr = o.ground ?? -99, up = gr > -9 && this.f[1] < 0.05 && this.eye[1] > gr - 0.4 ? Math.max(0, gr + 0.014 - this.eye[1]) : 0; this.lift = mix(this.lift || 0, up, ease(dt, up > (this.lift || 0) ? 0.02 : 0.45)); if (this.lift > 1e-5) this.eye[1] += this.lift;
    this.near = clamp(q.dist * 0.04, 0.0015, 0.02);
    const want = o.seen > 0 ? clamp(o.seen, q.dist * 0.3, q.dist * 2.2) : q.dist; this.focus = Math.exp(mix(Math.log(this.focus), Math.log(want), ease(dt, 0.35)));
  }
  get yaw() { return (this.pose || this.cur).yaw; }
  // off: shifts the picture sideways and up without turning the camera, so two screens can be windows onto one view
  matrices(w, h, wy, lens = 1, off = null) {
    const asp = w / h, fov = 2 * Math.atan(Math.tan((this.pose || this.cur).fov * Math.PI / 360) / lens * (off?.k || 1)) * (asp < 1.2 ? Math.min(1.9, 1.2 / asp) : 1), P = perspective(fov, asp, this.near, 60); if (off) { P[8] = off.x; P[9] = off.y; } const VP = mul(P, viewFrom(this.eye, this.r, this.u, this.f));
    const th = Math.tan(fov / 2), F = off ? add(this.f, add(scale(this.r, off.x * asp * th), scale(this.u, off.y * th))) : this.f; return { VP, F, th, MP: mul(VP, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * wy, 0, 1]), focal: h / 2 / Math.tan(fov / 2) };
  }
  // win: how wide this window really sees, with the zoom lens and its place beside a second screen
  ray(x, y, w, h) { const o = this.win?.off, t = this.win?.th ?? Math.tan((this.pose || this.cur).fov * Math.PI / 360), a = (x / w * 2 - 1 + (o?.x || 0)) * t * w / h, b = (1 - y / h * 2 + (o?.y || 0)) * t; return [0, 1, 2].map(i => this.f[i] + this.r[i] * a + this.u[i] * b); }
}
