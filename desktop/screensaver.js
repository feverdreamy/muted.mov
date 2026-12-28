// The switch for the Windows screen saver. Tonoscope.scr, beside the app, does the actual asking.
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

module.exports = (ROOT, o) => {
  if (o && o.try !== true && (typeof o.on !== 'boolean' ||
      (o.on && (!Number.isFinite(o.minutes) || o.minutes < 1 || o.minutes > 1440)))) {
    return Promise.reject(new Error('Invalid screen saver settings'));
  }
  const scr = path.join(ROOT, 'Tonoscope.scr'); if (!fs.existsSync(scr)) return Promise.reject(new Error('Tonoscope.scr is missing from the Tonoscope folder'));
  if (o && o.try) return new Promise(done => { const p = spawn(scr, ['/s'], { stdio: 'ignore' }); p.on('error', () => done(false)); p.on('exit', () => done(true)); });
  const args = !o ? ['/state'] : o.on ? ['/set', String(Math.round(o.minutes * 60))] : ['/unset'];
  return new Promise((done, no) => execFile(scr, args, { windowsHide: true, timeout: 15000 }, (e, out, err) => {
    if (e) return no(new Error(String(err || e.message).trim())); const v = Object.fromEntries(String(out).split('\n').map(l => l.trim().split('='))); done({ on: v.on === '1', minutes: +v.minutes, off: +v.off, error: '' });
  }));
};
