// The opening page of muted.mov, and where its sound comes from: a shared tab or screen, the microphone, or a song dropped on the page.
// Nothing here is recorded or sent anywhere. The sound goes to the ear on the audio thread, which only passes on numbers.
import { AudioEngine } from './audio.js';
import { FIRST, linkedScene, slug } from './links.js';
import { SCENES } from './library.js';

const $ = id => document.getElementById(id), md = navigator.mediaDevices, KEY = 'muted.sound', phone = matchMedia('(pointer: coarse)').matches;
const canShare = !!md?.getDisplayMedia && !phone && !!md.getSupportedConstraints?.().suppressLocalAudioPlayback, canMic = !!md?.getUserMedia, el = (t, a = {}, ...k) => { const n = document.createElement(t); for (const q in a) if (q.startsWith('on')) n.addEventListener(q.slice(2), a[q]); else n.setAttribute(q, a[q]); n.append(...k.filter(Boolean)); return n; };
const want = { pc: false, mic: false }; try { Object.assign(want, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {} want.pc &&= canShare; want.mic &&= canMic;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(want)); } catch {} }, on = { pc: null, mic: null, song: null }; let audio, begun = false, busy = false, broken = false, problem = '', known, told = 0, late = '';
const ready = new Promise(r => { known = r; }), sleep = ms => new Promise(r => setTimeout(r, ms)), rest = on => { if (window.app) window.app.resting = on; };

// ---- the ear: the desktop version is handed the PC's sound by Windows, here somebody has to allow it first ----
AudioEngine.prototype.listen = async function () {
  audio = this; this.dream = true;
  try { await this._graph(); known(); tell(); }
  catch { window.muted.failed('This browser could not start the sound.'); }
};
const any = () => !!(on.song || on.pc || on.mic), tell = () => { audio?._say(any() ? 'listening' : 'waiting'); draw(); heard(); };
const say = t => window.app?.ui?.toast(t);
const stop = k => { const s = on[k]; if (!s) return; on[k] = null; clearInterval(s.timer); s.tracks?.forEach(t => { t.onended = null; t.stop(); }); s.nodes.forEach(n => { try { n.disconnect(); } catch {} }); if (s.el) { s.el.pause(); URL.revokeObjectURL(s.el.src); } tell(); };

async function askPC() {                 // must be called straight from a click. The picture stands still meanwhile: a busy page answers too late, and Chrome would then show the music's tab instead of this one
  rest(true); try { return await ask(); } finally { setTimeout(() => { rest(false); if (document.hidden) { const t = document.title; document.title = 'Come back here: muted.mov is ready'; document.addEventListener('visibilitychange', () => { document.title = t; }, { once: true }); } }, 900); }
}
async function ask() {
  const c = window.CaptureController ? new CaptureController() : null, stay = () => { try { c?.setFocusBehavior('no-focus-change'); } catch {} }; stay();       // stay here instead of jumping to the tab with the music (Chrome forgets this if the picture is asked for in a size)
  const s = await md.getDisplayMedia({ ...(c ? { controller: c } : {}), video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, suppressLocalAudioPlayback: false }, systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' });
  stay(); return s;
}
async function usePC(asked) {
  let s; try { s = await asked; } catch (e) { problem = e.name === 'NotAllowedError' ? '' : e.message; return false; }
  const a = s.getAudioTracks()[0]; if (!a) { s.getTracks().forEach(t => t.stop()); problem = 'That came without its sound. Try again, and before you press Share, turn on the switch “Also share tab audio” in the same window.'; return false; }
  await ready; stop('pc'); setTimeout(() => s.getVideoTracks().forEach(t => t.stop()), 2500);       // the picture is not wanted, but dropping it at once makes Chrome forget to stay on this page
  const n = audio.ctx.createMediaStreamSource(new MediaStream([a])); n.connect(audio.input); on.pc = { nodes: [n], tracks: s.getTracks() }; a.onended = () => { stop('pc'); say('Sharing has stopped. Connect sound, at the top, starts it again.'); }; problem = ''; tell(); return true;
}
async function useMic() {
  let s; try { s = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) { problem = e.name === 'NotAllowedError' ? 'The microphone is not allowed for this page.' : 'No microphone was found.'; return false; }
  await ready; stop('mic'); const c = audio.ctx, n = c.createMediaStreamSource(s), g = c.createGain(), an = c.createAnalyser(), b = new Float32Array(an.fftSize = 2048), low = []; n.connect(an); n.connect(g); g.connect(audio.input); g.gain.value = 3; let m = 0;
  // music across a room is faint, and so is the hiss of the room: lift it until the quietest it has been lately is still below what counts as sound
  const timer = setInterval(() => { an.getFloatTimeDomainData(b); let q = 0; for (const x of b) q += x * x; m += (Math.sqrt(q / b.length) - m) * 0.4; low.push(m); if (low.length > 200) low.shift(); g.gain.setTargetAtTime(Math.max(1, Math.min(8, 0.003 / Math.max(1e-5, Math.min(...low)))), c.currentTime, 0.8); }, 100);
  const t = s.getAudioTracks(); on.mic = { nodes: [n, g, an], tracks: t, timer }; t[0].onended = () => { stop('mic'); say('The microphone was unplugged.'); }; problem = ''; tell(); return true;
}
function useSongs(files) {               // a song dropped on the page plays here, one after another if there are several
  const L = [...files].filter(f => /^(audio|video)\//.test(f.type) || /\.(mp3|m4a|flac|wav|ogg|opus|aac)$/i.test(f.name)); if (!L.length) return say('That is not a song this browser can play.'); stop('song');
  const a = new Audio(), n = audio.ctx.createMediaElementSource(a); n.connect(audio.input); n.connect(audio.ctx.destination); let i = -1; const next = () => { URL.revokeObjectURL(a.src); i = (i + 1) % L.length; a.src = URL.createObjectURL(L[i]); a.play().catch(() => {}); say(L[i].name.replace(/\.\w+$/, '')); };
  a.onended = next; a.onerror = () => { if (L.length > 1) { L.splice(i--, 1); next(); } else { stop('song'); say('This browser cannot play that file.'); } }; on.song = { nodes: [n], el: a }; audio.ctx.resume(); next(); tell(); if (!begun) begin(false, true);
}

// ---- the opening page: straight in, sound or no sound ----
const gate = $('gate'), ticks = { pc: $('want-pc'), mic: $('want-mic') }, canFull = !!document.fullscreenEnabled, windows = /Windows/.test(navigator.userAgent);
for (const k in ticks) { ticks[k].checked = want[k]; ticks[k].addEventListener('change', () => { want[k] = ticks[k].checked; keep(); }); } ticks.pc.closest('label').hidden = !canShare; ticks.mic.closest('label').hidden = !canMic; $('ticks').hidden = !canShare && !canMic; $('small').hidden = !canFull;
if (!canFull) $('go').querySelector('svg').remove();
function preview() {
  const scene = SCENES[linkedScene(location.hash)];
  gate.style.setProperty('--still', 'url("scenes/' + slug((scene || SCENES[FIRST]).title) + '.jpg")');
  const link = $('take'); link.hash = scene ? location.hash : ''; link.textContent = link.href.slice(8);
}
preview(); addEventListener('hashchange', preview);
const delayed = setTimeout(() => {
  if (!broken && !document.body.classList.contains('ready')) {
    document.body.classList.add('slow'); $('why').textContent = 'Still preparing the picture. If it stays here, try this link on a computer.';
  }
}, 12000);
try { if (sessionStorage.getItem('muted.again')) { sessionStorage.removeItem('muted.again'); $('what').textContent = 'The graphics card had to restart. Press the button to go on.'; } } catch {}
for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (!begun) e.stopImmediatePropagation(); }, true);       // until it has begun, keys belong to the page
$('go').addEventListener('click', () => begin(canFull)); $('small').addEventListener('click', () => begin(false));

async function begin(full, song) {       // whatever happens with the sound, they get in: the card inside takes care of the rest
  if (begun || busy || broken) return; busy = true; const label = $('go').lastChild, was0 = label.textContent, slow = setTimeout(() => { label.textContent = 'Getting ready'; }, 400); problem = '';
  try {
    const pc = want.pc && !song ? askPC() : null; if (full && !pc) host.fullscreen(true); audio?.ctx.resume();       // the browser leaves full screen while it asks about the sound, so with a tab to choose full screen comes after
    if (pc) await usePC(pc); if (want.mic && !song) { const was = problem; if (!(await useMic()) && !problem) problem = was; } await ready; audio.ctx.resume();
  } catch (e) { console.log(e); problem = 'This browser could not connect the sound.'; } finally { busy = false; clearTimeout(slow); label.textContent = was0; }
  begun = true; heard(); if (window.app) Object.assign(window.app.big || {}, { rest: -5, fresh: 1 }); awake(); if (full && !document.fullscreenElement) await host.fullscreen(true); gate.classList.add('gone'); document.body.classList.remove('gated'); setTimeout(() => { if (gate.classList.contains('gone')) gate.hidden = true; }, 1300); if (!document.body.classList.contains('ready')) { $('hint').textContent = 'Getting the first scene ready'; $('hint').classList.add('on'); }
  if (full && !document.fullscreenElement) offer(); if (window.app?.ui) window.app.ui.idleT = -5; if (any()) late = TOUR; else setTimeout(() => { if (!any()) card(true); }, problem ? 600 : 3500); tellLate();
}
const TOUR = 'Move the mouse and the scenes are along the bottom. Space goes to the next one.';

// ---- nothing connected: it goes on breathing to a slow rhythm of its own, stays where it is, and a card says how to give it music ----
function heard() { if (!begun) return; const a = window.app, yes = any(); if (audio) audio.dream = !yes; if (a) { if (a.lobby && yes) a.sceneT = 0; a.lobby = !yes; } document.body.classList.toggle('deaf', !yes); if (yes) card(false); }
const box = $('card'), sayCard = t => { $('card-why').textContent = t || ''; $('card-why').hidden = !t; };
function card(on) { if (on) { sayCard(problem); if (window.app?.ui?.open) window.app.ui.panel(false); } box.classList.toggle('on', on); box.inert = !on; }
async function connect(go) { const full = !!document.fullscreenElement; sayCard(''); problem = ''; audio.ctx.resume(); const ok = await go(); if (ok && !told++) setTimeout(() => say(TOUR), 9000); if (!ok) sayCard(problem || 'Nothing was chosen, so it still has no sound. Try again whenever you like.'); if (full && !document.fullscreenElement) { await host.fullscreen(true); if (!document.fullscreenElement) offer(); } }
$('card-pc').addEventListener('click', () => connect(async () => { const ok = await usePC(askPC()); if (ok) { want.pc = true; say('Connected. Play some music.'); } return ok; }));
$('card-mic').addEventListener('click', () => connect(async () => { const ok = await useMic(); if (ok) { want.mic = true; say('Listening through the microphone. Play some music.'); } return ok; }));
$('card-song').addEventListener('click', () => { audio.ctx.resume(); file.click(); });
$('card-no').addEventListener('click', () => { card(false); if (window.app?.ui) window.app.ui.idleT = -4; });
$('sound').addEventListener('click', () => { problem = ''; card(!box.classList.contains('on')); });
for (const w of box.querySelectorAll('.way')) w.hidden = !canShare; if (!windows) box.querySelector('.note.way').hidden = true; $('card-mic').hidden = !canMic; if (!canShare) box.classList.add('few');
// the program for Windows hears the whole computer by itself. No address yet, no link
const GET = { app: '', code: '' };
for (const a of document.querySelectorAll('.get-app')) { a.hidden = !GET.app || !windows; a.querySelector('a').href = GET.app; } for (const a of document.querySelectorAll('.get-code')) { a.hidden = !GET.code; a.href = GET.code; }

const tellLate = () => { if (late && document.body.classList.contains('ready')) { const t = late; late = ''; setTimeout(() => { if (!told++) $('hint').classList.remove('on'); say(t); }, 3000); } };       // once it has begun and the first scene is there, whichever comes last
// a browser only goes full screen straight after a click, and choosing the music may have taken longer than it allows: then the next click does it
function offer() { const o = $('offer'); o.hidden = false; const done = () => { o.hidden = true; clearTimeout(t); }, t = setTimeout(done, 14000); o.addEventListener('click', () => { done(); host.fullscreen(true); }, { once: true }); }

// ---- in the menus ----
let rows = null; const file = el('input', { type: 'file', accept: 'audio/*,video/*', multiple: '', hidden: '', onchange: () => { if (file.files.length) useSongs(file.files); file.value = ''; } });
function menu(ui) {
  const sw = (k, label, note, go) => el('button', { class: 'switch', role: 'switch', onclick: async () => { audio.ctx.resume(); if (on[k]) { stop(k); want[k] = false; keep(); return; } const ok = await go(); if (k !== 'song') { want[k] = ok; keep(); } if (!ok && problem) say(problem); } }, el('span', {}, label, el('small', {}, note)), el('i'));
  rows = { pc: canShare && sw('pc', "This computer's sound", 'Choose the tab with your music, or a whole screen, and switch on its audio', () => usePC(askPC())), mic: canMic && sw('mic', 'Microphone', 'For music playing in the room, from a phone or a speaker', useMic) };
  rows.song = el('button', { class: 'chip', onclick: () => { audio.ctx.resume(); if (on.song) stop('song'); else file.click(); } });
  ui.pages.Sound.prepend(el('div', { class: 'group' }, el('h3', {}, 'Where the sound comes from'), rows.pc, rows.mic, el('div', { class: 'row' }, el('span', {}, 'A song of your own'), rows.song), file)); draw();
}
function draw() { if (!rows) return; for (const k of ['pc', 'mic']) rows[k]?.setAttribute?.('aria-checked', !!on[k]); rows.song.textContent = on.song ? 'Stop it' : 'Choose a file'; }
window.muted = {
  modest: phone || navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4,
  hint: () => !begun || !any() ? '' : on.mic && !on.pc && !on.song ? 'Play some music near the microphone' : 'Play some music',
  stat: f => !(on.pc || on.mic || on.song) ? 'Nothing to listen to yet.' : f.idle > 0.5 ? 'Listening. Nothing is playing.' : `Listening.${f.conf > 0.3 ? ` About ${Math.round(f.bpm)} beats a minute.` : ''}`,
  ready(app) {
    if (broken) return;
    clearTimeout(delayed); document.body.classList.remove('slow'); menu(app.ui); document.body.classList.add('ready');
    if (!busy) $('go').lastChild.textContent = canFull ? 'Full screen' : 'Go in';
    $('go').disabled = $('small').disabled = false; $('hint').classList.remove('on'); heard(); tellLate();
  },
  lost() {                               // the graphics card gave up: once is bad luck and worth another try, twice in a minute is not
    let n = 0; try { const t = +sessionStorage.getItem('muted.lost') || 0; n = Date.now() - t < 60000 ? 2 : 1; sessionStorage.setItem('muted.lost', Date.now()); sessionStorage.setItem('muted.again', 1); } catch {} if (n < 2) location.reload(); else this.failed('The graphics card had to restart twice. Close other heavy programs or tabs and load this page again.');
  },
  low() { try { return JSON.parse(localStorage.getItem('muted.low')); } catch { return null; } },
  keepLow(v) { try { localStorage.setItem('muted.low', JSON.stringify(v)); } catch {} },
  failed(t) {
    clearTimeout(delayed); broken = true; document.body.classList.add('cannot', 'gated');
    $('why').textContent = t + ' This works best on a computer with Chrome or Edge. Open this link there.';
    $('hint').classList.remove('on'); gate.hidden = false; gate.classList.remove('gone');
  },
};
addEventListener('dragover', e => { e.preventDefault(); }); addEventListener('drop', e => { e.preventDefault(); if (audio && !broken && e.dataTransfer.files.length) useSongs(e.dataTransfer.files); });

// ---- keep the screen on while it plays ----
let lock = null; async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} } document.addEventListener('visibilitychange', () => { if (begun && !document.hidden) { awake(); audio?.ctx.resume(); } });

// ---- fingers: one looks around, two zoom and slide, a tap shows the controls ----
const T = new Map(), view = $('view'); let gap = 0, mid = [0, 0], far = 0;
view.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; T.set(e.pointerId, [e.clientX, e.clientY]); far = 0; gap = 0; });
view.addEventListener('pointermove', e => {
  const p = T.get(e.pointerId), app = window.app; if (!p || !app?.cam) return; const x = e.clientX - p[0], y = e.clientY - p[1]; far += Math.abs(x) + Math.abs(y); p[0] = e.clientX; p[1] = e.clientY; if (T.size === 1) { if (far > 6) app.cam.grab(x, y); return; }
  const [a, b] = [...T.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (gap) { app.roll(-240 * Math.log(g / gap), ...m); app.cam.pan(m[0] - mid[0], m[1] - mid[1], innerHeight); } gap = g; mid = m;
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (T.delete(e.pointerId)) { gap = 0; if (window.app?.ui) { if (far < 6) window.app.ui.idleT = 0; else window.app.lookUp(); } } });
