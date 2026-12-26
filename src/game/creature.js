// Shared material for living things. `uPaint` moves a creature from forgotten
// ink to its true colours; the player's dragon never loses hers.
import * as THREE from 'three';
import { mat } from '../render/shared.js';

export function creatureMaterial(opts = {}) {
  return mat({
    side: opts.side ?? THREE.FrontSide,
    defines: opts.defines || {},
    uniforms: {
      uPaint: { value: 1 }, uGlow: { value: 0 }, uHurt: { value: 0 }, uFade: { value: 1 }, uPaintAt: { value: new THREE.Vector3() }, uPaintR: { value: 400 },
      uFogMul: { value: opts.fog ?? 1 }, ...(opts.uniforms || {}),
    },
    vert: /* glsl */ `
in vec4 color; out vec4 col; out vec3 wp, wn, op; out float vz;
${opts.vhead || ''}
void main(){
  vec3 p = position, nn = normal; col = color; op = position;
  { ${opts.vbody || ''} }
  vec4 w = modelMatrix * vec4(p, 1.);
  wp = w.xyz; wn = normalize(mat3(modelMatrix) * nn);
  vec4 mv = viewMatrix * w; vz = -mv.z; gl_Position = projectionMatrix * mv;
}`,
    frag: /* glsl */ `
in vec4 col; in vec3 wp, wn, op; in float vz;
uniform float uPaint, uGlow, uHurt, uFade, uPaintR, uFogMul; uniform vec3 uPaintAt;
${opts.fhead || ''}
void main(){
  vec3 N = normalize(wn) * (gl_FrontFacing ? 1. : -1.), V = normalize(cameraPosition - wp);
  vec3 base = col.rgb; float tone = col.a, gloss = .35, emit = max(max(base.r, max(base.g, base.b)) - 1., 0.);
  ${opts.fbody || ''}
  vec4 t = texture(tNoise, op.xy * .23 + op.zz * vec2(.17, .29));
  float li = dot(N, normalize(uSunDir * .35 + vec3(.3, .85, .0) + V * .55)) * .5 + .5;
  float ndv = max(dot(N, V), 0.), fres = pow(1. - ndv, 3.);
  // Ink: a wet black body with dry-brush light catching its edges.
  float it = sat(tone * (1.12 - .42 * smoothstep(.45, 1., li)) + (t.b - .5) * .3);
  vec3 ink = mix(uPaper, uInk, it);
  ink = mix(ink, uPaper, fres * .34 * smoothstep(.35, .7, t.b));
  ink = mix(ink, base, sat(emit * 4.));
  vec3 pig = base * mix(uShade * .95, uKey, smoothstep(.18, .72, li + (t.b - .5) * .16));
  vec3 H = normalize(V + normalize(uSunDir + vec3(.2, .9, .1)));
  pig += gloss * pow(max(dot(N, H), 0.), 34.) * vec3(1., .92, .75);
  pig = max(pig, scr(min(pig, 1.), (uSunCol * .55 + .22) * fres * .75));
  pig = mix(pig, base, sat(emit * 4.));
  float n = t.r * .6 + texture(tNoise, op.yz * .11 + .3).r * .4;
  float d = distance(wp, uPaintAt) / uPaintR;
  float pm = smoothstep(.0, .12, uPaint * (1.35 + d) - n * .9 - d - .06);
  vec3 c = mix(ink, pig, pm);
  c += uFrontCol * 1.2 * pm * (1. - pm) * 4. * step(.001, uPaint) * step(uPaint, .999);
  c += base * uGlow;
  c = mix(c, vec3(1.6, 1.5, 1.3), uHurt);
  vec3 v = wp - cameraPosition; float dist = length(v);
  c = mix(c, skyBase(v / dist), fogAmount(wp, dist, t.r) * uFogMul);
  ${opts.ftail || ''}
  if (uFade < .999) { float g = texture(tNoise, gl_FragCoord.xy / 260.).a * .5 + n * .5; if (g > uFade * 1.1) discard; }
  outColor = vec4(c, vz);
}`,
  });
}
