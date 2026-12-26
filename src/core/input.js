// Mouse, touch, keyboard and gamepad, all reduced to: where is the pearl, and
// are you dashing or holding still.
export class Input {
  constructor(el) {
    this.el = el; this.mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'; this.nx = 0; this.ny = 0; this.ax = 0; this.ay = 0; this.dx = 0; this.dy = 0;
    this.dash = false; this.still = false; this.pause = false; this.go = false; this.keys = new Set(); this.touches = new Map(); this.btnStill = false; this.mouseStill = false;
    const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(window, 'pointermove', (e) => { if (e.pointerType === 'touch') return this.drag(e); this.mode = 'mouse'; this.mouse(e); });
    on(el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') { this.mode = 'touch'; this.touches.set(e.pointerId, [e.clientX, e.clientY, performance.now()]); if (this.touches.size > 1) this.dash = true; e.preventDefault(); return; }
      this.mode = 'mouse'; this.mouse(e); if (e.button === 0) this.dash = true; if (e.button === 2) this.mouseStill = true;
    });
    const up = (e) => { if (e.pointerType === 'touch') this.touches.delete(e.pointerId); else if (e.button === 2 || e.type === 'pointercancel') this.mouseStill = false; };
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(window, 'keydown', (e) => {
      if (e.repeat) { if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); return; }
      this.keys.add(e.code);
      if (e.code === 'Space') { this.dash = true; e.preventDefault(); }
      if (/^Arrow/.test(e.code)) e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') this.pause = true;
      if (e.code === 'Enter') this.go = true;
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => { this.keys.clear(); this.touches.clear(); this.mouseStill = false; this.btnStill = false; });
    this.pad = {};
  }
  mouse(e) { const r = this.el.getBoundingClientRect(); this.nx = ((e.clientX - r.left) / r.width) * 2 - 1; this.ny = 1 - ((e.clientY - r.top) / r.height) * 2; }
  drag(e) { const t = this.touches.get(e.pointerId); if (!t) return; if ([...this.touches.keys()][0] === e.pointerId) { this.dx += e.clientX - t[0]; this.dy += e.clientY - t[1]; } t[0] = e.clientX; t[1] = e.clientY; }

  poll() {
    const k = this.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0);
    let x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'), y = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown'), still = k.has('ShiftLeft') || k.has('ShiftRight') || this.mouseStill || this.btnStill;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (l > 0) this.mode = 'keys';
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected) : null;
    if (g) {
      const gx = g.axes[0] || 0, gy = -(g.axes[1] || 0), m = Math.hypot(gx, gy), b = (i) => !!g.buttons[i]?.pressed;
      if (m > 0.18) { const q = Math.min(1, (m - 0.18) / 0.72) / m; x = gx * q; y = gy * q; this.mode = 'pad'; }
      const A = b(0) || b(7), st = b(9); if (A && !this.pad.A) this.dash = this.go = true; if (st && !this.pad.st) this.pause = true; if (b(2) || b(6) || b(5)) still = true; this.pad = { A, st };
    }
    this.ax = x; this.ay = y; this.still = still;
  }
  take(k) { const v = this[k]; this[k] = false; return v; }
}
