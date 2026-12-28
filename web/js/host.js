// What the desktop version gets from Windows, a web page has to do for itself.
window.host = {
  fullscreen(on) { const is = !!document.fullscreenElement; on ??= !is; if (on && !is) return document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); if (!on && is) return document.exitFullscreen().catch(() => {}); },
  picture(b) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'image/png' })); a.download = `muted.mov ${new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); },
  screensaver: async () => ({ on: false }), minimize() {}, quit() {}, show() {}, report() {},
};
