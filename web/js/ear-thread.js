// Runs the ear on the audio thread and posts what it heard, one small message per 5 ms step.
import { Ear, NB } from './ear.js';
import { FKEYS, EKEYS } from './ear.js';
registerProcessor('ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.ear = new Ear(sampleRate); this.port.onmessage = e => { if (e.data.sens) this.ear.sens = e.data.sens; if (e.data.stop) this.over = true; }; }
  process(inputs) {
    const a = inputs[0]; if (this.over) return false; if (!a || !a[0]) return true;
    this.ear.push(a[0], a[1], a[0].length, ear => { const m = new Float32Array(FKEYS.length + EKEYS.length + 2 * NB); ear.pack(m); this.port.postMessage(m, [m.buffer]); });
    return true;
  }
});
