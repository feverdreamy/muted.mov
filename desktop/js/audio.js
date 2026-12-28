// Listens to whatever the PC is playing. The listening itself happens in ear.js, on the audio thread;
// this file finds the sound, keeps hold of it, and hands the newest numbers to each frame.
import { clamp, ease, mix, smooth } from './util.js';
import { Ear, NB, FKEYS, EKEYS, bandOf } from './ear.js';
export { NB, bandOf };

const TAPE = ['kick', 'snare', 'hat', 'hit', 'pulse', 'level', 'bass', 'mid', 'high', 'air', 'energy'];
const FADE = { kick: 0.2, snare: 0.15, hat: 0.08, hit: 0.22, pulse: 0.19 };

export class AudioEngine {
  constructor() {
    this.bands = new Float32Array(NB); this.slow = new Float32Array(NB); this.f = {}; for (const k of FKEYS) this.f[k] = 0; Object.assign(this.f, { centroid: 0.4, flat: 0.2, width: 0.2, idle: 1, pitch: 220 });
    this.events = {}; for (const k of EKEYS) this.events[k] = 0; this.inbox = []; this.held = new Float32Array(EKEYS.length); this.sens = 1; this.status = 'starting'; this.onstatus = () => {}; this.dream = false; this.dt = 0; this.dk = 0;
  }

  async _graph() {
    if (this.ctx) return; const c = this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 }); this.input = c.createGain();
    try {
      await c.audioWorklet.addModule(new URL('./ear-thread.js', import.meta.url)); const n = this.node = new AudioWorkletNode(c, 'ear', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      n.port.onmessage = e => { this.inbox.push(e.data); if (this.inbox.length > 400) this.inbox.splice(0, 200); }; this.input.connect(n); n.connect(c.destination);       // it sends silence on, which keeps it running
    } catch (e) { console.log('listening on the page instead: ' + e.message); this._local(); }
  }
  _local() {                             // the same ear without its own thread: read back what has played since the last frame
    const c = this.ctx, s = c.createChannelSplitter(2), a = [0, 1].map(i => { const n = c.createAnalyser(); n.fftSize = 16384; s.connect(n, i); return n; }), buf = [new Float32Array(16384), new Float32Array(16384)], ear = new Ear(c.sampleRate); this.input.connect(s); let at = c.currentTime;
    this.poll = () => { const n = Math.min(16384, Math.round((c.currentTime - at) * c.sampleRate)); if (n < 64) return; at += n / c.sampleRate; ear.sens = this.sens; a.forEach((x, i) => x.getFloatTimeDomainData(buf[i])); ear.push(buf[0].subarray(16384 - n), buf[1].subarray(16384 - n), n, e => { const m = new Float32Array(FKEYS.length + EKEYS.length + 2 * NB); e.pack(m); this.inbox.push(m); }); };
  }

  async listen() {                       // system sound, through Windows loopback
    const go = async () => {
      // Creating the audio context itself can fail until a device is connected.
      await this._graph();
      if (this.stream) this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
      if (this.src) { try { this.src.disconnect(); } catch {} }
      const s = this.stream = await navigator.mediaDevices.getDisplayMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 },
        video: { width: 16, height: 16, frameRate: 1 },
      });
      if (this.keepVideo) s.getVideoTracks().forEach(t => { t.enabled = false; }); else s.getVideoTracks().forEach(t => t.stop());
      const a = s.getAudioTracks()[0];
      if (!a) throw new Error('Windows gave no audio track');
      a.onended = () => this._again(600);
      this.src = this.ctx.createMediaStreamSource(new MediaStream([a]));
      this.src.connect(this.input);
      await this.ctx.resume();
      this._say('listening');
    };
    this._go = go;
    if (!this._watch && navigator.mediaDevices) {                  // headphones plugged in, output switched, and so on
      this._watch = true;
      navigator.mediaDevices.addEventListener('devicechange', () => this._again(900));
    }
    try { await go(); } catch (e) { this._say('no sound: ' + e.message); this._again(4000); }
  }
  _again(ms) {
    clearTimeout(this._timer);
    this._timer = setTimeout(async () => {
      try { await this._go(); } catch (e) { this._say('no sound: ' + e.message); this._again(4000); }
    }, ms);
  }
  _say(s) { this.status = s; this.onstatus(s); }

  async playFile(bytes, at = 0) {        // test runs: the same ear, fed from a file in step with the picture instead of the clock
    const o = new OfflineAudioContext(2, 48000, 48000), b = await o.decodeAudioData(bytes); this.pcm = [b.getChannelData(0), b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)]; this.at = Math.round(at * 48000); this.ear = new Ear(48000); this._say('listening');
    const pre = Math.min(this.at, 48000 * 8); this.ear.push(this.pcm[0].subarray(this.at - pre, this.at), this.pcm[1].subarray(this.at - pre, this.at), pre, () => {});       // as if it had been playing for a while already
  }

  update(dt) {
    const E = this.events, f = this.f; for (const k in E) E[k] = 0;
    if (this.pcm) { const n = Math.round((this.t = (this.t || 0) + dt) * 48000) - (this.fed || 0); this.fed = (this.fed || 0) + n; const a = this.at; this.at = (a + n) % this.pcm[0].length; this.ear.sens = this.sens; if (this.at > a) this.ear.push(this.pcm[0].subarray(a, a + n), this.pcm[1].subarray(a, a + n), n, e => { const m = new Float32Array(FKEYS.length + EKEYS.length + 2 * NB); e.pack(m); this.inbox.push(m); }); }
    this.poll?.(); if (this.node && this.told !== this.sens) this.node.port.postMessage({ sens: this.told = this.sens });
    const q = this.inbox; for (const k in FADE) f[k] *= Math.exp(-dt / FADE[k]);
    if (q.length) {
      const n = FKEYS.length, e = EKEYS.length, last = q[q.length - 1], H = this.held; for (const m of q) for (let i = 0; i < e; i++) { if (m[n + i] > H[i]) H[i] = m[n + i]; if (m[n + i] > E[EKEYS[i]]) E[EKEYS[i]] = m[n + i]; }
      for (let i = 0; i < n; i++) f[FKEYS[i]] = last[i]; for (const k of ['kick', 'snare', 'hat']) f[k] = Math.max(f[k], E[k]); this.bands.set(last.subarray(n + e, n + e + NB)); this.slow.set(last.subarray(n + e + NB)); q.length = 0; this.dry = 0; this.still = f.idle;
    } else if ((this.dry = (this.dry || 0) + dt) > 0.5) { this.still = mix(this.still ?? 1, 1, ease(dt, 1.2)); for (const k of ['level', 'energy', 'bass', 'mid', 'high', 'air']) f[k] = mix(f[k], 0, ease(dt, 0.3)); for (let b = 0; b < NB; b++) { this.bands[b] *= Math.exp(-dt / 0.2); this.slow[b] *= Math.exp(-dt / 0.5); } }
    // One drum hit has several parts, a few thousandths of a second apart. On a very fast screen they would fall in different pictures and push everything two or three times,
    // so what gives a push is handed out sixty times a second, whatever the screen does.
    this.beatT = Math.min((this.beatT || 0) + dt, 0.034); const now = this.beatT >= 0.0158; if (now) this.beatT = Math.min(this.beatT - 0.0158, 0.0158); EKEYS.forEach((k, i) => { E[k] = now ? this.held[i] : 0; if (now) this.held[i] = 0; });
    f.idle = this.still ?? 1; this._settle(dt); if (this.dream) this._dream(dt);
  }

  // When the music stops the place does not just switch off. The last couple of beats go round again, in time, each softer and slower than the one
  // before, like a tape running down. If the music comes back before the end, it takes over from wherever this had got to.
  _settle(dt) {
    const f = this.f, E = this.events, N = 360, W = TAPE.length + EKEYS.length + 2 * NB, T = this.tape ||= { d: new Float32Array(N * W), h: 0, live: 0, last: 0, acc: 0, s: 99, a: 0, on: false, L: 60, end: 0, pos: 0, ev: {} }, real = f.idle, at = i => ((i % N) + N) % N * W;
    if (real < 0.02) {                   // playing: keep the last few seconds
      T.on = false; T.live += dt; for (const k of EKEYS) T.ev[k] = Math.max(T.ev[k] || 0, E[k]); T.acc += dt * 60; if (Math.max(f.level * 1.5, f.kick, f.hit) > 0.12) T.last = T.h;
      for (; T.acc >= 1; T.acc--) { const o = at(++T.h); TAPE.forEach((k, i) => { T.d[o + i] = f[k]; }); EKEYS.forEach((k, i) => { T.d[o + TAPE.length + i] = T.ev[k] || 0; T.ev[k] = 0; }); T.d.set(this.bands, o + TAPE.length + EKEYS.length); T.d.set(this.slow, o + TAPE.length + EKEYS.length + NB); }
    } else if (!T.on) {                  // it has just stopped
      T.on = true; if (T.live > 2) { const beat = f.bpm > 50 && f.conf > 0.25 ? 60 / f.bpm : 0.55; T.L = clamp(Math.round(60 * beat * (beat < 0.45 ? 4 : 2)), 40, 220); T.end = T.last + 1; T.pos = T.h - T.last; T.s = 0; } T.live = 0;
    }
    T.a = mix(T.a, T.on && T.s < 7.6 ? 1 : 0, ease(dt, T.on ? 0.05 : 0.2)); if (T.on) T.s += dt; this.echo = 0; if (T.a < 0.01) return;
    const s = T.s, g = this.echo = T.a * 0.66 * Math.exp(-s / 2.4) * (1 - smooth(4.5, 7.5, s)), was = Math.floor(T.pos); T.pos += dt * 60 * mix(1, 0.4, smooth(0, 7, s)); const now = Math.floor(T.pos), o = at(T.end - T.L + now % T.L);
    TAPE.forEach((k, i) => { f[k] = Math.max(f[k], T.d[o + i] * g); }); for (let b = 0, q = o + TAPE.length + EKEYS.length; b < NB; b++) { this.bands[b] = Math.max(this.bands[b], T.d[q + b] * g); this.slow[b] = Math.max(this.slow[b], T.d[q + NB + b] * g); }
    for (let i = was + 1; i <= now; i++) { const q = at(T.end - T.L + i % T.L) + TAPE.length; for (const k of ['kick', 'snare', 'hat', 'hit', 'beat']) E[k] = Math.max(E[k], Math.min(T.d[q + EKEYS.indexOf(k)] * g, 0.55)); }
    if (T.on) f.idle = Math.min(real, smooth(1.5, 7.5, s));
  }

  _dream(dt) {                           // nothing playing: a slow imagined piece of music, so the place still breathes
    const f = this.f, E = this.events, a = this.dk = mix(this.dk, f.idle > 0.8 ? 1 : 0, ease(dt, 3)); if (a < 0.02) return; const t = this.dt += dt, w = (r, p) => 0.5 + 0.5 * Math.sin(t * r + p), swell = 0.35 + 0.65 * w(0.11, 0) * w(0.047, 1.3);
    for (let b = 0; b < NB; b++) { const x = b / NB, v = a * swell * Math.max(0, 0.15 + 0.95 * w(0.31 + x * 0.9, x * 17) * w(0.17 + x * 0.23, x * 31 + 2)); this.bands[b] = Math.max(this.bands[b], v); this.slow[b] = Math.max(this.slow[b], v * 0.9); }
    const beat = 2.6; if (Math.floor(t / beat) !== Math.floor((t - dt) / beat)) { const s = a * (0.35 + 0.4 * swell); E.kick = Math.max(E.kick, s); E.hit = Math.max(E.hit, s); this.de = s; } this.de = (this.de || 0) * Math.exp(-dt / 0.5);
    f.kick = Math.max(f.kick, this.de); f.hit = Math.max(f.hit, this.de); const m = (k, v) => { f[k] = mix(f[k], Math.max(f[k], v), a); }; m('level', 0.30 + 0.35 * swell); m('energy', 0.35 + 0.3 * swell); m('bass', 0.25 + 0.4 * swell * w(0.23, 1)); m('mid', 0.25 + 0.35 * swell * w(0.29, 2)); m('high', 0.2 + 0.3 * swell * w(0.37, 3)); m('air', 0.15 + 0.25 * w(0.41, 4)); f.hue = mix(f.hue, Math.sin(t * 0.03) * 3, a * ease(dt, 4)); f.idle *= 1 - a;
  }
}
