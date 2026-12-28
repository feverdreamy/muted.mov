// WebGPU plumbing: buffers, pipelines and the order things happen in each frame.
// One Renderer holds the grains and everything they need. A View is one camera onto them, with its own screen.
import * as CORE from './core.js';
import * as SH from './shaders.js';
import { scenery, motion, prep, hollow } from './scenery.js';
import { BANKS, SLOTS } from './modes.js';

const HDR = 'rgba16float', RN = 512, DG = 640, BLOOM = 7, { SV, GV, NB, HN, HS } = CORE;

// name -> float offset inside the Globals block
export const OFF = {}; let total = 0;
for (const g of CORE.GLOBALS) {
  const name = typeof g === 'string' ? g : g[0];
  OFF[name] = total; total += typeof g === 'string' ? 4 : g[1] === 'm' ? 16 : 4 * g[2];
}

// ---- one camera, one screen ----
class View {
  constructor(R, canvas) {
    this.R = R; const d = R.d, U = GPUBufferUsage, buf = R.buf; this.canvas = canvas; this.ctx = canvas.getContext('webgpu'); this.ctx.configure({ device: d, format: R.fmt, alphaMode: 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    this.g = R.view ? new Float32Array(total) : R.g; this.gBuf = R.view ? buf(total * 4, U.UNIFORM | U.COPY_DST) : R.gBuf; this.g0 = R.view ? R.shared(this.gBuf) : R.g0;
    const N = R.maxParticles, blocks = Math.ceil(6e6 / 256); this.cls = buf(Math.ceil(N / 256) * 1024, U.STORAGE); this.cnt = buf((blocks + 256) * 24, U.STORAGE); this.list = buf(Math.ceil(N * 1.75) * 4, U.STORAGE); this.args = buf(96, U.STORAGE | U.INDIRECT | U.COPY_SRC);
    this.exBuf = buf(16, U.STORAGE | U.COPY_SRC | U.COPY_DST); this.focBuf = buf(16, U.STORAGE | U.COPY_SRC); this.focRead = buf(16, U.MAP_READ | U.COPY_DST); this.focus = [0, 0]; this.hold = 0;
    this.sortBG = R.B1('sort', [[0, this.gBuf], [1, R.pBuf], [2, R.qBufP], [3, R.xBuf], [4, this.cls], [5, this.cnt], [6, this.list], [7, this.args], [8, R.earBuf]]); this.drawBG = R.B1('draw', [[0, R.pBuf], [1, R.qBufP], [2, R.xBuf], [3, this.list]]);
  }
  resize(w, h) {
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (this.w === w && this.h === h) return false; const R = this.R;
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; this.free();
    this.sized = []; const TU = GPUTextureUsage, RT = TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING;
    const mk = (a, b, f, m, x = 0) => { const t = R.tex([Math.max(1, a), Math.max(1, b)], RT | x, f, m); this.sized.push(t); return t; };
    this.scene = mk(w, h).createView(); this.hstT = [0, 1].map(() => mk(w, h, HDR, 1, TU.COPY_SRC)); this.hst = this.hstT.map(t => t.createView()); this.keepT = mk(w, h, HDR, 1, TU.COPY_DST); this.depth = mk(w, h, 'depth32float').createView(); this.depthM = mk(w >> 1, h >> 1, 'depth32float').createView(); this.core = mk(w, h, 'depth32float').createView(); this.coreBG = R.B1('air', [[0, this.core]]); this.seenBG = R.B1('seen', [[0, this.depth]]);
    if (R.off) this.off = mk(w, h, R.fmt, 1, TU.COPY_SRC);       // test runs draw here instead of on a hidden window
    this.coneV = mk((w >> 3) + 1, (h >> 3) + 1, 'r32float').createView(); this.airV = mk((w + 1) >> 1, (h + 1) >> 1).createView();
    this.reflMips = 6; const refl = mk(w >> 1, h >> 1, HDR, this.reflMips); this.reflV = Array.from({ length: this.reflMips }, (_, i) => refl.createView({ baseMipLevel: i, mipLevelCount: 1 })); this.refl = refl.createView();
    this.bl = Array.from({ length: BLOOM }, (_, i) => mk(w >> (i + 1), h >> (i + 1), HDR).createView());
    const B = R.B1, b = this.bg = {}; b.one = v => B('one', [[0, v]]);
    b.plate = b.one(this.refl); b.scen = B('scen', [[0, this.refl], [1, this.coneV]]); b.trail = [0, 1].map(i => B('trail', [[0, this.scene], [1, this.hst[1 - i]], [4, this.airV]]));
    b.first = [0, 1].map(i => b.one(this.hst[i])); b.down = this.bl.slice(0, -1).map(b.one); b.up = this.bl.slice(1).map(b.one); b.reflDown = this.reflV.slice(0, -1).map(b.one);
    b.meter = B('meter', [[0, this.bl[3]], [2, this.exBuf]]); b.final = [0, 1].map(i => B('final', [[0, this.hst[i]], [1, this.bl[0]], [3, this.exBuf], [4, this.keepT.createView()]]));
    b.air = B('air', [[0, this.depth]]); b.focus = B('focus', [[0, this.depth], [1, this.focBuf]]);
    this.hi = 0; this.clearHist = true; return true;
  }
  free() { for (const t of this.sized || []) t.destroy(); this.sized = null; }
  end() { this.free(); for (const b of [this.cls, this.cnt, this.list, this.args, this.exBuf, this.focBuf, this.focRead, this.gBuf]) b.destroy(); try { this.ctx.unconfigure(); } catch {} }
  set(name, ...v) { this.g.set(v.length === 1 && v[0].length ? v[0] : v, OFF[name]); }
}

export class Renderer {
  async init(canvas, maxParticles) {
    const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) throw new Error('No WebGPU graphics adapter was found. Update the graphics driver and try again.');
    this.info = ad.info;
    const big = Math.min(ad.limits.maxStorageBufferBindingSize, ad.limits.maxBufferSize, 1 << 28);
    this.maxParticles = Math.min(maxParticles, Math.floor(big / 32));
    this.timing = ad.features.has('timestamp-query'); const SB8 = Math.min(10, ad.limits.maxStorageBuffersPerShaderStage);
    const d = this.d = await ad.requestDevice({ requiredFeatures: this.timing ? ['timestamp-query'] : [], requiredLimits: { maxStorageBufferBindingSize: big, maxBufferSize: big, maxStorageBuffersPerShaderStage: SB8 } });
    this.errors = [];
    d.onuncapturederror = e => { if (this.errors.length < 20) { this.errors.push(e.error.message); console.log('GPU ERROR ' + e.error.message); } };
    d.lost.then(i => { console.log('GPU LOST ' + i.message); this.onlost?.(i); });
    this.fmt = navigator.gpu.getPreferredCanvasFormat();

    const U = GPUBufferUsage, buf = this.buf = (size, usage) => d.createBuffer({ size, usage });
    this.g = new Float32Array(total); this.gBuf = buf(total * 4, U.UNIFORM | U.COPY_DST);
    this.pBuf = buf(this.maxParticles * 32, U.STORAGE | U.COPY_DST); this.qBufP = buf(this.maxParticles * 4, U.STORAGE); this.xBuf = buf(this.maxParticles * 16, U.STORAGE);
    this.modes = new Float32Array(SLOTS * 8); this.mBuf = buf(SLOTS * 32, U.STORAGE | U.COPY_DST);
    this.sph = new Float32Array(SLOTS * 4); this.sBuf = buf(SLOTS * 16, U.STORAGE | U.COPY_DST);
    this.spec = new Float32Array(NB); this.hist = new Float32Array(HN * HS); this.earBuf = buf((NB + HN * HS) * 4, U.STORAGE | U.COPY_DST);
    const init = this.fill = (arr, usage) => { const b = d.createBuffer({ size: arr.byteLength, usage, mappedAtCreation: true }); new Float32Array(b.getMappedRange()).set(arr); b.unmap(); return b; };
    this.tabBuf = init(BANKS.tables, U.STORAGE);
    const dirs = new Float32Array(BANKS.dirs.length * 4); BANKS.dirs.forEach((v, i) => dirs.set(v, i * 4)); this.dirBuf = init(dirs, U.STORAGE);
    this.tmpBuf = buf(1024 * 1024 * 16, U.STORAGE);
    this.rip = [buf(RN * RN * 8, U.STORAGE), buf(RN * RN * 8, U.STORAGE)]; this.ripU = [0, 1].map(() => buf(16, U.UNIFORM | U.COPY_DST));
    this.densBuf = buf(DG * DG * 8, U.STORAGE); this.accBuf = buf(DG * DG * 8, U.STORAGE);
    this.svBuf = buf(SV[0] * SV[1] * SV[2] * 4, U.STORAGE); this.glBuf = buf(GV * GV * GV * 12, U.STORAGE);
    this.auxBuf = buf(32768 * 16, U.STORAGE | U.COPY_DST);
    this.samp = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.rep = d.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    const tex = (size, usage, format = HDR, mips = 1) => d.createTexture({ size, format, usage, mipLevelCount: mips, dimension: size.length > 2 ? '3d' : '2d' });
    const TU = GPUTextureUsage, SB = TU.STORAGE_BINDING | TU.TEXTURE_BINDING; this.tex = tex;
    this.field = tex([1024, 1024], SB).createView(); this.mode = tex([1024, 1024], SB).createView(); this.sphT = tex([512, 512], SB).createView();
    this.dens = tex([DG, DG], SB).createView(); this.poolT = tex([128, 128], SB).createView(); this.noise = tex([128, 128, 128], SB, 'rgba8unorm').createView();
    this.shad = tex(SV, SB).createView(); this.glow = [0, 1].map(() => tex([GV, GV, GV], SB).createView()); this.gi = 0;

    // ---- layouts ----
    const ALL = 7, FR = GPUShaderStage.FRAGMENT, CO = GPUShaderStage.COMPUTE, VE = GPUShaderStage.VERTEX;
    const kinds = { u: { buffer: { type: 'uniform' } }, s: { sampler: {} }, t: { texture: {} }, t3: { texture: { viewDimension: '3d' } }, raw: { texture: { sampleType: 'unfilterable-float' } }, z: { texture: { sampleType: 'depth' } }, r: { buffer: { type: 'read-only-storage' } }, w: { buffer: { type: 'storage' } } };
    const BGL = (vis, list) => d.createBindGroupLayout({ entries: Object.entries(list).map(([b, k]) => ({ binding: +b, visibility: vis, ...kinds[k] })) });
    const L = this.L = {
      g0: BGL(ALL, { 0: 'u', 1: 's', 2: 's', 3: 't', 4: 't', 5: 't', 6: 't', 7: 't', 8: 't3', 9: 't3', 10: 't3', 11: 'r', 12: 'r' }), prep: BGL(CO, { 0: 'u', 11: 'r', 12: 'w' }),
      emit: BGL(CO, { 0: 'w', 1: 'w', 2: 'w', 3: 'w', 4: 'w', 5: 'r' }), draw: BGL(VE, { 0: 'r', 1: 'r', 2: 'r', 3: 'r' }), sort: BGL(CO, { 0: 'u', 1: 'r', 2: 'r', 3: 'r', 4: 'w', 5: 'w', 6: 'w', 7: 'w', 8: 'r' }), snap: BGL(CO, { 0: 'u', 1: 'r', 2: 'r', 3: 'w', 4: 'r' }), one: BGL(FR, { 0: 't' }), scen: BGL(FR, { 0: 't', 1: 'raw' }),
      trail: BGL(FR, { 0: 't', 1: 't', 4: 't' }), meter: BGL(CO, { 0: 't', 2: 'w' }), final: BGL(FR, { 0: 't', 1: 't', 3: 'r', 4: 't' }), air: BGL(FR, { 0: 'z' }), seen: BGL(VE, { 0: 'z' }), focus: BGL(CO, { 0: 'z', 1: 'w' }),
      ex: BGL(VE | FR, { 0: 'r', 1: 'r' }), exStep: BGL(CO, { 0: 'r', 1: 'w' }),
    };
    this.PL = (...g) => d.createPipelineLayout({ bindGroupLayouts: g.map(k => L[k]) });

    // ---- pipelines ----
    this.over = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
    const mods = await this._mods({ field: SH.FIELD, ripple: SH.RIPPLE, sphere: SH.SPHERE, update: SH.UPDATE, density: SH.DENSITY, backdrop: SH.BACKDROP, plate: SH.PLATE, draw: CORE.DRAW, post: SH.POST, air: SH.AIR, vol: CORE.VOLUMES, noise: CORE.NOISE, sort: CORE.SORT, snap: CORE.SNAP });
    const C = this.C = (m, entryPoint, layout = 'auto') => d.createComputePipelineAsync({ layout, compute: { module: m, entryPoint } });
    this.depthS = (write, cmp) => ({ format: 'depth32float', depthWriteEnabled: write, depthCompare: cmp });
    const R = this.Rp = (m, vsn, fsn, format, layout, o = {}) => d.createRenderPipelineAsync({
      layout, vertex: { module: m, entryPoint: vsn, constants: o.k }, fragment: { module: m, entryPoint: fsn, constants: o.k, targets: format ? [{ format, blend: o.blend }] : [] }, primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: o.depth,
    });
    const over = this.over, D = this.depthS, dl = this.PL('g0', 'draw'), po = k => this.PL('g0', k), mm = mods;
    const names = {
      bake: C(mm.field, 'bake'), derive: C(mm.field, 'derive'), ripple: C(mm.ripple, 'main'), sphere: C(mm.sphere, 'main'), update: C(mm.update, 'main', this.PL('g0', 'emit')),
      gather: C(mm.density, 'gather'), blur: C(mm.density, 'blur'), pool: C(mm.density, 'pool'), sum: C(mm.vol, 'sum'), wipe: C(mm.vol, 'wipe'), spread: C(mm.vol, 'spread'), noise: C(mm.noise, 'main'),
      count: C(mm.sort, 'count', this.PL('sort')), add: C(mm.sort, 'add', this.PL('sort')), total: C(mm.sort, 'total', this.PL('sort')), deal: C(mm.sort, 'deal', this.PL('sort')), snap: C(mm.snap, 'main', this.PL('snap')),
      meter: C(mm.post, 'meter', po('meter')), focus: C(mm.air, 'focus', po('focus')),
      backdrop: R(mm.backdrop, 'vs', 'fs', HDR, this.PL('g0'), { depth: D(false, 'always') }), plate: R(mm.plate, 'vs', 'fs', HDR, po('one'), { depth: D(true, 'less') }),
      mirror3: R(mm.draw, 'vs', 'fs', HDR, dl, { k: { MIRROR: 1, CLS: 3 }, blend: over, depth: D(false, 'less') }), mirror1: R(mm.draw, 'vs', 'fs', HDR, dl, { k: { MIRROR: 1, CLS: 1 }, blend: over, depth: D(true, 'less') }),
      small: R(mm.draw, 'vs', 'fs', HDR, dl, { k: { CLS: 1 }, blend: over, depth: D(true, 'less') }), gem: R(mm.draw, 'vs', 'gem', HDR, this.PL('g0', 'draw', 'air'), { k: { CLS: 2 }, blend: over, depth: D(true, 'less') }), core: R(mm.draw, 'vs', 'core', null, dl, { k: { CLS: 2, CORE: 1 }, depth: D(true, 'less') }),
      soft: R(mm.draw, 'vs', 'fs', HDR, dl, { k: { CLS: 3 }, blend: over, depth: D(false, 'less') }), star: R(mm.draw, 'vstar', 'fs', HDR, this.PL('g0', 'draw', 'seen'), { k: { CLS: 4 }, blend: add }),
      air: R(mm.air, 'vs', 'fs', HDR, po('air')), trail: R(mm.post, 'vs', 'trail', HDR, po('trail')), first: R(mm.post, 'vs', 'first', HDR, po('one')), down: R(mm.post, 'vs', 'down', HDR, po('one')), up: R(mm.post, 'vs', 'up', HDR, po('one'), { blend: add }), final: R(mm.post, 'vs', 'final_', this.fmt, po('final')),
    };
    this.pl = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, p]) => [k, await p])));

    // plate mesh: rings and spokes, wrapping over a rounded rim
    const NR = 420, NS = 900, idx = new Uint32Array((NR - 1) * NS * 6); let w = 0;
    for (let r = 0; r < NR - 1; r++) for (let s = 0; s < NS; s++) { const a = r * (NS + 1) + s, b = a + NS + 1; idx[w++] = a; idx[w++] = b; idx[w++] = a + 1; idx[w++] = a + 1; idx[w++] = b; idx[w++] = b + 1; }
    this.ibuf = d.createBuffer({ size: idx.byteLength, usage: U.INDEX | U.COPY_DST }); d.queue.writeBuffer(this.ibuf, 0, idx); this.nIdx = idx.length;

    const ent = list => list.map(([binding, r]) => ({ binding, resource: r instanceof GPUBuffer ? { buffer: r } : r }));
    const B = (p, list) => d.createBindGroup({ layout: this.pl[p].getBindGroupLayout(0), entries: ent(list) });          // passes with their own bindings
    const B1 = this.B1 = (l, list) => d.createBindGroup({ layout: L[l], entries: ent(list) }); const G = [0, this.gBuf];
    this.shared = g => [0, 1].map(i => B1('g0', [[0, g], [1, this.samp], [2, this.rep], [3, this.field], [4, this.mode], [5, this.sphT], [6, this.dens], [7, this.poolT], [8, this.noise], [9, this.shad], [10, this.glow[i]], [11, this.earBuf], [12, this.auxBuf]])); this.g0 = this.shared(this.gBuf); this.prepBG = B1('prep', [G, [11, this.earBuf], [12, this.auxBuf]]);
    this.bg = {
      bake: [0, 1].map(i => B('bake', [G, [1, this.mBuf], [2, this.tabBuf], [3, this.rip[i]], [4, this.tmpBuf]])), derive: B('derive', [[4, this.tmpBuf], [5, this.field], [6, this.mode]]),
      ripple: [0, 1].map(i => [0, 1].map(k => B('ripple', [G, [1, this.rip[i]], [2, this.rip[1 - i]], [3, this.ripU[k]]]))), sphere: B('sphere', [[1, this.sBuf], [2, this.dirBuf], [3, this.sphT]]),
      gather: B('gather', [G, [1, this.densBuf], [2, this.accBuf]]), blur: B('blur', [[2, this.accBuf], [3, this.dens]]), pool: B('pool', [[4, this.dens], [5, this.poolT], [6, this.samp]]),
      emit: B1('emit', [[0, this.pBuf], [1, this.qBufP], [2, this.densBuf], [3, this.svBuf], [4, this.glBuf], [5, this.xBuf]]), snap: B1('snap', [G, [1, this.pBuf], [2, this.qBufP], [3, this.xBuf], [4, this.earBuf]]),
      sum: B('sum', [G, [1, this.svBuf], [2, this.shad]]), wipe: B('wipe', [[1, this.svBuf]]), spread: [0, 1].map(i => B('spread', [G, [3, this.glBuf], [4, this.glow[i]], [5, this.glow[1 - i]]])),
    };
    const e = d.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(this.pl.noise); c.setBindGroup(0, B('noise', [[0, this.noise]])); c.dispatchWorkgroups(32, 32, 32); c.end(); d.queue.submit([e.finish()]);
    this.ripI = 0; this.ripAcc = 0; this.worlds = {};
    if (this.timing) { this.qs = d.createQuerySet({ type: 'timestamp', count: 128 }); this.qBuf = buf(1024, U.QUERY_RESOLVE | U.COPY_SRC); this.qRead = buf(1024, U.MAP_READ | U.COPY_DST); }
    this.gpuMs = 0; this.cost = {}; this.scatter(); this.view = new View(this, canvas); this.view2 = null;
  }
  second(canvas) { this.view2?.end(); this.view2 = canvas ? new View(this, canvas) : null; return this.view2; }
  get w() { return this.view.w; } get h() { return this.view.h; } get focus() { return this.view.focus; }
  resize(w, h) { return this.view.resize(w, h); }
  snap() { this.snapNow = true; }
  dissolve() { this.view.keep = true; if (this.view2) this.view2.keep = true; }

  async _mods(src) {
    const out = {}; await Promise.all(Object.entries(src).map(async ([k, code]) => {
      const m = out[k] = this.d.createShaderModule({ code, label: k }), i = await m.getCompilationInfo();
      for (const x of i.messages) if (x.type === 'error') { const s = `${k}:${x.lineNum}:${x.linePos} ${x.message} >> ${code.split('\n')[x.lineNum - 1]?.slice(Math.max(0, x.linePos - 60), x.linePos + 60)}`; this.errors.push(s); console.log('WGSL ' + s); }
    }));
    if (this.errors.length) throw new Error('Shader problem: ' + this.errors[0]); return out;
  }

  // Worlds are compiled the first time they are asked for, or quietly in the background.
  world(w) {
    return this.worlds[w.id] ||= (async () => {
      const src = { ['scene ' + w.id]: scenery(w), ['motion ' + w.id]: motion(w) }; if (w.prep) src['prep ' + w.id] = prep(w); (w.solids || []).forEach((s, i) => { src[`solid ${w.id} ${i}`] = s.code; if (s.step) src[`grow ${w.id} ${i}`] = s.step; });
      const m = await this._mods(src), D = this.depthS, sc = m['scene ' + w.id]; const out = { w }; if (w.build) await w.build();
      const jobs = [hollow(w) ? null : this.Rp(sc, 'vs', 'cone', 'r32float', this.PL('g0')), this.Rp(sc, 'vs', 'fs', HDR, this.PL('g0', 'scen'), { depth: D(true, 'always') }), this.C(m['motion ' + w.id], 'main', this.PL('g0', 'emit'))];
      out.solids = await Promise.all((w.solids || []).map(async (s, i) => {
        const data = s.data ? s.data() : new Float32Array(4), U = GPUBufferUsage, b = this.fill(data, U.STORAGE), st = this.buf(s.state || 16, U.STORAGE | U.COPY_DST), mo = m[`solid ${w.id} ${i}`], lay = this.PL('g0', 'ex'), n = s.count(data);
        return { n, verts: s.verts, bg: this.B1('ex', [[0, b], [1, st]]), draw: await this.Rp(mo, 'vs', 'fs', HDR, lay, { k: { MIRROR: 0 }, blend: this.over, depth: D(true, 'less') }), mirror: s.mirror ? await this.Rp(mo, 'vs', 'fs', HDR, lay, { k: { MIRROR: 1 }, blend: this.over, depth: D(true, 'less') }) : null,
          step: s.step ? await this.C(m[`grow ${w.id} ${i}`], 'main', this.PL('g0', 'exStep')) : null, sbg: s.step ? this.B1('exStep', [[0, b], [1, st]]) : null };
      }));
      [out.cone, out.scene, out.motion] = await Promise.all(jobs); if (w.prep) { out.prep = await this.C(m['prep ' + w.id], 'main', this.PL('prep')); out.prepN = w.prepN || 1; } out.ready = true; return out;
    })().then(o => (this.worlds[w.id].out = o));
  }

  scatter() {                              // start as a loose cloud so the first thing you see is sand settling
    const a = new Float32Array(1 << 18);
    for (let o = 0; o < this.maxParticles * 8; o += a.length) {
      const n = Math.min(a.length, this.maxParticles * 8 - o);
      for (let i = 0; i < n; i += 8) { const t = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * 0.95; a[i] = Math.cos(t) * r; a[i + 1] = 0.2 + Math.random() * 1.3; a[i + 2] = Math.sin(t) * r; a[i + 3] = 0.05; a[i + 4] = a[i + 5] = a[i + 6] = 0; a[i + 7] = 0.4; }
      this.d.queue.writeBuffer(this.pBuf, o * 4, a, 0, n);
    }
  }

  set(name, ...v) { this.g.set(v.length === 1 && v[0].length ? v[0] : v, OFF[name]); }

  frame(dt, count, o) {
    const d = this.d, q = d.queue, b = this.bg, pl = this.pl, W = o.world, gi = this.gi, g0 = this.g0, views = this.view2?.w && o.both !== false ? [this.view, this.view2] : [this.view];
    this.g[OFF.bend + 1] = this.had || 0; this.had = count;       // how many grains were alive last time: any beyond that are new
    this.dt2 = (this.dt2 || 0) + this.g[OFF.time + 1]; this.dt3 = (this.dt3 || 0) + this.g[OFF.clock + 3]; if (views[1]) { const s = views[1].g; s.set(this.g.subarray(OFF.time, OFF.time + 4), OFF.time); s[OFF.time + 1] = this.dt2; s[OFF.bend + 1] = this.g[OFF.bend + 1]; s[OFF.clock + 3] = this.dt3; this.dt2 = 0; this.dt3 = 0; }
    q.writeBuffer(this.gBuf, 0, this.g); if (views[1]) q.writeBuffer(views[1].gBuf, 0, views[1].g); q.writeBuffer(this.mBuf, 0, this.modes); q.writeBuffer(this.sBuf, 0, this.sph); q.writeBuffer(this.earBuf, 0, this.spec); q.writeBuffer(this.earBuf, NB * 4, this.hist);
    const enc = d.createCommandEncoder(); const RD = 1 / 480;
    this.ripAcc = Math.min(this.ripAcc + dt, RD * 10); const steps = Math.floor(this.ripAcc / RD); this.ripAcc -= steps * RD;
    // drops arriving on a frame with no ripple step wait for the next one (the caller keeps them)
    this.dropsUsed = steps > 0;
    q.writeBuffer(this.ripU[0], 0, new Float32Array([RD, o.waveSpeed, o.waveDamp, 1])); q.writeBuffer(this.ripU[1], 0, new Float32Array([RD, o.waveSpeed, o.waveDamp, 0]));
    // timing: the whole frame always, every step of it on test runs
    const ts = this.timing && !this.qBusy, marks = []; let nq = 0; const time = (name, last) => { if (!ts || nq > 124) return {}; if (this.prof) { marks.push([name, nq]); nq += 2; return { timestampWrites: { querySet: this.qs, beginningOfPassWriteIndex: nq - 2, endOfPassWriteIndex: nq - 1 } }; } if (!nq) { nq = 2; return { timestampWrites: { querySet: this.qs, beginningOfPassWriteIndex: 0 } }; } return last ? { timestampWrites: { querySet: this.qs, endOfPassWriteIndex: 1 } } : {}; };
    const lab = (name, f) => { const c = enc.beginComputePass(time(name)); f(c); c.end(); };
    lab('surface', c => {
      if (this.snapNow) { this.snapNow = false; c.setPipeline(pl.snap); c.setBindGroup(0, b.snap); c.dispatchWorkgroups(Math.ceil(count / 256)); }
      if (!W || W.w.pool !== false) {
        c.setPipeline(pl.ripple); for (let i = 0; i < steps; i++) { c.setBindGroup(0, b.ripple[this.ripI][i ? 1 : 0]); c.dispatchWorkgroups(64, 64); this.ripI ^= 1; }
        c.setPipeline(pl.bake); c.setBindGroup(0, b.bake[this.ripI]); c.dispatchWorkgroups(128, 128); c.setPipeline(pl.derive); c.setBindGroup(0, b.derive); c.dispatchWorkgroups(128, 128);
      }
      if (o.sphere) { c.setPipeline(pl.sphere); c.setBindGroup(0, b.sphere); c.dispatchWorkgroups(64, 64); }
      if (W?.prep) { c.setPipeline(W.prep); c.setBindGroup(0, this.prepBG); c.dispatchWorkgroups(W.prepN); }
      if (W) for (const s of W.solids) if (s.step) { c.setPipeline(s.step); c.setBindGroup(0, g0[gi]); c.setBindGroup(1, s.sbg); c.dispatchWorkgroups(Math.ceil(s.n / 64)); }
    });
    lab('motion', c => { c.setPipeline(W ? W.motion : pl.update); c.setBindGroup(0, g0[gi]); c.setBindGroup(1, b.emit); c.dispatchWorkgroups(Math.ceil(count / 256)); });
    lab('volumes', c => {
      if (!W || W.w.dens) { c.setPipeline(pl.gather); c.setBindGroup(0, b.gather); c.dispatchWorkgroups(80, 80); c.setPipeline(pl.blur); c.setBindGroup(0, b.blur); c.dispatchWorkgroups(80, 80); c.setPipeline(pl.pool); c.setBindGroup(0, b.pool); c.dispatchWorkgroups(16, 16); }
      c.setPipeline(pl.sum); c.setBindGroup(0, b.sum); c.dispatchWorkgroups(SV[0] / 8, SV[1] / 8); c.setPipeline(pl.wipe); c.setBindGroup(0, b.wipe); c.dispatchWorkgroups(SV[0] * SV[1] * SV[2] / 64);
      c.setPipeline(pl.spread); c.setBindGroup(0, b.spread[gi]); c.dispatchWorkgroups(GV / 4, GV / 4, GV / 4); this.gi ^= 1;
    });
    const blocks = Math.ceil(count / 256); lab('sort', c => { for (const v of views) { c.setBindGroup(0, v.sortBG); c.setPipeline(pl.count); c.dispatchWorkgroups(blocks); c.setPipeline(pl.add); c.dispatchWorkgroups(Math.ceil(blocks / 256)); c.setPipeline(pl.total); c.dispatchWorkgroups(1); c.setPipeline(pl.deal); c.dispatchWorkgroups(blocks); } });

    const grabs = []; views.forEach((v, n) => { if (n && o.wide) enc.copyBufferToBuffer(views[0].exBuf, 0, v.exBuf, 0, 16); const out = this._look(v, v.g0[this.gi], enc, W, o, time, n === views.length - 1); if (o.grab) { const bpr = Math.ceil(v.w * 4 / 256) * 256, g = d.createBuffer({ size: bpr * v.h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); enc.copyTextureToBuffer({ texture: out }, { buffer: g, bytesPerRow: bpr }, [v.w, v.h]); Object.assign(g, { bpr, w: v.w, h: v.h, grab: o.grab }); grabs.push(g); } });
    if (nq) { enc.resolveQuerySet(this.qs, 0, nq, this.qBuf, 0); enc.copyBufferToBuffer(this.qBuf, 0, this.qRead, 0, nq * 8); }
    const rf = views.filter(v => !v.fBusy); for (const v of rf) enc.copyBufferToBuffer(v.focBuf, 0, v.focRead, 0, 16);
    q.submit([enc.finish()]);
    for (const v of rf) { const at = v.aimed; v.fBusy = true; v.focRead.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(v.focRead.getMappedRange()); v.focus = [a[0], a[1], a[2]]; v.spot = at && a[1] > 0 ? at.eye.map((q, i) => q + at.ray[i] * a[1]) : null; v.focRead.unmap(); v.fBusy = false; }).catch(() => {}); }
    if (nq) {
      this.qBusy = true; this.qRead.mapAsync(GPUMapMode.READ, 0, nq * 8).then(() => {
        const t = new BigInt64Array(this.qRead.getMappedRange(0, nq * 8).slice(0)); this.qRead.unmap(); this.qBusy = false; let ms = Number(t[1] - t[0]) / 1e6;
        if (marks.length) { ms = 0; const sum = {}; for (const [k, i] of marks) { const x = Math.max(0, Number(t[i + 1] - t[i]) / 1e6); sum[k] = (sum[k] || 0) + x; ms += x; } for (const k in sum) this.cost[k] = this.cost[k] === undefined ? sum[k] : this.cost[k] * 0.95 + sum[k] * 0.05; }
        if (ms > 0) { ms = Math.min(ms, 500); this.gpuMs = this.gpuMs ? this.gpuMs * 0.9 + ms * 0.1 : ms; }
      }).catch(() => {});
    }
    return grabs.length ? (grabs.length > 1 ? Promise.all(grabs.map(g => this._png(g))) : this._png(grabs[0])) : null;
  }

  _look(v, G0, enc, W, o, time, last) {        // everything one camera needs
    const b = v.bg, pl = this.pl, lit = Math.min(1, Math.max(0, (this.g[OFF.world + 2] - 0.02) / 0.33));       // leaves and petals join in as the lights come up, so none of them hides the grains flying in
    const pass = (name, view, load, z, zl, end) => enc.beginRenderPass({ colorAttachments: !view ? [] : [{ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] }], depthStencilAttachment: z ? { view: z, depthLoadOp: zl, depthStoreOp: 'store', depthClearValue: 1 } : undefined, ...time(name, end) });
    const full = (name, view, p, g, load = 'clear', end) => { const r = pass(name, view, load, null, null, end); r.setPipeline(typeof p === 'string' ? pl[p] : p); r.setBindGroup(0, G0); if (g) r.setBindGroup(1, g); r.draw(3); r.end(); };
    if (v.clearHist) { for (const h of v.hst) pass('clear', h, 'clear').end(); v.clearHist = false; }
    if (v.keep) { v.keep = false; enc.copyTextureToTexture({ texture: v.hstT[v.hi] }, { texture: v.keepT }, [v.w, v.h]); }
    const grains = (r, p, k) => { r.setPipeline(pl[p]); r.setBindGroup(0, G0); r.setBindGroup(1, v.drawBG); if (p === 'gem') r.setBindGroup(2, v.coreBG); if (p === 'star') r.setBindGroup(2, v.seenBG); r.drawIndirect(v.args, k * 16); };
    let r;
    if (o.mirror) {
      r = pass('mirror', v.reflV[0], 'clear', v.depthM, 'clear');
      if (W) for (const s of W.solids) if (s.mirror) { r.setPipeline(s.mirror); r.setBindGroup(0, G0); r.setBindGroup(1, s.bg); r.draw(s.verts, Math.round(s.n * lit)); }
      grains(r, 'mirror1', 4); grains(r, 'mirror3', 5); r.end(); for (let i = 1; i < v.reflMips; i++) full('mirror', v.reflV[i], 'down', b.reflDown[i - 1]);
    }
    if (W?.cone) full('scenery', v.coneV, W.cone);
    r = pass('core', null, null, v.core, 'clear'); grains(r, 'core', 1); r.end();
    r = pass('scenery', v.scene, 'clear', v.depth, 'clear'); r.setBindGroup(0, G0);
    if (W) { r.setPipeline(W.scene); r.setBindGroup(1, b.scen); r.draw(3); for (const s of W.solids) { r.setPipeline(s.draw); r.setBindGroup(1, s.bg); r.draw(s.verts, Math.round(s.n * lit)); } }
    else { r.setPipeline(pl.backdrop); r.draw(3); r.setPipeline(pl.plate); r.setBindGroup(1, b.plate); r.setIndexBuffer(this.ibuf, 'uint32'); r.drawIndexed(this.nIdx); }
    if (this.prof) { r.end(); r = pass('grains', v.scene, 'load', v.depth, 'load'); }
    ['small', 'gem', 'soft'].forEach((k, i) => grains(r, k, i)); r.end();
    r = pass('stars', v.scene, 'load'); grains(r, 'star', 3); r.end();
    full('air', v.airV, 'air', b.air);
    v.hi ^= 1; const hi = v.hi;
    full('finish', v.hst[hi], 'trail', b.trail[hi]);
    full('finish', v.bl[0], 'first', b.first[hi]); for (let i = 1; i < BLOOM; i++) full('finish', v.bl[i], 'down', b.down[i - 1]);
    const c = enc.beginComputePass(); c.setBindGroup(0, G0); if (!(o.wide && v === this.view2)) { c.setPipeline(pl.meter); c.setBindGroup(1, b.meter); c.dispatchWorkgroups(1); } c.setPipeline(pl.focus); c.setBindGroup(1, b.focus); c.dispatchWorkgroups(1); c.end();
    for (let i = BLOOM - 2; i >= 0; i--) full('finish', v.bl[i], 'up', b.up[i], 'load');
    const out = this.off ? v.off : v.ctx.getCurrentTexture(); full('finish', out.createView(), 'final', b.final[hi], 'clear', last); return out;
  }

  async _png(g) {
    await g.mapAsync(GPUMapMode.READ); const src = new Uint8Array(g.getMappedRange()), w = g.w, h = g.h, out = new Uint8ClampedArray(w * h * 4), bgra = this.fmt === 'bgra8unorm';
    if (g.grab === 'flash') {
      // Hidden tests only. Average final linear RGB on a 96 by 54 grid.
      const lin = this.lin ||= Float32Array.from({ length: 256 }, (_, j) => {
        const v = j / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      });
      const side = w / 96, scale = 65535 / (side * side), rgb = new Uint16Array(96 * 54 * 3);
      for (let y = 0, k = 0; y < h; y += side) for (let x = 0; x < w; x += side) {
        let a = 0, b = 0, c = 0;
        for (let r = y; r < y + side; r++) for (let p = r * g.bpr + x * 4, end = p + side * 4; p < end; p += 4) {
          a += lin[src[p]]; b += lin[src[p+1]]; c += lin[src[p+2]];
        }
        rgb[k++] = Math.round((bgra ? c : a) * scale);
        rgb[k++] = Math.round(b * scale);
        rgb[k++] = Math.round((bgra ? a : c) * scale);
      }
      g.unmap(); g.destroy(); return rgb;
    }
    if (g.grab === 'raw') { const L = new Float32Array(w * h); for (let y = 0, k = 0; y < h; y++) for (let x = 0, s = y * g.bpr; x < w; x++, s += 4) L[k++] = 0.3 * src[s + (bgra ? 2 : 0)] + 0.6 * src[s + 1] + 0.1 * src[s + (bgra ? 0 : 2)]; g.unmap(); g.destroy(); return L; }
    for (let y = 0; y < h; y++) { let s = y * g.bpr, t = y * w * 4; for (let x = 0; x < w; x++, s += 4, t += 4) { out[t] = src[s + (bgra ? 2 : 0)]; out[t + 1] = src[s + 1]; out[t + 2] = src[s + (bgra ? 0 : 2)]; out[t + 3] = 255; } }
    g.unmap(); g.destroy(); const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
    return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  }
}
