// The vibration shapes. Each surface has a bank of its natural modes, each mode has its own
// resonant frequency, and the music's spectrum decides which of them ring.
//
//  round plate   exact free-edge circular plate: J_n(kr) + C I_n(kr), roots of the free-edge condition
//  square plate  Ritz's free-free beam products: X_m(x)X_n(y) +/- X_n(x)X_m(y)
//  liquid dish   J_n(kr)cos(n0) with a free contact line, plus 4/6/8/10/12-fold standing-wave
//                patterns, the symmetries seen in Faraday-wave experiments
//  sphere        Legendre polynomials summed over polyhedral axes, i.e. symmetric spherical harmonics
//  levitation    3D standing waves, so the "nodal lines" become nodal surfaces hanging in the air
import { clamp, ease, mix } from './util.js';
import { bandOf } from './audio.js';

export const TN = 1024;                    // samples per 1D profile
export const SLOTS = 8;
const NU = 0.33;                           // Poisson ratio, about right for brass and glass

const Q = 96;
export function J(n, x) { let s = 0; for (let i = 0; i < Q; i++) { const t = Math.PI * (i + 0.5) / Q; s += Math.cos(n * t - x * Math.sin(t)); } return s / Q; }
export function Ie(n, x) { let s = 0; for (let i = 0; i < Q; i++) { const t = Math.PI * (i + 0.5) / Q; s += Math.exp(x * (Math.cos(t) - 1)) * Math.cos(n * t); } return s / Q; } // I_n(x) e^-x
const dJ = (n, x) => (n ? (J(n - 1, x) - J(n + 1, x)) / 2 : -J(1, x));
const dI = (n, x) => (n ? (Ie(n - 1, x) + Ie(n + 1, x)) / 2 : Ie(1, x));

function roots(fn, a, b, step) {
  const out = []; let x0 = a, f0 = fn(a);
  for (let x = a + step; x <= b; x += step) {
    const f1 = fn(x);
    if (f0 * f1 < 0) {
      let l = x0, h = x, fl = f0;
      for (let i = 0; i < 46; i++) { const m = (l + h) / 2, fm = fn(m); if (fl * fm <= 0) h = m; else { l = m; fl = fm; } }
      out.push((l + h) / 2);
    }
    x0 = x; f0 = f1;
  }
  return out;
}

export function plateRoots(n, kmax) {      // free-edge circular plate
  const MJ = k => -k * k * J(n, k) - (1 - NU) * (k * dJ(n, k) - n * n * J(n, k));
  const MI = k => k * k * Ie(n, k) - (1 - NU) * (k * dI(n, k) - n * n * Ie(n, k));
  const VJ = k => -(k ** 3) * dJ(n, k) - (1 - NU) * n * n * (k * dJ(n, k) - J(n, k));
  const VI = k => k ** 3 * dI(n, k) - (1 - NU) * n * n * (k * dI(n, k) - Ie(n, k));
  return roots(k => MJ(k) * VI(k) - MI(k) * VJ(k), n < 2 ? 1.5 : Math.max(1.2, n * 0.8), kmax, 0.13)
    .map(k => ({ k, C: -MJ(k) / MI(k) }));
}

function buildBanks() {
  const rows = [];
  const addRow = (fn, weight) => {
    const a = new Float32Array(TN); let e = 0, w = 0;
    for (let i = 0; i < TN; i++) { const r = i / (TN - 1); a[i] = fn(r); const q = weight(r); e += a[i] * a[i] * q; w += q; }
    const s = 1 / Math.sqrt(e / w); for (let i = 0; i < TN; i++) a[i] *= s;
    rows.push(a); return rows.length - 1;
  };
  const round = [], square = [], liquid = [], sphere = [], volume = [];

  const FMAX = 520;
  for (let n = 0; n <= 16; n++) for (const { k, C } of plateRoots(n, Math.sqrt(FMAX))) {
    if (n === 1 && k < 3) continue;
    const row = addRow(r => J(n, k * r) + C * Ie(n, k * r) * Math.exp(k * (r - 1)), r => r);
    round.push({ type: 0, n, row, k, f: k * k, name: `${n} diameters` });
  }
  const beam = [];
  for (let m = 0; m <= 14; m++) {
    if (m === 0) beam.push({ b: 0, row: addRow(() => 1, () => 1) });
    else if (m === 1) beam.push({ b: 0, row: addRow(x => x, () => 1) });
    else {
      const odd = m % 2, g = odd ? b => Math.sin(b) - Math.tanh(b) * Math.cos(b) : b => Math.sin(b) + Math.tanh(b) * Math.cos(b);
      const c = (2 * m - 1) * Math.PI / 4, b = roots(g, c - 0.5, c + 0.5, 0.05)[0] || c;
      beam.push({ b, row: addRow(odd
        ? x => Math.sin(b * x) / Math.sin(b) + Math.exp(b * (x - 1)) * (1 - Math.exp(-2 * b * x)) / (1 - Math.exp(-2 * b))
        : x => Math.cos(b * x) / Math.cos(b) + Math.exp(b * (x - 1)) * (1 + Math.exp(-2 * b * x)) / (1 + Math.exp(-2 * b)), () => 1) });
    }
  }
  for (let m = 0; m <= 14; m++) for (let n = m + 1; n <= 14; n++) for (const s of [1, -1]) {
    const f = beam[m].b ** 2 + beam[n].b ** 2;
    if (f < 5 || f > FMAX * 0.95 || (m === 0 && n > 9)) continue;
    square.push({ type: 1, m, n, s, row: beam[m].row, row2: beam[n].row, f, name: `${m},${n}` });
  }
  // liquid waves are finer and more regular than plate modes
  for (const n of [0, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20]) {
    for (const k of roots(k => dJ(n, k), Math.max(2, n * 0.9), 34, 0.17)) {
      const row = addRow(r => J(n, k * r), r => r);
      liquid.push({ type: 0, n, row, k, f: k * k * 0.55, w: 1, name: `${n}-fold` });
    }
  }
  for (const N of [2, 3, 4, 5, 6]) for (let k = 9; k <= 36; k += 3) {
    liquid.push({ type: 2, n: N, k, row: 0, f: k * k * 0.55, w: N === 5 ? 0.9 : 0.75, name: `${N * 2}-fold lattice` });
  }

  // sphere: axes of the platonic solids and a few prisms
  const G = (1 + Math.sqrt(5)) / 2, un = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const sets = {
    octa: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    cube: [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]],
    icosa: [[0, 1, G], [0, -1, G], [1, G, 0], [-1, G, 0], [G, 0, 1], [G, 0, -1]],
    dodeca: [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1], [0, 1 / G, G], [0, -1 / G, G], [1 / G, G, 0], [-1 / G, G, 0], [G, 0, 1 / G], [G, 0, -1 / G]],
    cubo: [[1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]],
    prism5: [0, 1, 2, 3, 4].map(i => [Math.cos(i * Math.PI / 5), 0, Math.sin(i * Math.PI / 5)]),
    prism7: [0, 1, 2, 3, 4, 5, 6].map(i => [Math.cos(i * Math.PI / 7), 0, Math.sin(i * Math.PI / 7)]),
  };
  const dirs = [];
  for (const name in sets) {
    const off = dirs.length, S = sets[name].map(un); dirs.push(...S);
    for (let l = 4; l <= 18; l += 2) {
      let e = 0; const M = 400;
      for (let i = 0; i < M; i++) {
        const z = 1 - 2 * (i + 0.5) / M, a = i * 2.399963, r = Math.sqrt(1 - z * z), p = [r * Math.cos(a), z, r * Math.sin(a)];
        let s = 0;
        for (const d of S) { const c = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; let p0 = 1, p1 = c; for (let j = 2; j <= l; j++) { const p2 = ((2 * j - 1) * c * p1 - (j - 1) * p0) / j; p0 = p1; p1 = p2; } s += p1; }
        e += s * s;
      }
      e = Math.sqrt(e / M);
      if (e < 0.05) continue;              // this symmetry has no harmonic of this degree
      sphere.push({ type: 3, l, off, cnt: S.length, g: 1 / e, f: l * (l + 1) * 0.75, name: `${name} ${l}` });
    }
  }
  for (let a = 1; a <= 3; a++) for (let b = a; b <= 4; b++) for (let c = b; c <= 5; c++) {
    if (a + b + c > 9 || a + b + c < 4) continue;
    volume.push({ type: 4, a, b, c, f: (a * a + b * b + c * c) * 3.4, name: `${a}${b}${c}` });
  }
  const tables = new Float32Array(rows.length * TN); rows.forEach((r, i) => tables.set(r, i * TN));
  for (const bank of [round, square, liquid, sphere, volume]) {
    bank.sort((x, y) => x.f - y.f); const f0 = bank[0].f; bank.forEach(m => { m.f /= f0; m.used = -99; });
  }
  return { round, square, liquid, sphere, volume, tables, dirs };
}
export const BANKS = buildBanks();

// Picks a small chord of modes from one bank and keeps it ringing in time with the music.
export class Chord {
  constructor(bank) { this.bank = bank; this.slots = []; this.hold = 0; this.t = 0; }
  use(bank) { if (bank !== this.bank) { this.bank = bank; this.hold = 99; } }

  // s: { complexity 0..1, size 1..4, holdTime, fade }
  update(dt, audio, s, trigger) {
    this.t += dt; this.hold += dt;
    const live = this.slots.filter(x => x.on);
    if (!live.length || (trigger && this.hold > s.holdTime) || (this.hold > s.holdTime * 2.6 && !(audio.f.idle > 0.5)) || live[0].bank !== this.bank) this.choose(audio, s);
    let sum = 0;
    for (const x of this.slots) {
      const v = audio.slow[Math.round(bandOf(this.hz(x.m, s)))] || 0;
      const want = x.on ? x.w * (0.45 + 0.75 * v) : 0;
      x.a = mix(x.a, want, ease(dt, x.on ? s.fade * 0.7 : s.fade));
      // Visible swing. Real plates move far too fast to see, so this is the strobe-lit version.
      x.ph += dt * (3.2 + 2.6 * Math.sqrt(x.m.f / 8)) * s.swing;
      x.rot += dt * x.spin * s.spin;
      sum += x.a * x.a;
    }
    this.slots = this.slots.filter(x => x.on || x.a > 0.004);
    this.norm = 1 / Math.sqrt(Math.max(sum, 0.02));
  }
  hz(m, s) { return 42 * Math.pow(m.f, 0.92) / Math.pow(2, (s.complexity - 0.5) * 2.4); }

  choose(audio, s) {
    this.hold = 0;
    const f = audio.f, B = audio.slow;
    // Bright, busy music pulls towards finer patterns; the slider shifts the whole range.
    const centre = Math.log(1.6) + (1.35 + 2.75 * clamp(f.centroid * 0.85 + f.energy * 0.25 + (s.complexity - 0.5) * 0.9));
    const sc = this.bank.map(m => {
      const v = B[Math.round(bandOf(this.hz(m, s)))] || 0;
      const near = Math.exp(-0.5 * ((Math.log(m.f) - centre) / 0.62) ** 2);
      const fresh = clamp((this.t - m.used) / 40);
      return { m, v: (0.12 + v) * near * (m.w || 1) * (0.15 + 0.85 * fresh) * (0.55 + 0.9 * Math.random()) };
    }).sort((a, b) => b.v - a.v);
    const lead = sc[0].m, chosen = [lead];
    for (const c of sc.slice(1)) {
      if (chosen.length >= s.size) break;
      // A chord reads as one figure when its members share a symmetry.
      const m = c.m;
      const kin = lead.type === 0 ? (m.type === 0 && (m.n % (lead.n || 1) === 0 || lead.n % (m.n || 1) === 0 || m.n === 0))
        : lead.type === 1 ? (m.type === 1 && m.s === lead.s && (m.m + m.n) % 2 === (lead.m + lead.n) % 2)
          : lead.type === 2 ? (m.type === 2 && m.n === lead.n)
            : lead.type === 3 ? m.off === lead.off : true;
      if (kin) chosen.push(m);
    }
    for (const x of this.slots) x.on = false;
    const rot = Math.random() * 6.283, spin = (Math.random() < 0.5 ? -1 : 1) * (0.03 + 0.05 * Math.random());
    const mains = [1, 0.62, 0.42, 0.3];
    chosen.forEach((m, i) => {
      m.used = this.t;
      const sign = i && Math.random() < 0.5 ? -1 : 1;
      this.slots.push({ m, bank: this.bank, on: true, a: 0, w: mains[i] * sign, ph: Math.random() * 6.283, rot, spin });
    });
    while (this.slots.length > SLOTS) this.slots.shift();
    this.name = lead.name;
  }
}
