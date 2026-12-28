// Everything on top of the picture. Move the mouse and a strip along the bottom changes scenes; 'All scenes' opens
// a gallery, 'Settings' everything else. Leave the mouse alone and it all goes away.
import { FORMS, FRACTALS, GRAINS, PALETTES, PLACES, SCENES, SURFACES } from './library.js';
import { sceneURL, slug } from './links.js';
import { VIEWS } from './camera.js';
import { DEFAULTS, S } from './app.js';
import { NB } from './audio.js';

const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else if (k === 'class') e.className = attrs[k]; else if (attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k]); } e.append(...kids.filter(x => x !== null && x !== undefined)); return e; };
const $ = id => document.getElementById(id);
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
const OPEN = 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z', SHUT = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z';

const pct = v => Math.round(v * 100) + '%';
const sl = (key, label, min, max, fmt = pct, step = 0.01) => ({ key, label, min, max, fmt, step });

const TABS = {
  Grains: [
    ['Amount and size', [sl('count', 'How many', 0.2, 6, v => v.toFixed(1) + ' million', 0.1), sl('size', 'Grain size', 0.4, 3), sl('vary', 'Size variety', 0, 1.6), sl('beads', 'Large beads', 0, 6), sl('powder', 'Fine powder in the air', 0, 3), sl('motes', 'Floating dust', 0, 5)]],
    ['Sparkle', [sl('glimmer', 'Glimmer', 0, 3), sl('stars', 'Star flares', 0, 3), sl('mix', 'Share of second grain', 0, 1)]],
  ],
  Motion: [
    ['Vibration', [sl('hop', 'Jump height', 0.2, 2.5), sl('attract', 'Pull to the pattern', 0.2, 2), sl('scatter', 'Restlessness', 0, 3), sl('gravity', 'Gravity', 0.2, 2.5), sl('swirl', 'Air swirl', 0, 3), sl('spill', 'Spill over the rim', 0, 5)]],
    ['Pattern', [sl('detail', 'Fineness', 0, 1), sl('layers', 'Shapes blended', 1, 4, v => String(v), 1), sl('hold', 'Hold each pattern', 1.5, 20, v => v.toFixed(1) + ' s', 0.5), sl('turn', 'Slow turning', 0, 4)]],
    ['Surface', [sl('wave', 'Wave height', 0, 2.5), sl('ripples', 'Ripples from hits', 0, 3), sl('thick', 'Liquid thickness', 0.3, 4), sl('swing', 'Swing speed', 0.2, 2.5)]],
  ],
  Light: [
    ['Picture', [sl('exposure', 'Brightness', 0.3, 2.5), sl('crisp', 'Crispness', 0, 2.5), sl('bloom', 'Bloom', 0, 3), sl('colour', 'Colour strength', 0, 1.8), sl('drift', 'Colours follow the harmony', 0, 3), sl('haze', 'Mist', 0, 4), sl('grainy', 'Film grain', 0, 2)]],
    ['Trails', [sl('trails', 'Light trails', 0, 1)]],
  ],
  Sound: [
    ['Listening', [sl('sens', 'Sensitivity', 0.3, 2.5)]],
    ['Smoothness', [sl('scale', 'Sharpness', 0.5, 1.5, pct, 0.05)]],
  ],
};

export class UI {
  constructor(app) {
    this.app = app; this.inputs = {}; this.idleT = 0; this.open = false; this.mode = 'scenes'; this.tab = 'Look'; const set = $('settings');
    const names = ['Look', 'Grains', 'Motion', 'Light', 'Camera', 'Screens', 'Sound', 'Keys'];
    this.tabs = el('div', { class: 'tabs', role: 'tablist' }, ...names.map(n => el('button', { role: 'tab', 'data-tab': n, onclick: () => this.show(n) }, n)));
    this.pages = {}; const body = el('div', { class: 'pages' });
    for (const n of names) body.append(this.pages[n] = el('div', { class: 'page', role: 'tabpanel', 'aria-label': n }));
    set.append(this.tabs, body, el('div', { class: 'foot' }, el('button', { onclick: () => this.reset() }, 'Reset sliders'), el('button', { onclick: () => app.picture() }, 'Save picture')));
    this.gallery(); this.camera(); this.look(); for (const n in TABS) this.sliders(n); this.screens(); this.keysPage();
    this.pages.Light.prepend(this.toggle('gentle', 'Gentle light', 'Soften bright flashes without slowing the movement'));
    this.pages.Motion.prepend(el('div', { class: 'group' }, el('h3', {}, 'To the music'), this.slider(sl('punch', 'How hard beats hit', 0.3, 2)), this.toggle('moments', 'Big moments', 'On a drop, the place you are in turns into something else')));
    this.stat = el('p', { class: 'note' }); this.pages.Sound.firstChild.append(this.stat);
    this.meter = el('canvas', { width: 640, height: 120, class: 'meter', 'aria-label': 'Live sound levels' }); this.pages.Sound.prepend(this.meter);
    this.perf = el('p', { class: 'note' }); this.pages.Sound.firstChild.after(this.toggle('restful', 'Rest in silence', 'Soft light and slow motion until something plays, then it wakes up')); this.pages.Sound.lastChild.append(this.toggle('guard', 'Protect smoothness', 'Uses fewer grains if the graphics card falls behind'), this.perf);
    $('prev').append(icon('M15 5l-7 7 7 7')); $('next').append(icon('M9 5l7 7-7 7'));
    $('lock').append(this.lockIcon = icon(OPEN), this.lockText = el('span'));
    this.show(this.tab); this.sync(); this.events();
  }

  toggle(key, label, note) {
    const b = el('button', { class: 'switch', role: 'switch', onclick: () => { S[key] = !S[key]; if (key === 'auto') this.app.sceneT = 0; if (key === 'guard' && !S[key]) { this.app.budget = 1; this.app.shrink = 1; this.app.fit(); } this.sync(); this.app.saveLater(); } }, el('span', {}, label, note ? el('small', {}, note) : null), el('i'));
    this.inputs[key] = { sw: b }; return b;
  }
  slider(c) {
    const out = el('output'), inp = el('input', { type: 'range', min: c.min, max: c.max, step: c.step, 'aria-label': c.label });
    inp.addEventListener('input', () => { S[c.key] = +inp.value; if (c.key === 'mix') this.app.applyLook(); if (c.key === 'scale') this.app.fit(); this.sync(c.key); this.app.saveLater(); });
    inp.addEventListener('dblclick', () => { S[c.key] = DEFAULTS[c.key]; if (c.key === 'scale') this.app.fit(); if (c.key === 'mix') this.app.applyLook(); this.sync(c.key); this.app.saveLater(); });
    this.inputs[c.key] = { inp, out, c }; return el('label', { class: 'slider' }, el('span', {}, c.label), out, inp);
  }
  sliders(n) { for (const [title, list] of TABS[n]) this.pages[n].append(el('div', { class: 'group' }, el('h3', {}, title), ...list.map(c => this.slider(c)))); }
  gallery() {                                   // a picture of every scene; the place behind stays in view while you choose
    const card = (c, i) => el('button', { class: 'card', style: `--g:linear-gradient(120deg,${PALETTES[c.palette].stops.join(',')})`, onclick: () => this.app.scene(i) }, el('img', { src: `scenes/${slug(c.title)}.jpg`, alt: '', loading: 'lazy', draggable: 'false', onerror: e => e.target.remove() }), el('b', {}, c.title));
    this.cards = SCENES.map(card); const n = PLACES.length, m = n + FRACTALS.length;
    this.copy = el('button', { id: 'copyScene', onclick: async () => {
      const i = S.scene;
      if (!SCENES[i]) return;
      const link = sceneURL(i);
      try { await navigator.clipboard.writeText(link); this.toast('Link copied for ' + SCENES[i].title); }
      catch { window.prompt('Copy this link', link); }
    } });
    this.auto = el('div', { class: 'more' }, this.slider(sl('pace', 'Stay on each for about', 15, 240, v => v + ' s', 5)), this.pickFrom());
    $('gallery').append(el('div', { class: 'top' }, this.toggle('auto', 'Change by themselves', 'A new scene arrives on a drop or a new part of the song'), this.auto),
      el('div', { class: 'pages' }, el('h3', {}, 'Worlds'), el('div', { class: 'cards' }, ...this.cards.slice(0, n)), el('h3', {}, 'Fractals'), el('div', { class: 'cards' }, ...this.cards.slice(n, m)), el('h3', {}, 'Plates and shapes'), el('div', { class: 'cards' }, ...this.cards.slice(m))), el('div', { class: 'foot' }, this.copy));
  }
  // stay on this scene, or let them change with the music again. The button, the switch and the keys L and M are all the same thing
  lock(on = S.auto) { S.auto = !on; this.app.sceneT = 0; this.sync(); this.app.saveLater(); this.toast(on ? 'Locked. It stays on this scene until you change it.' : 'Unlocked. Scenes change with the music again.'); }
  pickFrom() {
    this.from = [['all', 'Everything'], ['worlds', 'Worlds'], ['fractals', 'Fractals'], ['plates', 'Plates'], ['here', 'Versions of this one']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => { S.from = k; this.app.bag = []; this.sync(); this.app.saveLater(); } }, t));
    return el('div', { class: 'row' }, el('span', {}, 'Choose from'), el('div', { class: 'chips' }, ...this.from));
  }
  camera() {
    const pg = this.pages.Camera, cam = this.app.cam, app = this.app; this.cineSw = el('button', { class: 'switch', role: 'switch', onclick: () => app.cinema(!this.cineOn()) }, el('span', {}, 'Cinematic', el('small', {}, 'Slow film shots from the best angles, changing on the music')), el('i')); this.viewBtns = Object.keys(VIEWS).map(k => el('button', { class: 'chip', 'data-k': k, onclick: () => { cam.look(k); app.lookUp(); } }, VIEWS[k]));
    this.free = el('button', { class: 'switch', role: 'switch', onclick: () => { if (cam.held) cam.release(); else cam.hold(); app.lookUp(); } }, el('span', {}, 'Camera moves by itself', el('small', {}, 'Off as soon as you drag, zoom or fly, and it stays where you leave it')), el('i'));
    this.mine = el('div', { class: 'chips' });
    pg.append(el('div', { class: 'group' }, this.cineSw, this.free, el('h3', {}, 'Views'), el('div', { class: 'chips' }, ...this.viewBtns)), el('div', { class: 'group' }, el('h3', {}, 'Your views'), this.mine, el('p', { class: 'note' }, 'Kept for each place. Right-click one to remove it.')),
      el('div', { class: 'group' }, el('h3', {}, 'Lens'), this.slider(sl('blur', 'Depth blur', 0, 2.5)), this.slider(sl('lens', 'Zoom lens', 0.5, 2.2)), this.slider(sl('camSpeed', 'Drift speed', 0, 3)), this.slider(sl('orbit', 'Keep circling a held view', 0, 3))));
    cam.onhold = () => { this.sync(); if (!this.told) { this.told = true; this.toast(S.cine ? 'The camera is yours. C goes back to cinematic.' : 'The camera stays where you put it. C turns on cinematic.'); } };
  }
  cineOn() { return S.cine && !this.app.cam.held; }
  screens() {                                   // the second monitor, and the screen saver
    const pg = this.pages.Screens, app = this.app, pickTwo = k => { if (k !== 'off') S.lastSecond = k; S.second = k; app.secondOn(); app.saveLater(); this.sync(); };
    this.twoNote = el('p', { class: 'note' }); this.two = [['off', 'Off'], ['pair', 'A second view'], ['wide', 'One wide picture']].map(([k, t]) => el('button', { class: 'chip', 'data-k': k, onclick: () => pickTwo(k) }, t));
    pg.append(el('div', { class: 'group' }, el('h3', {}, 'Second screen'), el('div', { class: 'chips' }, ...this.two), this.twoNote));
    const st = this.sv = { on: false, minutes: 10 }, ask = async o => { try { const r = await host.screensaver(o); if (!r.on) delete r.minutes; Object.assign(st, r); } catch (e) { st.error = 'Windows would not change the screen saver: ' + e.message; } this.sync(); };
    this.svSw = el('button', { class: 'switch', role: 'switch', onclick: () => ask({ on: !st.on, minutes: st.minutes }) }, el('span', {}, 'Screen saver', el('small', {}, 'Tonoscope appears by itself when nobody touches the PC')), el('i'));
    this.svMin = [3, 5, 10, 15, 20].map(m => el('button', { class: 'chip', 'data-k': m, onclick: () => { st.minutes = m; if (st.on) ask({ on: true, minutes: m }); else this.sync(); } }, m + ' min')); this.svNote = el('p', { class: 'note' });
    pg.append(el('div', { class: 'group' }, el('h3', {}, 'While you are away'), this.svSw, el('div', { class: 'row' }, el('span', {}, 'After'), el('div', { class: 'chips' }, ...this.svMin)), this.svNote, el('div', { class: 'chips' }, el('button', { class: 'chip', onclick: () => host.screensaver({ try: true }) }, 'Try it now'))));
    this.askSaver = () => ask();
  }
  syncScreens() {
    const o = this.app.other, st = this.sv; for (const b of this.two) { b.setAttribute('aria-pressed', b.dataset.k === S.second); b.disabled = !o && b.dataset.k !== 'off'; }
    this.twoNote.textContent = !o ? 'No second screen found. Plug one in and it can be used straight away.' : S.second === 'pair' ? 'The same place, live, through a second camera: one screen shows all of it while the other goes in close. They swap as the music moves.' : S.second === 'wide' ? 'One picture stretching across both screens. Set your screens side by side for this one.' : 'Your other screen is left alone.';
    $('two').hidden = !o; $('two').setAttribute('aria-pressed', !!o && S.second !== 'off');
    this.svSw.setAttribute('aria-checked', st.on); for (const b of this.svMin) b.setAttribute('aria-pressed', +b.dataset.k === st.minutes);
    this.svNote.textContent = st.error || (st.on ? `Starts after ${st.minutes} minutes and goes when you touch the mouse or a key.${st.off ? st.off > st.minutes ? ` Windows turns the screens off after ${st.off} minutes, as before.` : ` Windows turns the screens off after ${st.off} minutes, which is sooner, so pick a shorter time here.` : ''}` : 'With music playing it follows the music. In silence it moves to a slow rhythm of its own.');
  }
  keysPage() {
    const keys = (t, list) => this.pages.Keys.append(el('div', { class: 'group keys' }, el('h3', {}, t), ...list.map(([k, v]) => el('div', {}, el('kbd', {}, k), v))));
    keys('Scenes', [['Space', 'next scene, shuffled'], ['\u2190 \u2192', 'step through them in order'], ['H', 'all scenes'], ['1 to 8', 'the worlds; press again for another version'], ['9', 'the fractals; press again for the next'], ['0', 'the plates and shapes, one after another'], ['R', 'surprise me with new materials'], ['B', 'set off the big moment yourself'], ['L', 'lock this scene, or let them change by themselves']]);
    keys('Camera', [['C', 'cinematic, on or off'], ['T', 'straight down, exactly square'], ['V', 'next view'], ['Drag', 'look around'], ['Right drag', 'slide sideways'], ['Scroll', 'zoom to the mouse'], ['W A S D', 'fly'], ['E, Q', 'up, down']]);
    keys('Window', [['F', 'full screen'], ['P', 'save picture'], ['Esc', 'leave full screen']]);
  }
  yours() {
    const app = this.app, cam = app.cam, here = S.views.filter(v => v.form === S.form);
    this.mine.replaceChildren(...here.map((v, i) => el('button', { class: 'chip', onclick: () => { cam.set(v); cam.view = v.view || ''; app.lookUp(); }, oncontextmenu: e => { e.preventDefault(); S.views = S.views.filter(x => x !== v); this.sync(); app.saveLater(); } }, 'View ' + (i + 1))), el('button', { class: 'chip', onclick: () => { S.views = [...S.views, { ...cam.snapshot(), form: S.form }]; this.sync(); app.saveLater(); this.toast('View saved'); } }, 'Save this view'));
  }
  look() {
    this.chips = {}; const pg = this.pages.Look;
    const add = (title, key, lib, filt) => {
      this.chips[key] = Object.keys(lib).map(k => { const b = el('button', { class: 'chip', 'data-k': k, onclick: () => this.choose(key, k) }, lib[k].stops ? el('i', { style: `background:linear-gradient(90deg,${lib[k].stops.join(',')})` }) : null, lib[k].label); b.filt = filt; return b; });
      pg.append(el('div', { class: 'group' }, el('h3', {}, title), el('div', { class: 'chips' }, ...this.chips[key])));
    };
    add('Form', 'form', FORMS); add('Surface', 'surface', SURFACES); add('Main grain', 'grain', GRAINS); add('Second grain', 'grain2', GRAINS); add('Colours', 'palette', PALETTES);
  }
  choose(key, k) {
    S[key] = k; S.scene = -1; const liq = !!SURFACES[S.surface].liquid; if (key === 'form' && FORMS[k].world) return this.app.scene(SCENES.findIndex(c => c.form === k)); if (FORMS[S.form].world) { this.app.applyLook(); this.sync(); this.app.saveLater(); return; }
    if (key === 'form') { const need = !!FORMS[k].liquid; if (need !== liq) S.surface = need ? 'ink' : 'glass'; }
    if (key === 'surface' && S.form !== 'sphere' && S.form !== 'levitate') { if (liq && S.form !== 'dish') S.form = 'dish'; if (!liq && S.form === 'dish') S.form = 'round'; }
    this.app.sceneT = 0; this.app.applyLook(); this.sync(); this.app.saveLater();
  }
  show(n) { if (n === 'Screens') this.askSaver(); this.tab = n; for (const k in this.pages) this.pages[k].hidden = k !== n; for (const b of this.tabs.children) b.setAttribute('aria-selected', b.dataset.tab === n); }
  sync(only) {
    for (const k in this.inputs) { if (only && k !== only) continue; const i = this.inputs[k]; if (i.sw) { i.sw.setAttribute('aria-checked', S[k]); continue; } i.inp.value = S[k]; i.out.textContent = i.c.fmt(S[k]); i.inp.style.setProperty('--v', (S[k] - i.c.min) / (i.c.max - i.c.min)); }
    if (only) return;
    this.copy.hidden = !SCENES[S.scene]; this.copy.textContent = 'Copy link to ' + (SCENES[S.scene]?.title || '');
    this.cards.forEach((b, i) => b.setAttribute('aria-pressed', i === S.scene)); $('name').textContent = SCENES[S.scene]?.title || 'Your own mix'; this.auto.hidden = !S.auto; $('lock').setAttribute('aria-pressed', !S.auto); $('lock').title = S.auto ? 'Stay on this scene instead of moving on' : 'Let scenes change with the music again'; this.lockText.textContent = S.auto ? 'Lock scene' : 'Scene locked'; this.lockIcon.firstChild.setAttribute('d', S.auto ? OPEN : SHUT); const cine = this.cineOn(); $('cine').setAttribute('aria-pressed', cine); this.cineSw.setAttribute('aria-checked', cine); for (const k in this.chips) for (const b of this.chips[k]) b.setAttribute('aria-pressed', b.dataset.k === S[k]);
    for (const b of this.from) b.setAttribute('aria-pressed', b.dataset.k === S.from); const cam = this.app.cam; for (const b of this.viewBtns) b.setAttribute('aria-pressed', cam.held && cam.view === b.dataset.k); this.free.setAttribute('aria-checked', !cam.held); this.yours(); this.syncScreens();
  }
  reset() { const keep = ['scene', 'form', 'surface', 'grain', 'grain2', 'mix', 'palette', 'views', 'cam', 'from', 'second', 'lastSecond', 'told', 'cine', 'auto', 'gentle']; for (const k in DEFAULTS) if (!keep.includes(k)) S[k] = DEFAULTS[k]; this.app.fit(); this.sync(); this.app.saveLater(); this.toast('Sliders back to normal'); }
  twoToggle() { if (!this.app.other) return this.toast('No second screen found'); S.second = S.second === 'off' ? S.lastSecond || 'pair' : (S.lastSecond = S.second, 'off'); this.app.secondOn(); this.sync(); this.app.saveLater(); }
  tint(stops) { document.documentElement.style.setProperty('--hue', stops[Math.floor(stops.length / 2) + (stops.length > 4 ? 1 : 0)]); }
  caption(t) { const c = $('caption'); c.textContent = t; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); }
  toast(t, act) { const b = $('toast'); b.textContent = t; b.classList.add('on'); clearTimeout(this._t); this._t = setTimeout(() => b.classList.remove('on'), 4200); }
  untoast() { $('toast').classList.remove('on'); }
  sound(s) { this.status = s; }
  open_(tab) { if (tab === 'Scenes') return this.panel(true, 'scenes'); if (this.pages[tab]) { this.panel(true, 'settings'); this.show(tab); } }
  panel(on, mode = this.mode) {                 // the same button again closes it
    this.open = on ?? !(this.open && mode === this.mode); this.mode = mode; const b = document.body.classList; b.toggle('open', this.open); b.toggle('wide', mode === 'scenes'); $('panel').inert = !this.open; $('gallery').hidden = mode !== 'scenes'; $('settings').hidden = mode === 'scenes';
    $('panel').setAttribute('aria-label', mode === 'scenes' ? 'All scenes' : 'Settings'); $('all').setAttribute('aria-expanded', this.open && mode === 'scenes'); $('menu').setAttribute('aria-expanded', this.open && mode !== 'scenes'); if (this.open && mode === 'scenes') this.cards[S.scene]?.scrollIntoView({ block: 'nearest' });
  }

  frame(dt, f, A) {
    this.idleT += dt; document.body.classList.toggle('still', !!host.saver || (this.idleT > 2.6 && !this.open));
    const hush = f.idle > 0.9 && this.app.t > 6; if (hush !== this.hush) { this.hush = hush; $('hint').classList.toggle('on', hush); }
    if (hush && (this.hintN = (this.hintN || 0) + 1) % 30 === 1) $('hint').textContent = window.muted.hint();
    if (!this.open || this.mode === 'scenes' || this.tab !== 'Sound') return;
    const g = this.meter.getContext('2d'), w = 640, h = 120; g.clearRect(0, 0, w, h); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--hue');
    for (let i = 0; i < NB; i++) { const v = Math.min(1, A.bands[i] / 1.2); g.globalAlpha = 0.35 + 0.65 * v; g.fillRect(i * w / NB + 1, h - 2 - v * (h - 6), w / NB - 3, 2 + v * (h - 6)); }
    if ((this.n = (this.n || 0) + 1) % 20 === 0) {
      this.stat.textContent = window.muted.stat(f);
      const a = this.app; this.perf.textContent = `${Math.round(a.fps)} frames a second with ${(S.count * a.budget).toFixed(1)} million grains`;
    }
  }

  events() {
    const app = this.app, cam = app.cam, v = $('view'); let d = null, moved = 0;
    const jump = n => { const keys = [...new Set(PLACES.map(c => c.form))], p = PLACES.length, q = p + FRACTALS.length, all = SCENES.map((_, i) => i).filter(i => n === 9 ? i >= p && i < q : n === 0 ? i >= q : i < p && SCENES[i].form === keys[n - 1]), at = all.indexOf(S.scene); app.scene(all[(at + 1) % all.length]); };
    addEventListener('mousemove', e => { if (e.movementX || e.movementY) this.idleT = 0; app.mouse = [e.clientX / innerWidth, e.clientY / innerHeight]; if (d) { const x = e.clientX - d.x, y = e.clientY - d.y; moved += Math.abs(x) + Math.abs(y); if (moved > 3) { if (d.b || e.shiftKey) cam.pan(x, y, innerHeight); else cam.grab(x, y); } d.x = e.clientX; d.y = e.clientY; } });
    v.addEventListener('mousedown', e => { d = { x: e.clientX, y: e.clientY, b: e.button }; moved = 0; });
    addEventListener('mouseup', e => { if (d) { if (moved < 5 && !d.b) { if (this.open) this.panel(false); else app.pokeAt(e.clientX, e.clientY); } else if (moved >= 5) app.lookUp(); } d = null; });
    v.addEventListener('contextmenu', e => e.preventDefault());
    v.addEventListener('wheel', e => { app.roll(e.deltaY, e.clientX, e.clientY); this.idleT = 0; clearTimeout(this._w); this._w = setTimeout(() => app.lookUp(), 500); }, { passive: true });
    v.addEventListener('dblclick', () => host.fullscreen());
    $('menu').addEventListener('click', () => this.panel(undefined, 'settings')); for (const id of ['all', 'name']) $(id).addEventListener('click', () => this.panel(undefined, 'scenes')); $('prev').addEventListener('click', () => app.turn(-1)); $('next').addEventListener('click', () => app.turn(1)); $('lock').addEventListener('click', () => this.lock()); $('cine').addEventListener('click', () => app.cinema(!this.cineOn())); $('two').addEventListener('click', () => this.twoToggle()); $('full').addEventListener('click', () => host.fullscreen()); $('min').addEventListener('click', () => host.minimize()); $('close').addEventListener('click', () => host.quit());
    const fly = 'wasdeq'; addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (fly.includes(k)) { cam.keys[k] = 0; app.lookUp(); } cam.keys.shift = e.shiftKey; }); addEventListener('blur', () => { cam.keys = {}; });
    addEventListener('keydown', e => {
      cam.keys.shift = e.shiftKey; if (e.ctrlKey || e.altKey || e.metaKey) return; const inPanel = this.open && $('panel').contains(document.activeElement), tag = document.activeElement.tagName; const k = e.key.toLowerCase();
      if (k === ' ' && inPanel && tag === 'BUTTON') return; if (k.startsWith('arrow') && inPanel && tag === 'INPUT') return;
      if (k.length === 1 && fly.includes(k)) { cam.keys[k] = 1; return; }
      const act = { ' ': () => app.nextScene(), arrowright: () => app.turn(1), arrowleft: () => app.turn(-1), r: () => app.surprise(), b: () => { app.manualBurst = 1.3; app.bigNow = 1; }, h: () => this.panel(undefined, 'scenes'), f: () => host.fullscreen(), f11: () => host.fullscreen(),
        t: () => { cam.look('top'); app.lookUp(); }, v: () => { const n = Object.keys(VIEWS), i = n.indexOf(cam.view); cam.look(n[(i + 1) % n.length]); app.lookUp(); this.toast(VIEWS[cam.view]); }, c: () => { app.cinema(!this.cineOn()); this.toast(S.cine ? 'Cinematic' : 'Cinematic off'); }, p: () => app.picture(),
        l: () => this.lock(), m: () => this.lock(), escape: () => { if (this.open) this.panel(false); else host.fullscreen(false); } }[k] || (/^[0-9]$/.test(k) && (() => jump(+k)));
      if (act && !e.repeat) { e.preventDefault(); act(); }
    });
    $('panel').inert = true;
  }
}
