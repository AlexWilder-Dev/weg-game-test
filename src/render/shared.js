// The painting's shared vocabulary. Every material mixes an ink version and a
// pigment version of itself through one world-space paint mask, then dissolves
// into the same sky function, so mountains melt into paper with no seam.
import * as THREE from 'three';

export const BLOOMS = 8;
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });

export const U = {
  uTime: { value: 0 },
  tNoise: { value: null },
  uPaper: v3(0.94, 0.915, 0.86),
  uInk: v3(0.07, 0.07, 0.085),
  uSkyTop: v3(0.4, 0.7, 0.8),
  uSkyHor: v3(1, 0.85, 0.75),
  uSkyLow: v3(0.95, 0.9, 0.88),
  uSunDir: v3(0, 0.12, -1),
  uSunCol: v3(1, 0.5, 0.3),
  uKey: v3(1, 0.95, 0.85),
  uShade: v3(0.45, 0.55, 0.75),
  uFog: { value: new THREE.Vector4(1 / 620, 1, 2, 46) }, // distance k, mist amount, mist base y, mist height
  uFlow: { value: 0 },
  uSkyFlood: { value: new THREE.Vector4(0, 0.1, -1, 0) }, // centre direction, amount
  uBloom: { value: Array.from({ length: BLOOMS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uFront: { value: new Float32Array(BLOOMS) },
  uFrontCol: v3(1.5, 1.05, 0.45),
  uReveal: { value: 1 },
  uNight: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0) },
};

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
#define BN ${BLOOMS}
uniform float uTime;
uniform sampler2D tNoise;
uniform vec3 uPaper, uInk, uSkyTop, uSkyHor, uSkyLow, uSunDir, uSunCol, uKey, uShade, uFrontCol;
uniform vec4 uFog, uSkyFlood;
uniform vec4 uBloom[BN];
uniform float uFront[BN];
uniform float uFlow, uReveal, uNight;

float sat(float x){ return clamp(x, 0., 1.); }
// Screen blend: light adds without ever clipping, so only true emitters bloom.
vec3 scr(vec3 a, vec3 b){ return 1. - (1. - a) * (1. - clamp(b, 0., 1.)); }

// How much pigment has returned to this point of the world.
float paintMask(vec3 wp, float n, out float front){
  float m = smoothstep(0., .1, uFlow * 1.45 - .2 - n);
  front = 0.;
  for (int i = 0; i < BN; i++) {
    float r = uBloom[i].w;
    if (r <= 0.) continue;
    float w = 5. + r * .05;
    float d = distance(wp, uBloom[i].xyz) - r * (.78 + .44 * n);
    m = max(m, smoothstep(w, -w, d));
    front = max(front, uFront[i] * exp(-d * d / (w * w * 1.6)));
  }
  return m;
}
float paintNoise(vec3 wp){
  return texture(tNoise, wp.xz * .0031 + wp.yy * vec2(.0023, -.0017)).r * .72
       + texture(tNoise, wp.xz * .0127 + wp.yy * vec2(.0101, .0087)).g * .28;
}

float skyMask(vec3 d){
  float n = texture(tNoise, vec2(atan(d.x, -d.z) * .32, d.y * .55)).r;
  float a = acos(clamp(dot(normalize(vec3(d.x, d.y * .7, d.z)), uSkyFlood.xyz), -1., 1.));
  return smoothstep(.16, -.16, a - uSkyFlood.w * 3.6 + (n - .5) * 1.1 + .35);
}
vec3 skyPaint(vec3 d){
  vec3 c = mix(uSkyHor, uSkyTop, smoothstep(-.02, .62, d.y));
  c = mix(c, uSkyLow, smoothstep(.03, -.22, d.y));
  float s = max(dot(d, uSunDir), 0.);
  return scr(c, uSunCol * (pow(s, 5.) * .22 + pow(s, 40.) * .3));
}
vec3 skyInk(vec3 d){
  float g = smoothstep(.0, .9, d.y) * .1;
  float s = max(dot(d, uSunDir), 0.);
  return mix(uPaper * (1. - g), uPaper + (vec3(1.) - uPaper) * .35, pow(s, 6.) * .5 * (1. - uNight));
}
vec3 skyBase(vec3 d){ return mix(skyInk(d), skyPaint(d), skyMask(d)); }

float fogAmount(vec3 wp, float dist, float n){
  float fd = 1. - exp(-pow(dist * uFog.x, 1.4));
  float y = wp.y - uFog.z + (n - .5) * uFog.w * .9;
  float fm = uFog.y * smoothstep(50., 480., dist) * smoothstep(uFog.w, 0., y);
  return 1. - (1. - fd) * (1. - fm);
}

// World surfaces end here: ink or pigment, wave front, blank-paper reveal, mist.
vec3 finish(vec3 ink, vec3 pig, vec3 wp, float n, float mask, float front){
  vec3 v = wp - cameraPosition;
  float dist = length(v);
  vec3 dir = v / dist;
  vec3 c = mix(ink, pig, mask);
  c = scr(c, uFrontCol * front * smoothstep(.2, .8, n) * .55) + uFrontCol * front * smoothstep(.5, .85, n) * .35;
  c = mix(skyInk(dir), c, smoothstep(0., .22, uReveal * 1.25 - n));
  return mix(c, skyBase(dir), fogAmount(wp, dist, n));
}
`;

export const VERT_COMMON = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uWind;
vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
`;

// Alpha in the scene buffer stores view depth for the ink outlines, so blended
// materials must leave it untouched.
export function preserveDepth(m, additive = false) {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

export function mat({ vert, frag, uniforms = {}, defines = {}, ...rest }) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT_COMMON + vert,
    fragmentShader: COMMON + 'layout(location = 0) out vec4 outColor;\n' + frag,
    uniforms: { ...U, ...uniforms },
    defines,
    ...rest,
  });
}
