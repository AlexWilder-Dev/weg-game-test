// Floating torii to thread, and the great circle that turns the season.
import * as THREE from 'three';
import { TAU, clamp, lerp } from '../core/util.js';
import { mat, preserveDepth } from '../render/shared.js';
import { propMaterial } from '../world/materials.js';
import { toriiGeo } from '../world/geo.js';
import { KIND, rnd } from './fx.js';

const CAP = 24;
export class Gates {
  constructor(scene, game) {
    this.g = game; this.list = [];
    const src = toriiGeo(), g = new THREE.InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, propMaterial(false)); this.mesh.frustumCulled = false; scene.add(this.mesh);
    // The season portal: a colossal ensō hung in the sky.
    const N = 160, pos = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const t = i / N, a = -Math.PI / 2 - t * TAU * 1.03; for (const e of [-1, 1]) { const w = 0.12 * (0.75 + 0.5 * Math.exp(-(((t - 0.05) * 9) ** 2)) - 0.35 * t), r = 1 + (t - 0.5) * 0.06 + e * w; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); uv.push(t, e); } if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx);
    this.pu = { uK: { value: 0 } };
    this.portal = new THREE.Mesh(pg, preserveDepth(mat({ uniforms: this.pu, side: THREE.DoubleSide, vert: 'out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      frag: /* glsl */ `in vec2 q; uniform float uK; void main(){ if (q.x > uK * 1.05) discard; float br = texture(tNoise, vec2(q.y * .3, q.x * 2.2)).b * .6 + texture(tNoise, vec2(q.y * .8, q.x * 5.)).b * .45; float dry = mix(.05, .75, q.x); float a = smoothstep(dry - .15, dry + .1, br + .3) * (1. - smoothstep(.75, 1., abs(q.y) + (br - .5) * .5)); if (a < .02) discard; outColor = vec4(mix(vec3(1.5, .5, .16), vec3(1.8, 1.35, .6), br), a); }` })));
    this.portal.frustumCulled = false; this.portal.visible = false; this.portal.renderOrder = 8; this.portal.matrixAutoUpdate = false; scene.add(this.portal);
    this.run = 0;
  }
  clear() { this.list.length = 0; this.portal.visible = false; this.door = null; this.run = 0; }
  // n gates ahead along a gentle weave.
  lay(n, { from = 230, gap = 62, amp = 0.55, freq = 0.9, y = 0 } = {}) { const G = this.g, p = rnd() * TAU; for (let i = 0; i < n && this.list.length < CAP; i++) this.list.push({ s: G.s + from + i * gap, x: Math.sin(p + i * freq) * amp * G.bx, y: (y + Math.cos(p * 1.3 + i * freq * 1.3) * amp * 0.6) * G.by, k: 0, done: 0 }); }
  open(then) { const G = this.g; this.door = { s: G.s + 330, then, t: 0 }; this.portal.visible = true; }
  update(dt) {
    const G = this.g, h = G.dragon.pos;
    for (const t of this.list) {
      if (!t.done && G.s >= t.s) {
        t.done = 1; const d = Math.max(Math.abs(h.x - t.x) / 7, Math.abs(h.y - t.y) / 6.4);
        if (d < 1 && G.playing) { t.hit = 1; this.run++; G.score += 60 * Math.min(this.run, 10); G.flow = Math.min(1, G.flow + 0.022); G.dragon.lenTarget = Math.min(150, G.dragon.lenTarget + 1.4); G.meter = Math.min(1, G.meter + 0.06); G.dragon.fire(1); G.audio.cue('gate', this.run); G.pour(t.x, t.y, 10, 90); G.pulseFov = 5; G.ui.score(G.score); G.kickSpeed?.();
          for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; G.particles.put(KIND.spark, t.x + Math.cos(a) * 6, t.y + Math.sin(a) * 6, 0, Math.cos(a) * 9, Math.sin(a) * 9, rnd.range(0, 26), rnd.range(0.3, 0.8), 0.9, [1.6, 0.75, 0.25], { drag: 1 }); } } else this.run = 0;
      }
      if (t.hit) t.k = Math.min(1, t.k + dt * 5);
    }
    this.list = this.list.filter((t) => t.s > G.s - 60);
    if (this.door) { const D = this.door; D.t += dt; this.pu.uK.value = clamp(D.t / 1.6); if (G.s > D.s - 14) { this.door = null; const f = D.then; f(); } }
  }
  draw() {
    const G = this.g, P = G.world.path; let n = 0;
    for (const t of this.list) { P.frame(t.s, _m); _p.set(t.x, t.y - 6.4, 0).applyMatrix4(_m); const e = _m.elements, ya = Math.atan2(e[8], e[10]), pop = Math.min(1, (t.s - G.s < 420 ? 1 : 0) || 1); this.a.array.set([_p.x, _p.y, _p.z, ya], n * 4); this.b.array.set([6.6 * pop, 6.2 * pop, 6.6 * pop, (t.s * 0.013) % 1], n * 4); this.c.array[n] = t.k; n++; }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    if (this.door) { P.frame(this.door.s, _m, 0); const s = 46; _m2.makeScale(s, s, s); this.portal.matrix.copy(_m).multiply(_m2); this.portal.matrixWorldNeedsUpdate = true; } else if (this.portal.visible) this.portal.visible = false;
  }
}
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3();
export { lerp };
