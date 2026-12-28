// Tonoscope - Electron main process.
// Opens the window and hands the page a loopback capture of whatever Windows is playing.
const { app, BrowserWindow, Menu, desktopCapturer, session, ipcMain, powerSaveBlocker, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const jobArg = process.argv.find(a => a.startsWith('--job='));
const T0 = Date.now(), mark = m => { if (job) process.stdout.write(`[page] t+${Date.now() - T0} ${m}\n`); };
const job = jobArg ? JSON.parse(fs.readFileSync(jobArg.slice(6), 'utf8')) : null;

// Settings live beside the app, so the whole folder can be moved or copied.
const saver = !job && process.argv.includes('--saver');        // started by Windows because nobody is at the PC
const unseen = process.argv.includes('--unseen');              // for tests: everything runs as usual, on windows parked far off the desktop
// An existing data directory can itself be read-only. Test a new file, not just mkdir.
function writable(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const probe = path.join(dir, '.write-' + process.pid + '-' + Date.now());
  fs.writeFileSync(probe, '', { flag: 'wx' });
  fs.unlinkSync(probe);
  return dir;
}
function storage() {
  if (job?.dataDir) return writable(job.dataDir);
  for (const home of [path.join(ROOT, 'data'), path.join(app.getPath('appData'), 'Tonoscope')]) {
    try {
      writable(saver ? path.join(home, 'screen saver') : home);
      const settings = path.join(home, 'settings.json');
      if (!saver && fs.existsSync(settings)) fs.accessSync(settings, fs.constants.W_OK);
      return home;
    } catch (error) { mark('storage unavailable ' + error.code); }
  }
  throw new Error('Tonoscope needs a writable data folder. Please check your Windows profile.');
}
const home = storage(), saved = path.join(home, 'settings.json');
const dataDir = saver ? path.join(home, 'screen saver') : home;
const pictures = home === path.join(ROOT, 'data') ? path.join(ROOT, 'Pictures') : path.join(home, 'Pictures');
app.setPath('userData', dataDir);

app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

if (!job && !app.requestSingleInstanceLock()) app.quit();

let win, second, awake = 0, lastPicture;
const entry = require('url').pathToFileURL(path.join(__dirname, 'index.html')).href;
const local = frame => win && !win.isDestroyed() && frame === win.webContents.mainFrame && frame.url === entry;
const handle = (name, fn) => ipcMain.handle(name, (event, ...args) => {
  if (!local(event.senderFrame)) throw new Error('Expected the main Tonoscope window');
  return fn(event, ...args);
});
function output(name) {
  if (!job || typeof name !== 'string' || !name || path.basename(name) !== name ||
      /[:]/.test(name) || !/\.(png|json|rgb)$/i.test(name)) throw new Error('Expected a job output filename');
  return path.join(job.out, name);
}
app.on('web-contents-created', (_event, page) => {
  page.on('will-navigate', (event, url) => {
    if (!win || page !== win.webContents || url !== entry) event.preventDefault();
  });
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
});
const stayAwake = on => { if (on && !awake) awake = powerSaveBlocker.start('prevent-display-sleep') + 1; else if (!on && awake) { powerSaveBlocker.stop(awake - 1); awake = 0; } };
const other = () => { const here = screen.getDisplayMatching(win.getBounds()), d = screen.getAllDisplays().find(x => x.id !== here.id); return d ? { side: d.bounds.x + d.bounds.width / 2 < here.bounds.x + here.bounds.width / 2 ? -1 : 1, bounds: d.bounds, scale: d.scaleFactor } : null; };
app.whenReady().then(() => {
  mark('ready'); Menu.setApplicationMenu(null);
  // Electron 40 reports getDisplayMedia as 'media' with an empty device list.
  // A camera or microphone request would list an input type here.
  const allowed = (wc, perm, info) => !!win && !win.isDestroyed() && wc === win.webContents &&
    wc.getURL() === entry && info?.isMainFrame !== false &&
    (perm === 'display-capture' || (perm === 'media' && info?.mediaTypes?.length === 0));
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, info) => cb(allowed(wc, perm, info)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin, info) => allowed(wc, perm, info));
  // Chromium only gives out system audio attached to a screen share. The page drops the
  // picture track straight away and keeps the sound.
  // Windows only gives the PC's sound along with a picture. The picture asked for is the program's own page, and is dropped at once:
  // opening the screen instead kept one processor core busy for ten seconds before anything could be heard. If that is refused, the screen it is.
  let asked = 0; session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    if (!local(_req.frame)) return cb({});
    const again = Date.now() - asked < 8000; asked = Date.now(); mark('capture asked'); if (win && !win.isDestroyed() && !again) return cb({ video: win.webContents.mainFrame, audio: 'loopback' });
    desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then(s => { mark('sources'); cb({ video: s[0], audio: 'loopback' }); })
      .catch(() => cb({}));
  });

  win = new BrowserWindow({
    width: job ? job.width || 1600 : 1600,
    height: job ? job.height || 900 : 900,
    show: false,
    frame: false,
    skipTaskbar: saver || unseen,
    backgroundColor: '#000000',
    title: 'Tonoscope',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      backgroundThrottling: false,
      sandbox: true,
      contextIsolation: true,
    },
  });
  win.on('close', e => { if (!leaving) { e.preventDefault(); leave(); } });
  // a small step up in the queue for the processor, so other programs working hard in the background cannot make the picture stutter
  if (!job && !process.argv.includes('--plain')) { const lift = up => { for (const m of app.getAppMetrics()) try { os.setPriority(m.pid, up ? os.constants.priority.PRIORITY_ABOVE_NORMAL : os.constants.priority.PRIORITY_NORMAL); } catch {} }; win.webContents.once('did-finish-load', () => { lift(true); setTimeout(lift, 3000, true); }); win.on('minimize', () => lift(false)); win.on('restore', () => lift(true)); }
  if (!job) {
    win.once('ready-to-show', () => { if (unseen) { win.setBounds({ x: -12000, y: 0, width: 2560, height: 1440 }); win.showInactive(); return; } win.show(); win.setFullScreen(true); if (saver) { win.setAlwaysOnTop(true, 'screen-saver'); win.focus(); } setTimeout(() => { if (!leaving && !win.isFullScreen()) win.setFullScreen(true); }, 400); });
    if (!saver) { stayAwake(true); win.on('minimize', () => stayAwake(false)); }       // the screen saver leaves your screen-off time alone
    // the page opens its second screen itself; it goes on whichever monitor the main one is not on
    win.webContents.setWindowOpenHandler(({ url }) => { if (url !== 'about:blank') return { action: 'deny' }; const o = other(); return o ? { action: 'allow', overrideBrowserWindowOptions: { ...o.bounds, frame: false, show: false, skipTaskbar: true, backgroundColor: '#000000', title: 'Tonoscope', icon: path.join(__dirname, 'icon.png'), webPreferences: { backgroundThrottling: false, preload: undefined } } } : { action: 'deny' }; });
    win.webContents.on('did-create-window', w => { if (second && !second.isDestroyed()) second.destroy(); second = w; w.on('closed', () => { if (second === w) second = null; }); const o = other(); if (o) w.setBounds(o.bounds); w.setMenu(null); if (unseen) { w.setBounds({ x: -9000, y: 0, width: 1920, height: 1080 }); w.showInactive(); return; } w.showInactive(); w.setFullScreen(true); if (saver) w.setAlwaysOnTop(true, 'screen-saver'); });
    win.on('minimize', () => second?.minimize());
    const back = () => { if (!saver) stayAwake(true); if (second?.isMinimized()) { second.restore(); if (!unseen) second.setFullScreen(true); setImmediate(() => win.focus()); } }; win.on('restore', back); win.on('enter-full-screen', back);       // Windows reports a full-screen window coming back as the second of these
    let seen = screen.getAllDisplays().length; const look = () => { const n = screen.getAllDisplays().length; if (n !== seen && !leaving) { seen = n; win.webContents.send('screens-changed'); } }; screen.on('display-added', look); screen.on('display-removed', look);
  }
  if (job && job.child) {                       // test runs open the second screen too, out of sight
    win.webContents.setWindowOpenHandler(({ url }) => url !== 'about:blank' ? { action: 'deny' } : ({ action: 'allow', overrideBrowserWindowOptions: { width: job.child[0], height: job.child[1], useContentSize: true, frame: false, show: false, skipTaskbar: true, backgroundColor: '#000000', webPreferences: { backgroundThrottling: false, preload: undefined } } }));
    win.webContents.on('did-create-window', w => { second = w; w.webContents.on('console-message', e => process.stdout.write(`[page] second: ${e.message}\n`)); });
  }
  win.webContents.on('console-message', (e) => {
    if (job) process.stdout.write(`[page] ${e.message}\n`);
  });
  win.webContents.on('render-process-gone', (_e, d) => {
    if (job) { process.stdout.write('[gone] ' + d.reason + '\n'); app.exit(3); }
    // the picture process died: start it again, but not over and over
    if (leaving || d.reason === 'clean-exit') return; const now = Date.now(); died = died.filter(t => now - t < 60000); if (died.length > 1) return; died.push(now); for (const w of BrowserWindow.getAllWindows()) if (w !== win) w.destroy(); setTimeout(() => { if (!leaving && win && !win.isDestroyed()) win.reload(); }, 500);
  });
  win.loadFile(path.join(__dirname, 'index.html')); mark('window');
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
// Graphics teardown can keep a closed app alive for 10 to 20 seconds, and a relaunch in that time
// would find the old copy still holding the lock. So: hide, save settings, then end at once.
let leaving = false, died = [];
function leave() {
  if (leaving) return; leaving = true;
  try { app.releaseSingleInstanceLock(); if (win && !win.isDestroyed()) win.hide(); if (second && !second.isDestroyed()) second.hide(); session.defaultSession.flushStorageData(); } catch {}
  // Let the page hand its graphics memory back first; the driver is much quicker about it that way.
  const end = () => setTimeout(() => process.kill(process.pid, 'SIGKILL'), 120);
  const bye = win && !win.isDestroyed() ? win.webContents.executeJavaScript('window.app && app.close()') : Promise.resolve();
  Promise.race([bye.catch(() => {}), new Promise(r => setTimeout(r, 900))]).then(end);
}
app.on('before-quit', e => { e.preventDefault(); leave(); });
app.on('window-all-closed', () => leave());

ipcMain.on('job', e => { if (!local(e.senderFrame)) { e.returnValue = null; return; } mark('preload'); e.returnValue = job; });
ipcMain.on('begin', e => { if (!local(e.senderFrame)) { e.returnValue = {}; return; } let t = null; try { t = fs.readFileSync(saved, 'utf8'); } catch {} e.returnValue = { saver, saved: t }; });
handle('settings', (_e, t) => { if (!saver && !job) return fs.promises.writeFile(saved, String(t)); });
handle('screens', () => { if (job) return job.child ? { side: 1, width: job.child[0], height: job.child[1] } : null; const o = other(); return o && { side: o.side, width: o.bounds.width, height: o.bounds.height }; });
handle('screensaver', async (_e, o) => { if (job || saver) throw new Error('Screen saver control unavailable'); const go = () => require('./screensaver.js')(ROOT, o); if (!o || !o.try) return go(); win.webContents.send('rest', true); try { return await go(); } finally { win.webContents.send('rest', false); win.focus(); } });       // while you try it, this copy rests
handle('fullscreen', (_e, on) => {
  const next = on === undefined ? !win.isFullScreen() : on;
  win.setFullScreen(next);
  return next;
});
handle('minimize', () => win.minimize());
handle('quit', () => leave());
handle('read', () => {
  if (!job?.audio || job.audio === 'loopback') throw new Error('No job audio file');
  return fs.promises.readFile(job.audio);
});
handle('picture', async (_e, bytes) => {
  const dir = pictures;
  await fs.promises.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const file = path.join(dir, `Tonoscope ${stamp}.png`);
  await fs.promises.writeFile(file, Buffer.from(bytes));
  lastPicture = file;
  return file;
});
handle('report', (_e, t) => fs.promises.writeFile(path.join(dataDir, 'last run.txt'), String(t)));
handle('show', (_e, p) => { if (lastPicture && p === lastPicture) shell.showItemInFolder(p); });
handle('job-save', (_e, name, bytes) => job && fs.promises.writeFile(output(name), Buffer.from(bytes)));
handle('job-page', async (_e, name) => { if (!job) return; const i = await win.webContents.capturePage(); await fs.promises.writeFile(output(name), i.toPNG()); if (second) await fs.promises.writeFile(output(name.replace('.png', '_second.png')), (await second.webContents.capturePage()).toPNG()); });
handle('job-done', (_e, code) => { if (job) { mark('done ' + (code || 0)); leave(); } });
