// The unbroken stroke the whole game rides on: an endless spline, grown ahead of
// the dragon from a heading and an altitude, never crossing itself.
import * as THREE from 'three';
import { clamp, lerp, wrapPi } from '../core/util.js';

export const SEG = 80;

export class Path {
  constructor() {
    this.style = () => ({ yaw: 0, alt: 30 });
    this.reset(new THREE.Vector3(0, 30, 0), 0);
  }

  reset(p, yaw) {
    this.base = 0; // index of nodes[0]
    this.nodes = [];
    const f = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    for (let i = -2; i <= 0; i++) this.nodes.push({ p: p.clone().addScaledVector(f, i * SEG), yaw });
    this.base = -2;
  }

  // Continue from distance s0 with a new style: used when a season turns.
  replan(s0) {
    const k = Math.ceil(s0 / SEG) + 1;
    const n = k - this.base + 1;
    if (this.nodes.length > n) this.nodes.length = n;
  }

  node(k) {
    while (this.base + this.nodes.length <= k) {
      const i = this.base + this.nodes.length;
      const a = this.nodes[this.nodes.length - 1];
      const st = this.style(i * SEG);
      const yaw = a.yaw + clamp(wrapPi(st.yaw - a.yaw), -0.34, 0.34);
      const dy = clamp(st.alt - a.p.y, -SEG * 0.62, SEG * 0.62);
      const h = Math.sqrt(SEG * SEG - dy * dy);
      this.nodes.push({ p: new THREE.Vector3(a.p.x + Math.sin(yaw) * h, a.p.y + dy, a.p.z - Math.cos(yaw) * h), yaw });
    }
    return this.nodes[Math.max(0, k - this.base)];
  }

  trim(s) {
    const k = Math.floor(s / SEG) - 14;
    if (k - this.base > 24) { this.nodes.splice(0, k - this.base); this.base = k; }
  }

  pos(s, out = new THREE.Vector3()) {
    const u = s / SEG, k = Math.floor(u), t = u - k;
    const a = this.node(k - 1).p, b = this.node(k).p, c = this.node(k + 1).p, d = this.node(k + 2).p;
    const t2 = t * t, t3 = t2 * t;
    const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
    return out.set(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3);
  }

  tangent(s, out = new THREE.Vector3()) {
    const u = s / SEG, k = Math.floor(u), t = u - k;
    const a = this.node(k - 1).p, b = this.node(k).p, c = this.node(k + 1).p, d = this.node(k + 2).p;
    const t2 = t * t;
    const w0 = -1.5 * t2 + 2 * t - 0.5, w1 = 4.5 * t2 - 5 * t, w2 = -4.5 * t2 + 4 * t + 0.5, w3 = 1.5 * t2 - t;
    return out.set(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3).normalize();
  }

  yawAt(s) {
    const u = s / SEG, k = Math.floor(u);
    return lerp(this.node(k).yaw, this.node(k + 1).yaw, u - k);
  }

  // Columns: right, up, back. Local space is x right, y up, z towards the camera.
  frame(s, m, bank = 1) {
    const o = this.pos(s, _o), f = this.tangent(s, _f);
    const r = _r.crossVectors(f, _up).normalize();
    const u = _u.crossVectors(r, f);
    const roll = bank * clamp((this.yawAt(s + 70) - this.yawAt(s - 10)) * 0.55, -0.35, 0.35);
    const c = Math.cos(roll), n = Math.sin(roll);
    _r2.copy(r).multiplyScalar(c).addScaledVector(u, -n);
    _u2.copy(u).multiplyScalar(c).addScaledVector(r, n);
    m.makeBasis(_r2, _u2, _b.copy(f).negate());
    m.setPosition(o);
    return m;
  }
}
const _up = new THREE.Vector3(0, 1, 0);
const _o = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3(), _r2 = new THREE.Vector3(), _u2 = new THREE.Vector3();
