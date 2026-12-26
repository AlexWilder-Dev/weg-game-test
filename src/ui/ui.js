// Everything written on top of the painting.
import { SEASONS } from '../world/seasons.js';
import { clamp, ease, smooth } from '../core/util.js';
import { Ink, enso, glyph, stroke, svg } from './brush.js';
import { compose } from './scroll.js';

const $ = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const css = (c) => `rgb(${c.map((v) => Math.round(clamp(v) * 255)).join(',')})`;
const NF = new Intl.NumberFormat('en-US');
const store = { get(k, d) { try { const v = localStorage.getItem('enso.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('enso.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
export { store };

export class UI {
  constructor(root) {
    this.root = root; this.on = {}; this.anim = []; this.sc = 0; this.scT = 0; this.touch = matchMedia('(pointer: coarse)').matches;
    this.opt = { music: 0.8, sfx: 0.9, mercy: 1, shake: 1, quality: 'auto', ...store.get('opt', {}) };
    root.innerHTML = `
<div id="hud" class="off"><div id="score" aria-live="off"></div><div id="chain"></div>
  <div id="boss"><div class="bk"></div><div class="bt"><b></b><i></i><div class="seals"></div></div></div>
  <button id="bPause" aria-label="Pause"><span></span><span></span></button><button id="bStill" aria-label="Hold for stillness"><span></span></button></div>
<div id="tip" role="status"></div><div id="pops" aria-hidden="true"></div>
<div id="card" aria-live="polite"><canvas></canvas><div class="ct"><h2></h2><p></p></div></div>
<div id="title" class="off"><div class="col"><canvas id="logo" role="img" aria-label="ENSŌ"></canvas><p class="tag">You are the last brushstroke.</p>
  <button id="begin"><span>${this.touch ? 'Tap' : 'Click'} to begin</span></button>
  <nav aria-label="Begin at a season">${SEASONS.map((s, i) => `<button data-i="${i}" aria-label="Begin at ${s.name}">${svg(s.kanji)}<em>${s.name}</em></button>`).join('')}</nav></div>
  <div id="best"></div><button id="bOpt" class="lnk">Settings</button></div>
<div id="pause" class="sheet off" role="dialog" aria-label="Paused"><div class="pane"><h2>Stillness</h2>
  <div class="row acts"><button data-a="resume" class="big">Continue</button><button data-a="again">Repaint this season</button><button data-a="quit">Return to the title</button></div>
  <div class="opts">
    <label>Music<input type="range" min="0" max="1" step="0.05" data-o="music"></label><label>Sound<input type="range" min="0" max="1" step="0.05" data-o="sfx"></label>
    <fieldset data-o="mercy"><legend>Challenge</legend><button data-v="0">Gentle</button><button data-v="1">Steady</button><button data-v="2">Fierce</button></fieldset>
    <fieldset data-o="shake"><legend>Screen shake</legend><button data-v="0">Off</button><button data-v="1">On</button></fieldset>
    <fieldset data-o="quality"><legend>Detail</legend><button data-v="low">Low</button><button data-v="auto">Auto</button><button data-v="high">High</button></fieldset></div>
  <p class="keys">${this.touch ? 'Drag to lead the dragon. Second finger to dash. Hold the pool for stillness.' : 'Mouse or WASD to lead the dragon. Click or Space to dash. Right-click or Shift for stillness.'}</p></div></div>
<div id="end" class="sheet off" role="dialog" aria-label="Your painting"><div class="wrap"><figure><canvas id="scroll" role="img" aria-label="The painting made from your circles"></canvas></figure>
  <div class="info"><h2>The world is whole</h2><p class="sub"></p><dl></dl><div class="row"><button data-a="save" class="big">Save the painting</button><button data-a="new">Paint again</button></div></div></div></div>`;
    this.e = Object.fromEntries(['hud', 'score', 'chain', 'boss', 'tip', 'pops', 'card', 'title', 'pause', 'end', 'logo', 'begin', 'best', 'bPause', 'bStill', 'bOpt', 'scroll'].map((k) => [k, root.querySelector('#' + k)]));
    this.cardInk = new Ink(this.e.card.querySelector('canvas'), 460, 460); this.logoInk = new Ink(this.e.logo, 1240, 380);
    const C = '#15151a';
    this.logoInk.set((x) => { let p = 20; for (const c of 'ENS') p += glyph(x, c, p, 34, 330, C) + 4; enso(x, p + 168, 196, 122, { color: '#c8301f', seed: 3.3, w: 25, a0: 2.1, turn: 6.05, bristles: 40 }); stroke(x, [[p + 96, 34], [p + 160, 27], [p + 236, 33]], { w: 9, color: C, seed: 2, dry: [0, 0.5] }); }, (u, v) => (u < 0.72 ? u * 0.9 + (v - 0.5) * 0.08 : 0.66 + 0.3 * ((Math.atan2(v - 0.52, (u - 0.853) * 3.2) / 6.283 + 0.17 + 1) % 1)));
    this.bind(); this.sync(); this.palette(SEASONS[0]);
  }
  fire(k, ...a) { this.on[k]?.(...a); }
  bind() {
    const { e } = this;
    e.begin.onclick = () => this.fire('begin', 0); e.title.querySelectorAll('nav button').forEach((b) => (b.onclick = () => this.fire('begin', +b.dataset.i)));
    e.bPause.onclick = () => this.fire('pause'); e.bOpt.onclick = () => this.settings(true);
    const st = (v) => (ev) => { ev.preventDefault(); this.fire('still', v); e.bStill.classList.toggle('on', v); }; e.bStill.addEventListener('pointerdown', st(true)); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) e.bStill.addEventListener(k, st(false));
    e.pause.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.a) return this.fire(b.dataset.a); const f = b.closest('fieldset'); if (f) { const v = b.dataset.v; this.opt[f.dataset.o] = isNaN(+v) ? v : +v; this.sync(); } };
    e.pause.oninput = (ev) => { const o = ev.target.dataset.o; if (o) { this.opt[o] = +ev.target.value; this.sync(); } }; e.end.onclick = (ev) => { const b = ev.target.closest('button'); if (b) this.fire(b.dataset.a, b); };
  }
  sync() { store.set('opt', this.opt); this.e.pause.querySelectorAll('input').forEach((i) => (i.value = this.opt[i.dataset.o])); this.e.pause.querySelectorAll('fieldset').forEach((f) => f.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(this.opt[f.dataset.o]))))); this.fire('options', this.opt); }
  palette(S) { const n = S.night; this.root.style.setProperty('--ink', n ? '#eef0ea' : css(S.ink)); this.root.style.setProperty('--paper', css(S.paper)); this.root.classList.toggle('night', !!n); this.S = S; }
  show(k, v) { this.e[k].classList.toggle('off', !v); }

  // ---------------------------------------------------------------- title
  title(on) {
    this.show('title', on); this.show('hud', !on); if (on) { this.palette(SEASONS[0]); this.tween(1.9, (k) => this.logoInk.paint(k), 0.35); const b = store.get('best', null); this.e.best.innerHTML = b ? `Finest circle ${b.round}% &nbsp;·&nbsp; Best score ${NF.format(b.score)}` : ''; this.boss(null); this.say(''); this.e.score.textContent = ''; this.sc = this.scT = 0; this.chain(0); }
  }
  settings(only) { this.e.pause.classList.toggle('only', !!only); this.e.pause.querySelector('h2').textContent = only ? 'Settings' : 'Stillness'; this.e.pause.querySelector('[data-a=resume]').textContent = only ? 'Done' : 'Continue'; this.show('pause', true); this.e.pause.querySelector('[data-a=resume]').focus({ preventScroll: true }); }

  // ---------------------------------------------------------------- in flight
  card(S, i) { this.palette(S); this.brushCard(S.kanji, S.name, S.line, S.night ? '#eef0ea' : '#16161b', 3.4); this.show('hud', true); this.e.boss.classList.remove('on'); this.idx = i; }
  brushCard(ch, h, p, col, hold = 3) {
    const c = this.e.card; c.querySelector('h2').textContent = h; c.querySelector('p').textContent = p; this.cardInk.set((x) => glyph(x, ch, 22, 14, 416, col)); this.cardInk.paint(0); c.classList.add('on'); this.cardT?.stop();
    this.cardT = this.tween(hold + 1.6, (k, t) => { this.cardInk.paint(smooth(0.05, 1.15, t), smooth(hold, hold + 1.3, t)); if (t > hold) c.classList.remove('on'); });
  }
  boss(info, b) { const e = this.e.boss; if (!info) { e.classList.remove('on'); return; } e.querySelector('.bk').innerHTML = svg(info.kanji); e.querySelector('b').textContent = info.name; e.querySelector('i').textContent = info.sub; e.classList.add('on'); this.brushCard(info.kanji, info.name, info.sub, '#c32a1b', 2.6); }
  tally(left, n) { const s = this.e.boss.querySelector('.seals'); s.innerHTML = Array.from({ length: n }, (_, i) => `<u class="${i < left ? '' : 'x'}"></u>`).join(''); }
  freed(info) { this.e.boss.classList.remove('on'); this.say(info.line, 5.2, 'big'); }
  say(t, s = 4, cls = '') { const e = this.e.tip; clearTimeout(this.sayT); if (!t) { e.className = ''; return; } e.className = ''; void e.offsetWidth; e.textContent = t; e.className = 'on ' + cls; this.sayT = setTimeout(() => (e.className = cls), s * 1000); }
  pop(at, v, cls = '', n = 0, pts = 0) {
    const e = document.createElement('div'); e.className = 'pop ' + cls; if (typeof v === 'number') { const w = cls === 'perfect' ? 'Perfect' : ''; e.innerHTML = `<b>${v}<small>%</small></b>${w ? `<i>${w}</i>` : ''}${n > 1 ? `<em>${n} at once</em>` : ''}<s>+${NF.format(pts)}</s>`; } else e.innerHTML = `<b class="w">${v}</b>`;
    const W = innerWidth, H = innerHeight; e.style.left = clamp(at[0], 90, W - 90) + 'px'; e.style.top = clamp(at[1], 90, H - 120) + 'px'; this.e.pops.append(e); while (this.e.pops.children.length > 5) this.e.pops.firstChild.remove(); setTimeout(() => e.remove(), 1700);
  }
  score(n) { this.scT = n; }
  chain(n) { const e = this.e.chain; e.textContent = n > 1 ? `${n} in a row` : ''; if (n > 1) { e.classList.remove('b'); void e.offsetWidth; e.classList.add('b'); } }
  hurt() { this.root.classList.remove('hurt'); void this.root.offsetWidth; this.root.classList.add('hurt'); }

  // ---------------------------------------------------------------- the end
  results(g) {
    const b = store.get('best', { round: 0, score: 0 }), nb = { round: Math.max(b.round, g.bestRound), score: Math.max(b.score, g.score) }; store.set('best', nb);
    compose(this.e.scroll, g); const f = g.signature?.k ?? 0, L = f >= 97 ? 'Drawn by a master’s hand.' : f >= 92 ? 'A steady hand and a quiet mind.' : f >= 82 ? 'Imperfect, and entirely alive.' : 'Every circle tells the truth about its moment.'; this.e.end.querySelector('.sub').textContent = L;
    const rows = [['Last circle', f + '%'], ['Finest circle', g.bestRound + '%'], ['Spirits remembered', NF.format(g.freedN)], ['Most in one circle', g.bestCount], ['Circles drawn', NF.format(g.circles)], ['Times fallen', g.falls], ['Score', NF.format(g.score)]];
    this.e.end.querySelector('dl').innerHTML = rows.map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join(''); this.show('hud', false); this.palette(SEASONS[4]); this.show('end', true); this.say('');
  }

  // ---------------------------------------------------------------- time
  tween(d, fn, delay = 0) { const a = { t: -delay, d, fn, stop: () => (a.dead = true) }; this.anim.push(a); return a; }
  update(dt) {
    for (const a of this.anim) { a.t += dt; if (a.t >= 0) a.fn(clamp(a.t / a.d), a.t); if (a.t >= a.d) a.dead = true; } this.anim = this.anim.filter((a) => !a.dead);
    if (this.sc !== this.scT) { const d = this.scT - this.sc; this.sc = Math.abs(d) < 12 ? this.scT : this.sc + d * Math.min(1, dt * 7); this.e.score.textContent = NF.format(Math.round(this.sc)); }
  }
}
export { ease };
