// Tileable noise and paper, painted once on the GPU at boot.
import * as THREE from 'three';

const VERT = `out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const LIB = /* glsl */ `
precision highp float;
in vec2 v; layout(location = 0) out vec4 o;
vec2 h2(vec2 p){
  uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u; uvec2 r = n * uvec2(1597334673u, 3812015801u);
  return vec2(r >> 8) / float(0xffffffu >> 0) * 2. - 1.;
}
float pn(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  float a = dot(h2(mod(i, per)), f);
  float b = dot(h2(mod(i + vec2(1,0), per)), f - vec2(1,0));
  float c = dot(h2(mod(i + vec2(0,1), per)), f - vec2(0,1));
  float d = dot(h2(mod(i + vec2(1,1), per)), f - vec2(1,1));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 uv, vec2 per, int oct, float gain){
  float s = 0., a = 1., t = 0.;
  for (int i = 0; i < 8; i++) { if (i >= oct) break; s += a * pn(uv * per, per); t += a; a *= gain; per *= 2.; }
  return s / t;
}
`;
const NOISE = LIB + /* glsl */ `
void main(){
  vec2 w = vec2(fbm(v, vec2(3.), 3, .5), fbm(v + .37, vec2(3.), 3, .5)) * .09;
  float r = fbm(v + w, vec2(4.), 6, .55) * 1.55 + .5;
  float g = 0., a = 1., t = 0.; vec2 per = vec2(8.);
  for (int i = 0; i < 4; i++) { g += a * (1. - abs(pn((v + w * .4) * per, per)) * 2.2); t += a; a *= .55; per *= 2.; }
  g = clamp((g / t - .42) * 1.9, 0., 1.);
  float b = fbm(v + w * vec2(.05, .6), vec2(56., 3.), 3, .6) * 1.5 + .5;
  float d = fbm(v, vec2(96.), 2, .7) * 1.3 + .5;
  o = clamp(vec4(r, g, b, d), 0., 1.);
}`;
const PAPER = LIB + /* glsl */ `
void main(){
  float f = 0.;
  for (int i = 0; i < 7; i++) {
    float a = float(i) * 2.399; mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
    // Long fibres: stretched noise at integer frequencies so it still tiles.
    vec2 p = i % 2 == 0 ? vec2(5. + float(i) * 2., 46. + float(i) * 7.) : vec2(46. + float(i) * 6., 5. + float(i));
    float s = pn((v + float(i) * .137) * p, p);
    f += smoothstep(.32, .5, abs(s)) * .16;
  }
  float grain = fbm(v, vec2(128.), 2, .8) * .5 + .5;
  float tooth = fbm(v + .5, vec2(40.), 4, .7) * .9 + .5;
  float blot = fbm(v, vec2(3.), 5, .6) * .9 + .5;
  o = vec4(clamp(tooth * .6 + grain * .4 - f * .25, 0., 1.), clamp(blot, 0., 1.), clamp(f, 0., 1.), 1.);
}`;

export function bakeNoise(renderer) {
  const scene = new THREE.Scene();
  const cam = new THREE.Camera();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const bake = (frag, size) => {
    const rt = new THREE.WebGLRenderTarget(size, size, {
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: true, depthBuffer: false, anisotropy: 4,
    });
    mesh.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float; in vec3 position;' + VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    mesh.material.dispose();
    return rt.texture;
  };
  return { noise: bake(NOISE, 512), paper: bake(PAPER, 512) };
}
