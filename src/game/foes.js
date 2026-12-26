// The forgotten: ink that has lost the thing it was meant to be.
import * as THREE from 'three';
import { TAU, clamp, damp, ease, hash1, lerp, makeRng, smooth } from '../core/util.js';
import { mat, preserveDepth } from '../render/shared.js';
import { MASK, maskAtlas } from './masks.js';

const rnd = makeRng(777);
export const TYPES = {
  blot: { r: 2.1, hp: 1, mask: MASK.blot, score: 1 },
  fox: { r: 2.1, hp: 1, mask: MASK.fox, score: 2 },
  oni: { r: 2.5, hp: 1, mask: MASK.oni, score: 2, shoot: 'spread' },
  eye: { r: 2.3, hp: 1, mask: MASK.eye, score: 2, shoot: 'aim' },
  noh: { r: 2.3, hp: 1, mask: MASK.noh, score: 2, shoot: 'ring' },
  daruma: { r: 3.4, hp: 3, mask: MASK.daruma, score: 6 },
  eel: { r: 2.3, hp: 1, mask: MASK.eel, score: 5, tail: 12 },
  thorn: { r: 1.9, hp: 1, mask: -1, score: 3 },
};
const CAPB = 170, CAPM = 90, CAPT = 40, CAPS = 260;

class Inst {
  constructor(parent, geo, cap, material, names, order = 0) {
    this.cap = cap; this.n = 0;
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
    this.at = names.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    g.instanceCount = 0; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(...v) { if (this.n >= this.cap) return; const o = this.n * 4; for (let i = 0, k = 0; i < this.at.length; i++) { const a = this.at[i].array; a[o] = v[k++]; a[o + 1] = v[k++]; a[o + 2] = v[k++]; a[o + 3] = v[k++]; } this.n++; }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

const FOG = 'vec3 v = wp - cameraPosition; float dist = length(v); c = mix(c, skyBase(v / dist), fogAmount(wp, dist, .5) * .8);';

export class FoeArt {
  constructor(rail) {
    const atlas = maskAtlas(); this.atlas = atlas;
    this.body = new Inst(rail, new THREE.SphereGeometry(1, 20, 15), CAPB, mat({
      vert: /* glsl */ `
in vec4 iA, iB, iC; out vec3 wp, wn, op; out float vz, tl; out vec4 st; uniform sampler2D tNoise;
void main(){
  vec3 p = position, T = normalize(iB.xyz + 1e-4); st = iC; op = position + iB.w * 9.;
  float n = texture(tNoise, vec2(atan(p.x, p.z) * .16 + iB.w * 3., p.y * .3 - uTime * .22 + iB.w)).r;
  float n2 = texture(tNoise, vec2(p.x * .5 + iB.w * 5., p.y * .5 + p.z * .3 + uTime * .3)).g;
  float bk = smoothstep(-.25, 1., dot(p, T)); tl = bk;
  p *= .9 + (n - .5) * .34;
  p += T * bk * bk * (.55 + n2 * 1.9) * length(iB.xyz);
  p -= T * 0.; p *= mix(vec3(1.), vec3(1.) - abs(T) * 0., bk);
  vec4 w = modelMatrix * vec4(p * iA.w + iA.xyz, 1.); wp = w.xyz; wn = normalize(mat3(modelMatrix) * mix(position, position - T * dot(position, T), bk));
  vec4 mv = viewMatrix * w; vz = -mv.z; gl_Position = projectionMatrix * mv;
}`,
      frag: /* glsl */ `
in vec3 wp, wn, op; in float vz, tl; in vec4 st;
void main(){
  vec3 N = normalize(wn), V = normalize(cameraPosition - wp); float ndv = max(dot(N, V), 0.);
  float n = texture(tNoise, op.xy * .3 + vec2(op.z * .2, uTime * .12)).r, b = texture(tNoise, op.xy * vec2(.5, .22) + op.z * .1).b;
  if (n * .7 + b * .3 < smoothstep(.45, 1.15, tl) * .78) discard;
  if (n > st.z * 1.3) discard;
  vec3 H = normalize(V + vec3(.2, .8, .1));
  vec3 c = uInk * .8; c = mix(c, uPaper, pow(max(dot(N, H), 0.), 26.) * .5 * smoothstep(.35, .6, b));
  c = mix(c, mix(uInk, uPaper, .45), pow(1. - ndv, 3.) * .45);
  c = mix(c, vec3(1.25, .3, .12), st.w * (.35 + .4 * pow(1. - ndv, 2.)));
  c += vec3(1.5, 1.05, .35) * st.y * pow(1. - ndv, 1.6) * 1.1;
  c = mix(c, mix(vec3(1.5, 1.15, .55), vec3(1.9, 1.8, 1.5), n), st.x);
  ${FOG}
  outColor = vec4(c, vz);
}` }), ['iA', 'iB', 'iC']);

    const mg = new THREE.PlaneGeometry(2, 2, 8, 8); { const p = mg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -(x * x + y * y) * 0.22); } mg.computeVertexNormals(); }
    this.mask = new Inst(rail, mg, CAPM, mat({
      side: THREE.DoubleSide, uniforms: { tMask: { value: atlas } },
      vert: /* glsl */ `
in vec4 iA, iB, iC; out vec2 q; out vec3 wp, wn; out float vz; out vec4 st;
void main(){
  vec3 F = normalize(iB.xyz), R = normalize(cross(vec3(0., 1., 0.), F)), Up = cross(F, R);
  float a = sin(uTime * 2.1 + iA.x) * .06; vec2 e = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
  vec3 p = (R * e.x + Up * e.y + F * (position.z + .98)) * iA.w; st = iC;
  float cell = iB.w; q = (vec2(mod(cell, 4.), floor(cell * .25)) + vec2(uv.x, 1. - uv.y) * .97 + .015) * vec2(.25, .5);
  vec4 w = modelMatrix * vec4(iA.xyz + p, 1.); wp = w.xyz; wn = normalize(mat3(modelMatrix) * (R * normal.x + Up * normal.y + F * normal.z));
  vec4 mv = viewMatrix * w; vz = -mv.z; gl_Position = projectionMatrix * mv;
}`,
      frag: /* glsl */ `
in vec2 q; in vec3 wp, wn; in float vz; in vec4 st; uniform sampler2D tMask;
void main(){
  vec4 t = texture(tMask, q); if (t.a < .5) discard;
  float n = texture(tNoise, q * 5.).r; if (n > st.z * 1.3) discard;
  vec3 N = normalize(wn); float li = .72 + .34 * max(dot(N, normalize(vec3(-.35, .75, .2))), 0.);
  vec3 face = mix(uPaper * 1.03, vec3(.93, .9, .82), .35 * (1. - uNight)); vec3 c = face * mix(li, 1., uNight * .6) * (.94 + n * .1);
  c = mix(c, vec3(.86, .16, .09), t.g); c = mix(c, vec3(.96, .7, .25), t.b); c = mix(c, uInk * .85, t.r);
  c = mix(c, vec3(1.35, .28, .12), st.w * .55);
  c += vec3(1.2, .85, .3) * st.y * .3;
  c = mix(c, vec3(1.9, 1.75, 1.3), st.x * .85);
  ${FOG}
  outColor = vec4(c, vz);
}` }), ['iA', 'iB', 'iC'], 1);

    this.thorn = new Inst(rail, thornGeo(), CAPT, mat({
      vert: /* glsl */ `in vec4 iA, iB; out vec3 wp, wn; out float vz, ln, hot;
void main(){ float a = uTime * (1.1 + fract(iB.y) * .8) + iB.y * 20., b = uTime * .7; vec3 p = position; ln = length(p); p *= mix(1., iB.x, smoothstep(.6, .75, ln)); hot = iB.z;
  mat2 A = mat2(cos(a), -sin(a), sin(a), cos(a)), B = mat2(cos(b), -sin(b), sin(b), cos(b)); vec3 n = normal; p.xz = A * p.xz; n.xz = A * n.xz; p.yz = B * p.yz; n.yz = B * n.yz;
  vec4 w = modelMatrix * vec4(p * iA.w + iA.xyz, 1.); wp = w.xyz; wn = normalize(mat3(modelMatrix) * n); vec4 mv = viewMatrix * w; vz = -mv.z; gl_Position = projectionMatrix * mv; }`,
      frag: /* glsl */ `in vec3 wp, wn; in float vz, ln, hot; void main(){ float d = max(dot(normalize(wn), normalize(vec3(.2, .8, .4))), 0.); vec3 c = mix(uInk * .8, uPaper, d * .16);
  c = mix(c, vec3(1.7, .24, .1), smoothstep(.62, 1.35, ln) * (.75 + .25 * sin(uTime * 8.)) + hot); ${FOG} outColor = vec4(c, vz); }` }), ['iA', 'iB']);

    // Sprites: ink shots, golden drops, tally rings, warning marks.
    const sm = preserveDepth(mat({
      vert: /* glsl */ `in vec4 iA, iB; out vec2 q; flat out vec4 b; void main(){ q = position.xy; b = iB; vec4 mv = modelViewMatrix * vec4(iA.xyz, 1.); mv.xy += position.xy * iA.w; gl_Position = projectionMatrix * mv; }`,
      frag: /* glsl */ `
in vec2 q; flat in vec4 b;
void main(){
  float r = length(q), a = atan(q.y, q.x); vec3 c = vec3(0.); float al = 0., add = 0.;
  if (b.x < .5) { // ink shot
    float w = texture(tNoise, vec2(a * .16 + b.y, uTime * .5 + b.y)).r; float core = smoothstep(.5, .42, r + (w - .5) * .16);
    float halo = smoothstep(1., .38, r); vec3 hot = b.z < .5 ? vec3(1.75, .26, .1) : b.z < 1.5 ? vec3(.25, .75, 1.9) : b.z < 2.5 ? vec3(1.9, 1.5, .5) : vec3(1.0, .3, 1.7); c = mix(hot, mix(uInk, hot * 1.2, uNight * .75) * .55, core); al = max(core, halo * halo * .95);
  } else if (b.x < 1.5) { // golden drop
    float core = smoothstep(.44, .34, r); float ray = pow(abs(cos(a * 2. + uTime * 1.5)), 18.) * smoothstep(1., .2, r); c = mix(vec3(1.6, 1.05, .3), vec3(2., 1.85, 1.4), core); al = max(core, exp(-r * 4.2) * .9 + ray * .6); al *= smoothstep(1., .8, r);
  } else if (b.x < 2.5) { // strokes still needed
    float n = b.y; float seg = fract((a / 6.2831853 + .25 + uTime * .06) * n); float on = smoothstep(.0, .05, seg - .07) * smoothstep(.0, .05, .93 - seg);
    float w = texture(tNoise, vec2(a * .5, r)).b; al = smoothstep(.062, .034, abs(r - .88) - .008 + (w - .5) * .04) * on; c = mix(vec3(.88, .16, .08), vec3(1.7, 1.25, .5), b.z);
  } else if (b.x < 3.5) { // about to dive
    float p = b.y; float rr = mix(1., .42, p); al = smoothstep(.06, .02, abs(r - rr)) * p; c = vec3(1.5, .25, .1);
  } else { // soft glow
    al = exp(-r * r * 4.) * b.y * smoothstep(1., .7, r); c = b.w > .5 ? vec3(.2, .7, 1.7) : mix(vec3(1.4, .3, .12), vec3(1.7, 1.3, .6), b.z); add = 1.;
  }
  if (al < .005) discard; outColor = vec4(c * al, al * (1. - add));
}` })); sm.blendSrc = THREE.OneFactor;
    this.spr = new Inst(rail, new THREE.PlaneGeometry(2, 2), CAPS, sm, ['iA', 'iB'], 26);
  }
  begin() { this.body.begin(); this.mask.begin(); this.thorn.begin(); this.spr.begin(); }
  end() { this.body.end(); this.mask.end(); this.thorn.end(); this.spr.end(); }
}
function thornGeo() {
  const pos = [], nor = [], idx = [], sph = new THREE.IcosahedronGeometry(0.6, 1), P = sph.attributes.position;
  for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); const l = 0.6; nor.push(P.getX(i) / l, P.getY(i) / l, P.getZ(i) / l); idx.push(i); }
  const N = 30; for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), u = new THREE.Vector3(0.3, 1, 0.2).cross(d).normalize(), v = u.clone().cross(d), L = 1.25 + 0.3 * hash1(i);
    for (let k = 0; k < 3; k++) { const a0 = (k / 3) * TAU, a1 = ((k + 1) / 3) * TAU, b = pos.length / 3; const p0 = d.clone().multiplyScalar(0.5).addScaledVector(u, Math.cos(a0) * 0.13).addScaledVector(v, Math.sin(a0) * 0.13), p1 = d.clone().multiplyScalar(0.5).addScaledVector(u, Math.cos(a1) * 0.13).addScaledVector(v, Math.sin(a1) * 0.13), t = d.clone().multiplyScalar(L); const n = p1.clone().sub(p0).cross(t.clone().sub(p0)).normalize(); if (n.dot(p0) < 0) n.negate(); for (const p of [p0, p1, t]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); } idx.push(b, b + 1, b + 2, b, b + 2, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// Formations return plane coordinates in units of the playfield (-1..1).
const FORM = {
  still: (g, i) => [g.pts[i][0], g.pts[i][1]],
  ring: (g, i, t) => { const a = g.phase + (i / g.n) * TAU + t * g.spin; return [g.cx + Math.cos(a) * g.R * g.sx + Math.sin(t * 0.7) * g.sway, g.cy + Math.sin(a) * g.R + Math.sin(t * 0.9) * g.sway * 0.5]; },
  line: (g, i, t) => { const u = g.n > 1 ? (i / (g.n - 1)) * 2 - 1 : 0, c = Math.cos(g.phase), s = Math.sin(g.phase); return [g.cx + u * g.R * c * 1.2 + Math.sin(t * 0.8) * g.sway, g.cy + u * g.R * s + Math.sin(t * 1.6 + i * 0.7) * 0.12]; },
  conga: (g, i, t) => { const u = t * g.speed - i * g.gap; return [g.cx + g.dir * (-1.35 + u * 0.62), g.cy + Math.sin(u * g.freq + g.phase) * g.R]; },
  pair: (g, i, t) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), a = t * g.spin + (k / Math.max(1, g.n / 2)) * TAU; return [g.cx + s * g.R + Math.cos(a) * 0.17, g.cy + Math.sin(a) * 0.26]; },
  lissa: (g, i, t) => { const a = t * g.speed + (i / g.n) * TAU; return [g.cx + Math.sin(a * 1.0 + g.phase) * g.R * 1.2, g.cy + Math.sin(a * 2 + g.phase) * g.R * 0.8]; },
};

export class Foes {
  constructor(rail, game) { this.g = game; this.art = new FoeArt(rail); this.list = []; this.groups = []; this.shots = []; this.t = 0; }
  clear() { this.list.length = 0; this.groups.length = 0; this.shots.length = 0; }
  get alive() { let n = 0; for (const f of this.list) if (!f.dead && !f.caught) n++; return n; }
  get busy() { return this.list.length > 0; }

  // Plane coordinates → position at depth z that appears there on screen.
  place(qx, qy, z) { const k = (this.g.camD - z) / this.g.camD; return [qx * this.g.bx * k, 1.5 + (qy * this.g.by - 1.5) * k + 0.5]; }

  group(type, n, form, o = {}) {
    const g = { form, n, t: -(o.delay || 0), cx: 0, cy: 0, R: 0.5, sx: 0.8, spin: 0.6, sway: 0.1, phase: rnd() * TAU, speed: 0.75, gap: 0.22, freq: 3, dir: 1, z: -26, hold: 11, dive: true, ...o };
    if (form === 'conga') { g.hold = o.hold ?? (2.75 / 0.62 + (n - 1) * g.gap) / g.speed; g.dive = o.dive ?? false; }
    this.groups.push(g);
    const types = Array.isArray(type) ? type : Array(n).fill(type);
    for (let i = 0; i < n; i++) this.spawn(types[i % types.length], g, i, o);
    return g;
  }
  spawn(type, g, i, o = {}) {
    const T = TYPES[type];
    const f = { type, T, g, i, x: 0, y: 0, z: -240, px: 0, py: 0, vx: 0, vy: 0, vz: 0, r: T.r * (o.size || 1), hp: o.hp || T.hp, max: o.hp || T.hp, t: 0, p: rnd(), state: 'in', gold: 0, hl: 0, hit: 0, warn: 0, show: 0, fire: rnd.range(1.4, 2.6) + i * 0.25, face: [0, 0, 1], tail: T.tail ? [] : null, side: rnd.sign() };
    this.list.push(f); return f;
  }

  update(dt) {
    const G = this.g, hx = G.dragon.pos.x, hy = G.dragon.pos.y; this.t += dt;
    for (const g of this.groups) g.t += dt;
    for (const f of this.list) {
      const g = f.g; if (g.t < 0) continue;
      f.t += dt; f.px = f.x; f.py = f.y; const pz = f.z;
      f.show = Math.min(1, f.show + dt * 1.6); f.hit = Math.max(0, f.hit - dt * 3.5);
      if (f.caught) {
        // Held inside the circle, trembling, until its note is played.
        const c = f.caught; f.gold = Math.min(1, f.gold + dt * 7);
        f.x = damp(f.x, c.x, 1.4, dt) + (rnd() - 0.5) * 0.3; f.y = damp(f.y, c.y, 1.4, dt) + (rnd() - 0.5) * 0.3; f.z = damp(f.z, Math.max(f.z, -14), 2, dt);
        if (G.clock >= c.at) { f.dead = true; G.freed(f); }
      } else if (f.state === 'in' || f.state === 'hold') {
        const e = ease.outCubic(clamp(f.t / 1.5)), [qx, qy] = FORM[g.form](g, f.i, g.t);
        const z = lerp(-240, g.z + Math.sin(f.t * 0.9 + f.p * 9) * 2.5, e), [x, y] = this.place(qx * lerp(1.5, 1, e), qy * lerp(1.5, 1, e), z);
        f.x = x + Math.sin(f.t * 1.7 + f.p * 20) * 0.7; f.y = y + Math.cos(f.t * 1.4 + f.p * 31) * 0.7; f.z = z;
        if (e >= 1) f.state = 'hold';
        const T = f.T, armed = f.state === 'hold' && G.playing;
        if (T.shoot && armed) { f.fire -= dt * G.aggro; f.warn = smooth(0.55, 0, f.fire); if (f.fire <= 0) { this.shoot(f, T.shoot); f.fire = rnd.range(2.5, 3.6); f.warn = 0; } }
        if (g.t > g.hold + f.i * 0.28) { if (g.dive && f.type !== 'thorn') { f.state = 'warn'; f.wt = 0; } else f.state = 'out'; }
      } else if (f.state === 'warn') {
        f.wt += dt; f.warn = clamp(f.wt / 0.7); f.z -= dt * 4; f.y += dt * 3;
        if (f.wt > 0.75) { f.state = 'dive'; const d = Math.max(0.35, -f.z / 62); f.vx = (hx - f.x) / d; f.vy = (hy - f.y) / d; f.vz = 62; G.cue('dive'); }
      } else if (f.state === 'dive') { f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.warn = 1; } else { f.z += (24 + f.t * 6) * dt; f.y += 8 * dt; f.x += f.side * 9 * dt; }
      if (f.z > G.camD + 6) f.dead = f.missed = true;
      if (f.type === 'thorn' && f.state !== 'in' && !f.caught) { f.spike = 0.72 + 0.38 * smooth(-0.2, 0.5, Math.sin(f.t * 1.9 + f.p * 6)); }

      const idt = 1 / Math.max(dt, 1e-3); f.vxs = damp(f.vxs || 0, (f.x - f.px) * idt, 8, dt); f.vys = damp(f.vys || 0, (f.y - f.py) * idt, 8, dt); f.vzs = damp(f.vzs || 0, (f.z - pz) * idt, 8, dt);
      if (f.tail) { f.tail.unshift([f.x, f.y, f.z]); for (const p of f.tail) p[2] -= dt * 5; if (f.tail.length > 90) f.tail.pop(); }
      // Contact.
      if (!f.caught && !f.dead && Math.abs(f.z) < 3 && G.playing) {
        const d = Math.hypot(f.x - hx, f.y - hy);
        if (d < f.r + 1.1) { if (G.dashing) { if (f.type === 'thorn' || f.hp <= 1) { f.dead = true; G.struck(f); } } else G.hurt(f.x, f.y, f.type); }
      }
    }
    this.list = this.list.filter((f) => !f.dead);
    this.groups = this.groups.filter((g) => this.list.some((f) => f.g === g));

    for (const s of this.shots) {
      s.t += dt; if (s.t < 0) continue;
      if (s.kind === 1) { // gold drifts to the dragon
        const d = Math.hypot(hx - s.x, hy - s.y), pull = smooth(16, 3, d) * 60 + smooth(1.2, 3, s.t) * 16; if (d > 0.01) { s.vx = damp(s.vx, ((hx - s.x) / d) * pull, 5, dt); s.vy = damp(s.vy, ((hy - s.y) / d) * pull, 5, dt); } s.vz = damp(s.vz, clamp(-s.z * 4, -40, 40), 3, dt);
        if (d < 2.6 && Math.abs(s.z) < 6) { s.dead = true; G.drink(s); }
        if (s.t > 9) s.dead = true;
      } else if (s.turn) { s.vx += clamp((hx - s.x) * 0.6, -s.turn, s.turn) * dt; s.vy += clamp((hy - s.y) * 0.6, -s.turn, s.turn) * dt; }
      if (s.caught) { if (G.clock >= s.caught.at) { s.dead = true; G.freedShot(s); } continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.z > G.camD + 2 || s.t > (s.span || 14)) s.dead = true;
      if (s.kind === 0 && !s.dead && s.z > -2.2 && s.z < 2.6 && Math.hypot(s.x - hx, s.y - hy) < s.r * 0.62 + 0.95) {
        if (G.dashing) { s.dead = true; G.struckShot(s); } else if (G.playing) { s.dead = true; G.hurt(s.x, s.y, 'shot'); }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  shoot(f, kind) {
    const G = this.g, h = G.dragon.pos, sp = 27 * G.shotSpeed;
    const aim = (ox, oy, v = sp) => { const dx = h.x + ox - f.x, dy = h.y + oy - f.y, dz = -f.z, l = Math.hypot(dx, dy, dz); this.shot(f.x, f.y, f.z, (dx / l) * v, (dy / l) * v, (dz / l) * v); };
    if (kind === 'aim') aim(0, 0);
    else if (kind === 'spread') for (const a of [-7, 0, 7]) aim(a, 0);
    else if (kind === 'ring') for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + f.t; aim(Math.cos(a) * 9, Math.sin(a) * 9, sp * 0.86); }
    G.cue('shoot', f.x);
  }
  shot(x, y, z, vx, vy, vz, o = {}) { if (this.shots.length < 200) this.shots.push({ x, y, z, vx, vy, vz, t: 0, r: 1.15, kind: 0, p: rnd(), ...o }); }
  drop(x, y, z, n = 1) { for (let i = 0; i < n; i++) this.shots.push({ x, y, z, vx: rnd.range(-16, 16), vy: rnd.range(-6, 18), vz: rnd.range(-6, 6), t: 0, r: 1.0, kind: 1, p: rnd() }); }

  draw() {
    const A = this.art, G = this.g, h = G.dragon.pos; A.begin();
    for (const f of this.list) {
      if (f.g.t < 0) continue;
      const pop = f.gold > 0 ? 1 + Math.sin(f.t * 40) * 0.05 * f.gold : 1, r = f.r * pop * (0.4 + 0.6 * f.show);
      if (f.type === 'thorn') { A.thorn.put(f.x, f.y, f.z, r * 0.95, f.spike ?? 0.8, f.p, f.hit, 0); continue; }
      const l = Math.hypot(f.vxs || 0, f.vys || 0, (f.vzs || 0) + 10), k = clamp(l / 26, 0.35, 1.25);
      const tx = -(f.vxs || 0) / l * k, ty = -(f.vys || 0) / l * k + 0.12, tz = (-((f.vzs || 0) + 10) / l) * k;
      A.body.put(f.x, f.y, f.z, r, tx, ty, tz, f.p, f.gold, f.hl, f.show, Math.max(f.warn, f.hit));
      const fx = (h.x - f.x) * 0.012 + (f.vxs || 0) * 0.012, fy = (h.y - f.y) * 0.01; const m = Math.hypot(fx, fy, 1); f.face[0] = damp(f.face[0], fx / m, 6, 1 / 60); f.face[1] = damp(f.face[1], fy / m, 6, 1 / 60); f.face[2] = 1 / m;
      A.mask.put(f.x, f.y, f.z, r * 0.94, f.face[0], f.face[1], f.face[2], f.T.mask, f.gold, f.hl, f.show, Math.max(f.warn * 0.8, f.hit));
      if (f.max > 1 && !f.caught) A.spr.put(f.x, f.y, f.z + r, r * 1.75, 2, f.hp, f.hl, 0);
      if (f.state === 'warn') A.spr.put(f.x, f.y, f.z + r, r * 2.6, 3, f.warn, 0, 0);
      else if (f.warn > 0.02 && f.T.shoot && f.state === 'hold') A.spr.put(f.x, f.y, f.z + r * 1.4, r * 2.1, 4, f.warn * 0.9, 0, 0);
      if (f.tail) for (let i = 0; i < f.T.tail; i++) { const p = f.tail[Math.min(f.tail.length - 1, (i + 1) * 5)]; if (p) A.body.put(p[0], p[1], p[2], r * lerp(0.86, 0.2, i / f.T.tail), tx * 0.4, ty * 0.4, tz * 0.6, f.p + i * 0.13, f.gold, f.hl * 0.6, f.show, f.hit); }
    }
    for (const s of this.shots) { if (s.t < 0) continue; const k = s.caught ? 1.25 : 1; A.spr.put(s.x, s.y, s.z, (s.kind ? 1.5 : 1.75) * s.r * k * Math.min(1, s.t * 6 + 0.2), s.caught ? 1 : s.kind, s.p, s.tint || 0, 0); }
    G.boss?.sprites?.(A);
    A.end();
  }
}
export { ease, rnd };
