// All sound is computed in the browser, there are no audio files. Short sounds and the music are rendered once into buffers, so playing them costs the processor almost nothing.
const SR = 44100, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * clamp(k, 0, 1);
export const mem = { get(k) { try { return JSON.parse(localStorage.getItem("jetcar-" + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem("jetcar-" + k, JSON.stringify(v)); } catch { /* private window or full: the game works without it */ } } };
let C, master, fx, tune, buf = {}, L = null, stems = null, gear = 0, was = 0, beep = 0, hush = 0;
export const S = { level: mem.get("sound") ?? 2, ctx: () => C, master: () => master, tune: () => tune };   // level: 0 silent, 1 without music, 2 everything

// ---------- building blocks for rendering ----------
const white = (sec, seed = 1) => { const d = new Float32Array(sec * SR | 0); let h = seed * 7919; for (let i = 0; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519) + 1013904223 | 0; d[i] = (h >>> 0) / 2147483648 - 1; } return d; };
const NOISE = white(3), toBuf = (c, d) => { const b = c.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; };
function kit(c, to = c.destination) {
  const nb = toBuf(c, NOISE), env = (t, dur, g, att) => { const a = c.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + att); a.gain.exponentialRampToValueAtTime(g * .001, t + dur); return a; }, side = p => { const q = c.createStereoPanner(); q.pan.value = p; return q; };
  return {
    /** filtered noise whose pitch slides from f0 to f1 */
    n(t, dur, g, type, f0, f1 = f0, q = .8, att = .003, pan = 0) { const s = c.createBufferSource(), f = c.createBiquadFilter(), a = env(t, dur, g, att); s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(f).connect(a).connect(side(pan)).connect(to); s.start(t, (t * 7.3) % 2); s.stop(t + dur); },
    /** a tone sliding from f0 to f1, optionally through a low pass */
    o(type, t, dur, g, f0, f1 = f0, att = .003, cut = 0, pan = 0, det = 0, bend = dur) { const s = c.createOscillator(), a = env(t, dur, g, att); s.type = type; s.detune.value = det; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + bend); let x = s; if (cut) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 3; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * .25), t + dur); x = s.connect(f); } x.connect(a).connect(side(pan)).connect(to); s.start(t); s.stop(t + dur); },
    metal(t, g, k = 1, pan = 0) { [523, 1187, 1741, 2633, 3911].forEach((f, i) => this.o("sine", t, .16 - i * .02, g * (.5 - i * .07), f * k, f * k * .985, .001, 0, pan)); this.n(t, .03, g * .9, "highpass", 2500); this.o("sine", t, .09, g * .9, 190 * k, 70); },
  };
}
async function render(sec, f, ch = 2) { const c = new OfflineAudioContext(ch, sec * SR | 0, SR); f(kit(c), c); return c.startRendering(); }

const SHOTS = {
  // car -> jet: servos, four panels locking, a turbine lighting up. jet -> car: the same way back and tyres
  jet: [1.5, k => { k.o("sawtooth", 0, .46, .16, 150, 720, .02, 2600); k.o("square", 0, .46, .05, 303, 1460, .02, 3000); k.n(0, .5, .5, "bandpass", 350, 3800, 1.2, .2); [.04, .15, .27, .38].forEach((t, i) => k.metal(t, .3, 1 + i * .13, i % 2 ? .5 : -.5)); k.metal(.48, .55, .7); k.o("sine", .47, .5, .9, 130, 34); k.n(.47, 1, .75, "lowpass", 3200, 180, .7, .02); k.o("sine", .2, 1.2, .08, 620, 2900, .5); }],
  car: [1.2, k => { k.o("sawtooth", 0, .46, .16, 720, 130, .02, 2600); k.o("square", 0, .46, .05, 1460, 260, .02, 3000); k.n(0, .5, .45, "bandpass", 3600, 320, 1.2, .1); [.05, .16, .28, .39].forEach((t, i) => k.metal(t, .3, 1.35 - i * .13, i % 2 ? -.5 : .5)); k.metal(.48, .6, .62); k.o("sine", .47, .35, 1, 105, 36); k.n(.5, .28, .3, "bandpass", 1500, 1050, 7, .02); k.o("sine", 0, .6, .07, 2700, 420); }],
  rocket: [1.7, k => { k.n(0, .07, .9, "highpass", 1800); k.o("sine", 0, .3, .9, 170, 42); k.n(0, 1.6, .9, "bandpass", 2600, 320, .7, .03); k.n(.02, 1.3, .7, "lowpass", 900, 160, .7, .05); k.o("sawtooth", .02, .7, .1, 900, 180, .03, 2400); }],
  boom: [2.8, k => { k.n(0, .05, 1, "highpass", 1200); k.o("sine", 0, 1, 1.3, 120, 26); k.n(0, 2.7, 1.3, "lowpass", 2600, 60, .7, .004); k.n(.03, .9, .6, "bandpass", 900, 200, .8, .01); for (let i = 0; i < 9; i++) k.n(.2 + i * .13 + (i * 37 % 10) * .01, .07, .28 - i * .02, "bandpass", 1500 + (i * 611 % 1700), 700, 3, .002, i % 2 ? .6 : -.6); }],
  far: [2.2, k => { k.o("sine", .02, .9, .7, 80, 28); k.n(0, 2.1, .8, "lowpass", 520, 50, .7, .03); }],
  gate: [.7, k => { [[0, 880], [.07, 1318.5], [.14, 1760]].forEach(([t, f]) => { k.o("triangle", t, .42, .3, f); k.o("sine", t, .3, .1, f * 2); }); k.n(0, .3, .1, "bandpass", 1500, 6000, 1, .1); }],
  bonus: [.6, k => { [659.3, 987.8, 1318.5, 1975.5].forEach((f, i) => k.o("triangle", i * .055, .3, .26, f)); }],
  miss: [.7, k => { k.o("sawtooth", 0, .55, .3, 196, 92, .005, 1400); k.o("sawtooth", 0, .55, .3, 185, 87, .005, 1400); }],
  beep: [.4, k => { k.o("sine", 0, .32, .5, 523.3); k.o("triangle", 0, .2, .2, 1046.5); }],
  go: [1, k => { k.o("sine", 0, .9, .5, 1046.5); k.o("triangle", 0, .7, .25, 1568); k.o("sawtooth", 0, .5, .08, 523.3, 523.3, .005, 4000); }],
  warn: [.12, k => { k.o("square", 0, .1, .2, 1480, 1480, .002, 5000); }],
  pass: [.7, k => { k.n(0, .65, .8, "bandpass", 2600, 380, .9, .16); k.n(0, .5, .4, "lowpass", 700, 200, .7, .15); }],
  pad: [.9, k => { k.o("sawtooth", 0, .6, .2, 180, 1100, .02, 5000); k.o("sine", 0, .35, .7, 150, 50); k.n(0, .85, .4, "bandpass", 700, 5200, 1, .12); }],
  sonic: [1.8, k => { k.o("sine", 0, .5, 1.3, 90, 24); k.o("sine", .11, .5, 1.1, 84, 24); k.n(0, 1.6, .8, "lowpass", 1800, 80, .7, .004); }],
  land: [.5, k => { k.o("sine", 0, .3, .9, 95, 36); k.n(0, .16, .5, "lowpass", 1400, 200); k.n(.01, .32, .3, "bandpass", 1250, 900, 8, .02); }],
  pop: [.3, k => { k.o("sine", 0, .09, .6, 210, 60); k.n(0, .1, .5, "bandpass", 1400, 500, 1.2); k.n(.07, .07, .35, "bandpass", 1900, 800, 1.5); k.n(.12, .06, .22, "bandpass", 1500, 700, 1.5); }],
  valve: [.5, k => { k.n(0, .42, .32, "bandpass", 5200, 2100, 1.6, .02); }],
  clash: [.4, k => { k.metal(0, .7, .8); k.n(0, .25, .5, "bandpass", 2600, 900, 1); }],
  thunder: [5, k => { k.n(0, .12, .5, "highpass", 900); k.n(0, 4.8, 1.2, "lowpass", 520, 40, .7, .05); [.3, .7, 1.25, 1.9].forEach((t, i) => k.n(t, 1.3, .8 - i * .13, "lowpass", 260, 50, .7, .12, i % 2 ? .4 : -.4)); }],
  win: [2.6, k => { [[0, 0], [.14, 4], [.28, 7], [.42, 12]].forEach(([t, s]) => [0, 7, -12].forEach(q => k.o("sawtooth", t, s === 12 ? 1.9 : .3, .11, 440 * 2 ** ((s + q) / 12), undefined, .01, 5200, q / 20))); }],
};
/** one loop of a V8 exhaust: every cylinder fires a short ringing pulse, each a bit differently, which gives the growl */
function exhaust(rpm, bright) {
  const cyc = 120 / rpm * SR, turns = 14, n = Math.round(cyc * turns), d = new Float32Array(n), amp = [1, .42, .86, .55, 1.08, .38, .8, .6], off = [0, .14, -.06, .1, .02, -.13, .07, -.09], len = .036 * SR | 0; let q = 0;
  for (let c = 0; c < turns; c++) for (let k = 0; k < 8; k++) { const t0 = Math.round((c + (k + off[k]) / 8) * cyc) + n, a = amp[k] * (.94 + .12 * Math.abs(NOISE[++q])); for (let i = 0; i < len; i++) { const t = i / SR; d[(t0 + i) % n] += a * (Math.exp(-t * 150) * Math.sin(t * 6.283 * 96) + .8 * Math.exp(-t * 300) * Math.sin(t * 6.283 * 265) + bright * (.4 * Math.exp(-t * 620) * Math.sin(t * 6.283 * 610) + .3 * Math.exp(-t * 900) * NOISE[(q * 977 + i) % NOISE.length])); } }
  const top = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0); return d.map(x => x / top * .8);
}
// ---------- music: eight bars, 132 beats a minute, in four layers that come and go with the race ----------
const BEAT = 60 / 132, BARS = 8, LEN = BEAT * 4 * BARS, hz = n => 440 * 2 ** ((n - 69) / 12), ROOT = [45, 41, 48, 43, 45, 41, 38, 40], TRI = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 3, 7], [0, 4, 7]];
const LAYERS = {
  drums(k) { for (let b = 0; b < BARS * 4; b++) { const t = b * BEAT; k.o("sine", t, .32, 1, 170, 50, .002, 0, 0, 0, .06); k.n(t, .02, .3, "highpass", 3000); if (b % 2) { k.n(t, .26, .7, "bandpass", 2300, 1700, .6); k.o("triangle", t, .12, .4, 230, 150); } for (let h = 0; h < 4; h++) k.n(t + h * BEAT / 4, h === 2 ? .13 : .045, h % 2 ? .16 : .28, "highpass", 7500, 7500, .8, .001, .25); } for (let i = 0; i < 6; i++) k.n((BARS * 4 - 1.5 + i / 4) * BEAT, .14, .2 + i * .05, "bandpass", 1500 + i * 120, 900, .9); },
  bass(k) { for (let b = 0; b < BARS; b++) for (let i = 0; i < 16; i++) { const t = (b * 4 + i / 4) * BEAT, n = ROOT[b] - 12 + (i % 8 === 6 ? 12 : i % 8 === 3 ? 7 : 0), g = i % 4 ? .34 : .16; k.o("sawtooth", t, .17, g, hz(n), undefined, .004, 1500 + 900 * (i % 4 === 2)); k.o("square", t, .15, g * .5, hz(n - 12), undefined, .004, 500); } },
  air(k) { for (let b = 0; b < BARS; b++) { const t = b * 4 * BEAT; for (const s of TRI[b]) for (const d of [-9, 8]) k.o("sawtooth", t, BEAT * 4.6, .045, hz(ROOT[b] + 12 + s), undefined, .35, 1500, d / 14, d); for (let i = 0; i < 16; i++) { const s = [...TRI[b], 12][[0, 1, 2, 3, 2, 1, 2, 3][i % 8]]; k.o("sawtooth", t + i * BEAT / 4, .22, .13, hz(ROOT[b] + 24 + s), undefined, .003, 5200, i % 2 ? .45 : -.45); } } },
  lead(k) { [[0, 76, 1.5], [1.5, 74, .5], [2, 72, 1], [3, 74, 1], [4, 72, 1.5], [5.5, 69, 2.5], [8, 67, 1], [9, 72, 1], [10, 76, 2], [12, 74, 1.5], [13.5, 71, 2.5], [16, 76, 1.5], [17.5, 77, .5], [18, 76, 1], [19, 72, 1], [20, 69, 1.5], [21.5, 72, 2.5], [24, 74, 1], [25, 77, 1], [26, 81, 2], [28, 80, 1.5], [29.5, 76, 2.5]].forEach(([b, n, l]) => { for (const d of [-7, 7]) for (const [e, g] of [[0, .17], [.75, .065], [1.5, .03]]) k.o("sawtooth", (b + e) * BEAT, l * BEAT + .1, g, hz(n), undefined, .015, 4200, d / 12, d); }); },
};
async function layer(name, play) {   // three extra seconds hold the tails of the last notes; they are laid over the beginning, so the loop has no seam
  const b = await render(LEN + 3, (k, c) => { const bus = c.createGain(); bus.connect(c.destination); if (name === "bass" || name === "air") for (let i = 0; i < BARS * 4 + 7; i++) { bus.gain.setValueAtTime(.35, i * BEAT); bus.gain.linearRampToValueAtTime(1, (i + .55) * BEAT); } play(kit(c, bus)); });
  const n = Math.round(LEN * SR), o = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR }); for (let ch = 0; ch < 2; ch++) { const a = b.getChannelData(ch), d = a.slice(0, n); for (let i = n; i < a.length; i++) d[i - n] += a[i]; o.copyToChannel(d, ch); } return o;
}
let songs;
/** renders everything ahead, while the start card is on the screen; a layer of the music that is late joins in later */
export function prepare() { return songs ??= (async () => { for (const [n, [sec, f]] of Object.entries(SHOTS)) buf[n] = await render(sec, f); return Object.fromEntries(Object.entries(LAYERS).map(([n, p]) => [n, layer(n, p)])); })(); }

// ---------- playing ----------
const set = (p, v, k = .05) => p.setTargetAtTime(v, C.currentTime, k), gain = (g, to) => { const n = C.createGain(); n.gain.value = g; n.connect(to); return n; };
const loop = (b, to, rate = 1) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * b.duration); return s; }, filt = (type, f, q, to) => { const n = C.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
/** call from a click or key press: browsers allow sound only then */
export async function wake() {
  if (C) { if (C.state !== "running" && !document.hidden) C.resume(); return; }
  try { C = new AudioContext({ sampleRate: SR, latencyHint: "interactive" }); } catch { return; }
  C.resume(); const press = C.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = .004; press.release.value = .18; const lid = C.createWaveShaper(), half = gain(.5, lid); lid.curve = new Float32Array(2049).map((_, i) => Math.tanh((i / 1024 - 1) * 2)); lid.connect(C.destination); S.out = lid; press.connect(half); master = gain(0, press); fx = gain(.9, master); tune = gain(0, master); volume(S.level);
  document.addEventListener("visibilitychange", () => document.hidden ? C.suspend() : C.resume());
  const noise = toBuf(C, NOISE), lo = toBuf(C, exhaust(1900, .5)), hi = toBuf(C, exhaust(4300, 1)), curve = new Float32Array(1025).map((_, i) => Math.tanh((i / 512 - 1) * 2.6)), car = gain(0, (() => { const b = filt("lowshelf", 190, .7, filt("peaking", 1250, .8, fx)); b.gain.value = 7; return b; })()), tone = filt("lowpass", 900, .9, car), drive = C.createWaveShaper(); drive.curve = curve; drive.connect(tone);
  const jet = gain(0, fx), voice = () => { const pan = C.createStereoPanner(); pan.connect(fx); const g = gain(0, pan), e = gain(1, filt("lowpass", 2600, .7, g)), j = gain(0, filt("bandpass", 700, .5, g)); return { g, pan, e, j, es: loop(hi, e), js: loop(noise, j) }; }, one = (type, f, q, to = fx) => { const g = gain(0, to), t = filt(type, f, q, g); loop(noise, t); return { g, f: t.frequency }; };
  const osc = (type, to) => { const s = C.createOscillator(), g = gain(0, to); s.type = type; s.connect(g); s.start(); return { f: s.frequency, g }; };
  const gl = gain(0, drive), gh = gain(0, drive);
  L = { car, tone, gl, gh, lo: loop(lo, gl), hi: loop(hi, gh), whistle: osc("sine", car), jet, low: one("lowpass", 160, .8, jet), roar: one("bandpass", 700, .5, jet), hiss: one("highpass", 3800, .5, jet), w1: osc("sine", jet), w2: osc("triangle", jet), wind: one("bandpass", 1100, .4), road: one("lowpass", 240, .7), scrape: one("bandpass", 3100, 2.5), tyre: one("bandpass", 1180, 11), rain: one("highpass", 2400, .4), others: [voice(), voice(), voice()] };
  const t0 = C.currentTime + .1, wait = await prepare(); stems = {}; for (const n in wait) { stems[n] = gain(0, tune); wait[n].then(b => { const s = C.createBufferSource(), t = Math.max(t0, C.currentTime + .05); s.buffer = b; s.loop = true; s.connect(stems[n]); s.start(t, (t - t0) % LEN); (S.layers ??= []).push(n); }); }
}
export function volume(l) { S.level = l; mem.set("sound", l); if (!C) return; set(master.gain, l ? .85 : 0, .03); set(tune.gain, l === 2 ? .8 : 0, .2); }
export function play(name, g = 1, pan = 0, rate = 1, wait = 0) { if (!C || !buf[name] || !S.level || g < .015 || C.state !== "running") return; const s = C.createBufferSource(), a = C.createGain(), p = C.createStereoPanner(); s.buffer = buf[name]; s.playbackRate.value = rate; a.gain.value = g; p.pan.value = clamp(pan, -1, 1); s.connect(a).connect(p).connect(fx); s.start(C.currentTime + wait); }

// speeds in m/s at which each gear reaches the red line
const GEARS = [24, 39, 57, 77, 99, 124];
/** engine speed 0…1 for a road speed; g is the gear before, returns [gear, revs] */
export function gearbox(v, g) { while (g < GEARS.length - 1 && v > GEARS[g] * .985) g++; while (g > 0 && v < GEARS[g - 1] * .8) g--; return [g, clamp(v / GEARS[g], .16, 1)]; }
/** q: v speed, m 0 car … 1 jet, nitro, gas, air, steer, scrape, rain, near (list of { gap, side, v, m }), danger 0…1, slow, mode, hot */
export function frame(dt, q) {
  if (!L || C.state !== "running") return;
  const car = Math.max(0, 1 - q.m * 1.6), jet = clamp(q.m * 1.5 - .4, 0, 1), time = q.slow ? .55 : 1, quiet = q.menu ? .35 : 1, idle = q.mode === "count"; let [g, r] = gearbox(q.v, gear); if (idle) r = .2 + .5 * q.gas * (.75 + .25 * Math.sin(performance.now() / 90));
  if (g > gear && car > .5 && !idle) { hush = .1; play("pop", .32 + .3 * q.nitro, 0, .9 + Math.random() * .2); } gear = g; hush = Math.max(0, hush - dt); if (was > .55 && q.nitro < .4 && car > .5) play("valve", .5); was = q.nitro > .7 ? 1 : q.nitro < .4 ? 0 : was;
  const rpm = (850 + 5300 * r) * (1 + .006 * Math.sin(performance.now() / 47) + .008 * Math.random()) * time, load = clamp(.35 + .65 * q.gas + .3 * q.nitro, .15, 1.2) * (hush ? .25 : 1), up = clamp((rpm - 1900) / 3600, 0, .8);
  set(L.lo.playbackRate, rpm / 1900, .035); set(L.hi.playbackRate, rpm / 4300, .035); set(L.gl.gain, (1 - up) * (.35 + .5 * load)); set(L.gh.gain, up * (.3 + .65 * load)); set(L.tone.frequency, 380 + 900 * r + 1900 * load * r + 1300 * q.nitro); set(L.car.gain, car * .42 * quiet * (.7 + .3 * load)); set(L.whistle.f, 1300 + rpm * .75); set(L.whistle.g.gain, .005 * load * r + .016 * q.nitro);
  const jv = clamp(q.v / 215, 0, 1); set(L.jet.gain, jet * .62 * quiet); set(L.low.f, (110 + 120 * jv + 120 * q.nitro) * time); set(L.low.g.gain, .95 + .75 * q.nitro); set(L.roar.f, (300 + 420 * jv + 260 * q.nitro) * time); set(L.roar.g.gain, .34 + .4 * q.nitro); set(L.hiss.g.gain, .014 + .024 * q.nitro); set(L.w1.f, (1500 + 1700 * jv + 500 * q.nitro) * time, .12); set(L.w2.f, (2270 + 2500 * jv + 740 * q.nitro) * time, .12); set(L.w1.g.gain, .034); set(L.w2.g.gain, .012);
  const w = clamp(q.v / 200, 0, 1); set(L.wind.g.gain, (w * w * .2 + .14 * (q.tow || 0)) * quiet); set(L.wind.f, 500 + 1500 * w); set(L.road.g.gain, q.air ? 0 : w * .7 * quiet); set(L.scrape.g.gain, q.scrape ? .3 : 0, .02); set(L.tyre.g.gain, q.air || q.scrape ? 0 : clamp(Math.abs(q.steer) - .55, 0, .45) * clamp(q.v / 60 - .4, 0, 1) * .9, .06); set(L.tyre.f, 1100 + 180 * Math.abs(q.steer), .1); set(L.rain.g.gain, .11 * q.rain * quiet, .4);
  L.others.forEach((o, i) => { const n = q.near[i]; if (!n) return set(o.g.gain, 0, .1); const far = Math.abs(n.gap), a = 1 / (1 + (far / 13) ** 1.6), away = Math.sign(n.gap) * (n.v - q.v), dop = clamp(343 / (343 + away * 1.6), .75, 1.4) * time; set(o.g.gain, a * .42 * quiet, .06); set(o.pan.pan, clamp(n.side / (4 + far * .5), -.9, .9)); set(o.e.gain, 1 - n.m); set(o.j.gain, n.m * 1.5); set(o.es.playbackRate, (850 + 5300 * gearbox(n.v, 0)[1]) / 4300 * dop); set(o.js.playbackRate, dop); });
  if (q.danger > 0) { beep -= dt; if (beep <= 0) { beep = .34 - .26 * q.danger; play("warn", .8); } } else beep = 0;
  if (stems) { const race = q.mode === "race" || q.mode === "count", t = .7; set(stems.drums.gain, race ? .55 : q.menu ? 0 : .25, t); set(stems.bass.gain, race ? 1.5 : q.menu ? .4 : 1, t); set(stems.air.gain, 1.7, t); set(stems.lead.gain, q.hot ? 1.3 : 0, t); set(tune.gain, S.level === 2 ? (q.menu ? .6 : .8) : 0, .3); }
}
