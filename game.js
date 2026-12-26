import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAP, BRIDGES, RIDGE, clamp, ss, mod, rnd, noise, fbm, zone, roadX, roadY, slope, height, corridor } from "./world.js";
import { G, palette, patch, skyMaterial, terrainMaterial, roadMaterial, waterMaterial, cityMaterial, makePost } from "./look.js";

const $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const R = new THREE.WebGLRenderer({ canvas: $("c"), powerPreference: "high-performance" }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .3, 6000); scene.fog = new THREE.FogExp2(0, .0006);
const sun = new THREE.DirectionalLight(0, 3), hemi = new THREE.HemisphereLight(0, 0, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 38, bottom: -38, near: 1, far: 420 }); scene.add(sun, sun.target, hemi);
const both = o => (o.traverse(q => q.layers.enable(1)), o); both(sun); both(hemi);   // layer 1 = also visible in the wet road
const sky = both(new THREE.Mesh(new THREE.SphereGeometry(4500, 40, 24), skyMaterial())); sky.renderOrder = 2; sky.frustumCulled = false; scene.add(sky);
const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), sky.material)); const pmrem = new THREE.PMREMGenerator(R); let env;
function refreshEnv() { const t = pmrem.fromScene(envScene, .01, .1, 100); env?.dispose(); env = t; scene.environment = t.texture; }
const water = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), waterMaterial()); water.material.uniforms.fogColor.value = scene.fog.color; water.frustumCulled = false; water.renderOrder = 1; scene.add(water);

// ---------- the world, built in 200 m pieces ----------
const CH = 200, AHEAD = 13, half = [0, 8.2, 8.8, 9.6, 11, 12.5, 14, 16, 18, 21, 24, 28, 33, 39, 46, 54, 64, 76, 90, 107, 127, 150, 178, 212, 252, 300, 358, 428, 512, 612, 732, 876, 1050, 1260, 1500, 1800];
const US = [...half.slice(1).reverse().map(x => -x), ...half], NU = US.length, STEP = 8, NR = CH / STEP;
const M = {
  ground: terrainMaterial(), road: roadMaterial(), city: cityMaterial(0), tower: cityMaterial(1), steel: patch(new THREE.MeshStandardMaterial({ color: "#b9b4b2", roughness: .4, metalness: .7, side: THREE.DoubleSide })), wood: patch(new THREE.MeshStandardMaterial({ color: "#3b2f2b", roughness: .9 })),
  shade: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), pine: patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), lamp: patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.9, 1.3) })), wire: patch(new THREE.LineBasicMaterial({ color: "#171216", transparent: true, opacity: .75 })),
};
function cone(y, h, r, n, jag, shade) {
  const p = [], c = [], col = [.55 * shade, .8 * shade, .5 * shade]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, r1 = r * (i % 2 ? jag : 1), r2 = r * ((i + 1) % 2 ? jag : 1), d = .16 * h; p.push(0, y + h, 0, Math.cos(b) * r2, y - ((i + 1) % 2 ? 0 : d), Math.sin(b) * r2, Math.cos(a) * r1, y - (i % 2 ? 0 : d), Math.sin(a) * r1); c.push(...col.map(x => x * 1.25), ...col.map(x => x * .7), ...col.map(x => x * .7)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
M.pine.vertexColors = true;
const PINE = mergeGeometries([cone(-.02, .18, .03, 5, 1, .35), ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => cone(.12 + k * .1, .23 - k * .008, .25 - k * .028, 12, .5, .42 + k * .05).rotateY(k * 1.7))]), PINE_FAR = mergeGeometries([cone(.08, .5, .2, 5, 1, .5), cone(.42, .58, .13, 5, 1, .7)]);
const LEAF = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = .5 + .75 * noise(p.getX(i) * 3.3 + 9, p.getY(i) * 3.3 + p.getZ(i) * 5 + 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.15 + 3.4, p.getZ(i) * k); const s = .55 + .35 * p.getY(i) / 4; c.push(.3 * s, .62 * s, .2 * s); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); g.deleteAttribute("uv"); return mergeGeometries([g, cone(0, 3, .14, 5, 1, .3)]); })();
const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), CYL = new THREE.CylinderGeometry(.5, .5, 1, 40, 1).translate(0, .5, 0);
const at = (u, d, y) => V(roadX(d) + u, y, -d), tmp = new THREE.Object3D();
function inst(geo, mat, list, shadow, reflect = true) {   // list of [pos, sx, sy, sz, rotY, seed]
  if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([p, x, y, z, r = 0], i) => { tmp.position.copy(p); tmp.scale.set(x, y, z); tmp.rotation.set(0, r, 0); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
  m.castShadow = shadow; m.receiveShadow = false; if (reflect) m.layers.enable(1); m.computeBoundingSphere(); return m;
}
function ribbon(rows, cols, f, attr) {   // grid of points; f(i,j) -> [x,y,z, ...attr]
  const p = [], a = [], ix = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = f(i, j); p.push(q[0], q[1], q[2]); if (attr) a.push(q[3], q[4], q[5]); if (i && j) { const k = j * cols + i; ix.push(k, k - 1, k - cols - 1, k, k - cols - 1, k - cols); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); if (attr) g.setAttribute("aR", new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function build(n) {
  const g = new THREE.Group(), d0 = n * CH, m0 = mod(d0), [A, B, Cc] = zone(d0 + CH / 2), own = [], add = (o, geo) => { if (o) { g.add(o); if (geo) own.push(geo); } return o; };
  // ground, with one spare row on both ends so that neighbouring pieces share the same normals
  const H = new Float32Array(NU * (NR + 3)), X = []; for (let j = -1; j <= NR + 1; j++) { const d = d0 + j * STEP; X.push(roadX(d)); for (let i = 0; i < NU; i++) { const au = Math.abs(US[i]); H[(j + 1) * NU + i] = height(US[i], d) - (au < 8.5 ? .6 : 0); } }
  const pos = new Float32Array(NU * (NR + 1) * 3), nor = new Float32Array(pos.length), ix = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i < NU; i++) {
    const k = j * NU + i, h = H[k + NU], d = d0 + j * STEP, il = Math.max(0, i - 1), ir = Math.min(NU - 1, i + 1), sx = (H[(j + 1) * NU + ir] - H[(j + 1) * NU + il]) / (US[ir] - US[il]), dh = (H[k + 2 * NU] - H[k]) / (2 * STEP), dx = (X[j + 2] - X[j]) / (2 * STEP), nz = dh - sx * dx, L = Math.hypot(sx, 1, nz);
    pos.set([X[j + 1] + US[i], h, -d], k * 3); nor.set([-sx / L, 1 / L, nz / L], k * 3); if (i && j) ix.push(k, k - NU - 1, k - NU, k, k - 1, k - NU - 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setIndex(ix); const ground = add(new THREE.Mesh(geo, M.ground), geo); ground.receiveShadow = true; ground.layers.enable(1);
  const RU = [-13, -8.06, -8, -4, 0, 4, 8, 8.06, 13], rg = ribbon(NR * 2 + 1, 9, (i, j) => { const d = d0 + j * STEP / 2, u = RU[i], c = zone(d)[2], w = Math.abs(u) > 8.03; return [roadX(d) + (w && c < .5 ? Math.sign(u) * 8.06 : u), roadY(d) + (w ? (c < .5 ? -.7 : .14) : .02), -d, u, d - d0, c]; }, true);
  add(new THREE.Mesh(rg, M.road), rg).receiveShadow = true;
  const seeds = k => rnd(n * 7 + 3, k);
  if (A > .5) {   // coast: guard rail, poles and wires
    for (const [u, y0, y1] of [[8.35, .5, .82], [-8.35, .5, .82]]) if (u > 0 || seeds(1) > .5) { const rl = ribbon(NR * 2 + 1, 4, (i, j) => { const d = d0 + j * STEP / 2; return [roadX(d) + u - Math.sign(u) * [0, .06, .06, 0][i], roadY(d) + y0 + (y1 - y0) * i / 3, -d]; }); const q = add(new THREE.Mesh(rl, M.steel), rl); q.castShadow = q.receiveShadow = true; q.layers.enable(1); q.userData.rail = u > 0; const ps = []; for (let k = 0; k < CH / 4; k++) { const d = d0 + k * 4; ps.push([at(u + Math.sign(u) * .1, d, roadY(d) - .3), .12, 1.1, .12]); } add(inst(BOX, M.steel, ps, true)); }
    const poles = [], w = [], top = d => at(11.2, d, roadY(d) + 9.4); for (let k = 0; k < 4; k++) { const d = d0 + k * 50 + 20; poles.push([at(11.2, d, roadY(d) - 3), .26, 13.2, .26], [at(11.2, d, roadY(d) + 9.2), 2.6, .14, .14], [at(11.2, d, roadY(d) + 8.2), 1.9, .12, .12], [at(11.55, d, roadY(d) + 6.6), .5, .95, .5]);
      for (const [o, yy] of [[-1.2, 0], [0, 0], [1.2, 0], [-.85, -1], [.85, -1]]) { let a; for (let s = 0; s <= 8; s++) { const t = s / 8, p = top(d).lerp(top(d + 50), t); p.x += o; p.y += yy - 5.2 * t * (1 - t); if (a) w.push(...a, ...p.toArray()); a = p.toArray(); } } }
    add(inst(BOX, M.wood, poles, true)); const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(w, 3)); add(new THREE.LineSegments(wg, M.wire), wg);
  }
  if (Cc < .9) {   // pine forest
    const L = [], want = B > .5 ? 950 : 560; for (let k = 0; k < want; k++) {
      const d = d0 + rnd(n, k * 3) * CH, q = rnd(n, k * 3 + 1), side = rnd(k, n * 5) < (A > .5 ? .86 : .5) ? -1 : 1, u = side * (A > .5 ? (side < 0 ? 17 : 12) + q * q * 330 : 19 + q ** 1.6 * 520), h = height(u, d); if (h < 2.5 || h > 270) continue;
      const steep = Math.abs(height(u + 3, d) - h) / 3; if (steep > .95 || (B > .5 && fbm((roadX(d) + u) * .009, d * .009, 2) < .47 - ss(120, 400, Math.abs(u)) * .2)) continue; const s = 8 + 9 * rnd(k, n); L.push([at(u, d, h - .5), s * 1.15, s, s * 1.15, k]);
    }
    const side = p => Math.abs(p[0].x - roadX(-p[0].z)), close = L.filter(p => side(p) < 110), near = add(inst(PINE, M.pine, close, false, false)), far = add(inst(PINE_FAR, M.pine, close, false)); add(inst(PINE_FAR, M.pine, L.filter(p => side(p) >= 110), false)); add(inst(PINE_FAR, M.shade, L.filter(p => side(p) < 60), true, false)); g.userData.lod = [near, far];
  }
  if (Cc > .5) {   // city: blocks along the avenue
    const b = [], t = [], lamps = [], heads = [], trees = [], put = (arr, u, d, w, h, l, s) => { const e = [at(u, d, 9.7), w, h, l, 0]; e.s = s; arr.push(e); };
    for (let row = 0; row < 4; row++) for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
      const s = rnd(n * 31 + k, row * 2 + (sd > 0)), s2 = rnd(k + 90, n * 13 + row + sd), w = 24 + s * 8, l = 34 + s2 * 9, u = sd * (24.5 + w / 2 + row * 42), d = d0 + 34 + k * 48 + (k > 1 ? 14 : 0) - 8, h = (row ? 60 : 38) + s2 * (row ? 110 : 78);
      if (s > .86 && row < 2) { put(t, u, d, w * 1.05, h * 1.25, w * 1.05, s2); continue; } put(b, u, d, w, h, l, s); put(b, u + (s - .5) * 6, d, w * .62, h + 9 + s * 22, l * .6, s2); if (s2 > .55) { const e = [at(u, d, 9.7 + h + 8), .5, 34, .5, 0]; lamps.push(e); }
    }
    for (const q of BRIDGES) if (q >= m0 && q < m0 + CH) { put(b, 0, d0 + q - m0, 62, 7, 7, .1); b.at(-1)[0].y = 62; }
    for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) { const d = d0 + k * 25; lamps.push([at(sd * 9, d, 10), .14, 7, .14], [at(sd * 8.2, d, 16.9), 1.8, .1, .12]); heads.push([at(sd * 7.7, d, 16.72), .8, .12, .3]); for (const o of [8, 16.5]) trees.push([at(sd * 11.4, d + o, 9.9), 1.5, 1.35 + rnd(k, n + o) * .5, 1.5, k + o]); }
    for (const [list, geo_, mat] of [[b, BOX, M.city], [t, CYL, M.tower]]) if (list.length) { const gg = geo_.clone(); gg.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(list.map(e => e.s)), 1)); add(inst(gg, mat, list, false), gg); }
    add(inst(BOX, M.steel, lamps, true)); add(inst(BOX, M.lamp, heads, false)); add(inst(LEAF, M.pine, trees, true));
  }
  g.traverse(o => { o.matrixAutoUpdate = false; }); g.userData.free = () => { own.forEach(q => q.dispose()); g.children.forEach(o => o.isInstancedMesh && o.dispose()); }; scene.add(g); return g;
}
const chunks = new Map();
function stream(d, all) {
  const n = Math.floor(d / CH); for (const [k, g] of chunks) if (k < n - 1 || k > n + AHEAD) { scene.remove(g); g.userData.free(); chunks.delete(k); }
  for (let k = n - 1; k <= n + AHEAD; k++) if (!chunks.has(k)) { chunks.set(k, build(k)); if (!all) break; }
  for (const [k, g] of chunks) if (g.userData.lod?.[0]) { const near = k === n || k === n + 1; g.userData.lod[0].visible = near; g.userData.lod[1].visible = !near; }
}

// ---------- vehicle ----------
const gltf = await new GLTFLoader().loadAsync("assets/vehicle.glb"), hero = both(new THREE.Group()), model = gltf.scene, mixer = new THREE.AnimationMixer(model), clip = new THREE.AnimationClip("shift", -1, gltf.animations.flatMap(a => a.tracks)), act = mixer.clipAction(clip); act.play(); hero.add(model); hero.rotation.order = "YXZ"; scene.add(hero);
const wheels = []; model.traverse(o => { if (o.name.startsWith("Spin")) { o.rotation.order = "YXZ"; wheels.push(o); } if (o.isMesh) { patch(o.material); o.castShadow = true; o.material.envMapIntensity = .95; if (o.material.name === "Paint") o.material.emissive.setRGB(0, .012, .11); } }); both(hero);
const pose = m => { mixer.setTime(clamp(m, 0, .9999) * clip.duration); };
const lite = ["LiteCar", "LiteJet"].map(n => { const o = model.getObjectByName(n); o.removeFromParent(); return o; });
const flameGeo = new THREE.CylinderGeometry(1, .12, 1, 20, 12, true).rotateX(-Math.PI / 2).translate(0, 0, .5), flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: G.uTime, uJet: { value: 0 }, uPow: { value: 1 } },
  vertexShader: `varying vec3 vP, vN2, vV; void main(){ vP = position; vec4 w = modelViewMatrix * vec4(position, 1.); vN2 = normalMatrix * vec3(position.xy, 0.); vV = w.xyz; gl_Position = projectionMatrix * w; }`,
  fragmentShader: `varying vec3 vP, vN2, vV; uniform float uTime, uJet, uPow; void main(){ float z = vP.z, f = abs(dot(normalize(vN2), normalize(vV))), a = pow(f, 1.6) * pow(max(0., 1. - z), 1.5) * smoothstep(0., .03, z) * (.8 + .2 * sin(uTime * 90. + z * 24.));
    float dia = pow(max(0., cos(z * 44. - .5)), 5.) * (1. - z) * uJet; vec3 c = mix(mix(vec3(1., .82, .5), vec3(1., .3, .05), smoothstep(0., .6, z)), mix(vec3(.75, .6, 1.), vec3(.32, .16, 1.), smoothstep(0., .5, z)), uJet); gl_FragColor = vec4(c * (a * 3.2 + dia * pow(f, 3.) * 6.) * uPow, 1.); }` });
const flames = [-1, 1].map(s => { const m = new THREE.Mesh(flameGeo, flameMat); m.userData.s = s; hero.add(m); m.layers.enable(1); m.frustumCulled = false; return m; });
let rivalPaint; lite[0].traverse(e => { if (e.material?.name === "Paint") rivalPaint = e.material; });
const paints = ["#c3141c", "#e8e4dc", "#e0a010", "#1c7a48", "#5a2a92"], rivals = paints.map((c, i) => {
  const g = new THREE.Group(); g.rotation.order = "YXZ"; const paint = patch(rivalPaint.clone()); paint.color.set(c); paint.emissive.copy(paint.color).multiplyScalar(.08); const sets = lite.map(o => { const q = o.clone(); q.traverse(e => { if (e.material?.name === "Paint") e.material = paint; }); g.add(q); return q; });
  scene.add(both(g)); return { g, sets, i, d: 40 + i * 34, u: i % 2 ? 3.4 : -3.4, y: 0, m: 0, v: 60 };
}); pose(0);

// wing-tip ribbons
const TN = 70, trails = [-1, 1].map(s => { const g = new THREE.BufferGeometry(), p = new Float32Array(TN * 6), a = new Float32Array(TN * 2), ix = []; for (let i = 1; i < TN; i++) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); g.setAttribute("position", new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aA", new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute float aA; varying float vA; void main(){ vec4 m = viewMatrix * vec4(position, 1.); vA = aA * smoothstep(3., 9., -m.z); gl_Position = projectionMatrix * m; }`, fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(1.05, .98, .92, vA); }` })); m.frustumCulled = false; scene.add(m); return { s, g, pts: [] }; });
// soft particles: spray, smoke, sparks
const PN = 420, P = { i: 0, p: new Float32Array(PN * 3), v: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN), life: new Float32Array(PN), max: new Float32Array(PN), grow: new Float32Array(PN), g: new Float32Array(PN), a: new Float32Array(PN) }, pg = new THREE.BufferGeometry();
pg.setAttribute("position", new THREE.BufferAttribute(P.p, 3)); pg.setAttribute("aC", new THREE.BufferAttribute(P.c, 4)); pg.setAttribute("aS", new THREE.BufferAttribute(P.s, 1));
const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } }, vertexShader: `attribute vec4 aC; attribute float aS; uniform float uH; varying vec4 vC; void main(){ vC = aC; vec4 m = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(aS * uH / max(-m.z, .5), 420.); vC.a *= smoothstep(1., 4., -m.z); }`, fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb, vC.a * pow(max(0., 1. - r), 1.4)); }` })); dust.frustumCulled = false; scene.add(dust);
function puff(p, v, col, a, size, life, grow = 0, g = 0) { const i = P.i = (P.i + 1) % PN; P.p.set([p.x, p.y, p.z], i * 3); P.v.set([v.x, v.y, v.z], i * 3); P.c.set([col.r, col.g, col.b, a], i * 4); P.a[i] = a; P.s[i] = size; P.life[i] = P.max[i] = life; P.grow[i] = grow; P.g[i] = g; }
const vapor = new THREE.Mesh(new THREE.TorusGeometry(2.5, .8, 14, 48).scale(1, 1, 1.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uN: G.uN, uTime: G.uTime }, vertexShader: `varying vec3 vP, vN2, vV; void main(){ vP = position; vN2 = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = m.xyz; gl_Position = projectionMatrix * m; }`, fragmentShader: `uniform float uA, uTime; uniform sampler2D uN; varying vec3 vP, vN2, vV; void main(){ float n = texture2D(uN, vec2(atan(vP.y, vP.x) * .32, vP.z * .25 + uTime)).g, f = abs(dot(normalize(vN2), normalize(vV))); gl_FragColor = vec4(vec3(1.05, 1., .98), pow(f, 1.5) * (.35 + n) * .5 * uA); }` })); vapor.visible = false; hero.add(vapor);
const bits = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(BOX, M.steel); m.scale.set(.08, .34, 2.6); m.visible = false; scene.add(m); return { m, v: V(0, 0, 0), t: 0 }; });

// ---------- state ----------
const s = { d: 0, u: 3.4, y: 0, vu: 0, vy: 0, v: 55, m: 0, to: 0, bank: 0, roll: 0, air: false, nitro: 0, slow: 0, hit: 0, crash: 0, cone: 0, side: 0, auto: true, flash: 0, t: 0, spin: 0 };
const keys = new Set(), DOWN = c => keys.has(c), say = (t, ms = 1900) => { const n = $("note"); n.textContent = t; n.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => n.classList.remove("on"), ms); };
function shift(to = 1 - s.to) {
  if (to === s.to) return; s.to = to; s.cone = 0; s.slow = calm ? 0 : 1; s.side = rnd(Math.floor(s.d), 5) > .5 ? 1 : -1; s.flash = calm ? 0 : .5; $("shift").textContent = to ? name(1) : name(0);
  if (to) { s.vy = Math.max(s.vy, 6); s.air = true; } else if (s.auto === false && s.y > roadY(s.d) + 12) say("Складываемся и садимся на дорогу");
}
function auto(on) { s.auto = on; $("auto").textContent = "Автопилот: " + (on ? "вкл" : "выкл"); $("auto").setAttribute("aria-pressed", on); }
function go(i) { const base = Math.floor(s.d / LAP) * LAP, to = [150, 3900, 7150][i]; s.d = base + to; s.u = 0; s.vu = s.vy = 0; s.to = s.m = i ? 1 : 0; s.y = roadY(s.d) + (i ? 48 : 0); s.air = !!i; s.crash = 0; s.v = i ? 130 : 60; $("shift").textContent = i ? name(1) : name(0); rivals.forEach((r, k) => { r.d = s.d + 30 + k * 32; r.m = s.m; r.y = 0; }); trails.forEach(t => t.pts.length = 0); camPos.set(0, 0, 0); stream(s.d, true); refresh(true); }
const touch = matchMedia("(pointer: coarse)").matches, name = jet => (jet ? "В машину" : "В самолёт") + (touch ? "" : " (пробел)");
const steerKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS", "ShiftLeft", "ShiftRight"];
function press(c, repeat) { if (steerKeys.includes(c)) { keys.add(c); if (s.auto) { auto(false); say("Управление у вас"); } } else if (!repeat && c === "Space") { shift(); if (s.auto) auto(false); } else if (!repeat && c === "KeyR") roll(); }
function roll() { if (s.m > .9 && !s.roll) s.roll = (s.vu < 0 ? -1 : 1) * Math.PI * 2; }
addEventListener("keydown", e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault(); press(e.code, e.repeat); }); addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
document.querySelectorAll("[data-key]").forEach(b => { const k = b.dataset.key; b.addEventListener("pointerdown", e => { b.setPointerCapture(e.pointerId); press(k); }); for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, () => keys.delete(k)); });
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { go(+b.dataset.go); b.blur(); }); $("shift").onclick = e => { shift(); if (s.auto) auto(false); e.currentTarget.blur(); }; $("auto").onclick = e => { auto(!s.auto); keys.clear(); e.currentTarget.blur(); };

function pilot() {   // demo drive: shows every scene and both transformations
  const m = mod(s.d), jet = (m > 2350 && m < 7250) || (m > 8250 && m < 9150); if (jet !== !!s.to && s.slow < .05) { shift(+jet); if (!jet) say("Самолёт складывается в машину"); else say(m < 3000 ? "Прямо с обрыва: машина становится самолётом" : "Снова в воздух"); }
  const near = Math.abs(m - RIDGE); if (s.to && ((m > 5560 && m < 5580) || (m > 6700 && m < 6720))) roll();
  let u = 2.6 * Math.sin(s.d / 210), y = 0; if (s.to) { u = m < 3400 ? 60 * ss(2350, 2700, m) * (1 - ss(3000, 3500, m)) : near < 500 ? 0 : m > 5250 && m < 6300 ? 90 : m > 7000 ? 9 * Math.sin(s.d / 160) : 55 * Math.sin(s.d / 420); y = near < 420 ? 42 : m > 5300 && m < 6200 ? 20 : m > 7000 ? 34 : 46 + 14 * Math.sin(s.d / 330); }
  const tu = clamp((u - s.u) * .09 - s.vu * .05, -1, 1), ty = s.to ? clamp((y - (s.y - roadY(s.d))) * .08 - s.vy * .06, -1, 1) : .4; return { x: tu, y: ty, boost: (m > 900 && m < 1500) || (m > 2050 && m < 2500) || (m > 5350 && m < 6250) || (m > 7500 && m < 7900) };
}
const wpos = V(0, 0, 0), q1 = V(0, 0, 0), q2 = V(0, 0, 0), WHITE = new THREE.Color("#cdb7b0"), SPARK = new THREE.Color(5, 2.2, .5), BLUE = new THREE.Color(1, 2.2, 5);
function simulate(dt) {
  s.t += dt; const inp = s.auto ? pilot() : { x: (DOWN("ArrowRight") || DOWN("KeyD")) - (DOWN("ArrowLeft") || DOWN("KeyA")), y: (DOWN("ArrowUp") || DOWN("KeyW")) - (DOWN("ArrowDown") || DOWN("KeyS")), boost: DOWN("ShiftLeft") || DOWN("ShiftRight") };
  const jet = s.to, ry = roadY(s.d), before = s.v; s.nitro += ((inp.boost ? 1 : 0) - s.nitro) * Math.min(1, dt * 5);
  const top = jet ? 135 + 115 * s.nitro : 62 + 12 * inp.y * (inp.y > 0 ? 1 : 2.6) + 34 * s.nitro; s.v += (top - s.v) * Math.min(1, dt * (jet ? 1.1 : 1.3));
  if (jet) {
    s.vu += (inp.x * 46 - s.vu) * Math.min(1, dt * 2.4); s.vy += (inp.y * 34 - s.vy) * Math.min(1, dt * 2.2);
    const c = corridor(s.d + s.v * .8); let floor = -1e9; for (const k of [0, .35, .8, 1.4]) floor = Math.max(floor, Math.max(0, height(s.u, s.d + s.v * k)) - k * 9); floor += 5 + 6 * s.m;
    if (s.u < c.l) s.vu += (c.l - s.u) * dt * 9; if (s.u > c.r) s.vu += (c.r - s.u) * dt * 9; if (s.y < floor) s.vy = Math.max(s.vy, (floor - s.y) * 2.6); if (s.y > ry + c.top) s.vy = Math.min(s.vy, (ry + c.top - s.y) * 1.5);
    for (const b of BRIDGES) { const gap = b - mod(s.d); if (gap > -10 && gap < 230 && s.y > 50 && s.y < 88) s.vy = Math.min(s.vy, (50 - s.y) * 1.4); }
    if (mod(s.d) > 6900 && mod(s.d) < LAP - 350) s.u = clamp(s.u, -21, 21);
  } else {
    s.vu += (inp.x * (s.air ? 10 : 17) - s.vu) * Math.min(1, dt * 5);
    if (s.air) { const left = Math.max(.3, (s.y - ry) / 40); s.u += (clamp(s.u, -4, 4) - s.u) * Math.min(1, dt * 2.4 / left); s.vu = clamp(s.vu, -12, 12); s.vy = Math.max(s.vy - 30 * dt, -46); if (s.y < ry + 14) s.vy = Math.max(s.vy, -7 - (s.y - ry) * 2.4); }
    else {
      s.vu -= slope(roadX, s.d) * 0; s.vy = 0; s.y = ry; const wall = 7.1;
      if (Math.abs(s.u) > wall) {
        const right = s.u > 0; s.u = clamp(s.u, -wall, wall); s.hit += dt; s.v *= 1 - dt * .25; if (Math.random() < .7) puff(hero.localToWorld(q1.set(right ? 1 : -1, .6, .6)), q2.set(-Math.sign(s.u) * 3 * Math.random(), 2 + 3 * Math.random(), -s.v * .7), SPARK, 1, .16, .5, 0, 9);
        if (right && zone(s.d)[0] > .8 && s.hit > .55 && s.v > 58) { s.crash = 1; s.air = true; s.vy = 9; s.vu = 26; say("Прорвали ограждение: в самолёт!"); shift(1); bits.forEach((b, i) => { b.t = 3; b.m.visible = true; b.m.position.copy(hero.position).add(q1.set(1 + Math.random(), .7, -2 + i * .6)); b.v.set(6 + 9 * Math.random(), 5 + 9 * Math.random(), -s.v * (.6 + .5 * Math.random())); }); s.hit = 0; }
      } else s.hit = Math.max(0, s.hit - dt * 2);
    }
  }
  s.u += s.vu * dt; s.y += s.vy * dt; s.d += s.v * dt;
  if (!jet && s.air && s.y <= roadY(s.d)) { s.y = roadY(s.d); s.air = false; s.vy = 0; for (let i = 0; i < 26; i++) puff(hero.localToWorld(q1.set((i % 2 ? 1 : -1) * .9, .1, 1.4)), q2.set((Math.random() - .5) * 9, 1 + 3 * Math.random(), -s.v * .8), WHITE, .3, .9, .9, 3); }
  if (before < 215 && s.v >= 215 && jet) s.cone = 1; s.cone = Math.max(0, s.cone - dt * .9);
  s.m = clamp(s.m + Math.sign(s.to - s.m) * s.real / 1.55, Math.min(s.m, s.to), Math.max(s.m, s.to)); s.flash = Math.max(0, s.flash - dt * 2.2);
  if (s.roll) { const k = Math.sign(s.roll) * Math.min(Math.abs(s.roll), dt * 6.5); s.roll -= k; if (Math.abs(s.roll) < .01) s.roll = 0; }
  s.bank += ((jet ? s.vu / 46 * 1.05 : s.air ? s.vu * .02 : -s.vu * .006) - s.bank) * Math.min(1, dt * 6);
  // place the vehicle
  const rs = slope(roadX, s.d), head = -Math.atan(rs + s.vu / s.v), grade = Math.atan(s.air ? s.vy / s.v * 1.3 : slope(roadY, s.d)); hero.position.set(roadX(s.d) + s.u, s.y + .03, -s.d); hero.rotation.set(grade, head, -s.bank - (s.roll ? Math.sign(s.roll) * Math.PI * 2 - s.roll : 0) - (s.crash ? ss(0, 1, s.crash) * Math.sin(s.crash * 3.14) * 1.4 : 0)); if (s.crash) s.crash = Math.max(0, s.crash - dt * .8); if (!s.air) hero.rotation.z = -s.bank; hero.updateMatrixWorld(true);
  pose(ss(0, 1, s.m)); s.spin -= (s.air ? 25 : s.v / .35) * dt; wheels.forEach(w => { w.rotation.x = s.spin % 6.2832; w.rotation.y = w.name.startsWith("SpinF") ? -s.vu * .018 * (1 - s.m) : 0; });
  const m = ss(.2, 1, s.m), pw = s.m > .5 ? .3 + .7 * s.nitro : s.nitro; flameMat.uniforms.uJet.value = m; flameMat.uniforms.uPow.value = pw; flames.forEach(f => { f.visible = pw > .02; f.position.set(f.userData.s * (.63 - .01 * m), .36 + .155 * m, 2.3 + .92 * m); const r = .085 + .1 * m; f.scale.set(r, r, (1.6 + 3.6 * m) * (.35 + .65 * pw)); });
  // spray and smoke behind the wheels
  if (!s.air) for (let i = 0; i < 2; i++) puff(hero.localToWorld(q1.set((i ? 1 : -1) * (.85 + Math.random() * .2), .12, 1.7)), q2.set((Math.random() - .5) * 3, .8 + 1.6 * Math.random(), -s.v * (.5 + .2 * Math.random())), WHITE, .1 + .1 * Math.abs(inp.x), .35, .6, 1.7);
  if (s.slow > .3 && !calm) for (let i = 0; i < 2; i++) puff(hero.localToWorld(q1.set((Math.random() - .5) * 3, .3 + Math.random() * .7, (Math.random() - .5) * 4)), q2.set((Math.random() - .5) * 6, Math.random() * 5, -s.v * .93), BLUE, 1, .1, .45, 0, 6);
  for (let i = 0; i < PN; i++) if (P.life[i] > 0) { P.life[i] -= dt; for (let k = 0; k < 3; k++) P.p[i * 3 + k] += P.v[i * 3 + k] * dt; P.v[i * 3 + 1] -= P.g[i] * dt; P.s[i] += P.grow[i] * dt; P.c[i * 4 + 3] = P.a[i] * Math.max(0, P.life[i] / P.max[i]); } for (const k of ["position", "aC", "aS"]) pg.attributes[k].needsUpdate = true;
  bits.forEach(b => { if (b.t > 0) { b.t -= dt; b.v.y -= 14 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 5; b.m.rotation.y += dt * 3; b.m.visible = b.t > 0; } });
  vapor.visible = s.cone > .02; vapor.material.uniforms.uA.value = Math.sin(s.cone * 3.14); vapor.scale.setScalar(.75 + (1 - s.cone) * .8); vapor.position.set(0, .5, .4 + (1 - s.cone) * 1.5);
  // rivals keep close: they transform a moment after the player
  for (const r of rivals) {
    const base = s.to ? 128 : 59, gap = r.d - s.d; r.v += (base * (1 + .05 * Math.sin(s.t * .13 + r.i * 2)) + (gap < -60 ? 14 : 0) + (gap < -300 ? 60 : 0) - (gap > 260 ? 12 : 0) - r.v) * Math.min(1, dt); r.d += r.v * dt; if (gap < -900 || gap > 1300) r.d = s.d + (gap < 0 ? -60 : 330) + r.i * 25;
    r.m = clamp(r.m + (s.to - .5) * dt * (1.1 - r.i * .12), 0, 1); const c = corridor(r.d), lane = r.i % 2 ? 3.6 : -3.6, k = ss(.4, 1, r.m), wantU = lane * (1 - k) + k * clamp((r.i - 2) * 17 + 8 * Math.sin(s.t * .5 + r.i), c.l + 3, c.r - 3); let fl = Math.max(0, height(r.u, r.d + 40), height(r.u, r.d)); const wantY = roadY(r.d) * (1 - k) + k * Math.min(48, Math.max(roadY(r.d) + 20 + r.i * 6, fl + 9));
    r.u += (wantU - r.u) * Math.min(1, dt * 1.5); r.y += (wantY - r.y) * (r.y ? Math.min(1, dt * (r.m > 0 ? 2 : 8)) : 1); if (r.m === 0) r.y = roadY(r.d); r.sets[0].visible = r.m < .5; r.sets[1].visible = r.m >= .5;
    r.g.position.set(roadX(r.d) + r.u, r.y + .03, -r.d); r.g.rotation.set(Math.atan(slope(roadY, r.d)) * (1 - k), -Math.atan(slope(roadX, r.d)), -(wantU - r.u) * .06 * k); r.g.visible = gap > -40 && gap < 1400; const close = Math.abs(gap) < 70; if (close !== r.close) { r.close = close; r.g.traverse(o => { o.castShadow = close; }); }
  }
}
// ---------- camera ----------
const camPos = V(0, 0, 0), look = V(0, 0, 0), vel = V(0, 0, 0); let fov = 62;
function follow(dt) {
  const m = ss(0, 1, s.m), port = cam.aspect < .9 ? 1.18 : 1, back = (6.6 + 4.6 * m + 1.1 * s.nitro) * port * (1 - .2 * s.slow), up = 2.25 + 1.0 * m, th = -Math.atan(slope(roadX, s.d) + s.vu / s.v * (.5 - .2 * m)), sw = s.slow * s.side * (port > 1 ? .5 : 1), a = th + sw;
  q1.set(hero.position.x + Math.sin(a) * back, hero.position.y + up - s.vy * .035 * m - (s.slow * .7), hero.position.z + Math.cos(a) * back); q1.y = Math.max(q1.y, height(s.u, s.d - back) + 1.1, zone(s.d)[0] > .5 || zone(s.d)[1] > .5 ? 1.2 : 0);
  if (!camPos.lengthSq()) camPos.copy(q1); camPos.z = q1.z; camPos.x += (q1.x - camPos.x) * Math.min(1, dt * ((s.air ? 5 : 9) + 14 * s.slow)); camPos.y += (q1.y - camPos.y) * Math.min(1, dt * (s.air ? (s.to ? 6 + 22 * s.slow : 16) : 14)); cam.position.copy(camPos);
  if (s.nitro > .5 && !calm) cam.position.add(q2.set((Math.random() - .5), (Math.random() - .5), 0).multiplyScalar(.035));
  const fwd = 11 * (1 - s.slow * (port > 1 ? 1 : .9)); look.set(hero.position.x - Math.sin(th) * fwd, hero.position.y + 1.15 + .5 * m + slope(roadY, s.d) * fwd * (s.air ? 0 : 1), hero.position.z - Math.cos(th) * fwd); cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(-s.bank * .22 * m);
  fov += ((cam.aspect < .9 ? 74 : 60) + 13 * s.nitro - fov) * Math.min(1, dt * 4); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
// ---------- wet road mirror: the scene seen from under the road ----------
const mirror = new THREE.PerspectiveCamera(), rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType }); mirror.layers.set(1); G.uRefl.value = rt.texture; let mirrorOn = true;
function reflect() {
  G.uReflOn.value = +(mirrorOn && cam.position.y < roadY(s.d) + 26); M.road.envMapIntensity = G.uReflOn.value ? .12 : 1; if (!G.uReflOn.value) return;
  const n = q1.set(0, 1, slope(roadY, s.d)).normalize(), o = q2.set(0, roadY(s.d), -s.d), flip = p => p.addScaledVector(n, -2 * (p.dot(n) - o.dot(n))); const t = wpos.set(0, 0, -20).applyMatrix4(cam.matrixWorld);
  mirror.position.copy(flip(cam.position.clone())); mirror.up.set(0, 1, 0).applyQuaternion(cam.quaternion); mirror.up.addScaledVector(n, -2 * mirror.up.dot(n)); mirror.lookAt(flip(t)); mirror.projectionMatrix.copy(cam.projectionMatrix); mirror.updateMatrixWorld();
  G.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o).applyMatrix4(mirror.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = mirror.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
  R.setRenderTarget(rt); R.clear(); R.render(scene, mirror); R.setRenderTarget(null);
}
// ---------- picture ----------
const post = makePost(R), F = post.U;
const force = new URLSearchParams(location.search).get("q"); let level = force ? +force : 1;   // 0 best … 4 lightest; adapts to the computer
function size() { const w = innerWidth, h = innerHeight, k = [Math.min(devicePixelRatio, 1.5), 1, .85, .7, .55][level] ; R.setPixelRatio(k); R.setSize(w, h, false); post.size(Math.round(w * k), Math.round(h * k)); mirrorOn = level < 4; rt.setSize(Math.round(w * k * .36), Math.round(h * k * .36)); cam.aspect = w / h; cam.updateProjectionMatrix(); dust.material.uniforms.uH.value = h * k; }
addEventListener("resize", size); size();
let envAt = -1e9;
function refresh(now) { const w = zone(s.d); F.uExp.value = palette(w, scene, sun, hemi); M.pine.color.setScalar(1 - .45 * w[1]); const key = w[0] * 10 + w[2] * 100; if (now || Math.abs(key - envAt) > 1.2) { envAt = key; refreshEnv(); } }
function trail() {
  for (const t of trails) { const on = s.m > .97 ? clamp(Math.abs(s.vu) / 40 + s.nitro * .8 + .12, 0, 1) : 0; t.pts.unshift([hero.localToWorld(V(t.s * 3.4, .52, .9)), on]); if (t.pts.length > TN) t.pts.pop(); const p = t.g.attributes.position.array, a = t.g.attributes.aA.array; for (let i = 0; i < TN; i++) { const q = t.pts[Math.min(i, t.pts.length - 1)], w = .025 + i * .0022; p.set([q[0].x - w, q[0].y - w * .3, q[0].z, q[0].x + w, q[0].y + w * .3, q[0].z], i * 6); a[i * 2] = a[i * 2 + 1] = q[1] * .6 * (1 - i / TN) * (i < t.pts.length ? 1 : 0); } t.g.attributes.position.needsUpdate = t.g.attributes.aA.needsUpdate = true; }
}
let shown = -1;
function draw(dt) {
  R.info.reset();
  G.uTime.value += dt; stream(s.d); refresh(); follow(dt); if (dt) trail(); sky.position.copy(cam.position); water.position.set(cam.position.x, 0, cam.position.z - 1500);
  sun.target.position.set(hero.position.x, hero.position.y, hero.position.z - 26); sun.position.copy(sun.target.position).addScaledVector(G.uSunDir.value, 210); sun.target.updateMatrixWorld();
  R.shadowMap.needsUpdate = true; reflect(); q1.copy(G.uSunDir.value).multiplyScalar(4000).add(cam.position).project(cam); const vis = clamp(1.6 - Math.hypot(q1.x, q1.y) * .55, 0, 1); F.uSun2.value.set(q1.x * .5 + .5, q1.y * .5 + .5, q1.z < 1 ? vis : 0);
  q1.copy(hero.position); q1.y += .7; q1.project(cam); F.uFocus.value.set(q1.x * .5 + .5, q1.y * .5 + .5, (1.5 + 2.2 * s.m) / (2 * cam.position.distanceTo(hero.position) * Math.tan(cam.fov * .00873)) * 1.15); F.uBlur.value = calm ? 0 : (.045 + .13 * s.nitro) * (1 - s.slow * .8); F.uFlash.value = s.flash * .22; F.uSeed.value = G.uTime.value % 7; post.render(scene, cam);
  const sp = Math.round(s.v * 3.6); if (Math.abs(sp - shown) > 1) { shown = sp; $("speed").textContent = sp; $("place").textContent = 1 + rivals.filter(r => r.d > s.d).length; } const z = zone(s.d), zi = z.indexOf(Math.max(...z)); if (draw.z !== zi) { draw.z = zi; document.querySelectorAll("[data-go]").forEach((b, i) => b.setAttribute("aria-current", i === zi)); }
}
function step(real) { s.slow = Math.max(0, s.slow - real * .5); s.real = real / 2; const dt = real * (1 - .72 * ss(0, .55, s.slow)); for (let i = 0; i < 2; i++) simulate(dt / 2); return dt; }
stream(0, true); refresh(true); step(.016); draw(.016); $("msg").classList.add("off"); $("shift").textContent = name(0);
let last = performance.now(), frames = 0, slowN = 0; const gl = R.getContext(), px = new Uint8Array(4);
function frame(t) {   // every 40th frame is timed to the end of drawing; two slow ones in a row lower the resolution. The gap between frames is no guide: browsers slow down pages in the background
  const real = Math.min(.05, Math.max(0, t - last) / 1000), probe = ++frames % 40 === 0; last = t;
  if (!window.__hold) { const a = performance.now(); draw(step(real)); if (probe) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); frame.ms = performance.now() - a; slowN = frame.ms > 25 ? slowN + 1 : 0; if (!force && slowN > 1 && level < 4) { level++; slowN = 0; size(); } } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// for checks in the browser console: __hold = true freezes the picture, step() and draw() move it by hand
window.__game = { s, step, draw, go, shift, auto, info: () => ({ level, ms: frame.ms, calls: R.info.render.calls, tris: R.info.render.triangles }) };
