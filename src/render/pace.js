// Watches the frame rate and says how much detail to spend. Aims for a full
// frame rate; trades pixels and then detail for it, never motion.
export const LADDER = [[1, 0], [0.86, 0], [0.74, 0], [0.74, 1], [0.62, 1], [0.62, 2], [0.5, 2]]; // [scale, detail to drop]
const LAST = LADDER.length - 1;

export class Pace {
  constructor() { this.reset(); }
  reset() { this.rung = this.floor = 0; this.slow = this.good = 0; this.first = 0; this.capped = false; this.avg = 1 / 60; this.warm = 1.5; this.tries = 2; }
  // Feed it each frame's duration in seconds. True means the rung has changed.
  tick(d) {
    if (this.capped || d > 0.2) return false; if (this.warm > 0) { this.warm -= d; return false; } // shaders are still settling
    this.avg += (d - this.avg) * 0.06; const a = this.avg;
    this.slow = a > 1 / 47 ? this.slow + d : 0; this.good = a < 1 / 57 ? this.good + d : Math.max(0, this.good - d * 2); // one hitch is not a trend
    if (this.slow > 0.7) {
      this.first ||= a;
      // Far fewer pixels and no faster: the display is capped, not us. Give the picture back.
      if (this.rung > 3 && a > this.first * 0.9) { this.capped = true; this.rung = 0; return true; }
      this.slow = this.good = 0; this.avg = 1 / 60; if (this.rung === LAST) return false;
      this.floor = this.rung + 1; this.rung = Math.min(LAST, this.rung + (a > 1 / 36 ? 2 : 1)); return true;
    }
    if (this.good > 14 && this.rung > this.floor) { this.rung--; this.good = 0; return true; }
    if (this.good > 40 && this.floor > 0 && this.tries-- > 0) { this.floor--; this.good = 0; } // a bad patch may have passed
    return false;
  }
}
