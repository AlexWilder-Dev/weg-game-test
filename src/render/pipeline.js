// Scene → bloom → light shafts → paper composite.
import * as THREE from 'three';
import { U } from './shared.js';
import { bakeNoise } from './noise.js';

const VERT = `precision highp float; in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const HEAD = `precision highp float; in vec2 v; layout(location = 0) out vec4 o;\n`;

const PREFILTER = HEAD + /* glsl */ `
uniform sampler2D t; uniform vec2 px;
vec3 f(vec2 u){ vec3 c = min(texture(t, u).rgb, vec3(12.)); float b = max(c.r, max(c.g, c.b)); return c * smoothstep(.96, 1.7, b); }
void main(){ o = vec4((f(v + px * vec2(-1.,-1.)) + f(v + px * vec2(1.,-1.)) + f(v + px * vec2(-1.,1.)) + f(v + px * vec2(1.,1.))) * .25, 1.); }`;
const DOWN = HEAD + /* glsl */ `
uniform sampler2D t; uniform vec2 px;
void main(){ vec3 c = texture(t, v).rgb * 4.; c += texture(t, v + px * vec2(-1.,-1.)).rgb + texture(t, v + px * vec2(1.,-1.)).rgb + texture(t, v + px * vec2(-1.,1.)).rgb + texture(t, v + px * vec2(1.,1.)).rgb; o = vec4(c / 8., 1.); }`;
const UP = HEAD + /* glsl */ `
uniform sampler2D t; uniform vec2 px; uniform float k;
void main(){
  vec3 c = texture(t, v + px * vec2(-2.,0.)).rgb + texture(t, v + px * vec2(2.,0.)).rgb + texture(t, v + px * vec2(0.,2.)).rgb + texture(t, v + px * vec2(0.,-2.)).rgb;
  c += 2. * (texture(t, v + px * vec2(-1.,1.)).rgb + texture(t, v + px).rgb + texture(t, v + px * vec2(1.,-1.)).rgb + texture(t, v - px).rgb);
  o = vec4(c / 12. * k, 1.); }`;
const SHAFTS = HEAD + /* glsl */ `
uniform sampler2D t; uniform vec2 c; uniform float k;
void main(){
  vec2 d = (c - v) * .045; vec2 p = v; vec3 s = vec3(0.); float w = 1.;
  for (int i = 0; i < 18; i++) { s += texture(t, p).rgb * w; w *= .92; p += d; }
  o = vec4(s * k / 9.5, 1.); }`;

const COMPOSITE = HEAD + /* glsl */ `
uniform sampler2D tScene, tBloom, tShaft, tPaper, tNoise;
uniform vec2 res; uniform float css, uTime, uNight;
uniform vec3 uPaper, uInk;
uniform float edge, bloomK, shaftK, flash, splat, still, rush, vig, gray, fadeIn;
uniform vec3 flashCol;
float inv(vec2 u){ return 1. / max(texture(tScene, u).a, .5); }
void main(){
  vec2 q = v * res / css;
  vec4 pap = texture(tPaper, q / 620.);
  vec4 nz = texture(tNoise, q / 900.);
  // Pigment bleeds a hair along the tooth of the paper.
  vec2 wob = (texture(tPaper, q / 340. + .31).rg - .5) * 2.2 * css / res;
  vec2 u = v + wob;
  vec4 s = texture(tScene, u);
  vec3 c = s.rgb;

  // Speed: radial smear from the vanishing point.
  if (rush > .01) {
    vec2 d = (v - vec2(.5, .52)); float l = dot(d, d);
    vec2 st = -d * rush * .055 * smoothstep(.03, .5, l);
    for (int i = 1; i < 5; i++) c += texture(tScene, u + st * float(i)).rgb;
    c /= 5.;
  }

  // Ink outline from the discontinuity of 1/z, which is flat across planes.
  vec2 px = css / res * mix(.8, 1.7, nz.r);
  float id = 1. / max(s.a, .5);
  float lap = inv(u + vec2(px.x, 0.)) + inv(u - vec2(px.x, 0.)) + inv(u + vec2(0., px.y)) + inv(u - vec2(0., px.y)) - 4. * id;
  float e = smoothstep(.05, .38, -lap / id);
  float far = exp(-s.a * .0042);
  float dry = smoothstep(.12, .5, nz.g + pap.r * .5 - .1);
  c = mix(c, uInk, e * far * edge * dry);

  vec3 bl = texture(tBloom, v).rgb;
  c += bl * bloomK + texture(tShaft, v).rgb * shaftK;

  // Held stillness: the world falls back to line on paper.
  float l = dot(c, vec3(.3, .59, .11));
  vec3 bare = mix(uInk, uPaper, smoothstep(.0, .85, l));
  c = mix(c, bare, still * .82 * (1. - smoothstep(1.1, 1.8, max(c.r, max(c.g, c.b)))));
  c = mix(c, vec3(l), gray);

  // Paper tooth and mottling.
  c *= mix(1., .86 + pap.r * .28, .62);
  c *= mix(1., .93 + pap.g * .14, .5);

  vec2 d = v - .5; d.x *= mix(1., res.x / res.y, .35);
  float vg = dot(d, d);
  c = mix(c, c * mix(vec3(.62, .58, .6), vec3(.35, .38, .55), uNight), smoothstep(.12, .75, vg) * vig);

  // Damage: ink soaks in from the edges of the sheet.
  if (splat > .001) {
    float n = nz.r * .55 + texture(tNoise, q / 330. + 3.1).g * .45;
    float m = smoothstep(.0, .09, splat * 1.15 - (1. - sqrt(vg) * 1.25) * .95 - (n - .5) * .75);
    c = mix(c, uInk * .7, m * .94);
  }
  c = mix(c, flashCol, flash);
  c = mix(uPaper * (.95 + pap.r * .07), c, fadeIn);
  c = c / (1. + max(max(c.r, max(c.g, c.b)) - 1., 0.) * .55);
  o = vec4(c + (nz.a - .5) * .012, 1.);
}`;

class Pass {
  constructor(frag, uniforms) {
    this.u = uniforms;
    this.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  }
}

export class Pipeline {
  constructor(canvas) {
    THREE.ColorManagement.enabled = false;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.info.autoReset = false;
    const { noise, paper } = bakeNoise(r);
    U.tNoise.value = noise;
    this.paper = paper;

    this.tri = new THREE.Scene();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.tri.add(this.quad);
    this.cam = new THREE.Camera();

    this.samples = 4;
    this.shafts = true;
    this.fx = {
      edge: 0.82, bloomK: 0.85, shaftK: 0, flash: 0, splat: 0, still: 0, rush: 0, vig: 0.55, gray: 0, fadeIn: 1,
      flashCol: new THREE.Vector3(1, 1, 1),
    };
    const f = this.fx;
    const cu = { tScene: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tPaper: { value: paper }, tNoise: U.tNoise, res: { value: new THREE.Vector2() }, css: { value: 1 }, uTime: U.uTime, uPaper: U.uPaper, uInk: U.uInk, uNight: U.uNight };
    for (const k in f) cu[k] = { value: f[k] };
    this.pre = new Pass(PREFILTER, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.down = new Pass(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = new Pass(UP, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.m.blending = THREE.CustomBlending;
    this.up.m.blendSrc = THREE.OneFactor; this.up.m.blendDst = THREE.OneFactor;
    this.up.m.transparent = true;
    this.ray = new Pass(SHAFTS, { t: { value: null }, c: { value: new THREE.Vector2(0.5, 0.5) }, k: { value: 1 } });
    this.comp = new Pass(COMPOSITE, cu);
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;
    this.sunUv = new THREE.Vector3();
  }

  setSize(cssW, cssH, ratio) {
    this.cssW = cssW; this.cssH = cssH; this.ratio = ratio;
    const w = Math.max(2, Math.round(cssW * ratio)), h = Math.max(2, Math.round(cssH * ratio));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.w = w; this.h = h;
    this.scene?.dispose();
    this.mips?.forEach((m) => m.dispose());
    this.shaftRt?.dispose();
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true, samples: this.samples });
    this.mips = [];
    for (let i = 0, a = w, b = h; i < 5; i++) {
      a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(a, b, opt));
    }
    this.shaftRt = new THREE.WebGLRenderTarget(this.mips[1].width, this.mips[1].height, opt);
  }

  blit(pass, target) {
    this.quad.material = pass.m;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.tri, this.cam);
  }

  render(scene, camera, target = null) {
    const r = this.renderer, f = this.fx, c = this.comp.u;
    r.info.reset();
    r.setRenderTarget(this.scene);
    r.setClearColor(0xffffff, 1);
    r.clear(true, true, false);
    r.render(scene, camera);

    const m = this.mips;
    this.pre.u.t.value = this.scene.texture;
    this.pre.u.px.value.set(1 / this.w, 1 / this.h);
    this.blit(this.pre, m[0]);
    for (let i = 1; i < m.length; i++) {
      this.down.u.t.value = m[i - 1].texture;
      this.down.u.px.value.set(1 / m[i - 1].width, 1 / m[i - 1].height);
      this.blit(this.down, m[i]);
    }
    const sun = this.sunUv.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    const vis = sun.z < 1 && f.shaftK > 0.01 && this.shafts ? Math.max(0, 1 - Math.max(Math.abs(sun.x), Math.abs(sun.y)) / 1.5) : 0;
    if (vis > 0) {
      this.ray.u.t.value = m[1].texture;
      this.ray.u.c.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
      this.blit(this.ray, this.shaftRt);
    }
    for (let i = m.length - 1; i > 0; i--) {
      this.up.u.t.value = m[i].texture;
      this.up.u.px.value.set(0.5 / m[i].width, 0.5 / m[i].height);
      this.blit(this.up, m[i - 1]);
    }
    for (const k in f) if (k !== 'flashCol') c[k].value = f[k];
    c.shaftK.value = f.shaftK * vis;
    c.tScene.value = this.scene.texture;
    c.tBloom.value = m[0].texture;
    c.tShaft.value = vis > 0 ? this.shaftRt.texture : this.black;
    c.res.value.set(this.w, this.h);
    c.css.value = Math.max(1, this.h / 900);
    this.blit(this.comp, target);
    r.setRenderTarget(null);
  }
}
