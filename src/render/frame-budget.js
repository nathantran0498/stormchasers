// Measure actual presentation intervals, including deferred canvas work.
// Require sustained misses before reducing detail and a longer recovery
// window to avoid rebuilding terrain repeatedly near a performance boundary.
const scales = [1, .85, .7, .6];
export class FrameBudget {
  level = 0;
  samples = 0;
  slow = 0;
  elapsed = 0;
  stable = 0;

  get scale() { return scales[this.level]; }

  sample(ms) {
    if (!(ms>0) || ms>250) return false;
    this.elapsed += ms;
    this.samples++;
    if (ms>22) this.slow++;
    if (this.elapsed<2000) return false;
    const missed = this.slow / this.samples;
    const severe = this.elapsed / this.samples > 40;
    this.elapsed = this.samples = this.slow = 0;
    this.stable = missed<.04 && this.level ? this.stable+1 : 0;
    if (missed>.25 && this.level<scales.length-1) {
      // Reserve the last step for sustained sub-25 FPS. A 30 Hz display
      // should not keep reducing resolution while presenting every frame.
      if (this.level === 2 && !severe) return false;
      this.level++;
    }
    else if (this.stable>=6) this.level--;
    else return false;
    this.stable = 0;
    return true;
  }
}
