// Tonoscope: sound in, patterns out. This file ties the listener, the mode picker, the look,
// the camera and the renderer together, once per frame.
import { AudioEngine } from './audio.js';
import { BANKS, Chord, SLOTS } from './modes.js';
import { OFF, Renderer } from './renderer.js';
import { Quality } from './quality.js';
import { Camera } from './camera.js';
import { Director } from './director.js';
import { FORMS, FRACTALS, GRAINS, PALETTES, PLACES, SCENES, SURFACES } from './library.js';
import { NB, HN, HS } from './core.js';
import { UI } from './ui.js';
import { add, clamp, ease, hueTurn, lerpInto, mix, norm, pick, scale, smooth, sub } from './util.js';

export const DEFAULTS = {
  scene: 0, form: 'round', surface: 'glass', grain: 'gold', grain2: 'diamond', mix: 0.1, palette: 'honey',
  auto: true, moments: true, cine: false, second: 'off', lastSecond: 'pair', pace: 60, punch: 1, from: 'all', camSpeed: 1, orbit: 0, lens: 1, views: [], cam: null,
  count: 2.5, size: 1, vary: 1, beads: 1, glimmer: 1, stars: 1, motes: 1, powder: 1,
  hop: 1, gravity: 1, scatter: 1, attract: 1, swirl: 1, spill: 1,
  detail: 0.5, layers: 3, hold: 5, turn: 1, swing: 1,
  wave: 1, ripples: 1, thick: 1,
  gentle: false,
  exposure: 1, crisp: 1, bloom: 1, blur: 1, colour: 1, drift: 1, trails: 0, haze: 1, grainy: 0.35,
  sens: 1, scale: 1, guard: true, restful: true,
};

const host = window.host, job = host?.job, saver = !!host?.saver;
const KEY = 'tonoscope.settings.v2', OLD = 'tonoscope.settings.v1';
export const S = { ...DEFAULTS };
if (saver) { try { Object.assign(S, JSON.parse(host.saved || '{}')); } catch {} Object.assign(S, { auto: true, moments: true, cine: true, cam: null, from: 'all', pace: 50, scene: Math.floor(Math.random() * SCENES.length) }); if (S.second === 'off') S.second = S.lastSecond || 'pair'; const c = SCENES[S.scene]; Object.assign(S, { form: c.form, surface: c.surface, grain: c.grain, grain2: c.grain2, mix: c.mix, palette: c.palette }); }
else if (!job) { try {
  const mine = localStorage.getItem(KEY); if (mine) Object.assign(S, JSON.parse(mine));
  else { const o = JSON.parse(localStorage.getItem(OLD) || '{}'); for (const k of ['sens', 'auto', 'exposure', 'colour', 'grainy', 'gravity', 'scale', 'guard']) if (k in o) S[k] = o[k]; }      // keep what you had set before
  if (!mine || !FORMS[S.form]) { const i = SCENES.findIndex(q => q.title === 'Clear Water'), c = SCENES[i]; Object.assign(S, { scene: i, form: c.form, surface: c.surface, grain: c.grain, grain2: c.grain2, mix: c.mix, palette: c.palette }); }      // first time here: start on Clear Water
  if (S.scene >= 0) S.scene = SCENES.findIndex(c => ['form', 'surface', 'grain', 'grain2', 'palette'].every(k => c[k] === S[k]));      // the list grows from time to time, so find your scene again by what it is made of
} catch {} }

class App {
  constructor() {
    this.S = S; this.audio = new AudioEngine(); this.cam = new Camera(); this.R = new Renderer();
    this.floor = new Chord(BANKS.round); this.solid = new Chord(BANKS.sphere);
    this.t = 0; this.tm = 0; this.calm = 0; this.flow = 1; this.frameN = 0; this.sceneT = 0; this.bag = []; this.drops = [];
    this.dir = new Director(this, this.cam, null); this.cam2 = new Camera(); this.dir2 = new Director(this, this.cam2, 'close'); this.hold = [{ t: 9, dur: 1 }, { t: 9, dur: 1 }]; this.morph = 1; this.wasMorph = 1; this.first = true; this.fits = {}; this.stage = { from: 0, to: 0, t: 99, dur: 3.4 }; this.W = null; this.goal = null; this.veil = 0; this.worldT = 0; this.head = 0; this.hAcc = 0; this.mem = {}; this.mouse = [0.5, 0.5]; this.turnA = 0; this.budget = 1; this.wk = { q: job ? job.hush || 0 : 1, t: 99, s: 0, glow: 0, wait: 0 }; this.fps = 60; this.cur = null; this.drive = 0; this.big = { v: 0, a: 0, on: 0, t: 99, n: 0, left: 0, rest: -5, fresh: 1 };
    this.saveLater = () => { if (saver) return; clearTimeout(this._s); this._s = setTimeout(() => this.save(), 400); };
  }

  save() { const t = JSON.stringify(S); localStorage.setItem(KEY, t); if (!job) host.settings?.(t); }

  async start() {
    const cv = document.getElementById('view');
    const t0 = performance.now(), say = m => job && console.log(`page+${(performance.now() - t0).toFixed(0)} ${m}`); this.say = say; say('scripts, since load ' + t0.toFixed(0));
    if (!job) { this.audio.dream = saver; this.audio.listen(); }       // while the first scene is being prepared, so that the music is already known when it opens
    this.R.off = !!job && !job.child && !job.steps.some(s => s.ui || s.caption || s.page); await this.R.init(cv, 6e6); say('gpu ready');
    this.R.onlost = () => { if (!this.closing) location.reload(); };
    this.fit(); addEventListener('resize', () => this.fit()); addEventListener('pagehide', () => { try { this.win2?.close(); } catch {} });
    this.ui = new UI(this); this.applyLook(true); this.stage.from = this.stage.to = FORMS[S.form].stage; if (this.goal) await this.R.world(this.goal); say('first scene ready'); this.enter();
    if (S.cam && !job) { this.cam.set(S.cam); this.cam.view = S.cam.view || ''; this.cam.jump(); }
    this.audio.onstatus = s => this.ui.sound(s);
    if (job) return this.runJob();
    this.ui.sound(this.audio.status); this.audio.inbox.length = 0; if (saver) this.leaveOnTouch(); this.secondOn(); host.onscreens?.(() => this.secondOn()); host.onrest?.(on => { this.resting = on; });
    if (!saver && S.told !== 3) { S.told = 3; this.saveLater(); setTimeout(() => { this.ui.idleT = -5; this.ui.toast('Move the mouse and the scenes are along the bottom. Space goes to the next one.'); }, 4000); }
    setTimeout(() => this.warm(), 400);
    setInterval(() => this.report(), 5000);
    let last = performance.now();
    const loop = now => { requestAnimationFrame(loop); const dt = Math.min((now - last) / 1000, 0.05); last = now; if (dt > 0 && !this.resting) this.step(dt); };
    requestAnimationFrame(loop);
  }

  fit() {
    const k = (job ? 1 : devicePixelRatio) * S.scale * (this.shrink || 1); if (this.R.resize((job?.width || innerWidth) * k, (job?.height || innerHeight) * k)) this.hold[0].t = 9;       // a picture that changes size cannot go on melting from the old one
    const v = this.R.view2, w = this.win2; if (v && w) { if (v.resize(w.innerWidth * w.devicePixelRatio * S.scale * (this.shrink || 1), w.innerHeight * w.devicePixelRatio * S.scale * (this.shrink || 1))) this.hold[S.second === 'wide' ? 0 : 1].t = 9; } else if (v && job?.second) v.resize(...job.second);
  }

  // ---- a second screen: the same live world through another pair of eyes ----
  async secondOn() {
    if (this.win2) { const w = this.win2; this.win2 = null; this.R.second(null); try { w.close(); } catch {} } if (job && !job.child) return; const n = this.twoN = (this.twoN || 0) + 1, at = await host.screens?.(); if (n !== this.twoN) return; this.other = at; this.ui.sync(); if (!at || S.second === 'off') return;
    const w = window.open('about:blank', 'tonoscope-second'); if (!w) return; this.win2 = w; const D = w.document, cv = D.createElement('canvas'); D.title = 'Tonoscope, second screen'; D.body.style.cssText = 'margin:0;background:#000;overflow:hidden;cursor:none'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block'; D.body.replaceChildren(cv); w.addEventListener('resize', () => this.fit());
    if (saver) this.leaveOnTouch(w); else { const pass = e => dispatchEvent(new KeyboardEvent(e.type, { key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat })); w.addEventListener('keydown', pass); w.addEventListener('keyup', pass); w.addEventListener('blur', () => { this.cam.keys = {}; }); const off = () => { if (S.second !== 'off') this.ui.twoToggle(); }; cv.addEventListener('dblclick', off); w.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); off(); } }, true); this.tell(w); }
    w.addEventListener('pagehide', () => { if (this.win2 === w) { this.win2 = null; this.R.second(null); } }); this.R.second(cv); this.cam2.kind = null; this.fit();
  }
  tell(w) {                                     // the second screen has no buttons, so it says how to close it when the mouse comes by
    const D = w.document, n = D.createElement('div'); n.textContent = 'Double-click or press Esc to close this screen'; n.style.cssText = "position:fixed;left:0;right:0;bottom:60px;text-align:center;font:400 20px 'Sitka Text',Georgia,serif;color:#e8e3da;text-shadow:0 1px 14px #000;opacity:0;transition:opacity .6s;pointer-events:none"; D.body.append(n); let t = 0;
    w.addEventListener('mousemove', e => { if (!e.movementX && !e.movementY) return; n.style.opacity = 0.9; D.body.style.cursor = 'default'; w.clearTimeout(t); t = w.setTimeout(() => { n.style.opacity = 0; D.body.style.cursor = 'none'; }, 2200); });
  }
  leaveOnTouch(w = window) { const t0 = performance.now(); let x = null; const go = () => { if (performance.now() - t0 > 700) host.quit(); }; w.addEventListener('mousemove', e => { if (!x) x = [e.screenX, e.screenY]; else if (Math.abs(e.screenX - x[0]) + Math.abs(e.screenY - x[1]) > 12) go(); }); for (const k of ['mousedown', 'keydown', 'wheel', 'touchstart']) w.addEventListener(k, go); }
  melt(cam, dur) { const i = cam === this.cam2 ? 1 : 0, v = i ? this.R.view2 : this.R.view; if (v && v.w && this.t > 0.5) { v.keep = true; if (!i && S.second === 'wide' && this.R.view2?.w) this.R.view2.keep = true; this.hold[i] = { t: 0, dur }; } }
  cinema(on = !S.cine) { S.cine = on; const c = this.cam; if (on) { c.held = false; c.view = ''; S.cam = null; this.dir.now = null; } else { c.film = null; c.glideFrom(2); if (!c.held) c.next(); } this.saveLater(); this.ui.sync(); }

  // ---- scenes and looks ----
  scene(i, quiet) {
    i = (i + SCENES.length) % SCENES.length; const c = SCENES[i];
    Object.assign(S, { scene: i, form: c.form, surface: c.surface, grain: c.grain, grain2: c.grain2, mix: c.mix, palette: c.palette });
    this.sceneT = 0; if (this.big.left > 0) { this.big.left = 0; this.big.rest = 0; } this.applyLook(); this.title = null; if (!quiet) { if (this.goal !== this.W) this.title = c.title; else this.ui.caption(c.title); } this.ui.sync(); this.saveLater();
  }
  pool() { const n = PLACES.length, m = n + FRACTALS.length, all = SCENES.map((_, i) => i); return S.from === 'worlds' ? all.slice(0, n) : S.from === 'fractals' ? all.slice(n, m) : S.from === 'plates' ? all.slice(m) : S.from === 'here' ? all.filter(i => SCENES[i].form === S.form) : all; }
  nextScene() {                                 // shuffled, and never two of the same form in a row if it can be helped
    const ok = new Set(this.pool()); this.bag = this.bag.filter(i => ok.has(i) && i !== S.scene); if (!this.bag.length) this.bag = [...ok].filter(i => i !== S.scene).sort(() => Math.random() - 0.5);
    let k = this.bag.findIndex(i => SCENES[i].form !== S.form); if (k < 0) k = 0; if (this.bag.length) this.scene(this.bag.splice(k, 1)[0]);
  }
  turn(d) { this.scene((S.scene < 0 ? 0 : S.scene) + d); }
  surprise() {                                  // same place, new materials and colours
    const f = FORMS[S.form], liq = !!f.liquid;
    Object.assign(S, { surface: pick(Object.keys(SURFACES).filter(k => !!SURFACES[k].liquid === liq)), grain: pick(Object.keys(GRAINS)), grain2: pick(Object.keys(GRAINS)), mix: 0.05 + Math.random() * 0.4, palette: pick(Object.keys(PALETTES)), scene: -1 });
    this.sceneT = 0; this.applyLook(); this.ui.caption(`${GRAINS[S.grain].label}, ${PALETTES[S.palette].label.toLowerCase()}`); this.ui.sync(); this.saveLater();
  }
  applyLook(now) {
    const f = FORMS[S.form], sf = SURFACES[S.surface], a = GRAINS[S.grain], b = GRAINS[S.grain2], p = PALETTES[S.palette];
    this.want = { exp: f.exp, floor: f.floor, liquid: sf.liquid, wave: sf.wave, sA: sf.A, sB: sf.B, sC: sf.C, gA: a.A, gB: a.B, gC: a.C, gD: a.D, hA: b.A, hB: b.B, hC: b.C, hD: b.D, mix: S.mix, ramp: p.ramp, bg0: p.bg0, bg1: p.bg1, key: p.key, rim: p.rim };
    this.want = JSON.parse(JSON.stringify(this.want));
    this.goal = f.world || null; if (this.goal && this.R.d) this.R.world(this.goal).catch(e => console.log('world ' + e.message));
    if (now || !this.cur) this.cur = JSON.parse(JSON.stringify(this.want));
    this.floor.use(BANKS[sf.liquid || f.stage ? 'liquid' : f.bank]);
    if (f.stage) this.solid.use(BANKS[f.stage === 1 ? 'sphere' : 'volume']);
    if (f.stage !== this.stage.to && !this.goal && !this.W) this.stage = { from: this.stage.to, to: f.stage, t: 0, dur: 3.4 };
    this.ui?.tint(p.stops);
  }

  // Move in to wherever we are headed. The scenery is dark at this moment; the grains are not, and they carry you over.
  enter() {
    this.leaving = this.first ? 0 : this.count || 0; if (!this.first) { this.R.snap(); this.wasMorph = this.morph; this.morph = 0; this.wait = 0.55; this.oFrom = this.oLast; } this.fromBlend = this.first ? 1 : 0;
    if (this.title) { this.ui.caption(this.title); this.title = null; }
    this.W = this.goal; this.worldT = 0; const f = FORMS[S.form]; this.stage = { from: f.stage, to: f.stage, t: 99, dur: 3.4 }; if (this.first) this.cur = JSON.parse(JSON.stringify(this.want)); else Object.assign(this.cur, { liquid: this.want.liquid, exp: this.want.exp, floor: this.want.floor }); this.first = false; this.mem = {}; Object.assign(this.big, { v: 0, a: 0, on: 0, t: 99, rest: -5, fresh: 1 });
    if (this.W?.aux) this.R.d.queue.writeBuffer(this.R.auxBuf, 0, this.W.auxData ||= this.W.aux());
    const W = this.W; this.kindNow = W ? W.key : f.stage ? 'sculpture' : 'plate'; for (const c of [this.cam, this.cam2]) c.arrive(this.kindNow, W?.place, W?.shots); this.remember();
  }
  remember() { const k = S.guard && this.fits[this.kindNow]; if (k) { this.budget = k[0]; this.shrink = k[1]; } else { const l = (S.guard && this.low) || [1, 1]; this.budget = l[0]; this.shrink = l[1]; } this.quality = null; this.fit(); }
  lookUp() { const c = this.cam; S.cam = c.held ? c.snapshot() : null; this.saveLater(); this.ui.sync(); }

  // The moment. When the music drops, the place you are in turns into something else for a while.
  moment(dt, E, f) {
    const b = this.big; b.t += dt; b.left -= dt; b.rest += dt; const here = f.idle < 0.5 && !this.lobby, live = here && !(this.audio.echo > 0.02);       // the echo repeats beats, never a drop or a change, so those two always count
    if (this.bigNow || (here && S.moments && ((E.drop && b.rest > 9) || (E.change && b.rest > (b.fresh ? 20 : 45) && f.energy > 0.35) || (live && Math.max(E.kick, E.hit) > 0.6 && b.rest > (b.fresh ? 32 : 95) && f.energy > 0.35) || (live && b.fresh && b.rest > 75 && f.level > 0.1)))) { this.bigNow = 0; if (b.v < 0.15) { b.t = 0; b.n++; } b.on = 1; b.left = 17; b.rest = 0; b.fresh = 0; }
    if (b.left <= 0 || (f.idle > 0.7 && b.left < 11)) b.on = 0; b.a += (b.on - b.a) * ease(dt, b.on ? 0.45 : 0.9); b.v += (b.a - b.v) * ease(dt, b.on ? 0.45 : 0.9); if (b.v < 0.0008 && !b.on) b.v = 0; this.cam.big = b.v;
  }

  // Nothing special until it hears you: in silence the light, the colours and the glimmer rest. The first beat after a proper silence wakes the whole
  // place at once: a wave of light runs out from its heart, throwing the grains as it goes, and everything it has passed is dazzling for a while.
  // After a short gap in the music there is little to wake from, so little happens.
  waking(dt, E, f) {
    const w = this.wk, sound = !(this.audio.echo > 0.02) && (f.idle < 0.35 || Math.max(E.kick, E.hit, E.snare) > 0.22); w.glow *= Math.exp(-dt / 1.9);
    if (w.t < 9) { w.t += dt; if (w.t > 2.6) { w.t = 99; w.q = 0; } return w.t < 9 ? 0.85 * w.s * Math.exp(-w.t / 0.22) : 0; }
    if (!S.restful || this.big.v > 0.02) { w.q *= Math.exp(-dt / 0.7); w.wait = 0; } else if (!sound) { const to = smooth(0.35, 1, f.idle); if (to > w.q) w.q = mix(w.q, to, ease(dt, 2.0)); w.wait = 0; }
    else if (w.q > 0) {
      const hit = Math.max(E.kick, E.hit, E.snare * 0.8), ready = this.veil > 0.9 && this.morph >= 1; if (ready) w.wait += dt; if (w.q < 0.10) { w.q = Math.max(0, w.q - dt * 0.2); return 0; }
      if (ready && (hit > 0.22 || w.wait > 1.5)) { w.s = w.q * (hit > 0.22 ? 1 : 0.6); w.t = 0; this.sceneT = Math.min(this.sceneT, S.pace * 0.5); w.glow = w.s; w.wait = 0; E.kick = Math.max(E.kick, 0.8 * w.s); E.hit = Math.max(E.hit, 0.8 * w.s); this.big.rest = Math.min(this.big.rest, (this.big.fresh ? 32 : 95) - 11); return w.s; }
    }
    return 0;
  }

  // ---- one frame ----
  step(dt, grab) {
    if (this.closing) return null;
    const R = this.R, A = this.audio, f = A.f, E = A.events; let cur = this.cur;
    this.t += dt; this.frameN++; if (f.idle < 0.5 && !this.lobby) this.sceneT += dt; this.fps = mix(this.fps, 1 / dt, 0.05);
    A.sens = S.sens; A.update(dt); const woke = this.waking(dt, E, f);

    if (S.auto) {
      const moment = E.change && !this.big.on, ripe = this.sceneT > S.pace;
      if (f.idle < 0.5 && !this.lobby && this.big.v < 0.3 && ((moment && this.sceneT > S.pace * 0.55) || (ripe && !(A.echo > 0.02) && (E.kick > 0.5 || this.sceneT > S.pace * 1.25)))) this.nextScene();
    }
    this.moment(dt, E, f); const away = this.goal !== this.W && (!this.goal || !!R.worlds[this.goal.id]?.out); if (this.goal !== this.W && !away && this.title && this.ui.idleT < 8) { this.late = (this.late ?? 0) + this.dt0; if (this.late > 0.8) { this.late = -3.2; this.ui.toast(`Getting ${this.title} ready`); } } else if (this.late) { if (this.late < 0) this.ui.untoast(); this.late = 0; } this.morph = Math.min(1, this.morph + dt / 2.7); this.fromBlend = Math.min(1, (this.fromBlend ?? 1) + dt / 1.8);
    if (away) { this.veil = Math.max(0, this.veil - dt / 0.7); if (this.veil === 0) { this.enter(); cur = this.cur; } } else if (this.wait > 0) this.wait -= dt; else this.veil = Math.min(1, this.veil + dt / 1.7);
    // The music is what makes time pass here. When it stops, everything slides into deep slow motion and the grains hang glinting in the air;
    // the first sound sets it all going again at once. A big moment, or grains still on their way somewhere, are allowed to finish.
    const rest = this.morph < 1 || this.worldT < (job?.soon ?? 3.5) || this.stage.t < 5 || this.big.v > 0.02 || !S.restful ? 0 : f.idle; this.calm = mix(this.calm, rest, ease(dt, rest > this.calm ? 1.3 : mix(0.35, 0.10, this.wk.t < 9 ? this.wk.s : 0))); this.flow = job?.freeze ? 0 : 1 - 0.88 * this.calm * this.calm; this.tm += dt * this.flow; this.dt0 = dt;
    const hit = this.hit = Math.max(f.kick, 0.9 * f.hit ** 1.7, f.pulse * 0.45, woke) * S.punch;       // one clear beat: small in-between hits count for much less than the big ones
    if (this.goal === this.W) lerpInto(cur, this.want, ease(dt, 1.0)); const W = this.W, born = this.worldT; this.worldT += dt;
    this.hAcc += dt * 60; while (this.hAcc >= 1) { this.hAcc--; this.head++; const o = (this.head & (HN - 1)) * HS; R.hist.set(A.bands, o); R.hist.set([Math.min(1, hit), f.snare, f.hat, f.level * (1 - f.idle)], o + NB); }
    const st = this.stage; st.t += dt; if (st.t > st.dur + 3) st.from = st.to;
    const sculpt = st.to > 0 && !W; if (!W && this.kindNow !== (sculpt ? 'sculpture' : 'plate')) { this.kindNow = sculpt ? 'sculpture' : 'plate'; for (const c of [this.cam, this.cam2]) { c.arrive(this.kindNow); c.glideFrom(st.dur + 0.4); } this.remember(); }

    // how hard everything is being shaken
    const push = clamp(0.03 + 0.20 * f.level + 0.22 * f.bass * f.level + 1.0 * hit ** 1.3 + 0.07 * f.mid, 0, 1.6) * (1 - f.idle);
    this.drive = mix(this.drive, Math.max(push, 0.035 * (1 - 0.8 * f.idle)), ease(dt, push > this.drive ? 0.02 : 0.17));
    let kick = 0, burst = 0;
    kick = Math.max(E.kick, E.snare * 0.6, 0.9 * E.hit ** 1.7, E.beat * 0.3) * 1.15 * S.punch;
    if (E.drop) burst = 1.15;
    if (this.manualBurst) { burst = Math.max(burst, this.manualBurst); this.manualBurst = 0; }

    const cs = { complexity: S.detail, size: S.layers, holdTime: S.hold, fade: 0.55, swing: S.swing, spin: S.turn };
    const beat = E.kick > 0.5 || E.change || E.drop;
    this.floor.update(dt * this.flow, A, cs, beat); if (sculpt || st.from) this.solid.update(dt * this.flow, A, { ...cs, size: Math.min(S.layers, 3), holdTime: S.hold * 1.5 }, beat);
    this.packModes(st);
    this.ripples(E, f);

    const wide = cur.exp > 4 && !sculpt && !W ? 1.28 : 1; for (const c of [this.cam, this.cam2]) { if (!c.held && c.widen && c.widen !== wide) c.want.dist *= (wide / c.widen) ** 1.4; c.widen = wide; } if (this.fixedShot) this.dir.frame(this.fixedShot.u, this.fixedShot.t); else if (S.cine && !this.cam.held) this.dir.update(dt * (1 - 0.5 * this.calm), f, E, null); else this.cam.film = null; const jolt = { ...f, kick: Math.min(1, hit) };
    this.waited = this.W?.wait ? (this.waited || 0) + dt : 0; if (this.owed) { if (this.cam.held) this.roll(0, this.owed.x, this.owed.y); else this.owed = null; }
    this.cam.update(dt, jolt, E, { speed: S.camSpeed * (1 - 0.65 * this.calm), orbit: S.orbit, seen: R.focus[0], ground: this.kindNow === 'plate' ? R.focus[2] : -99, still: this.calm > 0.8 }); for (const h of this.hold) h.t += dt;
    if (R.view2 && S.second === 'pair') { const film = S.cine && !this.cam.held, main = film ? this.dir.now?.role : this.cam.pose.dist < this.cam.place.size * 1.3 ? 'close' : 'wide'; this.dir2.role = main === 'close' ? 'wide' : 'close'; this.dir2.update(dt * (1 - 0.5 * this.calm), f, E, film ? this.dir.now?.name : null); this.cam2.big = this.big.v; this.cam2.update(dt, jolt, E, { speed: S.camSpeed * (1 - 0.65 * this.calm), orbit: 0, seen: R.view2.focus[0], ground: this.kindNow === 'plate' ? R.view2.focus[2] : -99, still: this.calm > 0.8 }); }
    this.turnA += dt * this.flow * 0.12 * (0.4 + f.energy) * S.turn;
    this.uniforms(dt, kick, burst, f, cur, E, born);

    const want = Math.round(S.count * 1e6 * this.budget * (W?.amount || 1)), count = this.count = Math.min(R.maxParticles, Math.max(want, Math.round(mix(this.leaving || 0, want, smooth(0, 1, this.morph)))));       // grains this place has no use for go out one by one, not all at once
    R.set('time', this.tm, dt * this.flow * (this.slow ?? 1), this.frameN, count);
    this.acc2 = Math.min((this.acc2 || 0) + dt, 0.03); const both = !!grab || !!job || S.second === 'wide' || this.acc2 > 0.0158; if (both) this.acc2 = Math.max(0, this.acc2 - 0.0158);       // the second screen needs no more than 60 pictures a second
    const out = R.frame(dt, count, { both, wide: S.second === 'wide' && !!R.view2, waveSpeed: mix(1.25, 0.72 / Math.sqrt(S.thick), cur.liquid), waveDamp: mix(5.5, 1.3 * S.thick, cur.liquid), sphere: !W && (st.to === 1 || st.from === 1), grab, world: W ? R.worlds[W.id].out : null, mirror: this.mirror });
    if (R.dropsUsed) this.drops.length = 0;
    this.guard(dt); this.ui.frame(dt, f, A);
    return out;
  }

  packModes(st) {
    const M = this.R.modes; M.fill(0); const F = this.floor, n = F.norm || 1;
    F.slots.slice(-SLOTS).forEach((s, i) => { const m = s.m, o = i * 8; M.set(m.type === 0 ? [0, s.a * n, Math.cos(s.ph), m.row, m.n, 0, s.rot, 0] : m.type === 1 ? [1, s.a * n, Math.cos(s.ph), m.row, (m.m & 1) | (m.n & 1) << 1, m.row2, 0, m.s] : [2, s.a * n, Math.cos(s.ph), 0, m.n, 0, s.rot, m.k], o); });
    const P = this.R.sph, V = this.solid, k = V.norm || 1; P.fill(0); const vol = new Float32Array(16);
    if (st.to || st.from) { let i = 0, j = 0; for (const s of V.slots) { if (s.m.type === 3 && i < SLOTS) { P.set([s.m.l, s.a * k * s.m.g, s.m.off, s.m.cnt], i * 4); i++; } if (s.m.type === 4 && j < 4) { vol.set([s.m.a, s.m.b, s.m.c, s.a * k], j * 4); j++; } } }
    this.R.set('vol', vol);
  }

  ripples(E, f) {
    const lead = this.floor.slots.find(s => s.on)?.m, n = lead ? (lead.type === 1 ? 4 : lead.type === 2 ? lead.n * 2 : lead.n || 6) : 6, liq = this.cur.liquid, k = S.ripples * (0.35 + 0.65 * liq);
    const ring = (cnt, r, a0, size, v) => { for (let i = 0; i < cnt && this.drops.length < 8; i++) { const a = a0 + i / cnt * 6.2832; this.drops.push([Math.cos(a) * r, Math.sin(a) * r, size, v]); } };
    const K = Math.max(E.kick, E.hit * 0.7); if (K > 0.25) this.drops.length = 0, ring(1, 0, 0, 0.13, -1.7 * K * k * S.punch);
    if (E.snare) ring(Math.min(n, 8), 0.4 + 0.45 * Math.random(), Math.random() * 6.28, 0.05, -1.5 * E.snare * k);
    if (E.hat && liq > 0.3) for (let i = 0; i < 3 && this.drops.length < 8; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.9; this.drops.push([Math.cos(a) * r, Math.sin(a) * r, 0.02, -1.6 * E.hat * k]); }
    if (E.drop) this.drops.length = 0, ring(8, 0.72, 0, 0.12, -2.6 * k);
    if (this.poke) { this.drops.unshift(this.poke); this.drops.length = Math.min(this.drops.length, 8); this.poke = null; }
  }

  uniforms(dt, kick, burst, f, c, E, born) {
    const R = this.R, set = (...a) => R.set(...a), cam = this.cam, st = this.stage, W = this.W, t = this.tm, hit = Math.min(1.2, this.hit);
    const o = W ? { water: null, clear: 0, sky: 0.35, fog: [0.05, 0.6, 0, 0.6], fogC: [0.004, 0.005, 0.008, 0.10], ...W.tick(this, dt * this.flow, { ...f, kick: Math.min(1, hit) }, E, this.mem) } : { water: 0, fog: [0.022, 0.5, -1.5, 0.45], fogC: [0, 0, 0, 0.022] };
    const from = this.oFrom, e = smooth(0, 1, this.fromBlend ?? 1); if (from && e < 1) for (const [k, d] of [['grain', 1], ['beads', 1], ['motes', 1], ['powder', 0.10], ['key', 1], ['rim', 1], ['bloom', 1], ['bright', 0.055], ['dark', 1], ['bend', 0]]) o[k] = mix(from[k] ?? d, o[k] ?? d, e); this.oLast = o;
    this.slow = o.slow ?? 1; const wy = o.water ?? -50; this.mirror = o.water != null;
    set('bands', f.bass, f.mid, f.high, f.air); set('hits', hit, f.snare, f.hat, f.level * (1 - f.idle)); set('tone', f.centroid, f.flat, f.width, f.energy); this.slowBeat = ((this.slowBeat || 0) + dt * this.flow * (f.bpm || 60) / 240) % 64;
    set('clock', ((this.head - 1) & (HN - 1)) + this.hAcc, f.beat, this.slowBeat, dt);
    set('drive', this.drive, kick, burst, f.idle); set('stage', st.from, st.to, st.t / st.dur, st.dur);
    const amp = c.wave * S.wave * (0.10 + 1.0 * this.drive) * (st.to ? 0.3 : 1) * (o.swell ?? 1);
    set('plate', c.exp, c.floor, c.liquid, amp); set('ctr', 1.12, 0.78, this.turnA, Math.cos(t * 5.2) * (0.3 + this.drive));
    set('phys', 3.4 * S.gravity, S.hop, S.scatter, S.attract); set('phys2', 0.030 * mix(1, 0.35, c.liquid), clamp((o.powder ?? 0.10) * S.powder, 0, 0.6), S.swirl, 0.02 * S.spill);
    // Match the manual grain setting when smoothness protection thins the picture.
    const n = Math.max(S.count * (W?.figure ? 1 : this.budget), 0.2); set('size', 0.00118 * S.size * Math.pow(2.5 / n, 0.25) * (o.grain ?? 1), S.vary, 0.0016 * S.beads * (o.beads ?? 1), Math.min(0.02, 0.0022 * S.motes * 2 / n * (o.motes ?? 1)));
    const gl = S.glimmer * (1 + 0.8 * this.wk.glow), G = a => [a[0], a[1], a[2] * gl, a[3]]; set('grA', G(c.gA)); set('grB', c.gB); set('grC', c.gC); set('grD', G(c.hA)); set('grE', c.hB); set('grF', c.hC); set('gmix', c.mix, this.big.v, this.big.t, this.big.n); set('gem1', c.gD); set('gem2', c.hD);
    set('sfA', c.sA); set('sfB', c.sB); set('sfC', c.sC);
    // colours lean with the harmony, by circle of fifths
    const ang = S.drift * (0.17 * Math.sin(f.hue) * (1 - f.idle) + 0.07 * Math.sin(t * 0.05)), rp = new Float32Array(64);
    c.ramp.forEach((v, i) => rp.set(hueTurn(v, ang), i * 4)); set('ramp', rp);
    const l = 1 + 0.30 * f.energy + 0.30 * hit; set('bg0', ...c.bg0, 0); set('bg1', ...c.bg1, 0); set('key', ...c.key, 4.2 * l * (o.key ?? 1)); set('rim', ...c.rim, 3.4 * (0.65 + 0.5 * f.level + 0.8 * f.snare + 0.5 * hit) * (o.rim ?? 1));
    const y = cam.yaw, dir = (a, e) => norm([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]);
    set('L0', ...(o.sun ? norm(o.sun) : dir(y + 2.45 + 0.3 * Math.sin(t * 0.09), 0.72 + 0.1 * Math.sin(t * 0.13))), t * 0.05); set('L1', ...dir(y + 1.75, 0.34), 0); set('L2', ...dir(y - 1.9 + 0.2 * Math.sin(t * 0.07), 0.42), 0);
    set('post', S.exposure * (1 + 0.07 * hit), S.bloom * (0.80 + 0.25 * f.level + 0.40 * hit + 0.45 * this.wk.glow) * (o.bloom ?? 1), this.W?.figure ? 0.15 : 0.45, 0.7); set('post2', S.grainy, clamp(S.trails * 0.93, 0, 0.965), S.colour * 1.12, 0.45 * S.crisp); set('misc', o.bright ?? 0.055, this.mirror ? 1 : 0, ...this.mouse);
    const v = this.veil; set('world', W ? W.id : 0, born, v * v * (3 - 2 * v), wy); for (const q of ['wA', 'wB', 'wC', 'wD']) set(q, o[q] || [0, 0, 0, 0]);
    set('vbox', o.vbox || (st.to ? [0, 1.1, 0, 1.5] : [0, 0.0, 0, 1.6])); set('fog', o.fog[0] * S.haze, o.fog[1], o.fog[2], o.fog[3]); set('fogC', o.fogC); set('sky1', ...(o.sky1 || [0, 0, 0]), o.sky ?? 0); set('sky2', ...(o.deep || [0, 0, 0]), o.clear || 0);
    this.wave(o, st, W); set('morph', this.morph, 1, 1 - smooth(0, 1, this.hold[0].t / this.hold[0].dur), 1 / 2.7); set('bend', o.bend || 0, 0, 0, this.wasMorph);
    const both = S.second === 'wide' && R.view2, sp = both ? this.spread() : null, wide = o.dark ?? 1; this.eyes(R.view, cam, wy, wide, sp?.[0]);
    const dr = new Float32Array(32); this.drops.slice(0, 8).forEach((d, i) => dr.set(d, i * 4)); set('drops', dr); R.spec.set(this.audio.bands);
    if (R.view2) { const v = R.view2; v.g.set(R.g); const h = this.hold[both ? 0 : 1]; v.set('morph', this.morph, 1, 1 - smooth(0, 1, h.t / h.dur), 1 / 2.7); this.eyes(v, both ? cam : this.cam2, wy, wide, sp?.[1]); }
  }
  // where the beat's wave starts and how hard it throws, for the place we are in
  wave(o, st, W) {
    const z = W ? W.place.size : 1, C = W ? W.place.c : [0, 1.12, 0], w = W ? { from: C, out: [C[0], C[1] - z, C[2]], speed: z * 1.9, throw: 0.030 * z, light: 0.45, reach: z * 1.6, ...o.wave }
      : st.to === 1 ? { from: [0, 0.42, 0], out: C, speed: 2.4, throw: 0.040, light: 0.9, reach: 3.2 } : st.to ? { from: C, out: C, speed: 2.0, throw: 0.06, light: 0.9, reach: 2.2 } : { from: [0, 0, 0], out: [0, -1.1, 0], speed: 2.1, throw: 0.085, light: 0.75, reach: 2.0 };
    const k = this.wk, x = k.t; this.R.set('wake', x < 9 ? z * (1.5 * x + 1.6 * x * x) : -99, k.q, 0.40 * z, x < 9 ? k.s * (1 - smooth(1.1, 2.6, x)) : 0);
    this.R.set('pulse', ...w.from, w.speed); this.R.set('heart', ...w.out, w.throw * S.punch); this.R.set('pulse2', w.light * S.punch, w.reach, S.gentle ? 1 : 0, 0);
  }
  // what one camera sees, written into its own view
  eyes(v, cam, wy, dark, off) {
    const w = v.w, h = v.h, k = h / 1440, m = cam.matrices(w, h, wy, S.lens, off), q = cam.pose, bl = cam.held ? Math.max(0, S.blur - 1) * 0.35 : q.blur * S.blur;
    if (v === this.R.view) { cam.win = { th: m.th, off }; const M = this.mouse || [0.5, 0.5]; v.aimed = { eye: [...cam.eye], ray: cam.ray(M[0] * w, M[1] * h, w, h) }; } v.set('viewProj', m.VP); v.set('mirrorProj', m.MP); v.set('camPos', ...cam.eye, m.focal); v.set('camR', ...cam.r, Math.max(0, Math.hypot(...sub(cam.eye, cam.place.c)) - 0.45 * (this.W?.far || 24))); v.set('camU', ...cam.u, (this.W?.fine || 0) * h / 1440); v.set('camF', ...m.F, v === this.R.view ? 1 : 2); v.set('res', w, h, 1 / w, 1 / h);
    v.set('lens', cam.focus, 15 * bl * k, S.stars, 34 * k); v.set('lens2', cam.held ? 0.5 : 0.24, cam.near, Math.max(this.flow, 0.3) / 75, dark * 0.9);
  }
  // one picture across both screens: each is a window onto the same view, lined up by their real sizes
  spans() { return this.R.view2?.w ? S.second : 'off'; }       // how the second screen is used just now
  spread() {
    const a = this.R.view, b = this.R.view2, at = this.other || { side: 1 }, inch = h => h >= 2000 ? 14.7 : h > 1200 ? 13.2 : 11.8, H = [inch(innerHeight), inch(this.win2?.innerHeight || 1080)], W2 = [H[0] * a.w / a.h, H[1] * b.w / b.h], gap = 1.2, fig = !!this.W?.figure, z = fig ? 1.15 : 0.80, mid = at.side * (fig ? 0.5 * (W2[0] + gap) : 0.36 * W2[0]);       // nearer than usual and leaning toward the other screen, so that both are full; a great pattern stands right in the middle, larger, and fills both
    const x1 = -mid, x2 = at.side * (W2[0] / 2 + gap + W2[1] / 2) - mid; return [{ k: z, x: x1 / (W2[0] / 2), y: 0 }, { k: z * H[1] / H[0], x: x2 / (W2[1] / 2), y: 0 }];
  }

  guard(dt) {
    if (!S.guard || job) { this.quality = null; return; }
    const q = this.quality ||= new Quality(this.budget, this.shrink || 1);
    if (!q.frame(performance.now(), this.R.timing ? this.R.gpuMs : 0, this.morph < 1)) return;
    this.budget = q.count;
    if (q.scale !== (this.shrink || 1)) { this.shrink = q.scale; this.fit(); }
    if (q.goal === q.count) {
      this.fits[this.kindNow] = [q.count, q.scale];
    }
  }

  pokeAt(x, y) {                                // click the surface: a drop lands there
    const c = this.cam, d = c.ray(x, y, innerWidth, innerHeight), wy = this.W ? (this.R.g[OFF.world + 3] > -9 ? this.R.g[OFF.world + 3] : 0) : 0; if (d[1] >= -0.01) return; const k = (wy - c.eye[1]) / d[1], s = this.cur.floor;
    this.poke = [(c.eye[0] + d[0] * k) / s, (c.eye[2] + d[2] * k) / s, 0.06, -3 * S.ripples];
  }
  // In a fractal a flick of the wheel could go far deeper than the eye has come yet, and miss. So it stays just ahead of the eye, and the rest of the flick follows as fast as you can see it.
  roll(d, x, y) {
    const c = this.cam, o = this.owed, ahead = () => c.held && (c.want.dist < 0.25 * c.cur.dist || (this.W?.wait && (this.waited || 0) < 0.8)); if (o && o.w !== c.want || d > 0) this.owed = null; if (!this.W?.figure || d > 0) { c.wheel(d, this.under(x, y)); return; }
    let q = Math.max(-6000, (this.owed?.d || 0) + d); while (q < 0 && !ahead()) { const e = Math.max(q, -120); c.wheel(e, this.under(x, y)); q -= e; } this.owed = q < 0 ? { d: q, x, y, w: c.want } : null;
  }
  under(x, y) { const own = this.W?.under?.(this, x, y); return own || this.R.view.spot; }      // the point the mouse is on

  async picture() { const g = await this.step(1 / 120, true), b = Array.isArray(g) ? g[0] : g; if (b && host) { const p = await host.picture(b); this.ui.toast('Picture saved', () => host.show(p)); } }

  report() {                                    // a few lines in data/last run.txt, for when something looks wrong
    const R = this.R, f = this.audio.f;
    host.report([`time ${new Date().toLocaleString()}`, `graphics ${R.info?.description || R.info?.vendor}`, `picture ${R.w} x ${R.h}`, `frames a second ${this.fps.toFixed(0)}`, `graphics time ${R.gpuMs.toFixed(1)} ms`, `grains ${(S.count * this.budget).toFixed(2)} million`, `second screen ${this.win2 ? R.view2?.w + ' x ' + R.view2?.h : 'off'}`, `sound ${this.audio.status}${this.audio.node ? ', own thread' : ''}, level ${f.raw.toFixed(4)}, idle ${f.idle.toFixed(2)}, tempo ${f.bpm.toFixed(0)} (${f.conf.toFixed(2)})`, `gaps in the sound ${f.gaps || 0}, sensitivity ${S.sens}`, `scene ${S.scene} ${S.form} ${S.surface} ${S.grain}`, `errors ${R.errors.length ? R.errors.slice(0, 5).join(' / ') : 'none'}`].join('\n'));
  }

  async close() {                               // called as the program shuts
    this.closing = true; if (!saver) { S.cam = this.cam.held ? this.cam.snapshot() : null; this.save(); } try { this.win2?.close(); } catch {}
    this.audio.stream?.getTracks().forEach(t => t.stop()); await this.audio.ctx?.close(); this.R.d.destroy();
  }

  async warm() {                                // get every world ready in the background, so none of them keeps you waiting
    for (const w of [...new Set([...PLACES, ...FRACTALS].map(c => FORMS[c.form].world))]) { while (this.resting) await new Promise(r => setTimeout(r, 200)); const t = performance.now(); try { await this.R.world(w); w.auxData ||= w.aux?.(); } catch (e) { console.log('world ' + e.message); } if (job) console.log(`trace warm ${w.key} ${(performance.now() - t).toFixed(0)} ms`); await new Promise(r => setTimeout(r, 250)); }
  }

  hand(what, a, b, c, d) {                      // test runs: press, scroll and drag as a person would
    const v = document.getElementById('view'), at = (x, y, o = {}) => ({ clientX: x, clientY: y, bubbles: true, ...o });
    if (what === 'key') { dispatchEvent(new KeyboardEvent('keydown', { key: a })); if (!b) dispatchEvent(new KeyboardEvent('keyup', { key: a })); } else if (what === 'up') dispatchEvent(new KeyboardEvent('keyup', { key: a }));
    else if (what === 'mouse') v.dispatchEvent(new MouseEvent('mousemove', at(a, b, { movementX: 1 }))); else if (what === 'wheel') v.dispatchEvent(new WheelEvent('wheel', at(a, b, { deltaY: c }))); else if (what === 'click') [...document.querySelectorAll('button')].find(q => q.textContent.startsWith(a))?.click();
    else if (what === 'drag') { v.dispatchEvent(new MouseEvent('mousedown', at(a, b))); for (let i = 1; i <= 8; i++) dispatchEvent(new MouseEvent('mousemove', at(a + (c - a) * i / 8, b + (d - b) * i / 8))); dispatchEvent(new MouseEvent('mouseup', at(c, d))); }
  }

  // Unattended run for checking the look. Time moves in exact steps with the music file, so two runs always match,
  // and it rests between frames so the graphics card stays free for whatever else is going on.
  async runJob() {
    let seed = 7; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const log = m => console.log(m), H = 1 / (job.fps || 60); let N = 0; this.R.prof = job.prof; Object.assign(S, job.settings || {}); if (job.child) await this.secondOn(); if (job.second) { const c = document.createElement('canvas'); this.R.second(c); }
    this.applyLook(true); this.fit(); if (this.goal) await this.R.world(this.goal); this.first = true; this.enter(); if (job.budget) this.budget = job.budget; this.veil = 1; this.audio.dream = !!job.dream;
    if (job.audio === 'loopback') await this.audio.listen(); else if (job.audio) await this.audio.playFile((await host.read(job.audio)).buffer, job.at || 0); log('ready, ' + this.audio.status + ', at most ' + this.R.maxParticles + ' grains');
    const seen = {}; for (const k in this.audio.events) seen[k] = 0; const tick = async g => { const out = this.step(H, g); N++; if (N % 4 === 0 || g || !this.R.off) { await this.R.d.queue.onSubmittedWorkDone(); await new Promise(q => setTimeout(q, job.audio === 'loopback' ? 14 : Math.min(60, 4 * this.R.gpuMs * (job.rest ?? 0.4)))); } for (const k in seen) if (this.audio.events[k]) seen[k]++; return out; };
    const keep = async (name, png) => { const L = await png; if (Array.isArray(L)) for (const [i, b] of L.entries()) await host.jobSave(name + (i ? '_second' : '') + '.png', b); else await host.jobSave(name + '.png', L); };
    if (job.movie) {
      const { frames, warm, shot, moment } = job.movie;
      this.cam.gl = null;
      if (shot) {
        this.testing = true; this.cam.widen = this.cur.exp > 4 && this.kindNow === 'plate' ? 1.28 : 1;
        this.dir.roll('cut', shot); this.hold[0].t = 9;
        if (this.dir.now.name !== shot) throw Error('Unknown shot ' + shot);
        this.fixedShot = { u: 0, t: 0 };
      }
      for (let i = -warm; i < frames; i++) {
        if (this.fixedShot && i >= 0) { this.fixedShot.u = i / Math.max(1, frames - 1); this.fixedShot.t = i * H; }
        if (job.movie.path) {
          const pose = job.movie.path[Math.max(0, i)];
          this.cam.set(pose); this.cam.jump(); this.cam.gl = null;
        }
        if (i === moment) this.bigNow = 1;
        if (i === job.movie.release) this.big.left = 0;
        const p = await tick(i >= 0);
        if (i >= 0) await keep('frame' + String(i).padStart(7, '0'), p);
        if (i >= 0 && i % 60 === 0) log('film ' + i + '/' + frames + ' ' + this.dir.now?.name + ' moment ' + this.big.v.toFixed(2));
        if (this.R.errors.length) throw Error('Render failed');
      }
      return host.jobDone(0);
    }
    if (job.warm) this.warm();
    for (const s of job.steps) {
      if (s.scene !== undefined) this.scene(typeof s.scene === 'string' ? SCENES.findIndex(q => q.title === s.scene) : s.scene, true); if (s.set) { Object.assign(S, s.set); this.applyLook(); }
      if (this.goal !== this.W && !s.live) { if (this.goal) await this.R.world(this.goal); this.first = true; this.enter(); this.morph = 1; this.veil = 1; this.cam.gl = null; } else if (this.goal && s.live) await this.R.world(this.goal);
      if (s.shot) { this.cam.film = null; S.cine = false; this.cam.next(s.shot); this.cam.life = 99; this.cam.jump(); this.cam.gl = null; } if (s.view) { this.cam.look(s.view); this.cam.jump(); this.cam.gl = null; } if (s.cam) { this.cam.set({ ...this.cam.pose, ...s.cam }); this.cam.want.dist = Math.min(this.cam.want.dist, this.cam.farthest()); this.cam.jump(); this.cam.gl = null; }
      if (s.film) { this.testing = true; S.cine = true; this.cam.held = false; this.dir.at = this.W || this.kindNow; this.dir.roll('cut', s.film); this.hold[0].t = 9; this.dir.u = s.u ?? 0.5; } for (const a of s.do || []) this.hand(...a);
      if (s.burst) this.manualBurst = s.burst; if (s.big) this.bigNow = 1; if (s.ui) { this.ui.open_(s.ui); this.ui.idleT = 0; } if (s.caption) this.ui.caption(s.caption);
      const n = Math.max(1, Math.round((s.wait ?? 1) / H)); let last = null; const rec = [];
      for (let i = 0; i < n; i++) {
        const name = s.strip && i % Math.round(s.strip / H) === 0 ? `${s.name}_${String(i / Math.round(s.strip / H)).padStart(2, '0')}` : i === n - 1 && !s.strip ? s.name : null;
        if (s.flash) {
          if (this.R.w % 96 || this.R.w / 96 !== this.R.h / 54) throw Error('Flash grid needs equal square cells');
          const rgb = await tick('flash');
          if (!i) rec[0] = new Uint16Array(n * rgb.length);
          rec[0].set(rgb, i * rgb.length);
          if (i === n - 1) await host.jobSave(s.flash + '.rgb', new Uint8Array(rec[0].buffer));
        }
        else if (s.meter) { const p = await tick('raw'), F = await p, K = 6, W = this.R.w, gw = Math.floor(W / K), gh = Math.floor(this.R.h / K), L = new Float32Array(gw * gh); for (let y = 0; y < gh * K; y++) for (let x = 0; x < gw * K; x++) L[Math.floor(y / K) * gw + Math.floor(x / K)] += F[y * W + x] / (K * K);
          let d = 0, m = 0; for (let q = 0; q < L.length; q++) { if (last) d += Math.abs(L[q] - last[q]); m += L[q]; } rec.push([+(d / L.length).toFixed(3), +(m / L.length).toFixed(2), +this.hit.toFixed(3), +this.audio.events.kick.toFixed(2)]); last = L; }
        else { const p = await tick(!!name); if (name && s.strip) rec.push(+this.hit.toFixed(2)); if (name && (s.ui || s.caption || s.page)) await host.jobPage(name + '.png'); else if (name) await keep(name, p); }
      }
      if (s.meter) await host.jobSave(s.meter + '.json', new TextEncoder().encode(JSON.stringify(rec)));
      const f = this.audio.f, c = this.cam, z = x => +x.toFixed(3); log(`step ${s.name || s.note || '-'}: ${SCENES[S.scene]?.title || 'own mix'} at ${this.W?.key || S.form} | gpu ${this.R.gpuMs.toFixed(1)} ms | level ${z(f.level)} bass ${z(f.bass)} hit ${z(this.hit)} drive ${z(this.drive)} bpm ${f.bpm.toFixed(0)}/${z(f.conf)} idle ${z(f.idle)} | light ${z(this.veil)} morph ${z(this.morph)} moment ${z(this.big.v)} | held ${c.held} ${c.view} ${this.dir.now && S.cine ? 'film ' + this.dir.now.name : ''} yaw ${z(c.pose.yaw)} pitch ${z(c.pose.pitch)} dist ${z(c.pose.dist)} aim ${c.pose.tgt.map(z)} | heard ${JSON.stringify(seen)} ${s.strip ? 'hits ' + rec.join(' ') : ''}`);
      if (job.prof) log('cost ' + JSON.stringify(Object.fromEntries(Object.entries(this.R.cost).map(([k, v]) => [k, +v.toFixed(2)])))); if (s.prof) this.R.cost = {};
    }
    log('errors ' + this.R.errors.length); await host.jobDone(this.R.errors.length ? 2 : 0);
  }
}

const app = new App(); window.app = app;
app.start().catch(e => { console.log('START FAILED ' + (e.stack || e)); const b = document.getElementById('oops'); b.textContent = e.message; b.hidden = false; if (job) host.jobDone(4); });
