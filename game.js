import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAP, BRIDGES, clamp, ss, mod, rnd, noise, fbm, zone, roadX, roadY, slope, height, corridor } from "./world.js";
import { LAPS, START, FINISH, GATES, PADS, RING, STUN, MORPH, AMMO, next, line, racer, grid, engine, cross, pad, tow, graze, order, drive, bump, lock, fire, fly, shoot } from "./race.js";
import { G, palette, patch, skyMaterial, terrainMaterial, roadMaterial, waterMaterial, cityMaterial, neonMaterial, WORDS, makePost } from "./look.js";
import { S, mem, wake, play, volume, prepare, frame as hear } from "./sound.js";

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
  shade: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), pine: patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), lamp: patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.9, 1.3) })), neon: neonMaterial(), wire: patch(new THREE.LineBasicMaterial({ color: "#171216", transparent: true, opacity: .75 })),
};
function cone(y, h, r, n, jag, shade) {
  const p = [], c = [], col = [.55 * shade, .8 * shade, .5 * shade]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, r1 = r * (i % 2 ? jag : 1), r2 = r * ((i + 1) % 2 ? jag : 1), d = .16 * h; p.push(0, y + h, 0, Math.cos(b) * r2, y - ((i + 1) % 2 ? 0 : d), Math.sin(b) * r2, Math.cos(a) * r1, y - (i % 2 ? 0 : d), Math.sin(a) * r1); c.push(...col.map(x => x * 1.25), ...col.map(x => x * .7), ...col.map(x => x * .7)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
M.pine.vertexColors = true;
const PINE = mergeGeometries([cone(-.02, .18, .03, 5, 1, .35), ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => cone(.12 + k * .1, .23 - k * .008, .25 - k * .028, 12, .5, .42 + k * .05).rotateY(k * 1.7))]), PINE_FAR = mergeGeometries([cone(.08, .5, .2, 5, 1, .5), cone(.42, .58, .13, 5, 1, .7)]);
const SIGN = new THREE.PlaneGeometry(1, 1);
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
    const b = [], t = [], lamps = [], heads = [], trees = [], signs = [], put = (arr, u, d, w, h, l, s) => { const e = [at(u, d, 9.7), w, h, l, 0]; e.s = s; arr.push(e); };
    for (let row = 0; row < 4; row++) for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
      const s = rnd(n * 31 + k, row * 2 + (sd > 0)), s2 = rnd(k + 90, n * 13 + row + sd), w = 24 + s * 8, l = 34 + s2 * 9, u = sd * (24.5 + w / 2 + row * 42), d = d0 + 34 + k * 48 + (k > 1 ? 14 : 0) - 8, h = (row ? 60 : 38) + s2 * (row ? 110 : 78);
      if (s > .86 && row < 2) { put(t, u, d, w * 1.05, h * 1.25, w * 1.05, s2); continue; } put(b, u, d, w, h, l, s); put(b, u + (s - .5) * 6, d, w * .62, h + 9 + s * 22, l * .6, s2); if (s2 > .55) { const e = [at(u, d, 9.7 + h + 8), .5, 34, .5, 0]; lamps.push(e); }
    }
    for (let k = 0; k < 12; k++) { const sd = k % 2 ? 1 : -1, r = rnd(n * 17 + 5, k), z = 6 + r * 8, d = d0 + 6 + (k >> 1) * 33 + r * 12, e = [at(sd * (22.6 - r * 2.5), d, 19 + rnd(k, n * 3) * 20 + z / 2), z / 3.4, z, 1, 0]; e.s = (n * 5 + k * 3) % WORDS.length; signs.push(e); }
    for (const q of BRIDGES) if (q >= m0 && q < m0 + CH) { put(b, 0, d0 + q - m0, 62, 7, 7, .1); b.at(-1)[0].y = 62; }
    for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) { const d = d0 + k * 25; lamps.push([at(sd * 9, d, 10), .14, 7, .14], [at(sd * 8.2, d, 16.9), 1.8, .1, .12]); heads.push([at(sd * 7.7, d, 16.72), .8, .12, .3]); for (const o of [8, 16.5]) trees.push([at(sd * 11.4, d + o, 9.9), 1.5, 1.35 + rnd(k, n + o) * .5, 1.5, k + o]); }
    for (const [list, geo_, mat] of [[b, BOX, M.city], [t, CYL, M.tower], [signs, SIGN, M.neon]]) if (list.length) { const gg = geo_.clone(); gg.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(list.map(e => e.s)), 1)); add(inst(gg, mat, list, false), gg); }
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
// light copies for the rivals and the mirror: nine materials baked into three (paint, body, lamps), so that twelve racers cost few draw calls
const bodyMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .35 })), lampMat = patch(new THREE.MeshBasicMaterial({ vertexColors: true })); let rivalPaint;
const lite = ["LiteCar", "LiteJet"].map(n => {
  const o = model.getObjectByName(n), sets = [[], [], []], g = new THREE.Group(); o.removeFromParent(); o.updateMatrixWorld(true);
  o.traverse(e => { if (!e.isMesh) return; const m = e.material, k = m.name === "Paint" ? 0 : m.name.startsWith("Light") ? 2 : 1, q = e.geometry.clone().applyMatrix4(e.matrixWorld), c = k === 2 ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : m.color; if (!k) rivalPaint = m; for (const a of Object.keys(q.attributes)) if (a !== "position" && a !== "normal") q.deleteAttribute(a); const n = q.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3); if (k) q.setAttribute("color", new THREE.BufferAttribute(f, 3)); sets[k].push(q); });
  sets.forEach((l, k) => { if (l.length) { const m = new THREE.Mesh(mergeGeometries(l), [rivalPaint, bodyMat, lampMat][k]); m.castShadow = k < 2; g.add(m); } }); return g;
});
const flameGeo = new THREE.CylinderGeometry(1, .12, 1, 20, 12, true).rotateX(-Math.PI / 2).translate(0, 0, .5), flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: G.uTime, uJet: { value: 0 }, uPow: { value: 1 } },
  vertexShader: `varying vec3 vP, vN2, vV; void main(){ vP = position; vec4 w = modelViewMatrix * vec4(position, 1.); vN2 = normalMatrix * vec3(position.xy, 0.); vV = w.xyz; gl_Position = projectionMatrix * w; }`,
  fragmentShader: `varying vec3 vP, vN2, vV; uniform float uTime, uJet, uPow; void main(){ float z = vP.z, f = abs(dot(normalize(vN2), normalize(vV))), a = pow(f, 1.6) * pow(max(0., 1. - z), 1.5) * smoothstep(0., .03, z) * (.8 + .2 * sin(uTime * 90. + z * 24.));
    float dia = pow(max(0., cos(z * 44. - .5)), 5.) * (1. - z) * uJet; vec3 c = mix(mix(vec3(1., .82, .5), vec3(1., .3, .05), smoothstep(0., .6, z)), mix(vec3(.75, .6, 1.), vec3(.32, .16, 1.), smoothstep(0., .5, z)), uJet); gl_FragColor = vec4(c * (a * 3.2 + dia * pow(f, 3.) * 6.) * uPow, 1.); }` });
const flames = [-1, 1].map(s => { const m = new THREE.Mesh(flameGeo, flameMat); m.userData.s = s; hero.add(m); m.layers.enable(1); m.frustumCulled = false; return m; });
hero.traverse(o => { if (o.isMesh && !flames.includes(o)) o.layers.disable(1); }); const ghost = lite.map(o => { const q = o.clone(); q.traverse(e => e.layers.set(1)); hero.add(q); return q; });   // the player's own reflection
const NAMES = [["Вы", "#ffffff"], ["Рубин", "#c3141c"], ["Лёд", "#e8e4dc"], ["Янтарь", "#e0a010"], ["Изумруд", "#1c7a48"], ["Аметист", "#6a35b0"], ["Оникс", "#26262e"], ["Коралл", "#ff5a3c"], ["Лайм", "#8fc21a"], ["Бирюза", "#0fa3a3"], ["Роза", "#d8408a"], ["Медь", "#8a4a22"]];
const flame2 = flameMat.clone(); flame2.uniforms.uTime = G.uTime; flame2.uniforms.uJet.value = 1;
const rivals = NAMES.slice(1).map(([, c], i) => {
  const g = new THREE.Group(); g.rotation.order = "YXZ"; const paint = patch(rivalPaint.clone()); paint.color.set(c); paint.emissive.copy(paint.color).multiplyScalar(.08); const sets = lite.map(o => { const q = o.clone(); q.traverse(e => { if (e.material === rivalPaint) e.material = paint; }); g.add(q); return q; });
  const fire = [-1, 1].map(k => { const m = new THREE.Mesh(flameGeo, flame2); m.userData.s = k; g.add(m); return m; }); scene.add(g); return racer(i + 1, { g, sets, fire });
}); pose(0);

// ---------- gates: orange arches for the car, blue rings for the jet, a chequered one for start and finish ----------
const lampO = patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.7, .25) })), lampB = patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, 2.2, 5.5) })), lampX = patch(new THREE.MeshBasicMaterial({ color: "#5b5560" })), dark = patch(new THREE.MeshStandardMaterial({ color: "#1c1a22", roughness: .5, metalness: .4 }));
const box = (w, h, l, x, y, z = 0) => BOX.clone().scale(w, h, l).translate(x, y, z), frameGeo = mergeGeometries([box(.9, 8.4, 1.2, -9.6, -.6), box(.9, 8.4, 1.2, 9.6, -.6), box(20.1, 1.1, 1.2, 0, 7.2)]), stripGeo = mergeGeometries([box(.25, 7, .2, -9.05, .2, .62), box(.25, 7, .2, 9.05, .2, .62), box(18.3, .25, .2, 0, 6.95, .62)]), ringGeo = new THREE.TorusGeometry(RING, .42, 10, 64), ringDark = mergeGeometries([0, 1, 2, 3].map(k => new THREE.BoxGeometry(2.6, 1.6, 1.6).translate(0, RING + .5, 0).rotateZ(k * Math.PI / 2 + Math.PI / 4)));
const gates = GATES.map(g => { const o = new THREE.Group(), lit = new THREE.Mesh(g.air ? ringGeo : stripGeo, g.air ? lampB : lampO); o.add(lit, new THREE.Mesh(g.air ? ringDark : frameGeo, dark)); scene.add(both(o)); return { g, o, lit, at: -1, done: -1 }; });
await document.fonts.load("800 90px Onest", "СТАРТ");
const startGate = (() => {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 160; const x = c.getContext("2d"); x.fillStyle = "#f4efe6"; x.fillRect(0, 0, 1024, 160); x.fillStyle = "#15121a"; for (let i = 0; i < 26; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2 && (i < 6 || i > 19)) x.fillRect(i * 40, k * 40, 40, 40); x.font = "800 62px Onest, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("СТАРТ • ФИНИШ", 520, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = patch(new THREE.MeshBasicMaterial({ map: t })), o = new THREE.Group(), bar = new THREE.Mesh(new THREE.PlaneGeometry(18.3, 2.86).translate(0, 8.6, .7), m); o.add(bar, new THREE.Mesh(frameGeo, dark));
  const q = document.createElement("canvas"); q.width = 256; q.height = 32; const z = q.getContext("2d"); z.fillStyle = "#e9e4dc"; z.fillRect(0, 0, 256, 32); z.fillStyle = "#17141c"; for (let i = 0; i < 16; i++) for (let k = 0; k < 2; k++) if ((i + k) % 2) z.fillRect(i * 16, k * 16, 16, 16); const lt = new THREE.CanvasTexture(q); lt.colorSpace = THREE.SRGBColorSpace; o.add(new THREE.Mesh(new THREE.PlaneGeometry(16, 2).rotateX(-Math.PI / 2).translate(0, .05, 0), patch(new THREE.MeshLambertMaterial({ map: lt, polygonOffset: true, polygonOffsetFactor: -4 })))); scene.add(both(o)); return o;
})();
function placeGates() {
  for (const q of gates) { const at = q.g.m + LAP * Math.ceil((s.d - 25 - q.g.m) / LAP); if (at !== q.at) { q.at = at; q.o.position.set(roadX(at) + q.g.u, roadY(at) + q.g.y, -at); q.o.rotation.y = -Math.atan(slope(roadX, at)); } q.o.visible = at - s.d < 1500; q.lit.material = q.done === at ? lampX : q.g.air ? lampB : lampO; }
  for (const q of pads) { const at = q.m + LAP * Math.ceil((s.d - 25 - q.m) / LAP); q.o.visible = at - s.d < 420; if (q.o.visible) { q.o.position.set(roadX(at) + q.u, roadY(at) + .06, -at); q.o.rotation.set(0, -Math.atan(slope(roadX, at)), 0); } }
  const at = START + LAP * Math.ceil((s.d - 25 - START) / LAP); startGate.position.set(roadX(at), roadY(at), -at); startGate.rotation.y = -Math.atan(slope(roadX, at)); startGate.visible = at - s.d < 1500;
}
// boost pads: glowing arrows on the road
const pads = (() => { const c = document.createElement("canvas"); c.width = 128; c.height = 256; const x = c.getContext("2d"); x.strokeStyle = "#fff"; x.lineWidth = 20; x.lineJoin = "round"; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(22, 82 + k * 82); x.lineTo(64, 34 + k * 82); x.lineTo(106, 82 + k * 82); x.stroke(); } const t = new THREE.CanvasTexture(c), m = patch(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(.3, 2.2, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })), g = new THREE.PlaneGeometry(3.4, 9).rotateX(-Math.PI / 2);
  return PADS.map(([m0, u]) => { const o = new THREE.Mesh(g, m); scene.add(o); return { m: m0, u, o }; }); })();
// rain: streaks in a box that travels with the camera; the slant comes from the speed
const rain = (() => { const N = 1500, p = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const q = [rnd(i, 1) * 44, rnd(i, 2) * 26, rnd(i, 3) * 60]; p.set([...q, ...q], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aE", new THREE.BufferAttribute(e, 1));
  const o = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: G.uTime, uRain: G.uRain, uV: { value: 0 } }, vertexShader: `attribute float aE; uniform float uTime, uV, uRain; varying float vA; void main(){ vec3 B = vec3(44., 26., 60.), c = cameraPosition - vec3(0., 0., 22.), p = mod(position - vec3(0., uTime * 34., 0.) - c, B) - B * .5; vA = uRain * (1. - aE) * smoothstep(30., 18., length(p.xy)) * .32 / (1. + uV * .008); p += c + aE * vec3(0., 1.15, -uV * .007); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(.75, .85, 1.) * vA, 1.); }` })); o.frustumCulled = false; o.visible = false; scene.add(o); return o; })();
// light beams in front of every car, one mesh for all twelve
const beam = (() => { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, .16, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.5).scale(1, .62, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: G.uNight, uRain: G.uRain }, vertexShader: `varying float vZ; varying vec3 vN2, vV; void main(){ vZ = -position.z; mat4 M = modelViewMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.); vN2 = mat3(M) * vec3(position.x, position.y * 2.6, 0.); vV = w.xyz; gl_Position = projectionMatrix * w; }`, fragmentShader: `uniform float uNight, uRain; varying float vZ; varying vec3 vN2, vV; void main(){ float f = abs(dot(normalize(vN2), normalize(vV))); gl_FragColor = vec4(vec3(1., .9, .74) * pow(f, 1.7) * pow(clamp(1. - vZ, 0., 1.), 2.2) * smoothstep(0., .04, vZ) * uNight * (.16 + .2 * uRain), 1.); }` }), 12); m.frustumCulled = false; m.visible = false; scene.add(m); return m; })();
// the ghost of the player's best race
const shade = (() => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: `varying vec3 vN2, vV; void main(){ vec4 w = modelViewMatrix * vec4(position, 1.); vN2 = normalMatrix * normal; vV = w.xyz; gl_Position = projectionMatrix * w; }`, fragmentShader: `uniform float uA; varying vec3 vN2, vV; void main(){ float f = 1. - abs(dot(normalize(vN2), normalize(vV))); gl_FragColor = vec4(vec3(.35, .85, 1.) * (.06 + .9 * f * f) * uA, 1.); }` }), g = new THREE.Group(), sets = lite.map(o => { const q = o.clone(); q.traverse(e => { e.castShadow = false; if (e.isMesh) e.material = m; }); g.add(q); return q; }); g.visible = false; g.rotation.order = "YXZ"; scene.add(g); return { g, m, sets, run: mem.get("best"), rec: [] }; })();
/** where the best run was after t seconds: [d, u, y, m] */
function bestAt(t) { const r = shade.run?.p; if (!r) return null; const k = clamp(t / .2, 0, r.length - 1.001), i = Math.floor(k), f = k - i; return r[i].map((a, j) => a + (r[i + 1][j] - a) * f); }
function bestTime(d) { const r = shade.run?.p; if (!r || d < r[0][0]) return null; let a = 0, b = r.length - 1; while (b - a > 1) { const c = a + b >> 1; r[c][0] < d ? a = c : b = c; } return .2 * (a + clamp((d - r[a][0]) / Math.max(.01, r[b][0] - r[a][0]), 0, 1)); }
const tags = [0, 1, 2].map(() => { const e = document.createElement("div"); e.className = "tag"; e.innerHTML = "<i></i><span></span>"; document.body.insertBefore(e, $("aim")); return e; });
// rockets
const rockets = [], shells = Array.from({ length: 14 }, () => { const g = new THREE.Group(), b = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(.13, .13, 1.5, 10), new THREE.ConeGeometry(.13, .45, 10).translate(0, .97, 0), new THREE.BoxGeometry(.7, .3, .03).translate(0, -.6, 0), new THREE.BoxGeometry(.03, .3, .7).translate(0, -.6, 0)]).rotateX(-Math.PI / 2), M.steel), f = new THREE.Mesh(flameGeo, flame2); f.position.z = .7; f.scale.set(.17, .17, 2.6); g.add(b, f); g.visible = false; scene.add(both(g)); return g; });

// wing-tip ribbons
const TN = 70, trails = [-1, 1].map(s => { const g = new THREE.BufferGeometry(), p = new Float32Array(TN * 6), a = new Float32Array(TN * 2), ix = []; for (let i = 1; i < TN; i++) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); g.setAttribute("position", new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aA", new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute float aA; varying float vA; void main(){ vec4 m = viewMatrix * vec4(position, 1.); vA = aA * smoothstep(3., 9., -m.z); gl_Position = projectionMatrix * m; }`, uniforms: { uC: { value: new THREE.Color(1.05, .98, .92) } }, fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC, vA); }` })); m.frustumCulled = false; scene.add(m); return { s, g, pts: [], c: m.material.uniforms.uC.value }; });
// soft particles: spray, smoke, sparks
const PN = 900, P = { i: 0, p: new Float32Array(PN * 3), v: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN), life: new Float32Array(PN), max: new Float32Array(PN), grow: new Float32Array(PN), g: new Float32Array(PN), a: new Float32Array(PN) }, pg = new THREE.BufferGeometry();
pg.setAttribute("position", new THREE.BufferAttribute(P.p, 3)); pg.setAttribute("aC", new THREE.BufferAttribute(P.c, 4)); pg.setAttribute("aS", new THREE.BufferAttribute(P.s, 1));
const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } }, vertexShader: `attribute vec4 aC; attribute float aS; uniform float uH; varying vec4 vC; void main(){ vC = aC; vec4 m = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(aS * uH / max(-m.z, .5), 420.); vC.a *= smoothstep(1., 4., -m.z); }`, fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb, vC.a * pow(max(0., 1. - r), 1.4)); }` })); dust.frustumCulled = false; scene.add(dust);
function puff(p, v, col, a, size, life, grow = 0, g = 0) { const i = P.i = (P.i + 1) % PN; P.p.set([p.x, p.y, p.z], i * 3); P.v.set([v.x, v.y, v.z], i * 3); P.c.set([col.r, col.g, col.b, a], i * 4); P.a[i] = a; P.s[i] = size; P.life[i] = P.max[i] = life; P.grow[i] = grow; P.g[i] = g; }
const vapor = new THREE.Mesh(new THREE.TorusGeometry(2.5, .8, 14, 48).scale(1, 1, 1.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uN: G.uN, uTime: G.uTime }, vertexShader: `varying vec3 vP, vN2, vV; void main(){ vP = position; vN2 = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = m.xyz; gl_Position = projectionMatrix * m; }`, fragmentShader: `uniform float uA, uTime; uniform sampler2D uN; varying vec3 vP, vN2, vV; void main(){ float n = texture2D(uN, vec2(atan(vP.y, vP.x) * .32, vP.z * .25 + uTime)).g, f = abs(dot(normalize(vN2), normalize(vV))); gl_FragColor = vec4(vec3(1.05, 1., .98), pow(f, 1.5) * (.35 + n) * .5 * uA); }` })); vapor.visible = false; hero.add(vapor);
const bits = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(BOX, M.steel); m.scale.set(.08, .34, 2.6); m.visible = false; scene.add(m); return { m, v: V(0, 0, 0), t: 0 }; });

// ---------- state ----------
const s = { ...racer(0), d: 0, u: 3.4, vu: 0, vy: 0, v: 55, bank: 0, roll: 0, air: false, nitro: 0, slow: 0, hit: 0, crash: 0, cone: 0, shake: 0, tow: 0, side: 0, auto: true, flash: 0, t: 0, wheel: 0 };
const all = [s, ...rivals], game = { mode: "free", t: 0, shots: {}, night: 0, bolt: 0, slowmo: 0, split: null };   // mode: free ride, count(down), race, done
const keys = new Set(), DOWN = c => keys.has(c), say = (t, ms = 1900) => { const n = $("note"); n.textContent = t; n.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => n.classList.remove("on"), ms); };
function shift(to = 1 - s.to) {
  if (to === s.to) return; s.to = to; s.cone = 0; s.slow = calm ? 0 : 1; s.side = rnd(Math.floor(s.d), 5) > .5 ? 1 : -1; s.flash = calm ? 0 : .35; play(to ? "jet" : "car", .8); $("shift").textContent = to ? name(1) : name(0);
  if (to) { s.vy = Math.max(s.vy, 6); s.air = true; }
}
function auto(on) { s.auto = on; $("auto").textContent = "Автопилот: " + (on ? "вкл" : "выкл"); $("auto").setAttribute("aria-pressed", on); }
function go(i) {
  const base = Math.floor(s.d / LAP) * LAP, to = [150, 3300, 6700][i]; reset(); s.d = base + to; s.u = i ? next(s.d).prev.u : 0; s.to = s.m = i ? 1 : 0; s.y = roadY(s.d) + (i ? 40 : 0); s.air = !!i; s.v = i ? 130 : 70; rivals.forEach((r, k) => Object.assign(r, racer(r.i), { d: s.d + (k % 3 ? 25 + k * 17 : -15 - k * 9), v: s.v, m: s.m, to: s.to, u: (k % 4 - 1.5) * 3.2, y: s.y })); arrive();
}
function reset() { Object.assign(s, racer(0), { vu: 0, vy: 0, bank: 0, roll: 0, air: false, nitro: 0, slow: 0, hit: 0, crash: 0, cone: 0, flash: 0 }); rockets.length = 0; s.shake = 0; G.uBoom.value.w = 0; view.i = 0; view.yaw = view.pitch = 0; keys.clear(); }
function arrive() { $("shift").textContent = name(s.to); trails.forEach(t => t.pts.length = 0); P.life.fill(0); P.c.fill(0); gates.forEach(g => g.done = -1); camPos.set(0, 0, 0); draw.z = -1; stream(s.d, true); refresh(true); }
function mode(m) { game.mode = m; document.body.dataset.mode = m; game.t = 0; }
function start() { mode("count"); game.t = -3.2; game.night = 0; game.split = null; game.slowmo = 0; game.last = false; shade.rec = []; game.shots = {}; game.count = 0; reset(); grid(all); auto(false); arrive(); $("panel").hidden = true; }
function free() { game.night = 0; $("night").textContent = "Ночь"; mode("free"); $("panel").hidden = true; auto(true); go(0); }
function finish() { const o = order(all).indexOf(s), old = shade.run?.t; mode("done"); game.t = s.done; game.slowmo = calm ? 0 : 2; game.record = !old || s.done < old ? (old ? "Новый рекорд, быстрее на " + num(old - s.done) + " с" : "Первый результат записан, в следующий раз рядом поедет ваш призрак") : "Ваш рекорд " + clock(old); if (!old || s.done < old) { shade.run = { t: s.done, p: shade.rec }; mem.set("best", shade.run); } play(o < 3 ? "win" : "go", .7); auto(true); view.i = 1; $("panel").hidden = false; $("menu").hidden = true; $("results").hidden = false; $("again").focus({ preventScroll: true }); results(); }
const num = x => Math.abs(x).toFixed(1).replace(".", ","), clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;
function results() { const o = order(all), p = o.indexOf(s) + 1; $("title").textContent = p === 1 ? "Победа" : `${p} место из ${all.length}`; $("table").replaceChildren(...o.map(r => { const li = document.createElement("li"), dot = document.createElement("i"), t = document.createElement("span"), b = document.createElement("b"); dot.style.background = r === s ? "#ff9a3c" : NAMES[r.i][1]; t.textContent = NAMES[r.i][0]; b.textContent = r.done ? clock(r.done) : "едет"; if (r === s) li.className = "me"; li.append(dot, t, b); return li; })); $("sum").textContent = `Ворота ${s.got} из ${GATES.length * LAPS}, сбито соперников ${s.shot}. ${game.record}.`; }
const touch = matchMedia("(pointer: coarse), (max-width: 700px)").matches, name = jet => (jet ? "В машину" : "В самолёт") + (touch ? "" : " (пробел)");
const steerKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS", "ShiftLeft", "ShiftRight"], view = { i: 0, yaw: 0, pitch: 0, a: 0, p: 0, drag: null, idle: 0 }, VIEWS = [["сзади", 0, 0], ["сбоку", 1.45, .02], ["спереди", 2.75, .06], ["сверху", .5, .75]];
function look2() { view.i = (view.i + 1) % VIEWS.length; view.yaw = view.pitch = 0; say("Вид " + VIEWS[view.i][0], 1100); }
function launch() { if (s.stun > 0 || game.mode === "count") return; if (!s.ammo) return say("Ракет нет: дают за каждые третьи ворота", 1400); const k = fire(s, all, rockets); if (k) { k.off = 0; if (!k.to) say("Мимо: впереди нет цели", 1200); } }
function press(c, repeat) { if (game.mode === "done" || !$("panel").hidden) return; if (repeat && !steerKeys.includes(c)) return; if (c === "KeyC") return look2(); if (c === "KeyF") return launch(); if (steerKeys.includes(c)) { keys.add(c); if (s.auto) { auto(false); say("Управление у вас"); } } else if (c === "Space") { if (game.mode !== "count") shift(); if (s.auto) auto(false); } else if (c === "KeyR") roll(); }
function roll() { if (s.m > .9 && !s.roll) s.roll = (s.vu < 0 ? -1 : 1) * Math.PI * 2; }
for (const t of ["pointerdown", "keydown"]) addEventListener(t, wake, true);
const SOUND = ["Звук: выкл", "Звук: без музыки", "Звук: всё"]; function mute(l) { volume(l); $("sound").textContent = SOUND[l]; } mute(S.level); $("sound").onclick = e => { mute((S.level + 2) % 3); e.currentTarget.blur(); };
$("night").onclick = e => { game.night = 1 - game.night; e.currentTarget.textContent = game.night ? "День" : "Ночь"; e.currentTarget.blur(); };
addEventListener("keydown", e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (!$("panel").hidden) return; if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault(); if (e.code === "KeyM" && !e.repeat) return mute((S.level + 2) % 3); if (e.code === "Escape" && game.mode !== "free") return free(); press(e.code, e.repeat); }); addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
document.querySelectorAll("[data-key]").forEach(b => { const k = b.dataset.key; b.addEventListener("pointerdown", e => { b.setPointerCapture(e.pointerId); press(k); }); for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, () => keys.delete(k)); });
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { go(+b.dataset.go); b.blur(); }); $("shift").onclick = e => { press("Space"); e.currentTarget.blur(); }; $("view").onclick = e => { look2(); e.currentTarget.blur(); }; $("fire").onclick = e => { press("KeyF"); e.currentTarget.blur(); }; $("exit").onclick = $("ride").onclick = $("ride2").onclick = free; $("race").onclick = $("begin").onclick = $("again").onclick = e => { start(); e.currentTarget.blur(); };
$("c").addEventListener("pointerdown", e => { $("c").setPointerCapture(e.pointerId); view.drag = [e.clientX, e.clientY]; }); $("c").addEventListener("pointermove", e => { if (!view.drag) return; view.yaw -= (e.clientX - view.drag[0]) * .008; view.pitch = clamp(view.pitch + (e.clientY - view.drag[1]) * .005, -.5, 1.2); view.drag = [e.clientX, e.clientY]; view.idle = 0; }); for (const t of ["pointerup", "pointercancel"]) $("c").addEventListener(t, () => { view.drag = null; });
 $("auto").onclick = e => { auto(!s.auto); keys.clear(); e.currentTarget.blur(); };

function pilot() {   // the autopilot drives by the same ideal line as the rivals
  const { g, at } = next(s.d + 4), jet = g.air; if (jet !== !!s.to && s.t - (pilot.t || -9) > 1) { pilot.t = s.t; shift(+jet); }
  if (s.to && at - s.d > 480 && at - s.d < 486) roll();
  const [lu, ly] = line(s.d + s.v * .45), u = s.to ? lu : 2.6 * Math.sin(s.d / 210); return { x: clamp((u - s.u) * .09 - s.vu * .05, -1, 1), y: s.to ? clamp((ly - (s.y - roadY(s.d))) * .1 - s.vy * .06, -1, 1) : 1, boost: s.boost ? s.n > .03 : s.n > .7 };
}
function boom(k) {   // a rocket has hit
  const o = k.to, p = V(roadX(o.d) + o.u, o.y + .8, -o.d), v = -o.v * .7; if (o.d - s.d < 900 && o.d - s.d > -60) { for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, b = Math.random() * 2 - .6, c = 4 + 12 * Math.random(); puff(p, q2.set(Math.cos(a) * c, b * c, v + Math.sin(a) * c), i % 3 ? SPARK : FIRE, 1, .3 + Math.random() * .9, .35 + .5 * Math.random(), 1.5, 6); } for (let i = 0; i < 16; i++) puff(p, q2.set((Math.random() - .5) * 9, 2 + 6 * Math.random(), v * .8), SMOKE, .7, 1.5, 1.5, 4); G.uBoom.value.set(p.x, p.y + 1, p.z, 14); }
  { const far = Math.abs(o.d - s.d), g = 1 / (1 + (far / 60) ** 2); play(far < 90 ? "boom" : "far", o === s ? 1 : Math.max(k.by === s ? .45 : 0, g), clamp((o.u - s.u) / 20, -.8, .8)); s.shake = Math.max(s.shake, o === s ? 1 : g * .7); if (o === s && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(180); }
  if (o === s) { s.vy = 0; s.vu = (Math.random() < .5 ? -1 : 1) * 14; s.flash = calm ? 0 : 1; say("В вас попали"); } else if (k.by === s) say("Сбит: " + NAMES[o.i][0]);
}
let dusk = 0, thunder = 0;
function weather(dt) {   // the second lap is run at night, away from the coast it rains
  const goal = game.mode === "free" ? game.night : ss(START + LAP - 1500, START + LAP + 250, s.d); dusk = game.mode === "free" ? dusk + clamp(goal - dusk, -dt * .5, dt * .5) : goal; if (goal && game.mode !== "free" && s.d > START + LAP && !game.last) { game.last = true; say("Последний круг: ночь", 2200); play("go", .5); }
  G.uNight.value = dusk; G.uRain.value = dusk * ss(.15, .85, 1 - zone(s.d)[0]); game.bolt = Math.max(0, game.bolt - dt * 3.2); if (!calm && G.uRain.value > .7 && (thunder -= dt) < 0) { thunder = 7 + 9 * Math.random(); game.bolt = 1; play("thunder", .55 + .4 * Math.random(), Math.random() - .5, .8 + .3 * Math.random(), .5 + Math.random()); }
}
const wpos = V(0, 0, 0), q1 = V(0, 0, 0), q2 = V(0, 0, 0), WHITE = new THREE.Color("#cdb7b0"), PALE = new THREE.Color("#e6dcd6"), SPARK = new THREE.Color(5, 2.2, .5), BLUE = new THREE.Color(1, 2.2, 5), FIRE = new THREE.Color(6, 1, .15), SMOKE = new THREE.Color("#2b2526");
function simulate(dt) {
  s.t += dt; game.t += game.mode === "free" ? 0 : dt; const hold = game.mode === "count", d0 = s.d; if (hold && game.t >= 0) { mode("race"); say("Вперёд!", 900); play("go", .8); } const inp = s.auto ? pilot() : { x: (DOWN("ArrowRight") || DOWN("KeyD")) - (DOWN("ArrowLeft") || DOWN("KeyA")), y: (DOWN("ArrowUp") || DOWN("KeyW")) - (DOWN("ArrowDown") || DOWN("KeyS")), boost: DOWN("ShiftLeft") || DOWN("ShiftRight") }; if (s.stun > 0 && s.to) inp.x *= .4;
  const jet = s.to, ry = roadY(s.d), before = s.v; { const k = hold || s.stun > 0 ? 0 : tow(s, all); s.tow += (k - s.tow) * Math.min(1, dt * 4); if (s.tow > .3) s.n = Math.min(1, s.n + dt * .05); } engine(s, inp.y, inp.boost, s.nitro, dt, 1 + .05 * s.tow); s.gas = inp.y; s.steer = inp.x; s.scrape = false; if (hold) { s.v = 0; s.boost = false; inp.x = 0; } s.nitro += (+s.boost - s.nitro) * Math.min(1, dt * 5); const sv = Math.max(s.v, 25);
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
        const right = s.u > 0; s.u = clamp(s.u, -wall, wall); s.hit += dt; s.scrape = true; s.v *= 1 - dt * .25; if (Math.random() < .7) puff(hero.localToWorld(q1.set(right ? 1 : -1, .6, .6)), q2.set(-Math.sign(s.u) * 3 * Math.random(), 2 + 3 * Math.random(), -s.v * .7), SPARK, 1, .16, .5, 0, 9);
        if (right && zone(s.d)[0] > .8 && s.hit > .55 && s.v > 58) { s.crash = 1; s.air = true; s.vy = 9; s.vu = 26; say("Прорвали ограждение: в самолёт!"); play("clash", 1); s.shake = .7; shift(1); bits.forEach((b, i) => { b.t = 3; b.m.visible = true; b.m.position.copy(hero.position).add(q1.set(1 + Math.random(), .7, -2 + i * .6)); b.v.set(6 + 9 * Math.random(), 5 + 9 * Math.random(), -s.v * (.6 + .5 * Math.random())); }); s.hit = 0; }
      } else s.hit = Math.max(0, s.hit - dt * 2);
    }
  }
  s.u += s.vu * dt; s.y += s.vy * dt; s.d += s.v * dt;
  if (!jet && s.air && s.y <= roadY(s.d)) { s.y = roadY(s.d); s.air = false; s.vy = 0; play("land", .7); s.shake = Math.max(s.shake, .25); for (let i = 0; i < 26; i++) puff(hero.localToWorld(q1.set((i % 2 ? 1 : -1) * .9, .1, 1.4)), q2.set((Math.random() - .5) * 9, 1 + 3 * Math.random(), -s.v * .8), WHITE, .3, .9, .9, 3); }
  if (before < 195 && s.v >= 195 && jet) { s.cone = 1; play("sonic", .75); } s.cone = Math.max(0, s.cone - dt * .9);
  s.m = clamp(s.m + Math.sign(s.to - s.m) * s.real / MORPH, Math.min(s.m, s.to), Math.max(s.m, s.to)); s.flash = Math.max(0, s.flash - dt * 2.2);
  if (s.roll) { const k = Math.sign(s.roll) * Math.min(Math.abs(s.roll), dt * 6.5); s.roll -= k; if (Math.abs(s.roll) < .01) s.roll = 0; }
  s.bank += ((jet ? s.vu / 46 * 1.05 : s.air ? s.vu * .02 : -s.vu * .006) - s.bank) * Math.min(1, dt * 6);
  // place the vehicle
  if (s.spin) s.spin = Math.max(0, s.spin - dt * 1.1);
  const rs = slope(roadX, s.d), head = -Math.atan(rs + s.vu / sv) + (jet ? 0 : ss(0, 1, s.spin) * 6.2832), grade = Math.atan(s.air ? s.vy / sv * 1.3 : slope(roadY, s.d)); hero.position.set(roadX(s.d) + s.u, s.y + .03, -s.d); hero.rotation.set(grade, head, -s.bank - (s.roll ? Math.sign(s.roll) * Math.PI * 2 - s.roll : 0) - (jet ? ss(0, 1, s.spin) * 6.2832 : 0) - (s.crash ? ss(0, 1, s.crash) * Math.sin(s.crash * 3.14) * 1.4 : 0)); if (s.crash) s.crash = Math.max(0, s.crash - dt * .8); if (!s.air) hero.rotation.z = -s.bank; hero.updateMatrixWorld(true);
  pose(ss(0, 1, s.m)); ghost[0].visible = s.m < .5; ghost[1].visible = s.m >= .5; s.wheel -= (s.air ? 25 : s.v / .35) * dt; wheels.forEach(w => { w.rotation.x = s.wheel % 6.2832; w.rotation.y = w.name.startsWith("SpinF") ? -s.vu * .018 * (1 - s.m) : 0; });
  const m = ss(.2, 1, s.m), pw = s.m > .5 ? .3 + .7 * s.nitro : s.nitro; flameMat.uniforms.uJet.value = m; flameMat.uniforms.uPow.value = pw; flames.forEach(f => { f.visible = pw > .02; f.position.set(f.userData.s * (.63 - .01 * m), .36 + .155 * m, 2.3 + .92 * m); const r = .085 + .1 * m; f.scale.set(r, r, (1.6 + 3.6 * m) * (.35 + .65 * pw)); });
  // spray and smoke behind the wheels
  if (!s.air && s.v > 15) for (let i = 0; i < 2; i++) puff(hero.localToWorld(q1.set((i ? 1 : -1) * (.85 + Math.random() * .2), .12, 1.7)), q2.set((Math.random() - .5) * 3, .8 + 1.6 * Math.random(), -s.v * (.5 + .2 * Math.random())), WHITE, .1 + .1 * Math.abs(inp.x), .35, .6, 1.7);
  if (s.nitro > .6 && s.m < .5) puff(hero.localToWorld(q1.set((Math.random() < .5 ? -.63 : .63), .36, 2.6)), q2.set((Math.random() - .5) * 7, 1 + 3 * Math.random(), -s.v * .55), SPARK, 1, .11, .35, 0, 9);
  if (s.slow > .3 && !calm) for (let i = 0; i < 2; i++) puff(hero.localToWorld(q1.set((Math.random() - .5) * 3, .3 + Math.random() * .7, (Math.random() - .5) * 4)), q2.set((Math.random() - .5) * 6, Math.random() * 5, -s.v * .93), BLUE, 1, .1, .45, 0, 6);
  for (let i = 0; i < PN; i++) if (P.life[i] > 0) { P.life[i] -= dt; for (let k = 0; k < 3; k++) P.p[i * 3 + k] += P.v[i * 3 + k] * dt; P.v[i * 3 + 1] -= P.g[i] * dt; P.s[i] += P.grow[i] * dt; P.c[i * 4 + 3] = P.a[i] * Math.max(0, P.life[i] / P.max[i]); } for (const k of ["position", "aC", "aS"]) pg.attributes[k].needsUpdate = true;
  bits.forEach(b => { if (b.t > 0) { b.t -= dt; b.v.y -= 14 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 5; b.m.rotation.y += dt * 3; b.m.visible = b.t > 0; } });
  vapor.visible = s.cone > .02; vapor.material.uniforms.uA.value = Math.sin(s.cone * 3.14); vapor.scale.setScalar(.75 + (1 - s.cone) * .8); vapor.position.set(0, .5, .4 + (1 - s.cone) * 1.5);
  if (!hold && pad(s, d0)) { play("pad", .8); s.flash = calm ? 0 : .5; s.shake = Math.max(s.shake, .3); say("Ускоритель", 800); }
  if (game.mode === "race") { const o = graze(s, all, dt); if (o) { play("pass", .8, o.u > s.u ? .6 : -.6); play("bonus", .35, 0, 1, .12); say("Впритирку: нитро +10%", 1000); } }
  const got = !hold && cross(s, d0); if (got && !got.ok && game.mode === "free") s.stun = 0; else if (got) { const q = gates[GATES.indexOf(got.g)]; if (got.ok) { q.done = q.at; s.flash = calm ? 0 : .3; play("gate", .55, 0, got.g.air ? 1.12 : 1); if (game.mode === "race") { const b = bestTime(q.at); if (b !== null) game.split = [game.t - b, game.t]; } } else say(got.g.air ? "Мимо кольца: нужен самолёт, штраф" : "Мимо арки: нужна машина на дороге, штраф", 2300); if (!got.ok) play("miss", .8); }
  if (s.stun > 0 && Math.random() < .6) puff(hero.localToWorld(q1.set(0, .7, 1.5)), q2.set((Math.random() - .5) * 3, 2, -s.v * .8), SMOKE, .5, .8, .9, 2.5);
  for (const r of rivals) {
    if (!hold) drive(r, all, s, dt, s.t); const gap = r.d - s.d; if (game.mode === "free" && (gap < -300 || gap > 900)) Object.assign(r, racer(r.i), { d: s.d + (gap < 0 ? 420 : -70) + r.i * 6, v: s.v, to: s.to, m: s.m, y: s.y, u: s.to ? s.u : 0 });
    r.spin = Math.max(0, r.spin - dt * .6); r.g.visible = gap > -45 && gap < 1100; if (!r.g.visible) continue; const k = r.m, x = ss(0, 1, r.spin) * 12.566; r.sets[0].visible = k < .5; r.sets[1].visible = k >= .5; r.sets[+(k >= .5)].scale.setScalar(.72 + .28 * Math.abs(k * 2 - 1)); if (Math.abs(k - .5) < .4 && gap < 400) puff(q1.copy(r.g.position), q2.set((Math.random() - .5) * 6, 3, -r.v * .9), BLUE, 1, .16, .4);
    r.lean2 = (r.lean2 || 0) + ((r.lean || 0) - (r.lean2 || 0)) * Math.min(1, dt * 6); r.g.position.set(roadX(r.d) + r.u, r.y + .03, -r.d); r.g.rotation.set(Math.atan(slope(roadY, r.d)) * (1 - k), -Math.atan(slope(roadX, r.d) + r.lean2 / Math.max(r.v, 25)) + (r.to ? 0 : x), -r.lean2 * .03 * k - (r.to ? x : 0));
    const pw = k > .5 ? .35 + .65 * (r.nitro || 0) : r.nitro || 0; r.fire.forEach(f => { f.visible = pw > .05 && gap < 500; f.position.set(f.userData.s * .63, .36 + .155 * k, 2.3 + .92 * k); f.scale.set(.085 + .1 * k, .085 + .1 * k, (1.6 + 3.6 * k) * pw); }); if (r.stun > 0 && gap < 500) puff(q1.copy(r.g.position), q2.set(0, 3, -r.v * .6), SMOKE, .5, 1, 1.1, 3);
    const near = Math.abs(gap) < 70; if (near !== r.near) { r.near = near; r.g.traverse(o => { if (o.isMesh && !r.fire.includes(o)) o.castShadow = near; if (near) o.layers.enable(1); else o.layers.disable(1); }); }
  }
  if (!hold) { bump(all, (a, b) => { if ((a === s || b === s) && s.t - (s.knock || -9) > .7) { s.knock = s.t; play("clash", .5, (a === s ? b : a).u > s.u ? .6 : -.6, .9 + Math.random() * .3); s.shake = Math.max(s.shake, .25); } }); if (game.mode === "race") shoot(all, s, rockets, dt, game.t, game.shots); fly(rockets, dt, boom, () => {}); for (const k of rockets) if (!k.heard) { k.heard = true; play("rocket", k.by === s ? .8 : .7 / (1 + (Math.abs(k.d - s.d) / 50) ** 2), clamp((k.u - s.u) / 12, -.8, .8)); } }
  if (game.mode === "race" && game.t >= shade.rec.length * .2) shade.rec.push([+s.d.toFixed(1), +s.u.toFixed(1), +s.y.toFixed(1), +s.m.toFixed(1)]);
  s.shake = Math.max(0, s.shake - dt * 1.8); G.uBoom.value.w *= Math.exp(-dt * 5); weather(dt);
  shells.forEach((g, i) => { const k = rockets[i]; g.visible = !!k; if (!k) return; g.position.set(roadX(k.d) + k.u, k.y, -k.d); g.rotation.y = -Math.atan(slope(roadX, k.d)); if (Math.abs(k.d - s.d) < 600) puff(q1.copy(g.position), q2.set(0, .4, 0), PALE, .5, .35, .8, 1.3); });
  if (game.mode === "race" || game.mode === "done") for (const r of all) if (!r.done && r.d >= FINISH) { r.done = game.t; if (r === s) finish(); }
}
// ---------- camera ----------
const camPos = V(0, 0, 0), look = V(0, 0, 0), vel = V(0, 0, 0); let fov = 62;
function follow(dt) {
  if (!view.drag && (view.idle += dt) > 1.8) { view.yaw -= view.yaw * Math.min(1, dt * 3); view.pitch -= view.pitch * Math.min(1, dt * 3); } const vk = Math.min(1, dt * (view.drag ? 18 : 5)); view.a += (VIEWS[view.i][1] + view.yaw - view.a) * vk; view.p += (VIEWS[view.i][2] + view.pitch - view.p) * vk;
  const m = ss(0, 1, s.m), port = cam.aspect < .9 ? 1.18 : 1, sl = Math.sin(Math.PI * s.slow), side = Math.min(1, Math.abs(view.a)), dist = (6.6 + 4.6 * m + 1.1 * s.nitro) * port * (1 - .12 * sl), back = dist * Math.cos(view.p), up = (2.25 + 1.0 * m) * (1 - .55 * side) + dist * Math.sin(view.p), th = -Math.atan(slope(roadX, s.d) + s.vu / Math.max(s.v, 25) * (.5 - .2 * m)), a = th + sl * s.side * .28 + view.a;
  q1.set(hero.position.x + Math.sin(a) * back, hero.position.y + up - s.vy * .035 * m - sl * .4, hero.position.z + Math.cos(a) * back); q1.y = Math.max(q1.y, height(q1.x - roadX(-q1.z), -q1.z) + 1.1, zone(s.d)[0] > .5 || zone(s.d)[1] > .5 ? 1.2 : 0);
  if (!camPos.lengthSq()) camPos.copy(q1); camPos.z = q1.z; camPos.x += (q1.x - camPos.x) * Math.min(1, dt * ((s.air ? 5 : 9) + 14 * Math.max(sl, side))); camPos.y += (q1.y - camPos.y) * Math.min(1, dt * (s.air ? (s.to ? 6 + 22 * Math.max(sl, side) : 16) : 14)); cam.position.copy(camPos);
  if (s.shake > .01 && !calm) cam.position.add(q2.set(Math.random() - .5, Math.random() - .5, 0).multiplyScalar(s.shake * .5)); if (s.nitro > .5 && !calm) cam.position.add(q2.set((Math.random() - .5), (Math.random() - .5), 0).multiplyScalar(.035));
  const fwd = 11 * Math.max(0, Math.cos(view.a)) * (1 - ss(0, 1, side)) * Math.cos(view.p); look.set(hero.position.x - Math.sin(th) * fwd, hero.position.y + (1.15 + .5 * m) * (1 - .4 * side) + slope(roadY, s.d) * fwd * (s.air ? 0 : 1), hero.position.z - Math.cos(th) * fwd); cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(-s.bank * .22 * m * (1 - side));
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
const force = new URLSearchParams(location.search).get("q"); let level = force ? +force : 1;   // 0 best … 5 lightest; adapts to the computer, down to 4
function size() { const w = innerWidth, h = innerHeight, k = [Math.min(devicePixelRatio, 1.5), 1, .85, .7, .6, .55][level] ; R.setPixelRatio(k); R.setSize(w, h, false); post.size(Math.round(w * k), Math.round(h * k)); mirrorOn = level < 5; rt.setSize(Math.round(w * k * .36), Math.round(h * k * .36)); cam.aspect = w / h; cam.updateProjectionMatrix(); dust.material.uniforms.uH.value = h * k; }
addEventListener("resize", size); size();
let envAt = -1e9;
function refresh(now) { const w = zone(s.d); const fl = game.bolt > .75 || (game.bolt > .3 && game.bolt < .55) ? game.bolt : game.bolt * .3; F.uExp.value = palette(w, scene, sun, hemi, fl); M.pine.color.setScalar((1 - .45 * w[1]) * (1 - .3 * dusk)); M.neon.color.setScalar(.7 + 2.3 * dusk); const key = w[0] * 10 + w[2] * 100 + dusk * 30; if (now || Math.abs(key - envAt) > 1.2) { envAt = key; refreshEnv(); } }
function trail() {
  for (const t of trails) { const jet = s.m > .97, on = jet ? clamp(Math.abs(s.vu) / 40 + s.nitro * .8 + .12, 0, 1) : s.m < .03 && !s.air ? s.nitro * .8 : 0; t.c.setRGB(...(s.m > .5 ? [1.05, .98, .92] : [3, .35, .2])); t.pts.unshift([hero.localToWorld(jet ? V(t.s * 3.4, .52, .9) : V(t.s * .8, .72, 2.1)), on]); if (t.pts.length > TN) t.pts.pop(); const p = t.g.attributes.position.array, a = t.g.attributes.aA.array; for (let i = 0; i < TN; i++) { const q = t.pts[Math.min(i, t.pts.length - 1)], w = .025 + i * .0022; p.set([q[0].x - w, q[0].y - w * .3, q[0].z, q[0].x + w, q[0].y + w * .3, q[0].z], i * 6); a[i * 2] = a[i * 2 + 1] = q[1] * .6 * (1 - i / TN) * (i < t.pts.length ? 1 : 0); } t.g.attributes.position.needsUpdate = t.g.attributes.aA.needsUpdate = true; }
}
let shown = -1;
// ---------- map and signs ----------
const track = $("track"), TL = track.getTotalLength(), MAP = Array.from({ length: 241 }, (_, i) => track.getPointAtLength(i / 240 * TL)), svg = (t, a, up) => { const e = document.createElementNS("http://www.w3.org/2000/svg", t); for (const k in a) e.setAttribute(k, a[k]); up.append(e); return e; };
const spot = m => { const i = mod(m) / LAP * 240, k = Math.floor(i), f = i - k; return [MAP[k].x + (MAP[k + 1].x - MAP[k].x) * f, MAP[k].y + (MAP[k + 1].y - MAP[k].y) * f]; };
GATES.forEach((g, i) => { const from = GATES[(i || GATES.length) - 1].m, len = mod(g.m - from), a = { d: track.getAttribute("d"), pathLength: LAP, class: g.air ? "sky" : "road" }; svg("path", { ...a, "stroke-dasharray": `${i ? len : g.m} ${LAP}`, "stroke-dashoffset": i ? -from : 0 }, $("legs")); }); svg("path", { d: track.getAttribute("d"), pathLength: LAP, class: "road", "stroke-dasharray": `${LAP - GATES.at(-1).m} ${LAP}`, "stroke-dashoffset": -GATES.at(-1).m }, $("legs"));
GATES.forEach(g => { const [x, y] = spot(g.m); svg("circle", { cx: x, cy: y, r: 1.9, class: "gate" }, $("legs")); }); { const [x, y] = spot(START); svg("rect", { x: x - 7, y: y - 1.5, width: 14, height: 3, class: "line" }, $("legs")); }
const dots = [...rivals, s].map(r => svg("circle", { r: r === s ? 6 : 3.6, class: r === s ? "me" : "", fill: r === s ? "#ff9a3c" : NAMES[r.i][1] }, $("dots")));
const put = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function hud() {
  const o = order(all), p = o.indexOf(s), a = o[p - 1], { g, at } = next(s.d), n = Math.round((at - s.d) / 10) * 10, racing = game.mode === "race"; put("place", String(p + 1)); put("lap", `Круг ${clamp(Math.floor((s.d - START) / LAP) + 1, 1, LAPS)} из ${LAPS}`); put("time", clock(Math.max(0, game.t))); put("ahead", !racing ? "" : game.split && game.t - game.split[1] < 3 ? `К рекорду ${game.split[0] < 0 ? "−" : "+"}${num(game.split[0])} с` : a ? `Впереди ${NAMES[a.i][0]}, ${((a.d - s.d) / Math.max(s.v, 40)).toFixed(1).replace(".", ",")} с` : "Вы первый");
  put("ammo", String(s.ammo)); put("ammo2", String(s.ammo)); $("fire").disabled = !s.ammo; $("fuel").style.transform = `scaleX(${s.n.toFixed(3)})`; $("sign").className = "sign racing " + (g.air ? "sky" : "road") + (+g.air === s.to ? "" : " wrong"); put("sign", `${g.air ? "Кольцо: самолёт" : "Арка: машина"}, ${n} м`);
  [...rivals, s].forEach((r, i) => { const [x, y] = spot(r.d); dots[i].setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`); }); const danger = rockets.some(k => k.to === s); $("alarm").classList.toggle("on", danger); if (danger) put("alarm", s.m > .9 ? "Ракета сзади! Бочка: R" : "Ракета сзади! Резко в сторону");
  if (game.mode === "count") { const c = Math.ceil(-game.t); if (c !== game.count && c > 0 && c < 4) { game.count = c; say(String(c), 800); play("beep", .7); } } if (game.mode === "done" && draw.n % 30 === 0) results();
}
function aim() { const t = game.mode === "done" || game.mode === "count" || !s.ammo || s.stun > 0 ? null : lock(s, all), e = $("aim"); if (t) { q1.copy(t.g.position); q1.y += .9; const far = q1.distanceTo(cam.position); q1.project(cam); if (q1.z < 1 && Math.abs(q1.x) < 1 && Math.abs(q1.y) < 1) { const w = clamp(2600 / far, 26, 120); e.style.cssText = `transform: translate(${((q1.x * .5 + .5) * innerWidth - w / 2).toFixed(1)}px, ${((.5 - q1.y * .5) * innerHeight - w / 2).toFixed(1)}px); width: ${w.toFixed(0)}px; height: ${w.toFixed(0)}px; opacity: 1`; return; } } e.style.opacity = 0; }
const project = (p, y) => { q1.set(p.x, p.y + y, p.z); const far = q1.distanceTo(cam.position); q1.project(cam); return q1.z < 1 && Math.abs(q1.x) < .95 && Math.abs(q1.y) < .95 ? [(q1.x * .5 + .5) * innerWidth, (.5 - q1.y * .5) * innerHeight, far] : null; };
function label() {   // names above the three nearest racers ahead
  const l = game.mode === "race" ? rivals.filter(r => r.g.visible && r.d - s.d > 4 && r.d - s.d < 170).sort((a, b) => a.d - b.d).slice(0, 3) : []; const seen = []; tags.forEach((e, i) => { const r = l[i], p = r && project(r.g.position, 2.1 + .6 * r.m); if (p && !seen.some(q => Math.abs(q[0] - p[0]) < 100 && Math.abs(q[1] - p[1]) < 28)) seen.push(p); else { e.style.opacity = 0; return; } if (e.who !== r.i) { e.who = r.i; e.lastChild.textContent = NAMES[r.i][0]; e.firstChild.style.background = NAMES[r.i][1]; } e.style.transform = `translate(-50%, -100%) translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`; e.style.opacity = clamp(1.3 - p[2] / 150, .25, 1).toFixed(2); });
}
function lights() {   // headlights, beams, rain and the ghost
  const n = G.uNight.value; G.uHead.value.set(hero.position.x, hero.position.y + .7, hero.position.z, n * 3.2); G.uHeadD.value.set(0, s.to ? -.12 : -.05, -1).normalize().applyQuaternion(hero.quaternion); rain.visible = G.uRain.value > .02; rain.material.uniforms.uV.value = s.v;
  beam.visible = n > .02; if (beam.visible) { all.forEach((r, i) => { const o = r === s ? hero : r.g; tmp.position.copy(o.position); tmp.rotation.copy(o.rotation); tmp.scale.setScalar(o.visible ? 1 : 0); tmp.updateMatrix(); q1.set(0, .62, -2.1).applyMatrix4(tmp.matrix); tmp.position.copy(q1); if (o.visible) tmp.scale.set(4.2, 4.2, 30); tmp.updateMatrix(); beam.setMatrixAt(i, tmp.matrix); }); beam.instanceMatrix.needsUpdate = true; }
  const b = game.mode === "race" ? bestAt(game.t) : null, gap = b ? b[0] - s.d : 0; shade.g.visible = !!b && gap > -30 && gap < 500; if (shade.g.visible) { shade.g.position.set(roadX(b[0]) + b[1], b[2] + .03, -b[0]); shade.g.rotation.set(0, -Math.atan(slope(roadX, b[0])), 0); shade.sets[0].visible = b[3] < .5; shade.sets[1].visible = b[3] >= .5; shade.m.uniforms.uA.value = ss(3, 14, Math.hypot(gap, b[1] - s.u, b[2] - s.y)) * .9; }
}
function listen(dt) {   // tells the sound module what is going on
  const near = rivals.filter(r => Math.abs(r.d - s.d) < 130).sort((a, b) => Math.abs(a.d - s.d) - Math.abs(b.d - s.d)).slice(0, 3).map(r => ({ gap: r.d - s.d, side: r.u - s.u, v: r.v, m: r.m })), k = rockets.find(k => k.to === s), menu = !$("panel").hidden;
  hear(dt, { v: s.v, m: s.m, nitro: s.nitro, gas: s.stun > 0 ? 0 : clamp(s.gas ?? 0, 0, 1), air: s.air, steer: s.steer || 0, scrape: s.scrape, rain: G.uRain.value, near, danger: k ? clamp(1 - (s.d - k.d) / 260, .05, 1) : 0, tow: s.tow, slow: game.slowmo > 0, mode: game.mode, menu, hot: game.mode === "race" && (s.d > FINISH - LAP * .5 || order(all).indexOf(s) < 3) });
}
draw.n = 0;
function draw(dt) {
  R.info.reset();
  G.uTime.value += dt; stream(s.d); refresh(); placeGates(); follow(dt); lights(); label(); if (dt) trail(); sky.position.copy(cam.position); water.position.set(cam.position.x, 0, cam.position.z - 1500);
  sun.target.position.set(hero.position.x, hero.position.y, hero.position.z - 26); sun.position.copy(sun.target.position).addScaledVector(G.uSunDir.value, 210); sun.target.updateMatrixWorld();
  R.shadowMap.needsUpdate = true; reflect(); q1.copy(G.uSunDir.value).multiplyScalar(4000).add(cam.position).project(cam); const vis = clamp(1.6 - Math.hypot(q1.x, q1.y) * .55, 0, 1); F.uSun2.value.set(q1.x * .5 + .5, q1.y * .5 + .5, q1.z < 1 ? vis : 0);
  q1.copy(hero.position); q1.y += .7; q1.project(cam); F.uFocus.value.set(q1.x * .5 + .5, q1.y * .5 + .5, (1.5 + 2.2 * s.m) / (2 * cam.position.distanceTo(hero.position) * Math.tan(cam.fov * .00873)) * 1.15); F.uBlur.value = calm ? 0 : (.045 + .13 * s.nitro) * (1 - Math.min(1, Math.abs(view.a)) * .75) * Math.min(1, s.v / 60); F.uFlash.value = s.flash * .22; F.uSeed.value = G.uTime.value % 7; aim(); post.render(scene, cam);
  const sp = Math.round(s.v * 3.6); if (Math.abs(sp - shown) > 1) { shown = sp; $("speed").textContent = sp; } if (++draw.n % 5 === 0) hud(); const z = zone(s.d), zi = z.indexOf(Math.max(...z)); if (draw.z !== zi) { draw.z = zi; document.querySelectorAll("[data-go]").forEach((b, i) => b.setAttribute("aria-current", i === zi)); }
}
function step(real) { if (game.slowmo > 0) { game.slowmo -= real; real *= .3; } s.slow = Math.max(0, s.slow - real / MORPH); s.real = real / 2; const dt = real; for (let i = 0; i < 2; i++) simulate(dt / 2); return dt; }
document.querySelectorAll(".total").forEach(e => { e.textContent = all.length; }); mode("free");
{ const all3 = [2, 22, 36].map(build); [rain, beam, shade.g].forEach(o => o.visible = true); await R.compileAsync(scene, cam); all3.forEach(g => { scene.remove(g); g.userData.free(); }); [rain, beam, shade.g].forEach(o => o.visible = false); }   // prepares the graphics of all three places now, so that the race does not stutter later
go(0); step(.016); draw(.016); hud(); $("msg").classList.add("off"); $("panel").hidden = false; $("begin").focus({ preventScroll: true });
prepare();
let last = performance.now(), gaps = [];
function frame(t) {   // the middle one of 60 gaps between frames decides about the resolution; only while the page is in front, browsers slow down pages in the background
  const real = Math.min(.05, Math.max(0, t - last) / 1000), gap = t - last; last = t; if (!window.__hold) { draw(step(real)); listen(real); }
  if (document.hasFocus() && gap < 200) gaps.push(gap); if (gaps.length > 60) { frame.ms = gaps.sort((a, b) => a - b)[30]; gaps = []; if (!force && frame.ms > 27 && level < 4) { level++; size(); } }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// for checks in the browser console: __hold = true freezes the picture, step() and draw() move it by hand
window.__game = { s, all, game, rockets, S, play, shade, hud, listen, view, start, free, press, keys, launch, cam, step, draw, go, shift, auto, info: () => ({ level, ms: frame.ms, calls: R.info.render.calls, tris: R.info.render.triangles }) };
