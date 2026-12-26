// Everything about the picture: noise texture, sky, fog, materials, final colour pass.
import * as THREE from "three";
import { rnd } from "./world.js";

function noiseTexture(N = 256) {
  const lat = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const h = (a, b) => rnd(((a % p) + p) % p + s * 131, ((b % p) + p) % p + s * 57); const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), e = h(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + e) * f * g; };
  const fb = (x, y, p, o, s) => { let v = 0, a = .5, t = 0; for (let k = 0; k < o; k++) { v += a * lat(x * p / N, y * p / N, p, s + k); t += a; a *= .55; p *= 2; } return v / t; };
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * fb(x, y, 4, 5, 1); d[i + 1] = 255 * fb(x, y, 16, 4, 20); d[i + 2] = 255 * fb(x, y, 48, 2, 40); d[i + 3] = 255 * rnd(x + 9000, y); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const C = h => new THREE.Color(h);
export const G = {
  uN: { value: noiseTexture() }, uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-.2, .17, -1).normalize() }, uFogSun: { value: C(0) },
  uTop: { value: C(0) }, uMid: { value: C(0) }, uHor: { value: C(0) }, uSunCol: { value: C(0) }, uCloudA: { value: C(0) }, uCloudB: { value: C(0) }, uFuji: { value: 1 },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uGrass: { value: C(0) }, uRock: { value: C(0) }, uDeep: { value: C(0) },
  uNight: { value: 0 }, uRain: { value: 0 }, uHead: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, uBoom: { value: new THREE.Vector4() },   // headlights: place and strength, direction; light of an explosion
};
// three palettes: sunset coast, golden valley, city at dusk, then the same places at night
const PAL = [
  { top: "#5b5f9c", mid: "#e58fa8", hor: "#ffc27a", sun: "#ffb45e", sunI: 3.4, ca: "#b56f92", cb: "#ffd79a", fog: "#d99a8c", fs: "#ffc583", fd: .00048, hemi: .75, grass: "#4b4a22", rock: "#7a5a48", deep: "#1d2c40", el: .2, fuji: 1, exp: .95 },
  { top: "#3f6ea8", mid: "#9dbfd8", hor: "#ffe2a8", sun: "#ffd792", sunI: 3.8, ca: "#8fa3b8", cb: "#fff0cf", fog: "#9db3c4", fs: "#ffdf9e", fd: .00046, hemi: .8, grass: "#5f7a2a", rock: "#6d6a66", deep: "#0f3440", el: .3, fuji: 0, exp: .95 },
  { top: "#3a3768", mid: "#a0668e", hor: "#ff9a63", sun: "#ff9152", sunI: 2.1, ca: "#5c4674", cb: "#ff9f7c", fog: "#7d5872", fs: "#ff9a68", fd: .0009, hemi: .55, grass: "#3a3c30", rock: "#4e4a52", deep: "#151a30", el: .13, fuji: 0, exp: 1.12 },
  { top: "#050a22", mid: "#132a63", hor: "#3d5a9c", sun: "#b9ceff", sunI: 1.15, ca: "#0e1734", cb: "#4c64a4", fog: "#1a2b58", fs: "#4d6bb0", fd: .0005, hemi: .75, grass: "#4b4a32", rock: "#6a5f60", deep: "#071022", el: .34, fuji: 1, exp: 1.25 },
  { top: "#04101c", mid: "#0f3a4c", hor: "#2f7a80", sun: "#a8dcff", sunI: .85, ca: "#0b1c2a", cb: "#2f5c6c", fog: "#123340", fs: "#2f6a78", fd: .0007, hemi: .7, grass: "#4c6236", rock: "#626668", deep: "#051820", el: .36, fuji: 0, exp: 1.3 },
  { top: "#0b0620", mid: "#3a1457", hor: "#b03a7c", sun: "#e39cff", sunI: .5, ca: "#1c0f38", cb: "#7a2f74", fog: "#331648", fs: "#a03a80", fd: .0011, hemi: .55, grass: "#3a3c38", rock: "#4e4a58", deep: "#120a26", el: .3, fuji: 0, exp: 1.25 },
].map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" ? C(v) : v])));
export function palette(day, scene, sun, hemi, bolt = 0) {   // bolt: lightning 0…1
  const nn = G.uNight.value, w = [...day.map(x => x * (1 - nn)), ...day.map(x => x * nn)];
  const mix = (t, k) => { t.setRGB(0, 0, 0); PAL.forEach((p, i) => { t.r += p[k].r * w[i]; t.g += p[k].g * w[i]; t.b += p[k].b * w[i]; }); return t; }, num = k => PAL.reduce((s, p, i) => s + p[k] * w[i], 0);
  mix(G.uTop.value, "top"); mix(G.uMid.value, "mid"); mix(G.uHor.value, "hor"); mix(G.uSunCol.value, "sun"); mix(G.uCloudA.value, "ca"); mix(G.uCloudB.value, "cb"); mix(G.uFogSun.value, "fs"); mix(G.uGrass.value, "grass"); mix(G.uRock.value, "rock"); mix(G.uDeep.value, "deep");
  mix(scene.fog.color, "fog"); scene.fog.density = num("fd"); G.uFuji.value = num("fuji"); G.uSunDir.value.set(-.2, num("el"), -1).normalize();
  sun.color.copy(G.uSunCol.value); sun.intensity = num("sunI"); hemi.color.copy(G.uMid.value); hemi.groundColor.copy(scene.fog.color).multiplyScalar(.45); hemi.intensity = num("hemi") * (1 + bolt * 5); if (bolt) for (const k of ["uMid", "uHor", "uCloudA", "uCloudB"]) G[k].value.multiplyScalar(1 + bolt * 2.5); return num("exp");
}

export const SKY = /* glsl */`
uniform sampler2D uN; uniform float uTime, uFuji; uniform vec3 uSunDir, uTop, uMid, uHor, uSunCol, uCloudA, uCloudB;
vec3 sky(vec3 d, float disc) {
  float h = max(d.y, 0.), s = max(dot(d, uSunDir), 0.); vec3 c = mix(uHor, uMid, smoothstep(0., .24, h)); c = mix(c, uTop, smoothstep(.14, .75, h));
  c += uSunCol * (pow(s, 7.) * .22 + pow(s, 80.) * .7);
  vec2 q = d.xz / (h + .13) * .075 + vec2(uTime * .0012, 0.); float n = texture2D(uN, q).r * .62 + texture2D(uN, q * 3.1 + .3).g * .38, cl = smoothstep(.47, .72, n) * smoothstep(.015, .14, d.y);
  c = mix(c, mix(uCloudA, uCloudB, clamp((.68 - n) * 3.2 + pow(s, 5.) * .8, 0., 1.)) * (1. + pow(s, 10.) * 1.1), cl * .82);
  c += uSunCol * disc * smoothstep(.99935, .9998, s) * 14.;
  if (uFuji > .01 && d.z < 0.) {
    float t = (d.x / -d.z - .2) / .5, e = d.y / length(d.xz), r = texture2D(uN, vec2(t * 1.6, e * 2.)).g - .5, p = min(.245 * exp(-abs(t) * 2.5), .205 + r * .008) + r * .006;
    float far = .052 * texture2D(uN, vec2(t * .22 + .2, .37)).r + .016 * texture2D(uN, vec2(t * 1.1, .7)).g;
    float m = smoothstep(p + .0012, p - .0012, e); vec3 rock = mix(uTop * .62, uMid * .55, .5 + r), f = mix(rock, vec3(1., .86, .82) * .8, smoothstep(.118, .15, e + r * .09 - abs(t) * .02));
    c = mix(c, mix(f, uHor, clamp(.72 - e * 3., .12, .8)), m * uFuji); c = mix(c, mix(uTop * .5, uHor, .52), smoothstep(far + .001, far - .001, e) * uFuji);
  }
  return c;
}`;
export const skyMaterial = () => new THREE.ShaderMaterial({ uniforms: G, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
  fragmentShader: SKY + `varying vec3 vD; uniform float uNight; void main(){ vec3 d = normalize(vD), c = sky(d, 1.); if (uNight > .01 && d.y > .02) { vec3 q = d * 170., i = floor(q), f = fract(q) - .5; float r = fract(sin(dot(i, vec3(12.99, 78.23, 37.72))) * 43758.5); c += uNight * step(.985, r) * smoothstep(.34, .05, length(f)) * vec3(.8, .9, 1.) * (r - .98) * 90. * smoothstep(.02, .3, d.y) * max(0., 1. - dot(c, vec3(1.6))); } gl_FragColor = vec4(c, 1.); }` });

// Fog that glows towards the sun and thins out with height; replaces the stock three.js fog in every material
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: `#ifdef USE_FOG\n varying vec3 vFogW;\n#endif`,
  fog_vertex: `#ifdef USE_FOG\n vFogW = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif`,
  fog_pars_fragment: `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogW; uniform vec3 uFogSun;\n#ifndef HAS_SUN\n uniform vec3 uSunDir;\n#endif\n#ifndef NO_BEAM\n uniform vec4 uHead, uBoom; uniform vec3 uHeadD;
    vec3 beams(vec3 w) { vec3 v = w - uHead.xyz, q = w - uBoom.xyz; float L = length(v), c = dot(v / max(L, .01), uHeadD); return vec3(1., .92, .78) * uHead.w * smoothstep(.9, .992, c) / (1. + L * L * .0011) + vec3(1., .5, .2) * uBoom.w / (1. + dot(q, q) * .012); }\n#endif\n#endif`,
  fog_fragment: `#ifdef USE_FOG\n#ifndef NO_BEAM\n if (uHead.w + uBoom.w > .01) gl_FragColor.rgb += min(diffuseColor.rgb, vec3(1.)) * beams(cameraPosition + vFogW);\n#endif\n float fD = length(vFogW), fN = max(0., fD - 30.); float fH = exp(-max(0., cameraPosition.y + vFogW.y * .6) * .0042); float fF = 1. - exp(-fN * fogDensity * (.4 + 1.15 * fH));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uFogSun, pow(max(dot(vFogW / max(fD, .001), uSunDir), 0.), 7.)), fF);\n#endif`,
});
/** connect a stock material to the shared uniforms; `edit(shader)` may change its code */
export function patch(m, edit, key = "") { m.onBeforeCompile = s => { Object.assign(s.uniforms, G); edit?.(s); }; m.customProgramCacheKey = () => "p" + key; return m; }
const rep = (s, kind, at, code) => { if (!s[kind].includes(at)) throw Error("shader chunk missing: " + at); s[kind] = s[kind].replace(at, code); };

export const terrainMaterial = () => patch(new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .5 }), s => {
  rep(s, "vertexShader", "#include <common>", "#include <common>\nvarying vec3 vW, vWN;"); rep(s, "vertexShader", "#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vWN = normal;");
  rep(s, "fragmentShader", "#include <common>", "#include <common>\n#define HAS_SUN\nuniform sampler2D uN; uniform vec3 uGrass, uRock, uSunDir; varying vec3 vW, vWN;");
  rep(s, "fragmentShader", "#include <map_fragment>", `
    vec4 a = texture2D(uN, vW.xz * .011), b = texture2D(uN, vW.xz * .09); vec4 k = texture2D(uN, vec2(vW.x + vW.z * .8, vW.y * 2.4) * .013), k2 = texture2D(uN, vec2(vW.x * .8 - vW.z, vW.y * 1.4) * .05);
    float st = 1. - vWN.y, rockA = smoothstep(.2, .42, st + (a.g - .5) * .35), crack = k.g * .6 + k2.g * .4;
    vec3 grass = uGrass * (.45 + 1.1 * a.r) * (.6 + .8 * b.g); grass = mix(grass, grass * vec3(1.5, 1.2, .7), smoothstep(.5, .7, a.g)); vec3 rock = uRock * (.42 + .75 * smoothstep(.3, .75, crack)) * (.65 + .7 * texture2D(uN, vec2(vW.x + vW.z, vW.y * 2.) * .16).b);
    vec3 col = mix(grass, rock, rockA); float snow = smoothstep(210., 300., vW.y + (a.g - .5) * 160.) * smoothstep(.62, .35, st); col = mix(col, vec3(.86, .9, .98), snow); col *= mix(.45, 1., smoothstep(-.5, 2.5, vW.y));
    diffuseColor.rgb = col;`);
  rep(s, "fragmentShader", "#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    vec3 bump = (vec3(k.g, a.b, k2.g) - .5) * mix(.35, 1.5, rockA) * (1. - snow * .7); normal = normalize(normal + (viewMatrix * vec4(bump, 0.)).xyz * exp(-length(vViewPosition) * .004));`);
}, "terrain");

export const roadMaterial = () => patch(new THREE.MeshStandardMaterial({ roughness: .8 }), s => {
  rep(s, "vertexShader", "#include <common>", "#include <common>\nattribute vec3 aR; varying vec3 vR; varying vec4 vRef; uniform mat4 uReflM;"); rep(s, "vertexShader", "#include <begin_vertex>", "#include <begin_vertex>\nvR = aR; vRef = uReflM * modelMatrix * vec4(position, 1.);");
  rep(s, "fragmentShader", "#include <common>", "#include <common>\nuniform sampler2D uN, uRefl; uniform float uReflOn, uRain, uTime; varying vec3 vR; varying vec4 vRef;");
  rep(s, "fragmentShader", "#include <map_fragment>", `
    vec4 a = texture2D(uN, vR.xy / 50.), b = texture2D(uN, vR.xy / 6.25), g = texture2D(uN, vR.xy / 1.5625); float au = abs(vR.x), aa = .02 + fwidth(vR.x);
    float wet = smoothstep(.36, .62, a.r * .75 + a.g * .25), puddle = smoothstep(.56, .64, a.r * .7 + a.g * .3); wet = max(wet, max(.3 + vR.z * .5, uRain * .95)); puddle = max(puddle, uRain * smoothstep(.44, .58, a.r * .7 + a.g * .3));
    vec3 col = vec3(.052, .05, .054) * (.55 + .7 * b.g + .5 * g.b); col *= mix(1., .45, wet); col = mix(col, col * .55, smoothstep(.62, .5, abs(b.r - .5) * 14.) * .5 * (1. - vR.z));
    float edge = smoothstep(aa, 0., abs(au - 6.6) - .08), mid = smoothstep(aa, 0., abs(au - .17) - .07) * (1. - vR.z) + vR.z * smoothstep(aa, 0., au - .1) * step(.45, fract(vR.y / 8.)), wear = smoothstep(.3, .55, g.g * .5 + b.g * .5);
    float cross_ = vR.z * step(abs(mod(vR.y, 100.) - 10.), 2.) * step(.5, fract(vR.x / 1.4)) * step(au, 6.6);
    col = mix(col, vec3(.62), max(edge, cross_) * wear * .8); col = mix(col, vec3(.85, .47, .06), mid * (.55 + .45 * wear));
    float walk = smoothstep(8., 8.06, au); col = mix(col, vec3(.13, .125, .13) * (.7 + .5 * b.g), walk); wet *= 1. - walk * .5; diffuseColor.rgb = col;`);
  rep(s, "fragmentShader", "#include <roughnessmap_fragment>", "float roughnessFactor = mix(.86, .2, wet); roughnessFactor = mix(roughnessFactor, .05, puddle);");
  rep(s, "fragmentShader", "#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n vec2 rip = (vec2(g.g, b.b) - .5) * mix(.16, .012, puddle); if (uRain > .02) { vec2 dp = vR.xy * 1.6, di = floor(dp), df = fract(dp) - .5; float dh = fract(sin(dot(di, vec2(12.9, 78.2))) * 43758.5), dt = fract(uTime * 1.7 + dh), dl = length(df); rip += df / max(dl, .05) * sin((dl - dt * .5) * 46.) * smoothstep(.12, 0., abs(dl - dt * .5)) * (1. - dt) * .16 * uRain; } normal = normalize(normal + (viewMatrix * vec4(rip.x, 0., rip.y, 0.)).xyz * exp(-length(vViewPosition) * .03));");
  rep(s, "fragmentShader", "#include <opaque_fragment>", `
    vec2 lp = vec2(au - 8.6, mod(vR.y + 12.5, 25.) - 12.5); outgoingLight += vR.z * diffuseColor.rgb * vec3(1., .62, .3) * 9. / (1. + dot(lp, lp) * .09);
    if (uReflOn > .5) { vec2 ruv = vRef.xy / vRef.w; float bl = mix(.014, .0015, puddle); vec2 o = rip * .35; vec3 rf = vec3(0.); for (int i = 0; i < 4; i++) rf += min(texture2D(uRefl, ruv + o + vec2(.3, 1.) * bl * (float(i) - 1.5)).rgb, vec3(6.)); rf *= .25;
      float fr = .035 + .965 * pow(1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), 3.); outgoingLight += rf * fr * mix(.08, 1.25, max(wet * .85, puddle)); }
    #include <opaque_fragment>`);
}, "road");

export const waterMaterial = () => new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...G }, fog: true,
  vertexShader: `varying vec3 vP;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
  fragmentShader: `#define HAS_SUN\n#define NO_BEAM\n` + SKY + `uniform vec3 uDeep; varying vec3 vP;\n#include <fog_pars_fragment>\nvoid main(){
    vec3 V = cameraPosition - vP; float D = length(V); V /= D; vec2 p = vP.xz; float t = uTime;
    vec2 n = (texture2D(uN, p * .009 + t * .004).rg + texture2D(uN, p * .031 - t * .011).gr + texture2D(uN, p * .11 + vec2(t * .03, -t * .02)).bg * .7) / 2.7 - .5; vec3 N = normalize(vec3(n.x, 1. / (1. + 160. / D) + .6, n.y));
    float f = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.); vec3 R = reflect(-V, N); R.y = abs(R.y) + .01; vec3 c = mix(uDeep * .5, sky(normalize(R), 0.), clamp(f, 0., .85));
    c += uSunCol * pow(max(dot(normalize(R), uSunDir), 0.), 420.) * 4.; gl_FragColor = vec4(c, 1.);\n#include <fog_fragment>\n}` });

// neon signs: one picture with eight words, every sign shows one column of it
export const WORDS = ["КАФЕ", "НЕОН", "ОТЕЛЬ", "БАР", "КИНО", "АРКАДА", "НИТРО", "ГОНКИ"];
export function neonMaterial() {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 1024; c.height = 768; x.textAlign = "center"; x.textBaseline = "middle"; const col = ["#ff3d9a", "#34e6ff", "#ffb02e", "#9d6bff", "#38ffb0", "#ff5a3c", "#4aa8ff", "#ffe14a"];
  WORDS.forEach((w, i) => { const X = i * 128; x.fillStyle = "#0b0812"; x.fillRect(X, 0, 128, 768); x.strokeStyle = x.fillStyle = col[i]; x.lineWidth = 7; x.beginPath(); x.roundRect(X + 10, 12, 108, 744, 20); x.stroke(); const step = Math.min(150, 690 / w.length); x.font = `800 ${Math.min(108, step * .92) | 0}px Onest, sans-serif`; [...w].forEach((ch, k) => x.fillText(ch, X + 64, 384 + (k - (w.length - 1) / 2) * step)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return patch(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), s => { rep(s, "vertexShader", "#include <common>", "#include <common>\nattribute float aS;"); rep(s, "vertexShader", "#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x + aS) / 8., uv.y);"); }, "neon");
}
// Evening buildings: a ray is traced into a little box behind every window, so rooms have depth
export const cityMaterial = round => patch(new THREE.MeshStandardMaterial({ color: "#5b5560", roughness: .55, metalness: .15 }), s => {
  rep(s, "vertexShader", "#include <common>", "#include <common>\nattribute float aS; varying vec3 vL, vNn, vE; varying float vS;"); rep(s, "vertexShader", "#include <begin_vertex>", `#include <begin_vertex>
    vec3 sc = vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2])); vL = position * sc; vNn = normal; vS = aS; vE = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz - cameraPosition;`);
  rep(s, "fragmentShader", "#include <common>", `#include <common>\nuniform sampler2D uN; varying vec3 vL, vNn, vE; varying float vS; float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vS * 43.) * 43758.5453); }`);
  rep(s, "fragmentShader", "#include <map_fragment>", `
    vec3 nn = normalize(vNn); float wall = step(abs(nn.y), .5); vec3 T = normalize(vec3(nn.z, 0., -nn.x) + 1e-5), lit = vec3(0.);
    float style = floor(vS * 3.); vec2 cs = style < 1. ? vec2(3.2, 3.6) : style < 2. ? vec2(4.4, 3.4) : vec2(2.2, 3.8); float au = ${round ? "atan(nn.x, nn.z) * length(vL.xz)" : "dot(vL, T)"}; vec2 uv = vec2(au, vL.y) / cs, id = floor(uv), f = fract(uv);
    vec2 w = smoothstep(vec2(.07, .16), vec2(.09, .19), f) * smoothstep(vec2(.93, .92), vec2(.91, .89), f); float win = w.x * w.y * wall * step(4.5, vL.y), far = smoothstep(260., 700., length(vE));
    float r = h1(id), on = step(.62, r * .8 + .2 * h1(vec2(id.y, 3.)));
    vec3 rd = normalize(vE), dir = vec3(dot(rd, T), rd.y, max(-dot(rd, nn), .05)); vec2 p0 = f * cs; vec2 tw = (step(0., dir.xy) * cs - p0) / (dir.xy + sign(dir.xy) * 1e-4 + 1e-5); float tz = 3.6 / dir.z, tt = min(min(tw.x, tw.y), tz); vec3 hit = vec3(p0, 0.) + dir * tt;
    float shade = tt == tz ? .85 : tt == tw.y ? (dir.y > 0. ? 1.7 : .35) : .55; shade *= .75 + .5 * h1(id + floor(hit.xz * 1.3)); shade = mix(shade, .8, far);
    vec3 warm = mix(vec3(1., .52, .2), vec3(1., .8, .52), h1(id + 7.)); warm = mix(warm, vec3(.55, .75, 1.), step(.93, h1(id + 3.))); lit = warm * shade * on * win * (.12 + .9 * h1(id + 11.));
    vec3 body = mix(vec3(.1, .085, .1), vec3(.23, .17, .15), fract(vS * 7.3)) * (.75 + .5 * texture2D(uN, vL.xy * .03).g); body *= 1. - .35 * step(.9, f.y) * wall; diffuseColor.rgb = mix(body, vec3(.02, .022, .03), win);`);
  rep(s, "fragmentShader", "#include <roughnessmap_fragment>", "float roughnessFactor = mix(.8, .08, win);"); rep(s, "fragmentShader", "#include <emissivemap_fragment>", "totalEmissiveRadiance += lit * 1.5;");
}, "city" + round);

// ---------- after the scene: glow, light shafts, speed blur (the vehicle stays sharp), film curve ----------
const full = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, fragmentShader: frag, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }` });
export function makePost(R) {
  const opt = { type: THREE.HalfFloatType, depthBuffer: false }, sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }), mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, opt)), ups = mips.slice(0, 4).map(() => new THREE.WebGLRenderTarget(4, 4, opt)), rays = new THREE.WebGLRenderTarget(4, 4, opt);
  const T = () => ({ value: null }), px = { value: new THREE.Vector2() }, U = { tScene: { value: sceneRT.texture }, tGlow: { value: ups[0].texture }, tRays: { value: rays.texture }, uSun2: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector3(.5, .4, .15) }, uVan: { value: new THREE.Vector2(.5, .55) }, uBlur: { value: 0 }, uExp: { value: 1 }, uFlash: { value: 0 }, uAsp: { value: 1 }, uSeed: { value: 0 } };
  const RND = `float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }`, box = `vec3 four(sampler2D t, vec2 u, vec2 o) { return (texture2D(t, u + o).rgb + texture2D(t, u - o).rgb + texture2D(t, u + vec2(o.x, -o.y)).rgb + texture2D(t, u + vec2(-o.x, o.y)).rgb) * .25; }`;
  const down = full(`uniform sampler2D t; uniform vec2 px; uniform float cut; varying vec2 vUv; ${box} void main(){ vec3 c = min(four(t, vUv, px), vec3(12.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * (cut > 0. ? max(0., l - cut) / max(l, .001) : 1.), 1.); }`, { t: T(), px, cut: { value: 0 } });
  const up = full(`uniform sampler2D t, t2; uniform vec2 px; varying vec2 vUv; ${box} void main(){ gl_FragColor = vec4(texture2D(t2, vUv).rgb + four(t, vUv, px) * .85, 1.); }`, { t: T(), t2: T(), px });
  const ray = full(`uniform sampler2D t; uniform vec3 uSun2; uniform float uSeed; varying vec2 vUv; ${RND} void main(){ vec2 d = (uSun2.xy - vUv) / 20.; float j = h(gl_FragCoord.xy), w = 1.; vec3 g = vec3(0.); for (int i = 0; i < 18; i++) { g += min(texture2D(t, clamp(vUv + d * (float(i) + j), 0., 1.)).rgb, vec3(2.5)) * w; w *= .93; } gl_FragColor = vec4(g / 18. * uSun2.z, 1.); }`, { t: T(), uSun2: U.uSun2, uSeed: U.uSeed });
  const fin = full(`uniform sampler2D tScene, tGlow, tRays; uniform vec3 uFocus; uniform vec2 uVan; uniform float uBlur, uExp, uFlash, uAsp, uSeed; varying vec2 vUv; ${RND}
    vec3 aces(vec3 v) { v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v, 0., 1.); }
    void main() {
      float j = h(gl_FragCoord.xy), keep = smoothstep(.75, 1.7, length((vUv - uFocus.xy) * vec2(uAsp, 1.)) / uFocus.z), r = length((vUv - uVan) * vec2(uAsp, 1.)); vec2 st = (uVan - vUv) * uBlur * keep * smoothstep(.08, .8, r) / 8.; vec3 c;
      if (dot(st, st) < 1e-7) c = texture2D(tScene, vUv).rgb; else { c = vec3(0.); for (int i = 0; i < 8; i++) c += texture2D(tScene, vUv + st * (float(i) + j)).rgb; c /= 8.; }
      c += texture2D(tGlow, vUv).rgb * .055 + texture2D(tRays, vUv).rgb * .2; c *= uExp * (1. - .4 * smoothstep(.35, 1.05, length((vUv - .5) * vec2(1.05, 1.15)))); c += uFlash * vec3(.35, .6, 1.);
      c = pow(aces(c * 1.12), vec3(1. / 2.2)); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14); c = mix(c, c * c * (3. - 2. * c), .38); gl_FragColor = vec4(c + (j - .5) * .02, 1.);
    }`, U);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(qs, qc); }, texel = t => px.value.set(.5 / t.width, .5 / t.height);
  return { U, sceneRT, size(w, h) { sceneRT.setSize(w, h); [...mips, ...ups].forEach((t, i) => { const k = 2 << i % 5; t.setSize(Math.max(2, w / k | 0), Math.max(2, h / k | 0)); }); rays.setSize(w / 4 | 0, h / 4 | 0); U.uAsp.value = w / h; },
    render(scene, cam) {
      R.setRenderTarget(sceneRT); R.clear(); R.render(scene, cam); let src = sceneRT; mips.forEach((t, i) => { down.uniforms.t.value = src.texture; down.uniforms.cut.value = i ? 0 : 1.15; texel(src); pass(down, t); src = t; });
      if (U.uSun2.value.z > .01) { ray.uniforms.t.value = mips[1].texture; pass(ray, rays); } else { R.setRenderTarget(rays); R.clear(); }
      for (let i = 3; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.t2.value = mips[i].texture; texel(src); px.value.multiplyScalar(2); pass(up, ups[i]); src = ups[i]; } pass(fin, null);
    } };
}
