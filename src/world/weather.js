// Things the air carries: petals, leaves, snow, rain, waterfalls.
import * as THREE from 'three';
import { mat, preserveDepth } from '../render/shared.js';
import { makeRng } from '../core/util.js';

const KIND = { petal: 0, leaf: 1, maple: 2, snow: 3 };

export class Drift {
  constructor(scene, n) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const r = makeRng(5), a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = r();
    g.setAttribute('seed4', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    this.count = n;
    this.u = { uKind: { value: 0 }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uRain: { value: 0 }, uSize: { value: 0.3 } };
    this.mesh = new THREE.Mesh(g, preserveDepth(mat({
      uniforms: this.u, side: THREE.DoubleSide,
      vert: /* glsl */ `
in vec4 seed4; uniform vec3 uOff, uVel; uniform float uRain, uSize, uKind; out vec2 uv0; out vec3 wp; out float al, sd, shade;
void main(){
  vec3 box = vec3(120., 70., 150.);
  vec3 b = (seed4.xyz - .5) * box + uOff * (.75 + .5 * seed4.w);
  vec3 c = cameraPosition;
  vec3 p = mod(b - c + box * .5, box) - box * .5;
  sd = seed4.w; uv0 = position.xy;
  float t = uTime * (1. + seed4.x) + seed4.y * 40.;
  p += vec3(sin(t * .9), sin(t * .7) * .6, cos(t * .8)) * 1.3 * (1. - uRain);
  float ps = uSize * (.6 + seed4.z * .8);
  vec3 off;
  if (uRain > .5) {
    vec3 v = normalize(uVel); vec3 s = normalize(cross(v, normalize(p)));
    off = v * position.y * 2.6 + s * position.x * .022;
    shade = 1.;
  } else {
    float a = t * 1.7, e = t * 1.1; vec3 q = vec3(position.xy * ps, 0.);
    q.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xy;
    if (uKind < 2.5) { q.yz = mat2(cos(e), -sin(e), sin(e), cos(e)) * q.yz; }
    off = (vec4(q, 0.) * viewMatrix).xyz; shade = .75 + .25 * sin(e * 2.);
  }
  p += c + off; wp = p;
  vec4 mv = viewMatrix * vec4(p, 1.);
  float d = -mv.z; al = smoothstep(2., 9., d) * smoothstep(80., 48., d);
  gl_Position = projectionMatrix * mv;
}`,
      frag: /* glsl */ `
in vec2 uv0; in vec3 wp; in float al, sd, shade; uniform float uKind, uRain; uniform vec3 uA, uB;
void main(){
  vec2 p = uv0; float a;
  if (uRain > .5) a = (1. - abs(p.x)) * (1. - p.y * p.y) * .42;
  else if (uKind < .5) { float r = length(p * vec2(1.25, .8) - vec2(0., .05)); a = smoothstep(.82, .7, r) * (1. - smoothstep(.16, .06, length(p - vec2(0., .95)))); }
  else if (uKind < 1.5) a = smoothstep(.05, -.05, abs(p.x) - .32 * (1. - p.y * p.y));
  else if (uKind < 2.5) { float t = atan(p.y, p.x), r = length(p); a = smoothstep(.05, -.05, r - (.42 + .45 * pow(abs(cos(t * 2.5)), .7))); }
  else a = smoothstep(1., .1, length(p)) * .9;
  if (a < .02) discard;
  float n = paintNoise(wp), fr; float m = max(paintMask(wp, n, fr), .0);
  vec3 pig = mix(uA, uB, sd) * shade + fr * uFrontCol;
  vec3 ink = mix(uInk, uPaper, uKind > 2.5 ? uNight * .1 : .25 + sd * .3);
  outColor = vec4(mix(ink, pig, m), a * al * uReveal);
}`,
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    scene.add(this.mesh);
    this.rain = 0;
    this.wind = new THREE.Vector3(3, -2.4, 5);
  }
  setSeason(S) {
    const u = this.u;
    u.uKind.value = KIND[S.petal];
    u.uSize.value = { petal: 0.3, leaf: 0.34, maple: 0.42, snow: 0.19 }[S.petal];
    u.uA.value.set(...S.leafA); u.uB.value.set(...S.leafB);
    if (S.petal === 'snow') { u.uA.value.set(0.8, 0.9, 1.1); u.uB.value.set(1.1, 1.15, 1.25); }
    this.setRain(false);
  }
  setRain(on) {
    this.rain = on ? 1 : 0;
    this.u.uRain.value = this.rain;
    this.wind.set(on ? 9 : 3, on ? -95 : -2.4, on ? 26 : 5);
    this.u.uVel.value.copy(this.wind);
  }
  update(dt) { this.u.uOff.value.addScaledVector(this.wind, dt); }
}

export class Falls {
  constructor(parent, cap) {
    this.cap = cap; this.n = 0;
    const g = new THREE.InstancedBufferGeometry(), N = 14, pos = [], idx = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= 4; j++) { const v = i / N, u = j / 4 - 0.5; pos.push(u, 1 - v, Math.sqrt(v) * 0.7 + 0.35 * (1 - 4 * u * u)); if (i < N && j < 4) { const a = i * 5 + j; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, preserveDepth(mat({
      side: THREE.DoubleSide,
      vert: /* glsl */ `
in vec4 iA, iB; out vec3 wp; out vec2 q; out float hh;
void main(){ q = vec2(position.x + .5, 1. - position.y); hh = iB.y;
  vec3 p = vec3(position.x * iB.x * (1. + q.y * .55), position.y * iB.y, position.z * 7.);
  wp = rotY(p, iA.w) + iA.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); }`,
      frag: /* glsl */ `
in vec3 wp; in vec2 q; in float hh;
void main(){
  float a = texture(tNoise, vec2(q.x * .32 + wp.x * .01, q.y * hh * .0028 - uTime * .22)).b;
  float b = texture(tNoise, vec2(q.x * .7, q.y * hh * .006 - uTime * .34)).b;
  float e = smoothstep(0., .22, q.x + (a - .5) * .25) * smoothstep(1., .78, q.x + (a - .5) * .25);
  float s = a * .6 + b * .5;
  float al = e * smoothstep(.22, .6, s + .2) * smoothstep(0., .05, q.y);
  float foam = smoothstep(.75, 1., q.y);
  vec3 ink = mix(uPaper, uInk, smoothstep(.62, .3, s) * .22);
  vec3 pig = mix(vec3(.62, .9, .95), vec3(1.05), s + foam * .4);
  float n = paintNoise(wp), fr; float m = paintMask(wp, n, fr);
  outColor = vec4(finish(ink, pig, wp, n, m, fr), al * .96);
}`,
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(o) { if (this.n >= this.cap) return; this.a.array.set(o.slice(0, 4), this.n * 4); this.b.array.set(o.slice(4, 8), this.n * 4); this.n++; }
  end() { this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; }
}
