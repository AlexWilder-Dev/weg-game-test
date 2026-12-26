// A patient hand: flies circles round whatever is nearest to being encircled.
// Used by the headless playtest. skill 1 never errs; 0.5 is slower to notice,
// slower to turn, wobbles, and dodges about half of what it should.
import { project } from '../src/game/stroke.js';

export function bot(g, skill = 1) {
  let a = 0, c = null, hold = 0, tired = 0, wob = 0; const s1 = skill >= 1;
  const targets = () => {
    const out = [], e = g.eye;
    for (const f of g.foes.list) if (!f.caught && f.g.t > 0.4 && f.z > -110 && f.z < 4 && f.type !== 'thorn' && f.state !== 'dive') { const [x, y, k] = project(f.x, f.y, f.z, e); out.push({ x, y, r: f.r * k, w: 1 }); }
    if (g.boss) for (const n of g.boss.nodes) if (n.alive && !n.closed) { const [x, y, k] = project(n.x, n.y, n.z, e); out.push({ x, y, r: n.r * k, w: 2 }); }
    if (g.guide?.r) out.push({ x: g.guide.x, y: g.guide.y, r: g.guide.r - 2.4, w: 3 }); // the last circle
    return out;
  };
  return (dt) => {
    const T = targets(), h = g.dragon.pos;
    hold -= dt; tired -= dt; wob += dt;
    if (T.length && (!c || hold <= 0)) {
      // Seed on the nearest, then grow the group while one circle can still hold it.
      const max = Math.min(g.by * 0.82, (g.dragon.len * 0.86) / 6.283);
      let best = null;
      for (const s of T) {
        let m = [s], x = s.x, y = s.y, r = Math.max(4.2, s.r + 2.4);
        for (const o of [...T].sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y))) {
          if (o === s) continue; const n = [...m, o], nx = n.reduce((q, t) => q + t.x, 0) / n.length, ny = n.reduce((q, t) => q + t.y, 0) / n.length, nr = Math.max(4.2, ...n.map((t) => Math.hypot(t.x - nx, t.y - ny) + t.r + 1.8));
          if (nr <= max) { m = n; x = nx; y = ny; r = nr; }
        }
        const v = m.reduce((q, t) => q + t.w, 0) - Math.hypot(x - h.x, y - h.y) * 0.03; if (!best || v > best.v) best = { v, x, y, r };
      }
      if (!c || Math.hypot(best.x - c.x, best.y - c.y) > 5) a = Math.atan2(h.y - best.y, h.x - best.x);
      if (s1 || !c || tired <= 0) { c = best; tired = 0.55; } hold = s1 ? 0.22 : 0.3;
    }
    if (!T.length) c = null;
    if (g.input) { /* bot owns the stick */ }
    // Sidestep what is about to land.
    if (s1 || Math.sin(wob * 1.7) > 1 - skill * 2) for (const s of g.foes.shots) if (s.kind === 0 && !s.caught && s.z > -14 && s.z < 1 && Math.hypot(s.x - h.x, s.y - h.y) < 3.4 && g.dashCd <= 0) { g.dash(); break; }
    if (!c) { const n = g.gates.list.find((q) => !q.done); a += dt * 2.2; return n ? [n.x, n.y] : [Math.cos(a) * 9, Math.sin(a * 1.3) * 6]; }
    const w = s1 ? Math.min(7.4, 58 / c.r) : Math.min(5.2, 42 / c.r); a += w * dt; const e = s1 ? 1.16 : 1.2 + 0.16 * Math.sin(wob * 2.3) + 0.1 * Math.sin(a * 2 + wob);
    return [c.x + Math.cos(a) * c.r * e, c.y + Math.sin(a) * c.r * e * (s1 ? 1 : 0.92)];
  };
}
