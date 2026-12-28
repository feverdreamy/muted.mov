// The ear: raw sound in, numbers the visuals can move to out.
// It runs on the audio thread in fixed steps of 256 samples (about 5 ms), so it hears every beat the same way
// whatever the frame rate is doing, and a slow frame can never make it miss one.
// Everything is measured against the music's own recent past: quiet folk and loud, squashed masters both fill the range.
export const NB = 48;                  // log-spaced bands, 30 Hz to 16 kHz
export const HOP = 256;
export const FKEYS = ['bass', 'mid', 'high', 'air', 'level', 'kick', 'snare', 'hat', 'hit', 'pulse', 'centroid', 'flat', 'width', 'pan', 'energy', 'idle', 'hue', 'pitch', 'bpm', 'beat', 'conf', 'novelty', 'raw', 'gaps'];
export const EKEYS = ['kick', 'snare', 'hat', 'hit', 'beat', 'drop', 'fall', 'change'];
const BAR = [0, 0.6, 1.0, 0.35, 2.2];
const HOLE = 3840, JOIN = 128;       // the longest hole that is stepped over (80 ms), and the fade across it
const F_LO = 30, F_HI = 16000, N1 = 2048, N2 = 4096, N3 = 8192, LAG = 3;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (dt, tau) => 1 - Math.exp(-dt / tau);
export const bandOf = f => clamp(Math.log(f / F_LO) / Math.log(F_HI / F_LO)) * (NB - 1);

class FFT {
  constructor(n, late) {               // late: how much of the window is the falling side. A short one hears new sound sooner.
    const h = n >> 1; this.n = n; this.h = h; this.re = new Float64Array(h); this.im = new Float64Array(h); this.c = new Float64Array(h); this.s = new Float64Array(h); this.rev = new Uint32Array(h); this.w = new Float64Array(n); this.mag = new Float32Array(h);
    for (let i = 0; i < h; i++) { this.c[i] = Math.cos(2 * Math.PI * i / n); this.s[i] = -Math.sin(2 * Math.PI * i / n); }
    const bits = Math.log2(h); for (let i = 0; i < h; i++) { let x = i, y = 0; for (let b = 0; b < bits; b++) { y = y << 1 | x & 1; x >>= 1; } this.rev[i] = y; }
    const up = n * (1 - late); let sum = 0; for (let i = 0; i < n; i++) { const x = i < up ? 0.5 * i / up : 0.5 + 0.5 * (i - up) / (n - up); this.w[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x); sum += this.w[i]; }
    for (let i = 0; i < n; i++) this.w[i] *= 0.42 / sum;       // same scale as the browser's own analyser, which the looks were tuned with
  }
  run(ring, end) {                     // the n samples that finish at 'end' in a power-of-two ring, packed two by two
    const { n, h, re, im, c, s, rev, w, mag } = this, m = ring.length - 1, o = end - n; for (let i = 0; i < h; i++) { const j = rev[i], k = 2 * i; re[j] = ring[(o + k) & m] * w[k]; im[j] = ring[(o + k + 1) & m] * w[k + 1]; }
    for (let i = 0; i < h; i += 2) { const x = re[i + 1], y = im[i + 1]; re[i + 1] = re[i] - x; im[i + 1] = im[i] - y; re[i] += x; im[i] += y; }
    for (let z = 4; z <= h; z <<= 1) { const q = z >> 1, k = n / z; for (let j = 0, t = 0; j < q; j++, t += k) { const C = c[t], S = s[t]; for (let a = j; a < h; a += z) { const b = a + q, x = re[b] * C - im[b] * S, y = re[b] * S + im[b] * C; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } } }
    for (let i = 1; i < h; i++) { const j = h - i, ar = (re[i] + re[j]) * 0.5, ai = (im[i] - im[j]) * 0.5, br = (im[i] + im[j]) * 0.5, bi = (re[j] - re[i]) * 0.5, x = ar + br * c[i] - bi * s[i], y = ai + br * s[i] + bi * c[i]; mag[i] = Math.sqrt(x * x + y * y); }
    mag[0] = Math.abs(re[0] + im[0]); return mag;
  }
}

// One kind of hit. It fires when the sound in its range jumps clear of what that range has been doing lately,
// and it grades each hit against the song's other hits, so an ordinary beat always reads as a proper one.
class Onset {
  constructor(gap, decay, least) { this.gap = gap; this.decay = decay; this.least = least; this.h = new Float32Array(280); this.n = 0; this.i = 0; this.sum = 0; this.t = 9; this.env = 0; this.hit = 0; this.typ = least * 5; this.typE = 0; this.eb = new Float32Array(10); this.ei = 0; this.up = 0; this.top = 0; this.last = 0; this.was = 0; }
  step(x, dt, loud, en, doubt = 1, clear = true) {    // x: how sharply its range jumped   en: how loud that range is   doubt: how much more it takes to be believed
    this.eb[this.ei] = en; this.ei = (this.ei + 1) % 10; let low = en; for (let i = 0; i < 10; i++) if (this.eb[i] < low) low = this.eb[i]; const rise = en - low;
    this.t += dt; if (this.t > 1.5) this.typ += (Math.min(this.typ, this.least * 5) - this.typ) * ease(dt, 3); this.hit = 0; this.env *= Math.exp(-dt / this.decay); const N = this.h.length;
    const m = this.sum / Math.max(this.n, 1), thr = Math.max(m * 1.9 + this.least, this.typ * 0.24);
    // still climbing after it fired: keep the higher value, so the strength is that of the peak
    if (this.up > 0) { this.up--; this.top = Math.max(this.top, x); this.topE = Math.max(this.topE, rise); if (this.up === 0 && clear) this._fire(loud); }
    else if (x > thr * doubt && x > this.was && this.t > this.gap && loud > 0.03 && (this.low < this.last * 0.62 || this.t > 0.6)) { this.up = 2; this.top = x; this.topE = rise; this.t = 0; }
    this.low = Math.min(this.low ?? 0, x); this.was = x;
    this.sum += Math.min(x, thr * 1.5) - this.h[this.i]; this.h[this.i] = Math.min(x, thr * 1.5); this.i = (this.i + 1) % N; if (this.n < N) this.n++;
  }
  _fire(loud) { this.typ = mix(this.typ, this.top, this.top > this.typ ? 0.22 : 0.10); this.last = this.top; this.low = this.top; this.quiet = this.topE < this.typE * 0.45 ? (this.quiet || 0) + 1 : 0;       // a run of much softer hits means the music itself got quieter
    this.typE = mix(this.typE, this.topE, !this.typE ? 1 : this.topE > this.typE || this.quiet > 5 ? 0.30 : 0.05);
    const q = Math.min(this.top / this.typ, 1.3), e = Math.min(this.topE / (this.typE + 1e-9), 1.3); this.hit = clamp(0.06 + 0.92 * Math.sqrt(q) * Math.pow(e, 0.8), 0.12, 1) * clamp(0.45 + loud * 2.2); this.env = Math.max(this.env, this.hit); }
}

export class Ear {
  constructor(sr = 48000) {
    this.sr = sr; this.dt = HOP / sr; this.ringL = new Float32Array(16384); this.ringR = new Float32Array(16384); this.ring = new Float32Array(16384); this.w = 0; this.need = HOP; this.hop = 0; this.sens = 1;
    this.f1 = new FFT(N1, 0.28); this.f2 = new FFT(N2, 0.22); this.f3 = new FFT(N3, 0.5);
    this.edges = Array.from({ length: NB + 1 }, (_, i) => F_LO * Math.pow(F_HI / F_LO, (i - 0.5) / (NB - 1)));
    this.spans = Array.from({ length: NB }, (_, b) => { const big = this.edges[b + 1] < 900, hz = sr / (big ? N2 : N1), i0 = Math.max(1, Math.floor(this.edges[b] / hz)); return [big, i0, Math.max(i0 + 1, Math.ceil(this.edges[b + 1] / hz))]; });
    this.bands = new Float32Array(NB); this.slow = new Float32Array(NB); this.ref = new Float32Array(NB).fill(1e-4); this.flr = new Float32Array(NB); this.long = new Float32Array(NB); this.short = new Float32Array(NB);
    this.f = { bass: 0, mid: 0, high: 0, air: 0, level: 0, kick: 0, snare: 0, hat: 0, hit: 0, centroid: 0.4, flat: 0.2, width: 0.2, pan: 0, energy: 0, idle: 1, hue: 0, pitch: 220, bpm: 0, beat: 0, conf: 0, novelty: 0, raw: 0, pulse: 0, gaps: 0 };
    this.ev = { kick: 0, snare: 0, hat: 0, hit: 0, beat: 0, drop: 0, fall: 0, change: 0 };
    this.kick = new Onset(0.115, 0.2, 0.026); this.snare = new Onset(0.10, 0.15, 0.022); this.hat = new Onset(0.065, 0.08, 0.020); this.any = new Onset(0.10, 0.22, 0.016);
    const bin = f => Math.round(f / (sr / N1)); this.K = bin(12000); this.R = [[bin(35), bin(170)], [bin(180), bin(3200)], [bin(5000), bin(11500)], [bin(60), bin(9000)]];
    this.white = new Float32Array(this.K + 2).fill(1e-6); this.past = Array.from({ length: LAG + 1 }, () => new Float32Array(this.K + 2)); this.pi = 0;
    this.hole = 0; this.torn = 0; this.join = 0; this.back = 0; this.from = 0; this.gRef = 1e-3; this.lFlr = 0; this.here = 0; this.dead = 0; this.near = 0; this.sm = 0; this.hiT = 0; this.loT = 0; this.eFast = 0; this.eSlow = 0; this.sinceDrop = 0; this.sinceChange = 0; this.quiet = 5; this.gone = 0; this.bRef = 0; this.bNow = 0; this.chroma = new Float32Array(12); this.odf = new Float32Array(1024); this.oi = 0; this.on = 0; this.acc = 0; this.tT = 0; this.miss = 0; this.drums = 0; this.age = 0;
  }

  pack(m) { const n = FKEYS.length, e = EKEYS.length; for (let i = 0; i < n; i++) m[i] = this.f[FKEYS[i]]; for (let i = 0; i < e; i++) m[n + i] = this.ev[EKEYS[i]]; m.set(this.bands, n + e); m.set(this.slow, n + e + NB); }

  push(L, R, n, out) {                 // any number of samples; calls out(ear) after every finished step
    const m = this.ring.length - 1; R ||= L;
    // A busy computer sometimes hands over a few thousandths of a second of nothing in the middle of a song. Heard as they are, such holes sound like
    // extra beats and everything starts to shiver. So a hole is stepped over: the ear waits, and what follows is faded onto what came before.
    for (let i = 0; i < n; i++) { let l = L[i], r = R[i], none = l === 0 && r === 0; if (none && !this.hole) { let k = i + 1; while (k < n && k < i + 48 && L[k] === 0 && R[k] === 0) k++; none = k === i + 48 || (k === n && k - i > 12); }       // a lone zero is only the wave passing through
      if (none && this.hole < HOLE && (this.hole || this.near > 0.004)) { if (!this.hole++) { this.f.gaps++; this.from = this.w; this.back = 0; } this.join = JOIN; this.torn = 10; continue; }
      if (!none) this.hole = 0; if (this.join > 0) { const a = this.join-- / (JOIN + 1), q = (this.from - ++this.back) & m; l += (this.ringL[q] - l) * a; r += (this.ringR[q] - r) * a; }
      const j = this.w++ & m; this.ringL[j] = l; this.ringR[j] = r; this.ring[j] = (l + r) * 0.5; if (--this.need === 0) { this.need = HOP; this._step(); out?.(this); } }
  }

  _step() {
    const { f, ev: E, dt, ring, w } = this, m = ring.length - 1; for (const k in E) E[k] = 0; this.hop++;
    // loudness and stereo picture
    let ll = 0, rr = 0, lr = 0, peak = 0; for (let i = w - 1024; i < w; i++) { const l = this.ringL[i & m], r = this.ringR[i & m]; ll += l * l; rr += r * r; lr += l * r; peak = Math.max(peak, Math.abs(l), Math.abs(r)); }
    const rms = Math.sqrt((ll + rr) / 2048); f.raw = rms; const corr = ll > 1e-9 && rr > 1e-9 ? lr / Math.sqrt(ll * rr) : 1; f.width = mix(f.width, clamp((1 - corr) * 1.4), ease(dt, 0.4)); f.pan = mix(f.pan, (rr - ll) / (rr + ll + 1e-9), ease(dt, 0.25));
    // Is anything really playing? Hiss, hum and dither lie low and dead level; music, however softly it is turned down, moves.
    // Without this, a minute of 'silence' was stretched until the hiss under it filled the range like a song.
    this.near = Math.max(rms, this.near * Math.exp(-dt / 0.8)); this.sm = mix(this.sm, rms, ease(dt, 0.04)); this.hiT = Math.max(this.sm, this.hiT * Math.exp(-dt / 1.6)); this.loT = this.sm < this.loT ? this.sm : mix(this.loT, this.sm, ease(dt, 1.6));
    const step = (a, b, x) => { x = clamp(Math.log(x / a + 1e-9) / Math.log(b / a)); return x * x * (3 - 2 * x); }, alive = clamp(((this.hiT - this.loT) / (this.hiT + 1e-9) - 0.14) / 0.16), here = step(0.0005, 0.0012, this.near) * mix(alive, 1, step(0.004, 0.014, this.near));
    this.here = here > 0.999 ? 1 : mix(this.here, here, ease(dt, here > this.here ? 0.01 : 0.35)); const on = this.here > 0.12, H = on ? this.here : 0; this.dead = this.sm < Math.max(0.0003, this.gRef * 0.0015) ? this.dead + dt : 0;       // stopped dead, as when you press pause
    this.quiet = on && this.dead < 0.12 ? 0 : this.quiet + dt; f.idle = mix(f.idle, this.quiet > 0.3 ? 1 : 0, ease(dt, this.quiet > 0.3 ? 1.2 : 0.15)); this.gRef = Math.max(rms, this.gRef * Math.exp(-dt / 14), 0.0012);
    // A squashed master sits near full level all the time. Measuring from the recent low as well as the recent high gives the beat its swing back.
    this.lFlr = rms < this.lFlr ? mix(this.lFlr, rms, ease(dt, 0.05)) : mix(this.lFlr, rms, ease(dt, 3.2));
    const rel = rms / this.gRef, open = clamp((rms - this.lFlr) / Math.max(this.gRef - this.lFlr, this.gRef * 0.25)), lvl = clamp(mix(rel, open, 0.45) * 1.12 * this.sens, 0, 1.4); f.level = mix(f.level, lvl * H, ease(dt, lvl > f.level ? 0.02 : 0.15));

    const d1 = this.f1.run(ring, w); if (this.hop % 2 === 0 || !this.d2) this.d2 = this.f2.run(ring, w); const d2 = this.d2, B = this.bands; let cn = 0, cd = 0, tot = 0, logs = 0;
    for (let b = 0; b < NB; b++) {
      const [big, i0, i1] = this.spans[b], d = big ? d2 : d1; let p = 0; for (let i = i0; i < i1; i++) p += d[i] * d[i]; p = Math.sqrt(p) * (big ? 1 : 1.15);
      const tilt = p * Math.pow((b + 6) / 20, 0.9); this.ref[b] = Math.max(p, this.ref[b] * Math.exp(-dt / 9), 2e-5); this.flr[b] = p < this.flr[b] ? mix(this.flr[b], p, ease(dt, 0.04)) : mix(this.flr[b], p, ease(dt, 2.6));
      const hi = this.ref[b] * 0.8 + this.gRef * 0.02, a = p / hi, z = (p - this.flr[b]) / Math.max(hi - this.flr[b], hi * 0.3), v = clamp(mix(a, z, 0.55) * 1.08 * this.sens, 0, 1.4) * H;
      B[b] = mix(B[b], v, ease(dt, v > B[b] ? 0.012 : 0.10)); this.slow[b] = mix(this.slow[b], clamp(a * this.sens, 0, 1.4) * H, ease(dt, a > this.slow[b] ? 0.12 : 0.4)); cn += tilt * b; cd += tilt; tot += p; logs += Math.log(p + 1e-7);
    }
    const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += B[i]; return s / (b - a); }, go = (k, v) => { f[k] = mix(f[k], v, ease(dt, v > f[k] ? 0.016 : 0.13)); }; go('bass', avg(0, 12)); go('mid', avg(12, 29)); go('high', avg(29, 40)); go('air', avg(40, NB));
    if (cd > 1e-6) f.centroid = mix(f.centroid, clamp(cn / cd / NB), ease(dt, 0.25)); f.flat = mix(f.flat, clamp(Math.exp(logs / NB) / (tot / NB + 1e-9)), ease(dt, 0.3));

    // hits: how far each part of the spectrum has jumped above where it was about 16 ms ago, each pitch judged by its own recent peak
    const K = this.K, W = this.white, now = this.past[this.pi], old = this.past[(this.pi + 1) % (LAG + 1)], fall = Math.exp(-dt / 5); this.pi = (this.pi + 1) % (LAG + 1); let mx = 1e-7; for (let i = 1; i < K; i++) { W[i] = Math.max(d1[i], W[i] * fall); if (W[i] > mx) mx = W[i]; }
    if (this.hop % 8 === 1 || !this.lid) { this.lid ||= new Float32Array(K + 2); let run = 0; for (let i = 1; i < K; i++) { run = Math.max(W[i], run * 0.90); this.lid[i] = run; } run = 0; for (let i = K - 1; i > 0; i--) { run = Math.max(W[i], run * 0.90); this.lid[i] = Math.max(this.lid[i], run) * 0.16; } }       // pitches the song hardly uses may not shout
    const quietest = this.gRef * 0.004; for (let i = 1; i < K; i++) now[i] = Math.log1p(9 * d1[i] / Math.max(W[i], this.lid[i], quietest)) * 0.4343;
    const jump = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) { const x = now[i] - Math.max(old[i - 1], old[i], old[i + 1]); if (x > 0) s += x; } return s / (b - a); };
    const loud = ([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += d1[i] * d1[i]; return Math.sqrt(s); }, xs = this.R.map(jump), en = this.R.map(loud), O = [this.kick, this.snare, this.hat, this.any]; this.xs = xs; const doubt = this.torn > 0 ? 1 + 0.15 * this.torn-- : 1;
    // At the noise floor, only pass a sharp attack. A slow vowel can have as much
    // energy as a quiet drum. Keep its pitch and colour, without firing the drums.
    const clear = this.near >= 0.003 || (rms > 0.00113 && rms > 1.8 * this.sm);
    for (let i = 0; i < 4; i++) { O[i].step(xs[i], dt, f.level, en[i], doubt, clear); O[i].hit *= H; O[i].env *= on ? 1 : 0; }
    E.kick = this.kick.hit; E.snare = this.snare.hit; E.hat = this.hat.hit; this.drums = Math.max(this.drums * Math.exp(-dt / 2.5), E.kick, E.snare); E.hit = Math.max(this.any.hit * mix(1, 0.6, clamp(this.drums * 1.5)), E.kick, E.snare * 0.85);       // with no drums playing, a strum or a note is the beat
    // Sustained clipping makes the lower bands jump even between attacks.
    // In that case use the pick noise at the top of the spectrum for timing.
    this.dense = mix(this.dense || 0, peak > .05 && rms > .72 * peak ? 1 : 0, ease(dt, .21));
    this.wall = this.dense > .82 ? .65 : Math.max(0, (this.wall || 0) - dt);
    this.sinceTreble = E.hat ? 0 : (this.sinceTreble ?? 1) + dt;
    if (this.wall && this.sinceTreble < 1) E.hit = E.hat;

    // A much quieter section can arrive before the previous peak has decayed.
    this.sinceHit = (this.sinceHit ?? 1) + dt;
    // Give the normal detectors a few hops to claim the same note first.
    if (E.hit) this.pendingNote = 0;
    else if (this.pendingNote > 0) {
      this.pendingNote -= dt;
      if (this.pendingNote <= 0) E.hit = this.noteStrength;
    } else if (this.sinceHit > .16 && rms > .005 && rms < .22 * this.gRef &&
               rms > 1.8 * this.sm && xs[1] > .055 && xs[2] < .05) {
      this.pendingNote = .020;
      this.noteStrength = clamp(3 * xs[1]);
    }
    if (E.hit) this.sinceHit = 0;
    f.kick = this.kick.env; f.snare = this.snare.env; f.hat = this.hat.env; f.hit = Math.max(E.hit, f.hit * Math.exp(-dt / 0.22));

    // the pulse: where the beat is, so things can land on it rather than after it
    this.acc += E.kick ** 2.5 * 1.2 + E.snare ** 2 + this.any.hit ** 2 * mix(0.9, 0.06, clamp(this.drums * 1.5)); if (this.hop % 2 === 0) { this.odf[this.oi] = this.acc; this.odf[(this.oi + 1) & 1023] = this.odf[(this.oi + 2) & 1023] = 0; this.oi = (this.oi + 1) & 1023; this.on = Math.min(this.on + 1, 1024); this.acc = 0; } this.tT += dt; if (this.tT > 0.5 && this.on > 380) { this.tT = 0; this._tempo(); }
    if (f.bpm) { const lead = 1 - Math.min(0.03 * f.bpm / 60, 0.12), was = f.beat; f.beat += dt * f.bpm / 60; if (f.beat >= 1) f.beat -= 1; if (was < lead && f.beat >= lead) { const s = clamp((f.conf - 0.18) * 2.4) * clamp(f.level * 1.6); if (s > 0.1) { E.beat = s; f.pulse = Math.max(f.pulse, s); } } } f.pulse *= Math.exp(-dt / 0.19);

    if (this.hop % 12 === 0) this._notes(dt * 12); this._parts(dt, rms, on, E);
  }

  _notes(dt) {                         // which key the harmony sits in, used to lean the colours
    const f = this.f, d = this.f3.run(this.ring, this.w), hz = this.sr / N3, ch = new Float32Array(12); let best = 0, bf = 220;
    for (let i = Math.ceil(110 / hz); i * hz < 1760; i++) if (d[i] > d[i - 1] && d[i] > d[i + 1] && d[i] > 3e-5) { const q = i * hz; ch[((Math.round(12 * Math.log2(q / 440)) % 12) + 12) % 12] += d[i]; if (d[i] > best) { best = d[i]; bf = q; } }
    let x = 0, y = 0; for (let i = 0; i < 12; i++) { this.chroma[i] = mix(this.chroma[i], ch[i], ease(dt, 0.8)); const a = ((i * 7) % 12) / 12 * Math.PI * 2; x += this.chroma[i] * Math.cos(a); y += this.chroma[i] * Math.sin(a); }       // circle of fifths: related keys sit close in colour
    if (best > 1e-5) f.pitch = mix(f.pitch, bf, ease(dt, 0.3)); let dh = Math.atan2(y, x) - f.hue; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); f.hue += dh * ease(dt, 2.5);
  }

  _parts(dt, rms, on, E) {             // drops, breakdowns, and "this is a different part now"
    const f = this.f, e = rms * (0.6 + 0.8 * f.bass); this.eFast = mix(this.eFast, e, ease(dt, 0.9)); this.age = on ? this.age + dt : Math.max(0, this.age - dt * 3); this.age = Math.min(this.age, 60); this.eSlow = mix(this.eSlow, e, ease(dt, clamp(this.age, 0.5, 9))); f.energy = mix(f.energy, clamp(this.eFast / (this.gRef * 0.95 + 1e-6)), ease(dt, 0.5)); this.sinceDrop += dt; this.sinceChange += dt;
    let lo = 0; for (let i = 1; i < 14; i++) lo += this.d2[i] * this.d2[i]; lo = Math.sqrt(lo); this.bNow = mix(this.bNow, lo, ease(dt, lo > this.bNow ? 0.05 : 0.35)); this.bRef = Math.max(this.bRef * Math.exp(-dt / 40), mix(this.bRef, this.bNow, ease(dt, 1.5)));
    const back = this.gone > 2.2 && this.bNow > this.bRef * 0.62; if (this.bNow < this.bRef * 0.34) this.gone += dt; else if (this.bNow > this.bRef * 0.62) this.gone = 0;       // the bass went away for a while and has just come back
    this.play = this.quiet > 0 ? 0 : (this.play || 0) + dt; if (on && this.sinceDrop > 7 && this.age > 6) { if ((back || this.eFast > this.eSlow * 1.65) && this.kick.env > 0.3) { E.drop = 1; this.sinceDrop = 0; } else if (this.eFast < this.eSlow * 0.5) { if (this.play > 3) E.fall = 1; this.sinceDrop = 3; } }
    let num = 0, da = 0, db = 0; for (let b = 0; b < NB; b++) { const v = this.slow[b]; this.short[b] = mix(this.short[b], v, ease(dt, 2)); this.long[b] = mix(this.long[b], v, ease(dt, 11)); num += this.short[b] * this.long[b]; da += this.short[b] ** 2; db += this.long[b] ** 2; }
    f.novelty = da * db > 1e-8 ? 1 - num / Math.sqrt(da * db) : 0; if (this.quiet === 0 && f.novelty > 0.07 && this.sinceChange > 9) { E.change = 1; this.sinceChange = 0; }
  }

  _tempo() {                           // which spacing do the hits repeat at, over the last several seconds
    const f = this.f, n = Math.min(this.on, 760), h = this.dt * 2, x = this.lin ||= new Float32Array(1024); let m = 0; const o = q => this.odf[(this.oi - n + q) & 1023]; for (let i = 0; i < n; i++) { x[i] = o(i) + 0.75 * (o(i - 1) + o(i + 1)) + 0.3 * (o(i - 2) + o(i + 2)); m += x[i]; } m /= n; let e = 0; for (let i = 0; i < n; i++) { x[i] -= m; e += x[i] * x[i]; } if (e < 1e-5) { f.conf *= 0.7; return; } e /= n;
    const L1 = Math.floor(0.33 / h), L4 = Math.min(Math.ceil(4 * 0.95 / h), n - 120), ac = this.ac ||= new Float32Array(800); for (let L = L1 - 2; L <= L4; L++) { let s = 0; for (let i = L; i < n; i++) s += x[i] * x[i - L]; ac[L] = s / (n - L) / e; }
    const at = q => { const i = Math.floor(q); return i + 1 > L4 ? 0 : mix(ac[i], ac[i + 1], q - i); }; let best = 0, lag = 0;
    for (let L = L1; L <= 0.95 / h; L += 0.25) { const bpm = 60 / (L * h), w = Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.75) ** 2), k = [1, 2, 3, 4].filter(j => j * L < L4), v = k.reduce((s, j) => s + BAR[j] * Math.max(at(j * L), at(j * L - 1) * 0.96, at(j * L + 1) * 0.96), 0) / k.reduce((s, j) => s + BAR[j], 0) * w * (f.bpm && Math.abs(bpm / f.bpm - 1) < 0.03 ? 1.18 : 1); if (v > best) { best = v; lag = L; } }
    f.conf = mix(f.conf, clamp(best * 1.6), 0.35); if (!lag || best < 0.08) return; const bpm = 60 / (lag * h);
    if (!f.bpm || Math.abs(bpm / f.bpm - 1) > 0.04) { if (!f.bpm || ++this.miss > 2) { f.bpm = bpm; this.miss = 0; this.fresh = 1; } else return; } else { this.miss = 0; f.bpm = mix(f.bpm, bpm, 0.2); }
    let bp = 0, bs = -1e9; const lg = 60 / f.bpm / h; for (let p = 0; p < lg; p++) { let s = 0, g = 1; for (let i = n - 1 - p; i >= 1; i -= lg, g *= 0.93) { const j = Math.round(i); s += (x[j] + 0.5 * (x[j - 1] + (x[j + 1] || 0))) * g; } if (s > bs) { bs = s; bp = p; } }
    let dp = (bp * h + 0.012) / (60 / f.bpm) - f.beat; dp -= Math.round(dp); f.beat += dp * (this.fresh ? 1 : 0.45); this.fresh = 0; if (f.beat < 0) f.beat += 1; if (f.beat >= 1) f.beat -= 1;
  }
}
