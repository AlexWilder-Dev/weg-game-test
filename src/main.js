import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { Input } from './core/input.js';
import { Sound } from './audio/sound.js';
import { clamp, damp } from './core/util.js';

const $ = (id) => document.getElementById(id), canvas = $('c'), load = $('load');
const query = new URLSearchParams(location.search), dev = query.has('dev'); // ?dev steps by hand, ?peek runs live with the game exposed
const say = (t) => { load.classList.add('stop'); load.querySelector('p').textContent = t; };

function probe() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); gl.getExtension('WEBGL_lose_context')?.loseContext();
  const touch = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 900;
  return { soft: !dev && /swiftshader|llvmpipe|software|basic render/i.test(name), mobile: touch && small };
}

async function boot() {
  const hw = probe(); if (!hw) return say('This painting needs WebGL 2. Please try a current version of Chrome, Edge, Firefox or Safari.');
  await Promise.all(['400 40px "Yuji Boku"', '500 20px "Shippori Mincho"', '700 20px "Shippori Mincho"'].map((f) => document.fonts.load(f).catch(() => 0)));
  await new Promise((r) => setTimeout(r, 30));
  const input = new Input(canvas), ui = new UI($('ui')), audio = new Sound();
  const game = new Game({ canvas, ui, audio, input, tier: { mobile: hw.mobile, msaa: hw.soft ? 0 : hw.mobile ? 2 : 4, shafts: !hw.soft } });

  // ---------------------------------------------------------------- resolution
  // Aim for a full frame rate; trade pixels for it, never motion.
  let scale = 1, slow = 0, good = 0, cap = 1;
  const base = () => { const q = ui.opt.quality, d = window.devicePixelRatio || 1, px = innerWidth * innerHeight, most = q === 'high' ? 6e6 : q === 'low' ? 1.1e6 : hw.mobile ? 1.7e6 : 2.9e6, want = q === 'high' ? Math.min(d, 2) : q === 'low' ? 0.8 : Math.min(d, hw.mobile ? 1.6 : 1.5); return hw.soft ? 0.4 : Math.min(want, Math.sqrt(most / px)); };
  const fit = () => { game.resize(innerWidth, innerHeight, base() * scale); dirty = true; };
  let dirty = true, avg = 1 / 60;
  function adapt(d) {
    if (ui.opt.quality === 'high' || hw.soft || d > 0.09) return;
    avg += (d - avg) * 0.06; slow = avg > 1 / 50 ? slow + d : 0; good = avg < 1 / 57 ? good + d : 0;
    if (slow > 0.7 && scale > 0.5) { cap = Math.max(0.5, scale * 0.94); scale = Math.max(0.5, scale * (avg > 1 / 36 ? 0.74 : 0.86)); slow = good = 0; avg = 1 / 60; fit(); } else if (good > 14 && scale < cap - 0.02) { scale = Math.min(cap, scale * 1.08); good = 0; fit(); }
  }

  // ---------------------------------------------------------------- flow of the evening
  let paused = false, ended = false;
  const cursor = () => canvas.classList.toggle('fly', game.mode !== 'title' && !paused && !ended);
  const toTitle = () => { paused = ended = false; audio.hold(false); ui.show('end', false); ui.show('pause', false); game.title(); ui.title(true); audio.title(); cursor(); };
  const begin = (i) => { audio.start(); audio.hold(false); if (game.mode !== 'title') return; ui.title(false); ui.show('pause', false); game.start(i); cursor(); canvas.focus?.(); };
  const pause = (v) => { if (v === paused || game.mode === 'title' || ended) return; paused = v; if (v) { ui.settings(false); audio.hold(true); } else { ui.show('pause', false); audio.hold(false); input.take('dash'); } cursor(); };
  Object.assign(ui.on, {
    begin, pause: () => pause(true), resume: () => (game.mode === 'title' ? ui.show('pause', false) : pause(false)), quit: toTitle, new: toTitle,
    again: () => { const i = game.act; paused = false; ui.show('pause', false); audio.hold(false); game.title(); ui.title(false); game.start(i); cursor(); },
    still: (v) => (input.btnStill = v),
    options: (o) => { game.opts.mercy = o.mercy; game.opts.shake = o.shake; audio.volume(o.music, o.sfx); scale = cap = 1; const p = game.pipe; p.samples = hw.soft ? 0 : o.quality === 'low' ? 0 : hw.mobile ? 2 : 4; p.shafts = !hw.soft && o.quality !== 'low'; fit(); },
    save: (b) => keep(b),
  });
  game.onEnd = () => { ended = true; cursor(); };

  async function keep(b) {
    const cv = ui.e.scroll, name = 'enso-painting.png', blob = await new Promise((r) => cv.toBlob(r, 'image/png')); let ok = false;
    try { const d = await window.claude?.use?.('downloads'); if (d) { await d.save({ filename: name, data: blob }); ok = true; } } catch { /* fall through to a plain link */ }
    if (!ok) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    const t = b.textContent; b.textContent = 'Saved'; setTimeout(() => (b.textContent = t), 1800);
  }

  canvas.tabIndex = -1; canvas.addEventListener('pointerdown', () => { if (game.mode === 'title') begin(0); });
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); audio.hold(true); } else if (!paused) audio.hold(false); });
  addEventListener('blur', () => { if (!dev) pause(true); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); load.classList.remove('gone'); say('The brush slipped. Reload the page to pick it up again.'); });

  function tick(d) {
    if (input.take('pause')) paused ? ui.fire('resume') : game.mode === 'title' ? ui.show('pause', false) : pause(true);
    if (input.take('go')) { if (game.mode === 'title' && ui.e.pause.classList.contains('off') && !/BUTTON|INPUT/.test(document.activeElement?.tagName || '')) begin(0); }
    if (game.mode === 'title' || ended) { input.poll(); input.take('dash'); }
    if (!paused) { const n = clamp(Math.ceil(d / 0.0172), 1, 4); for (let i = 0; i < n; i++) game.step(d / n); }
    ui.update(d);
  }
  ui.fire('options', ui.opt); toTitle();
  if (query.has('peek')) window.__enso = { game, ui, audio, input };

  if (dev) { window.__enso = { game, ui, audio, input, tick, begin, pause, fit, run: (s, f = 60) => { const n = s * f; for (let i = 0; i < n; i++) { tick(1 / f); if (i > n - 90) { game.dragon.skin(game.eye); game.boss?.d?.skin(game.eye); game.flock.update(1 / f, game.dragon, game.time); } } }, draw: () => game.draw(1 / 60) }; load.remove(); window.ready = true; return; }

  let last = performance.now(), shown = false;
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (document.hidden) return;
    const d = clamp(raw, 0.001, 0.07); tick(d); if (!paused || dirty) { game.draw(paused ? 0 : d); dirty = false; } if (!paused) adapt(raw);
    if (!shown) { shown = true; load.classList.add('gone'); setTimeout(() => load.remove(), 1300); }
  }
  requestAnimationFrame((t) => { last = t; frame(t); });
}
boot().catch((e) => { console.error(e); say('Something tore the page. Please reload to try again.'); });
export { damp };
