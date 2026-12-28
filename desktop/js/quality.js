// One controller per visit. Use real elapsed time even when the animation clock slows.
// Ease the grain count each frame. Resizing costs a new set of render targets, so
// average a short window before changing the pixel budget.
export class Quality {
  constructor(count = 1, scale = 1) {
    this.count = this.goal = count;
    this.scale = scale;
    this.start = this.last = null;
    this.elapsed = this.sum = this.frames = this.spare = 0;
    this.hurt = false;
  }

  frame(now, gpu, changing) {
    const dt = this.last == null ? 0 : (now - this.last) / 1000;
    this.last = now;
    if (this.start == null) this.start = now;
    if (dt <= 0 || dt > 0.5) { this.elapsed = this.sum = this.frames = 0; return; }
    const previous = this.count;
    const ratio = Math.exp(Math.min(dt, 0.03) * 2);
    this.count = Math.min(previous * ratio, Math.max(previous / ratio, this.goal));
    const moving = this.count !== previous;

    this.elapsed += dt;
    this.sum += gpu || dt * 1000;
    this.frames++;
    if (this.elapsed < 0.42 || this.frames < 4) return moving;
    const ms = this.sum / this.frames, interval = this.elapsed;
    this.elapsed = this.sum = this.frames = 0;
    // A browser without GPU timestamps may simply be waiting for the next refresh.
    if (ms < 32 && (changing || now - this.start < 700)) return moving;
    const oldScale = this.scale;
    if (ms > (gpu ? 15 : 21)) {
      this.spare = 0;
      this.hurt = true;
      const factor = Math.max(0.32, Math.min(0.86, 13 / ms));
      if (this.count > 0.32 || ms > 25 || this.scale <= 0.70)
        this.goal = Math.max(0.12, this.count * factor);
      if (ms > 25 || this.count <= 0.32)
        this.scale = Math.max(0.50, this.scale * Math.max(0.90, Math.sqrt(factor)));
    } else if (!this.hurt && ms < (gpu ? 9.4 : 17.4)) {
      this.spare += interval;
      if (this.spare >= 1.2) {
        this.spare = 0;
        if (this.count < 0.5 || this.scale === 1) this.goal = Math.min(1, this.count * 1.14);
        else this.scale = Math.min(1, this.scale * 1.07);
      }
    } else this.spare = 0;
    // Once we have cut quality, hold it for this visit. A later visit can use spare time.
    return moving || this.goal !== this.count || oldScale !== this.scale;
  }
}
