// The director: picks shots, moves the camera through them like a crane or a dolly, and cuts on the music.
// Every shot has a start and an end. The camera never stops moving, and one shot melts into the next.
import { clamp, mix, mix3, rand, smooth } from './util.js';
import { SHOTS } from './camera.js';

// yaw is absolute if given; without one the shot starts from wherever looks fresh. role: wide shots show the place, close ones the grains.
export const FILMS = {
  plate: [
    { name: 'arrive', role: 'wide', secs: 13, a: { pitch: 0.95, dist: 3.6, fov: 34, blur: 0 }, b: { pitch: 0.50, dist: 2.75, fov: 34, blur: 0, turn: 0.5 }, w: 2 },
    { name: 'overhead', role: 'wide', secs: 12, a: { pitch: 1.5708, dist: 4.35, fov: 32, blur: 0 }, b: { pitch: 1.5708, dist: 3.85, fov: 32, blur: 0, turn: 0.45 }, w: 3 },
    { name: 'orbit', role: 'wide', secs: 13, a: { pitch: 0.62, dist: 3.0, fov: 36, blur: 0 }, b: { pitch: 0.74, dist: 2.8, fov: 36, blur: 0, turn: 0.9 }, w: 2 },
    { name: 'beneath', role: 'wide', secs: 13, a: { pitch: -0.46, dist: 3.1, fov: 36, blur: 0, at: [0, 0.02, 0] }, b: { pitch: -0.20, dist: 2.8, fov: 36, blur: 0, at: [0, 0.12, 0], turn: 0.6 }, w: 1.5 },
    { name: 'skim', role: 'close', secs: 11, a: { pitch: 0.17, dist: 1.25, fov: 30, blur: 0.35, at: [0.42, 0.02, 0.1] }, b: { pitch: 0.22, dist: 1.05, fov: 30, blur: 0.35, at: [-0.30, 0.02, 0.1], turn: 0.25 }, w: 2 },
    { name: 'macro', role: 'close', secs: 10, a: { pitch: 0.42, dist: 0.62, fov: 28, blur: 0.4, at: [0.45, 0.02, 0.0] }, b: { pitch: 0.50, dist: 0.46, fov: 28, blur: 0.4, at: [0.20, 0.02, 0.22], turn: 0.4 }, w: 2 },
    { name: 'the edge', role: 'close', secs: 11, a: { pitch: 0.13, dist: 0.95, fov: 32, blur: 0.2, at: [-0.42, 0.0, 0.80] }, b: { pitch: 0.08, dist: 0.85, fov: 32, blur: 0.2, at: [0.38, -0.02, 0.84], turn: 0.25 }, w: 1.5 },
    { name: 'the fall', role: 'close', secs: 12, a: { pitch: 0.16, dist: 2.3, fov: 34, blur: 0.05, at: [0, -0.10, 0] }, b: { pitch: 0.06, dist: 2.2, fov: 34, blur: 0.05, at: [0, -0.20, 0], turn: 0.5 }, w: 2 },
    { name: 'the tower', role: 'wide', secs: 13, a: { pitch: 0.06, dist: 4.5, fov: 34, blur: 0, at: [0, 0.80, 0] }, b: { pitch: 0.34, dist: 4.2, fov: 34, blur: 0, at: [0, 0.78, 0], turn: 0.7 }, w: 0, big: 3 },
    { name: 'the well', role: 'wide', secs: 12, a: { pitch: 1.12, dist: 4.9, fov: 34, blur: 0, at: [0, 0.75, 0] }, b: { pitch: 0.70, dist: 4.5, fov: 34, blur: 0, at: [0, 0.78, 0], turn: 0.8 }, w: 0, big: 2 },
  ],
  sculpture: [
    { name: 'portrait', role: 'wide', secs: 13, a: { pitch: 0.06, dist: 4.1, fov: 34, blur: 0 }, b: { pitch: 0.18, dist: 3.65, fov: 34, blur: 0, turn: 0.6 }, w: 3 },
    { name: 'crown', role: 'wide', secs: 12, a: { pitch: 0.85, dist: 3.9, fov: 34, blur: 0 }, b: { pitch: 0.28, dist: 3.6, fov: 34, blur: 0, turn: 0.7 }, w: 2 },
    { name: 'from the water', role: 'wide', secs: 13, a: { pitch: -0.27, dist: 3.8, fov: 36, blur: 0, at: [0, 1.14, 0] }, b: { pitch: -0.06, dist: 3.7, fov: 36, blur: 0, at: [0, 1.10, 0], turn: 0.5 }, w: 1.5 },
    { name: 'skin', role: 'close', secs: 11, a: { pitch: 0.10, dist: 1.85, fov: 32, blur: 0.15, at: [0, 1.35, 0] }, b: { pitch: 0.32, dist: 1.65, fov: 32, blur: 0.15, at: [0, 1.0, 0], turn: 0.7 }, w: 2 },
    { name: 'macro', role: 'close', secs: 10, a: { pitch: 0.34, dist: 0.85, fov: 30, blur: 0.3, at: [-0.22, 1.42, 0.62] }, b: { pitch: 0.46, dist: 0.60, fov: 30, blur: 0.3, at: [0.20, 1.46, 0.62], turn: 0.4 }, w: 2 },
    { name: 'the rings', role: 'wide', secs: 13, a: { pitch: 0.08, dist: 4.7, fov: 34, blur: 0 }, b: { pitch: 0.28, dist: 4.4, fov: 34, blur: 0, turn: 0.8 }, w: 0, big: 3 },
    { name: 'high orbit', role: 'wide', secs: 12, a: { pitch: 0.92, dist: 5.0, fov: 42, blur: 0 }, b: { pitch: 0.55, dist: 4.4, fov: 42, blur: 0, turn: 0.9 }, w: 0, big: 1.5 },
  ],
};
// what fills two screens as one picture; every place has such a list of its own
const ACROSS = { plate: { skim: 3, 'the edge': 3, macro: 3, 'the fall': 1.5 }, sculpture: { skin: 3, macro: 3 } };
// a place without its own films gets moves built from its ordinary shots
const made = (list, place) => list.map(s => { const m = q => Array.isArray(q) ? (q[0] + q[1]) / 2 : q, d = m(s.dist), c = place.c, at = s.tgt || (s.y || s.r ? [c[0], c[1] + (s.y || 0), c[2] + (s.r || 0) * 0.9] : undefined); return { name: s.name, role: d < place.size * 1.35 ? 'close' : 'wide', secs: 13, w: s.w || 1, a: { yaw: s.yaw ? s.yaw[0] : undefined, pitch: s.pitch[0], dist: d * 1.08, fov: s.fov, blur: 0, at }, b: { pitch: s.pitch[1], dist: d * 0.92, fov: s.fov, blur: 0, at, turn: s.yaw ? s.yaw[1] - s.yaw[0] : 0.5 } }; });

export class Director {
  constructor(app, cam, role) { this.app = app; this.cam = cam; this.role = role; this.t = 99; this.n = 0; this.seen = []; this.now = null; this.u = 0; this.style = 1; }
  films() { const W = this.app.W, k = this.app.kindNow; return W ? W.films || (W._made ||= made(W.shots, W.place)) : FILMS[k] || FILMS.plate; }

  pick(name, big, avoid) {
    const L = this.films(); if (name) { const f = L.find(x => x.name === name); if (f) return f; }
    const last = this.now?.role, two = this.app.spans(), want = this.role || (two === 'wide' && this.app.W?.figure ? 'close' : last === 'wide' ? 'close' : 'wide'); let best = L[0], bv = -1; const only = this.role && !big && L.some(f => f.role === want), made_ = big && L.some(f => f.big > 0 && (!this.role || f.role === want));
    const across = !big && !this.role && two === 'wide' && (this.app.W ? this.app.W.across : ACROSS[this.app.kindNow] || ACROSS.plate);       // the shots that stand well right across two screens
    for (const f of L) { if (only && f.role !== want || f.deep && two === 'pair') continue; let v = across ? across[f.name] || 0 : big ? (made_ ? f.big || 0 : f.big || (f.role === 'wide' ? 0.25 : 0.05)) : f.w ?? 1; if (v <= 0) continue; if (f.role !== want && !big && !across) v *= this.role ? 0.15 : 0.45; const ago = this.seen.lastIndexOf(f.name); if (ago >= 0) v *= [0.02, 0.12, 0.4, 0.7][this.seen.length - 1 - ago] ?? 1; if (f.name === avoid) v *= 0.05; v *= 0.3 + Math.random(); if (v > bv) { bv = v; best = f; } }
    return best;
  }
  // how: 'cut' melts from the last shot, 'fly' lets the camera travel there
  roll(how, name, big, avoid) {
    const f = this.pick(name, big, avoid), place = this.cam.place, c = place.c, had = this.cam.pose, T = this.app.testing, flip = !T && Math.random() < 0.5 ? -1 : 1, base = f.a.yaw ?? (T ? 0.6 : had ? had.yaw + (how === 'fly' ? 0.5 * flip : rand(0.8, 2.4) * flip) : rand(0, 6.28));
    const spun = (q, y) => { const p = q.at || c; if (f.a.yaw !== undefined || !q.at) return [...p]; const x = p[0] - c[0], z = p[2] - c[2], C = Math.cos(y), S = Math.sin(y); return [c[0] + x * C + z * S, p[1], c[2] - x * S + z * C]; };
    const turn = (f.b.turn ?? 0.4) * (f.b.yaw === undefined && f.a.yaw === undefined ? flip : 1), pose = (q, y) => ({ yaw: y, pitch: q.pitch, dist: q.dist * (q.fit === false ? 1 : this.cam.widen || 1), fov: q.fov ?? 36, blur: q.blur ?? 0, tgt: spun(q, base) }), swap = !T && f.a.yaw === undefined && !f.oneway && Math.random() < 0.3;
    let a = pose(f.a, base), b = pose({ ...f.a, ...f.b }, f.b.yaw ?? base + turn); if (swap) { const y = a.yaw; [a, b] = [{ ...b, yaw: y }, { ...a, yaw: b.yaw }]; }
    this.now = f; this.a = a; this.b = b; this.t = 0; this.u = 0; this.n++; this.seen.push(f.name); if (this.seen.length > 5) this.seen.shift(); this.shown = !!big;
    if (how === 'fly') this.cam.glideFrom(2.6); else if (this.cam.pose) this.app.melt(this.cam, how === 'quick' ? 0.45 : this.app.W?.melt ?? 1.0);
  }
  update(dt, f, E, avoid) {
    const app = this.app, W = app.W || app.kindNow; if (W !== this.at) { const first = this.at === undefined; this.at = W; this.roll(first ? 'cut' : 'fly', app.wantFilm, false, avoid); app.wantFilm = null; } else if (!this.now) this.roll('fly');
    // a long dive hovers until the music is back
    const rest = app.calm > 0.8 && (this.now.role !== 'close' || this.role || app.spans() === 'wide');       // in silence it comes to rest at the end of a wide shot, and the next one waits for the music
    this.t += dt; this.u += dt / this.now.secs * mix(0.8, 1.15, f.energy) * (rest ? 1 - smooth(0.9, 1.1, this.u) : 1) * (this.now.deep ? 1 - 0.8 * app.calm : 1); const b = app.big, S = this.now.secs, late = this.role ? 0.5 : 0;
    if (b.on && b.t < 2 && !this.shown && !(this.now.big > 0) && this.t > 1.5) this.roll('quick', null, true, avoid);        // something enormous is starting: be in the right place for it
    else if (this.role && this.now.role !== this.role && this.t > 1.5 && b.v < 0.2 && this.films().some(x => x.role === this.role)) this.roll('cut', null, false, avoid);       // the two screens trade places
    else if ((this.u > 1.02 && !rest) || (this.t > S * 0.62 + late && (E.drop || E.change)) || (this.u > 0.80 && this.t > 5 && (E.beat > 0.3 || E.kick > 0.5))) this.roll('cut', null, b.v > 0.4, avoid);
    this.frame(this.u, this.t);
  }
  frame(u, t) {
    const x = clamp(u, 0, 1.15), a = this.a, z = this.b, y = mix(a.yaw, z.yaw, x), sway = 0.006 * Math.sin(t * 0.7) + 0.004 * Math.sin(t * 1.13 + 1);
    this.cam.film = { yaw: y + sway * 0.6, pitch: Math.abs(a.pitch) > 1.57 && Math.abs(z.pitch) > 1.57 ? a.pitch : mix(a.pitch, z.pitch, x) + sway * 0.4, dist: Math.exp(mix(Math.log(a.dist), Math.log(z.dist), x)), fov: mix(a.fov, z.fov, x), blur: mix(a.blur, z.blur, x), tgt: mix3(a.tgt, z.tgt, x) };
  }
}
