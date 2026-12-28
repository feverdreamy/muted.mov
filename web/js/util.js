export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Frame-rate independent approach: fraction to move this frame for a given time constant.
export const ease = (dt, tau) => 1 - Math.exp(-dt / Math.max(1e-4, tau));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const rand = (a, b) => a + Math.random() * (b - a);
// Run a long job a few milliseconds at a time, so the picture never waits for it.
export async function slowly(job, ms = 2.5) { for (;;) { const t = performance.now(); let r; do { r = job.next(); } while (!r.done && performance.now() - t < ms); if (r.done) return r.value; await new Promise(f => setTimeout(f, 4)); } }

// Lerp any nested structure of numbers and arrays in place.
export function lerpInto(cur, tgt, t) {
  for (const k in tgt) {
    if (typeof tgt[k] === 'number') cur[k] = cur[k] === undefined ? tgt[k] : mix(cur[k], tgt[k], t);
    else if (tgt[k] && typeof tgt[k] === 'object') {
      if (!cur[k]) cur[k] = Array.isArray(tgt[k]) ? [] : {};
      lerpInto(cur[k], tgt[k], t);
    }
  }
  return cur;
}

// ---- colour ----
const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [toLin((n >> 16 & 255) / 255), toLin((n >> 8 & 255) / 255), toLin((n & 255) / 255)];
}
function linToLab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function labToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(v => Math.max(0, v));
}
// Blend a few hex stops into an n-step linear-light ramp, mixing in OKLab so midpoints stay vivid.
export function ramp(stops, n = 16) {
  const labs = stops.map(s => linToLab(hex(s)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1) * (labs.length - 1), j = Math.min(labs.length - 2, Math.floor(x)), t = x - j;
    out.push(labToLin(labs[j].map((v, k) => mix(v, labs[j + 1][k], t))));
  }
  return out;
}
export function hueTurn(rgb, ang) {
  const [L, a, b] = linToLab(rgb), c = Math.cos(ang), s = Math.sin(ang);
  return labToLin([L, a * c - b * s, a * s + b * c]);
}

// ---- vectors and matrices (column major, WebGPU depth 0..1) ----
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => scale(a, 1 / (len(a) || 1));
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export function perspective(fov, aspect, n, f) {
  const t = 1 / Math.tan(fov / 2);
  return [t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, f / (n - f), -1, 0, 0, n * f / (n - f), 0];
}
export function viewFrom(eye, r, u, f) {
  return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
}
export function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
