import * as THREE from 'three';
import { mat } from '../render/shared.js';

const v3 = (a) => ({ value: new THREE.Vector3(...a) });
// Season pigments, shared by reference between every world material.
export const P = {
  rockA: v3([0, 0, 0]), rockB: v3([0, 0, 0]), mossA: v3([0, 0, 0]), mossB: v3([0, 0, 0]),
  leafA: v3([0, 0, 0]), leafB: v3([0, 0, 0]), pineA: v3([0, 0, 0]), pineB: v3([0, 0, 0]),
  waterA: v3([0, 0, 0]), waterB: v3([0, 0, 0]),
  uSnow: { value: 0 }, uAurora: { value: 0 }, uCloudSea: { value: 0 }, uSunInk: v3([0.85, 0.2, 0.12]), uSunR: { value: 0.1 }, uEclipse: { value: 0 }, uStorm: { value: 0 }, uBolt: { value: 0 },
};

const INST = /* glsl */ `
in vec4 iA, iB;
out vec3 wp, vp, lp; out vec3 wn; out float vz; flat out float seed;
vec3 place(vec3 q){ return rotY(q * iB.xyz, iA.w) + iA.xyz; }
void emit(vec3 p){
  wp = p; vp = p;
#ifdef MIRROR
  vp.y = -p.y;
  vp.x += sin(p.y * .55 + uTime * 1.9 + p.z * .08) * min(1.4, .15 + p.y * .035);
#endif
  vec4 mv = viewMatrix * vec4(vp, 1.);
  vz = -mv.z; seed = iB.w;
  gl_Position = projectionMatrix * mv;
}
`;
const HEAD = /* glsl */ `
in vec3 wp, vp, lp, wn; in float vz; flat in float seed;
// Anything that would come between the viewer and the dragon dissolves first.
#define CLEAR_VIEW { float nf = smoothstep(15., 31., vz); if (nf < 1. && texture(tNoise, gl_FragCoord.xy * .0063 + seed).a * .5 + texture(tNoise, gl_FragCoord.xy * .0011 + seed).r * .5 > nf * 1.05) discard; }
`;

export function rockMaterial(mirror) {
  return mat({
    defines: mirror ? { MIRROR: 1 } : {},
    side: mirror ? THREE.BackSide : THREE.FrontSide,
    uniforms: { rockA: P.rockA, rockB: P.rockB, mossA: P.mossA, mossB: P.mossB, uSnow: P.uSnow },
    vert: INST + /* glsl */ `
void main(){ lp = position; wn = normalize(rotY(normal / max(iB.xyz, vec3(.001)), iA.w)); emit(place(position)); }`,
    frag: HEAD + /* glsl */ `
uniform vec3 rockA, rockB, mossA, mossB; uniform float uSnow;
void main(){
#ifdef MIRROR
  if (wp.y < 0.) discard;
#endif
  vec3 N = normalize(wn), V = normalize(cameraPosition - vp);
  float ndv = abs(dot(N, V));
  // Strokes run down the face: angle around the peak by height, with analytic
  // derivatives so the wrap leaves no seam.
  vec3 gx = dFdx(lp), gy = dFdy(lp);
  float r2 = max(dot(lp.xz, lp.xz), .0004);
  vec2 uv = vec2((lp.x > 0. ? atan(lp.z, lp.x) : atan(-lp.z, -lp.x) + 3.14159265) / 6.2831853, lp.y * .62);
  vec2 du = vec2((lp.x * gx.z - lp.z * gx.x) / r2 / 6.2831853, gx.y * .62), dv = vec2((lp.x * gy.z - lp.z * gy.x) / r2 / 6.2831853, gy.y * .62);
  uv.x += (texture(tNoise, lp.yx * .7 + seed).r - .5) * .035;
  vec4 t = textureGrad(tNoise, uv * 2. + seed * 7.13, du * 2., dv * 2.);
  vec4 f = textureGrad(tNoise, uv * vec2(5., 6.) + seed * 3.7, du * vec2(5., 6.), dv * vec2(5., 6.));
  float li = dot(N, normalize(uSunDir + vec3(.75, .75, .55))) * .5 + .5;
  float up = N.y;

  // Ink: wash on the shaded side, dry vertical strokes, wet silhouette, moss dots.
  float cun = smoothstep(.42, .86, t.b * .42 + f.b * .2 + f.g * .24 + (1. - li) * .42);
  float rim = smoothstep(.6, .06, ndv);
  float wash = (1. - li) * .5 + t.r * .16;
  float dots = smoothstep(.62, .8, f.g + up * .32) * smoothstep(.05, .5, up);
  float tone = wash * .52 + cun * .5 * (.45 + .55 * (1. - li)) + rim * .55 + dots * .55;
  float near = smoothstep(230., 60., vz), foot = smoothstep(.0, .62, lp.y + (t.r - .5) * .3); tone *= mix(foot, .42 + .58 * foot, near);
  tone *= mix(1., .72 + t.r * .5, .8);
  tone *= 1. - uSnow * .75 * smoothstep(.25, .6, up + (f.r - .5) * .4);
  vec3 ink = mix(uPaper, uInk, sat(tone) * .93);

  // Pigment: three soft tones, mineral green on every ledge.
  float ramp = sat(li + (f.b - .5) * .42 + (t.r - .5) * .3);
  float r3 = smoothstep(.24, .42, ramp) * .45 + smoothstep(.55, .72, ramp) * .55;
  float green = smoothstep(.2, .55, up + (f.g - .5) * .55 + (t.r - .5) * .4);
  vec3 rock = mix(rockA, rockB, r3), moss = mix(mossA, mossB, r3);
  vec3 pig = mix(rock, moss, mix(green, smoothstep(.08, .4, up + (f.r - .5) * .5), uSnow));
  pig *= mix(uShade, uKey, smoothstep(.2, .75, ramp));
  pig = mix(pig, pig * vec3(.6, .58, .72), cun * .35);
  float back = pow(max(dot(-V, uSunDir), 0.), 4.);
  pig = scr(pig, uSunCol * smoothstep(.55, .0, ndv) * (.08 + .7 * back));
  // Far feet dissolve in mist; near ones meet the water as wet stone and foam.
  vec3 wet = mix(pig * vec3(.7, .8, .86), vec3(.95, 1., .98), smoothstep(1.9, .7, abs(wp.y) + (f.b - .5) * 2.4) * .75);
  pig = mix(mix(uSkyLow, wet, near), pig, smoothstep(-.02, .4, lp.y + (t.r - .5) * .2));

  float n = paintNoise(wp), fr; float m = paintMask(wp, n, fr);
  outColor = vec4(finish(ink, pig, vp, n, m, fr), vz);
}`,
  });
}

export function treeMaterial(atlas, leafA, leafB, mirror) {
  return mat({
    defines: mirror ? { MIRROR: 1 } : {},
    side: THREE.DoubleSide,
    uniforms: { tLeaf: { value: atlas }, leafA, leafB, uSnow: P.uSnow },
    vert: INST + /* glsl */ `
in vec4 card; out vec2 uvc; out float ao; out float vm, vf; flat out float solid;
uniform sampler2D tNoise;
void main(){
  lp = position;
  vec3 p = place(position);
  float gust = sin(uTime * 1.6 + p.x * .08 + p.z * .11 + iB.w * 9.) * .6 + sin(uTime * 3.7 + p.x * .3) * .25;
  p.xz += uWind * gust * .035 * iB.y * position.y * position.y;
  wn = normalize(rotY(normal, iA.w));
  solid = card.z < 0. ? (card.z < -1.5 ? 2. : 1.) : 0.;
  ao = card.w; uvc = vec2(0.);
  if (solid < .5) {
    float cell = floor(card.z), fr = card.z - cell;
    vec2 c = vec2(fr >= .5 ? 1. : 0., fract(fr * 2.) >= .5 ? 1. : 0.);
    uvc = (vec2(mod(cell, 2.), floor(cell * .5)) + mix(vec2(.03), vec2(.97), c)) * .5;
    vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float fl = 1. + sin(uTime * 2.3 + position.x * 31. + iB.w * 17.) * .05;
    p += (rt * card.x + up * card.y * fl) * iB.y;
  }
  emit(p);
}`,
    frag: HEAD + /* glsl */ `
in vec2 uvc; in float ao, vm, vf; flat in float solid;
uniform sampler2D tLeaf; uniform vec3 leafA, leafB; uniform float uSnow;
void main(){
#ifdef MIRROR
  if (wp.y < 0.) discard;
#endif
  float val = .8;
  if (solid < .5) { vec4 t = texture(tLeaf, uvc); if (t.a < .42) discard; val = t.r; }
  vec3 N = normalize(wn), V = normalize(cameraPosition - vp);
  float li = dot(N, normalize(uSunDir + vec3(.5, .9, .5))) * .5 + .5;
  li = sat(li * .75 + ao * .35 - .12 + (val - .8) * .8);
  float tone = solid > .5 ? .88 : mix(.86, .2, smoothstep(.15, .95, li)) * (.75 + .5 * (1. - val));
  if (solid < .5 && uSnow > .5) tone = mix(.15, .8, smoothstep(.45, .1, li));
  vec3 ink = mix(uPaper, uInk, tone);
  vec3 pig;
  if (solid > 1.5) pig = mix(leafA, leafB, ao);
  else if (solid > .5) pig = vec3(.24, .16, .17) * (.6 + li) + uSunCol * .12;
  else {
    pig = mix(leafA, leafB, smoothstep(.18, .85, li));
    pig *= mix(uShade * 1.15, uKey, smoothstep(.1, .55, li));
    pig = scr(pig, uSunCol * pow(max(dot(-V, uSunDir), 0.), 5.) * .32 * val);
  }
  float n = texture(tNoise, wp.xz * .0031 + wp.yy * vec2(.0023, -.0017)).r, fr;
  float m = paintMask(wp, n, fr);
  outColor = vec4(finish(ink, pig, vp, n, m, fr * .7), vz);
}`,
  });
}

// Built things. Vermilion stays faintly visible even in the forgotten world.
export function propMaterial(mirror) {
  return mat({
    defines: mirror ? { MIRROR: 1 } : {},
    side: mirror ? THREE.BackSide : THREE.FrontSide,
    uniforms: { uSnow: P.uSnow },
    vert: INST + /* glsl */ `
in vec4 color; out vec4 col; in float iC; out float own;
void main(){
  lp = position; col = color; own = iC;
  wn = normalize(rotY(normal / max(iB.xyz, vec3(.001)), iA.w));
  emit(place(position));
}`,
    frag: HEAD + /* glsl */ `
in vec4 col; in float own; uniform float uSnow;
void main(){
#ifdef MIRROR
  if (wp.y < 0.) discard;
#endif
  CLEAR_VIEW
  vec3 N = normalize(wn), V = normalize(cameraPosition - vp);
  vec4 t = texture(tNoise, vec2(wp.x + wp.z, wp.y) * .045 + seed);
  float li = dot(N, normalize(uSunDir + vec3(.7, .8, .6))) * .5 + .5;
  float glow = max(max(col.r, max(col.g, col.b)) - 1., 0.);
  float tone = sat(col.a * (1.18 - li * .5) + (t.b - .5) * .35 + smoothstep(.45, .05, abs(dot(N, V))) * .25);
  vec3 ink = mix(uPaper, uInk, tone);
  float red = smoothstep(.35, .6, col.r - col.g) * step(glow, .01);
  ink = mix(ink, col.rgb * (.55 + .5 * li) , red * .5);
  vec3 pig = col.rgb * mix(uShade * 1.1, uKey, smoothstep(.25, .7, li + (t.b - .5) * .2));
  pig = mix(pig, vec3(.95, .98, 1.04), uSnow * smoothstep(.45, .75, N.y) * step(glow, .01));
  pig = mix(pig, col.rgb, sat(glow * 4.));
  ink = mix(ink, col.rgb, sat(glow * 4.) * mix(.25, 1., uNight));
  pig = max(pig, scr(min(pig, 1.), uSunCol * smoothstep(.5, .0, abs(dot(N, V))) * pow(max(dot(-V, uSunDir), 0.), 4.) * .5));
  float n = paintNoise(wp), fr; float m = max(paintMask(wp, n, fr), smoothstep(n - .12, n + .12, own * 1.3 - .15));
  outColor = vec4(finish(ink, pig, vp, n, m, fr), vz);
}`,
  });
}

export function skyMaterial() {
  return mat({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uSunInk: P.uSunInk, uSunR: P.uSunR, uAurora: P.uAurora, uEclipse: P.uEclipse, uStorm: P.uStorm, uBolt: P.uBolt },
    vert: `out vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    frag: /* glsl */ `
in vec3 d; uniform vec3 uSunInk; uniform float uSunR, uAurora, uEclipse, uStorm, uBolt;
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main(){
  vec3 dir = normalize(d);
  float mk = skyMask(dir);
  vec2 az = vec2(atan(dir.x, -dir.z), dir.y);
  vec3 ink = skyInk(dir), pig = skyPaint(dir);

  // Long brushed clouds.
  vec2 cu = vec2(az.x * .55 + uTime * .0016, az.y * 2.6);
  float c1 = texture(tNoise, cu * vec2(1., .9)).r, c2 = texture(tNoise, cu * vec2(2.3, 2.1) + .37 - uTime * .0011).r;
  float band = smoothstep(.02, .16, dir.y) * smoothstep(.75, .25, dir.y);
  float cl = smoothstep(.5, .78, c1 * .62 + c2 * .42 + uStorm * .16) * band;
  ink = mix(ink, mix(uPaper, uInk, .3), cl * (.3 + uStorm * .4));
  vec3 lit = scr(mix(uSkyHor, vec3(1.), .5), uSunCol * pow(max(dot(dir, uSunDir), 0.), 8.) * .4);
  vec3 cc = mix(lit, mix(uSkyTop, uSkyHor, .35), smoothstep(.45, .8, c2));
  cc = mix(cc, vec3(.12, .2, .3), uStorm * .75);
  pig = mix(pig, cc, cl * mix(.72, .95, uStorm) * (1. - uNight * .6));
  pig = mix(pig, pig * vec3(.3, .38, .5), uStorm * .75 * smoothstep(-.05, .3, dir.y));

  // Stars.
  if (uNight > .01) {
    vec3 g = dir * 95.; vec3 id = floor(g); float h = h31(id);
    vec3 off = vec3(h31(id + 7.), h31(id + 13.), h31(id + 29.)) * .6 + .2;
    float st = smoothstep(.09, .0, length(fract(g) - off)) * step(.86, h) * (.5 + .5 * sin(uTime * 2. + h * 90.));
    st *= smoothstep(.03, .3, dir.y) * uNight;
    ink += (uInk - uPaper) * st * .9; pig += vec3(.8, .9, 1.1) * st * 1.6;
  }
  // Aurora curtains.
  if (uAurora > .01) {
    vec3 a = vec3(0.);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float wv = texture(tNoise, vec2(az.x * .22 + fi * .31 + uTime * .0035, uTime * .004 + fi * .2)).r;
      float y0 = .17 + fi * .1 + (wv - .5) * .55;
      float h = dir.y - y0;
      float ray = texture(tNoise, vec2(az.x * 1.1 + wv * .35 + fi, uTime * .01)).b;
      float s = smoothstep(-.012, .03, h) * exp(-max(h, 0.) * 5.5) * (.35 + ray * 1.1);
      a += mix(vec3(.1, 1., .55), vec3(.55, .25, 1.), sat(h * 4.2 + fi * .12)) * s * .62;
    }
    pig += a * uAurora;
    ink = mix(ink, uInk, dot(a, vec3(.12)) * uAurora);
  }

  // The sun: a vermilion seal on paper, a lantern in the painted world.
  vec3 sr = normalize(cross(uSunDir, vec3(0., 1., 0.))), su = cross(sr, uSunDir);
  vec2 sp = vec2(dot(dir, sr), dot(dir, su)) / uSunR;
  float front = step(0., dot(dir, uSunDir));
  float sd = length(sp);
  float tex = texture(tNoise, sp * .19 + .5).b * .6 + texture(tNoise, sp * .33).g * .4;
  float edgeN = texture(tNoise, vec2(atan(sp.y, sp.x) * .16, .3)).r;
  float disc = smoothstep(1., .965, sd + (edgeN - .5) * .05) * front * mix(smoothstep(-.03, .085, dir.y + (tex - .5) * .05), 1., uNight);
  float dry = smoothstep(.12, .42, tex + (1. - sd) * .35);
  ink = mix(ink, uSunInk, disc * mix(.8, 1., dry) * mix(.93, 1., uNight));
  if (uNight > .01) { float cr = texture(tNoise, sp * .11 + .2).r; ink = mix(ink, uSunInk * mix(.72, 1., smoothstep(.35, .6, cr)), disc * uNight); }
  vec3 sunC = mix(uSunInk * 1.25 + vec3(.28, .1, .02), vec3(1.55, 1.2, .8), smoothstep(1.1, .0, sd) * .55);
  sunC = mix(sunC, vec3(1.25, 1.28, 1.2) * mix(.75, 1., smoothstep(.35, .6, texture(tNoise, sp * .11 + .2).r)), uNight);
  pig = mix(pig, sunC, disc);
  pig = scr(pig, (uSunCol * .7 + .06) * exp(-max(sd - 1., 0.) * 2.2) * (1. - disc) * front);
  vec3 col = mix(ink, pig, mk);

  // Eclipse: the black dragon's sun.
  if (uEclipse > .001) {
    float ed = length(sp - vec2(mix(2.6, 0., uEclipse), mix(.9, 0., uEclipse)));
    float bl = smoothstep(1.02, .97, ed) * front;
    col = mix(col, uInk, bl);
    float cor = exp(-max(sd - 1., 0.) * 5.) * smoothstep(.9, 1., uEclipse) * front * (1. - bl);
    col += vec3(1.4, .35, .12) * cor * (.55 + .45 * texture(tNoise, vec2(atan(sp.y, sp.x) * .8, uTime * .02)).b);
  }
  col += vec3(.7, .85, 1.) * uBolt * (.25 + cl);
  col = mix(skyInk(dir), col, smoothstep(0., .2, uReveal * 1.2 - texture(tNoise, az * .4).r * .8));
  outColor = vec4(col, 2600.);
}`,
  });
}

// One plane is river, lake or sea of cloud. Drawn over mirrored land with a
// constant blend so the depth channel can be overwritten in the same pass.
export function waterMaterial() {
  const m = mat({
    uniforms: { waterA: P.waterA, waterB: P.waterB, uCloudSea: P.uCloudSea, uGloss: { value: 0.36 }, uSunR: P.uSunR, uSnow: P.uSnow },
    vert: /* glsl */ `
out vec3 wp; out float vz; uniform float uCloudSea; uniform sampler2D tNoise;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  if (uCloudSea > .01) {
    float n = texture(tNoise, w.xz * .0011 + uTime * .0012).r * .7 + texture(tNoise, w.xz * .0041 - uTime * .002).r * .3;
    w.y += (n - .5) * 58. * uCloudSea;
  }
  wp = w.xyz; vec4 mv = viewMatrix * w; vz = -mv.z; gl_Position = projectionMatrix * mv;
}`,
    frag: /* glsl */ `
in vec3 wp; in float vz; uniform vec3 waterA, waterB; uniform float uCloudSea, uGloss, uSunR, uSnow;
void main(){
  vec3 V = wp - cameraPosition; float dist = length(V); vec3 dir = V / dist;
  float graz = 1. - abs(dir.y);
  vec2 q = wp.xz;
  // Two sliding ripple fields, flattened with distance.
  float a = texture(tNoise, q * vec2(.011, .021) + vec2(uTime * .012, uTime * .02)).r;
  float b = texture(tNoise, q * vec2(.027, .043) + vec2(-uTime * .02, uTime * .011)).r;
  float rip = a + b - 1.;
  float line = smoothstep(.045, .0, abs(fract((a * 2.2 + b * 1.4) * 2.) - .5) - .012) * smoothstep(420., 40., dist);
  float swash = texture(tNoise, q * .0017 + 4.).r;
  float tone = line * .32 * smoothstep(.4, .7, swash) + smoothstep(.52, .8, swash) * .1;
  tone *= 1. - uSnow * .3;
  vec3 ink = mix(uPaper, uInk, tone);

  vec3 refl = skyPaint(normalize(vec3(dir.x + rip * .12, abs(dir.y) + .06 + rip * .06, dir.z)));
  vec3 pig = mix(waterA, waterB, sat(.25 + rip * .55 + graz * .25));
  pig = mix(pig, refl, pow(graz, 3.) * .62);
  pig += line * .22 * vec3(1., 1., .95);
  // Sun road.
  vec2 sd = normalize(uSunDir.xz), pd = normalize(V.xz);
  float road = smoothstep(.985 - uSunR * .25, 1., dot(sd, pd) + rip * .02);
  float glit = smoothstep(.12, .32, rip * graz) * road;
  pig = scr(pig, (uSunCol + .2) * road * .2) + (uSunCol + .25) * glit * .75;
  ink = mix(ink, vec3(.85, .25, .16), glit * .4 * (1. - uNight)); ink = mix(ink, uInk, glit * .6 * uNight);

  if (uCloudSea > .01) {
    float n1 = texture(tNoise, q * .0011 + uTime * .0012).r, n2 = texture(tNoise, q * .0041 - uTime * .002).r, n3 = texture(tNoise, q * .013 + uTime * .003).r;
    float hgt = n1 * .6 + n2 * .28 + n3 * .12;
    vec2 e = uSunDir.xz * -14.;
    float h2 = texture(tNoise, (q + e) * .0011 + uTime * .0012).r * .6 + texture(tNoise, (q + e) * .0041 - uTime * .002).r * .28 + n3 * .12;
    float li = sat(.5 + (hgt - h2) * 5.5);
    vec3 cp = mix(mix(uSkyTop, waterA, .62), waterB, smoothstep(.2, .8, li * .6 + hgt * .5));
    cp = scr(cp, uSunCol * smoothstep(.5, 1., li) * .2);
    vec3 ci = mix(uPaper, uInk, smoothstep(.62, .2, li) * .34 * smoothstep(.75, .35, hgt));
    pig = mix(pig, cp, uCloudSea); ink = mix(ink, ci, uCloudSea);
  }
  float n = paintNoise(wp), fr; float m = paintMask(wp, n, fr);
  vec3 c = finish(ink, pig, wp, n, m, fr);
  outColor = vec4(c * (1. - uGloss * (1. - uCloudSea)), vz);
}`,
  });
  m.transparent = true;
  m.depthWrite = true;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ConstantColorFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.ZeroFactor;
  m.blendColor = new THREE.Color(0.36, 0.36, 0.36);
  return m;
}
