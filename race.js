// Rules of the race. Pure logic without three.js: the player and the rivals obey the same speeds, nitro, gates and rockets. A racer is a plain object, see racer().
import { LAP, clamp, ss, mod, rnd, roadY, height, corridor } from "./world.js";
export const LAPS = 2, START = 120, FINISH = START + LAPS * LAP, RING = 15, STUN = 3.5, MORPH = .5, AMMO = 3;
// gates of one lap: metres, and for rings in the sky also the side offset and height above the road. A road arch can only be passed by the car, a ring only by the jet
export const GATES = [[450], [1000], [1550], [2100], [2750, 40, 34], [3250, 20, 40], [3800], [4250], [4900, 0, 40], [5450, 80, 24], [6050, 84, 32], [6650, 0, 40], [7350], [7850], [8250, 6, 29], [8700, -6, 30], [9150], [9500]].map(([m, u = 0, y = 0]) => ({ m, u, y, air: y > 0 }));
// boost pads on the road: metres and offset, one of the four lanes
export const PADS = [[720, 1.7], [1280, -5], [1830, 5], [4030, -1.7], [7600, 1.7], [8000, -5], [9330, 5]];
export function next(d) { const m = mod(d); let i = GATES.findIndex(g => g.m > m); const wrap = i < 0; if (wrap) i = 0; return { i, g: GATES[i], at: d - m + GATES[i].m + (wrap ? LAP : 0), prev: GATES[(i || GATES.length) - 1] }; }
/** the ideal way from gate to gate: [metres right of the road, metres above it] */
export function line(d) { const { g, at, prev } = next(d), len = mod(g.m - prev.m), t = clamp(1 - (at - d) / len, 0, 1), k = ss(0, .8, t); return [prev.u + (g.u - prev.u) * k, prev.y + (g.y - prev.y) * ss(0, prev.air ? .9 : .6, t)]; }

export const racer = (i, o) => ({ i, d: 0, u: 0, y: 0, v: 0, m: 0, to: 0, n: .5, nitro: 0, boost: false, stun: 0, spin: 0, ammo: 2, got: 0, shot: 0, done: 0, ...o });
/** places the racers on the starting grid, the player (number 0) in the last row */
export function grid(all) { all.forEach((r, k) => { const p = k ? k - 1 : all.length - 1; Object.assign(r, racer(r.i), { d: START - 6 - Math.floor(p / 2) * 8 - (p % 2) * 3, u: p % 2 ? 3.6 : -3.6 }); r.y = roadY(r.d); }); }
/** speed the engine pulls towards; gas -1…1 only matters for the car */
export const top = (r, gas, nitro) => r.stun > 0 ? 30 : r.to ? 130 + 85 * nitro : 74 + (gas > 0 ? 8 : 40) * gas + 36 * nitro;
export function engine(r, gas, boost, nitro, dt, skill = 1) {
  r.boost = boost && r.n > 0 && !(r.stun > 0); r.n = clamp(r.n + (r.boost ? -.25 : .05) * dt, 0, 1); r.stun = Math.max(0, r.stun - dt);
  r.v += (top(r, gas, nitro) * skill - r.v) * Math.min(1, dt * (r.stun > 0 ? 3 : r.to ? 1.1 : 1.3));
}
/** call after moving from d0 to r.d. Returns the gate that was crossed with ok = true/false, or nothing */
export function cross(r, d0) {
  const { g, at } = next(d0); if (r.d < at || r.stun > 0) return; const y = r.y - roadY(at), ok = g.air ? Math.hypot(r.u - g.u, y - g.y) < RING : Math.abs(r.u) < 9 && y < 7;
  if (ok) { r.got++; r.n = Math.min(1, r.n + .3); if (r.got % 3 === 0) r.ammo = Math.min(AMMO, r.ammo + 1); } else r.stun = STUN; return { g, ok };
}
/** did the car drive over a boost pad between d0 and r.d? */
export function pad(r, d0) { if (r.m > .5 || r.y - roadY(r.d) > .5) return false; for (const [m, u] of PADS) { const at = d0 - mod(d0) + m + (mod(d0) > m ? LAP : 0); if (r.d >= at && Math.abs(r.u - u) < 1.9) { r.v += 22; r.n = Math.min(1, r.n + .15); return true; } } return false; }
/** slipstream: 0…1 right behind another racer */
export const tow = (r, all) => all.reduce((k, o) => { const a = o.d - r.d; return o !== r && a > 0 && a < 45 && Math.abs(o.u - r.u) < 2.4 && Math.abs(o.y - r.y) < 5 ? Math.max(k, 1 - a / 90) : k; }, 0);
/** passing somebody within a hair's breadth pays nitro, once in four seconds for each rival */
export function graze(me, all, dt) { let hit = null; for (const o of all) if (o !== me) { o.gz = Math.max(0, (o.gz || 0) - dt); const u = Math.abs(o.u - me.u), jet = me.m > .5 && o.m > .5, car = me.m < .5 && o.m < .5; if (!o.gz && !(me.stun > 0) && Math.abs(o.d - me.d) < 3 && Math.abs(o.y - me.y) < 3 && Math.abs(o.v - me.v) > 1.5 && (jet ? u > 6 && u < 10 : car && u > 2.1 && u < 3.3)) { o.gz = 4; me.n = Math.min(1, me.n + .1); hit = o; } } return hit; }
export const order = all => [...all].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.d - a.d);

/** one step of a computer racer. me = the player, all = everybody */
export function drive(r, all, me, dt, t) {
  const d0 = r.d, { g } = next(r.d + 6 * (r.i % 4)), c = corridor(r.d), ry = roadY(r.d), gap = r.d - me.d, [lu, ly] = line(r.d); r.to = +g.air; r.m = clamp(r.m + Math.sign(r.to - r.m) * dt / MORPH, Math.min(r.m, r.to), Math.max(r.m, r.to));
  const want = r.boost ? r.n > .03 : r.n > .35 + .5 * rnd(r.i, Math.floor(t / 5)); r.nitro = (r.nitro || 0) + ((want && !(r.stun > 0) ? 1 : 0) - (r.nitro || 0)) * Math.min(1, dt * 5);
  let lane = [-5, -1.7, 1.7, 5][(r.i * 7 + Math.floor(t / 9 + r.i * .37)) % 4], draft = 0;
  for (const o of all) if (o !== r) { const a = o.d - r.d; if (a > 0 && a < 45 && Math.abs(o.u - r.u) < 2.4 && Math.abs(o.y - r.y) < 5) { draft = .04; if (a < 9 + (r.v - o.v) * 1.2) lane = o.u > 0 ? o.u - 4 : o.u + 4; } }
  // skill spreads the field; those behind the player push a little harder, those far ahead ease off, so the fight stays close
  const skill = r === me ? 1 : .925 + .065 * rnd(r.i, 77) + draft - clamp(gap / 260, -1, 1) * .05; engine(r, 1, want, r.nitro, dt, r.stun > 0 ? 1 : skill); r.d += r.v * dt;
  const wu = r.to ? clamp(lu + ((r.i * 5) % 11 - 5) * 1.5, c.l + 2, c.r - 2) : clamp(lane, -5.6, 5.6), side = clamp((wu - r.u) * 1.6, r.y > ry + 3 ? -46 : -9, r.y > ry + 3 ? 46 : 9); r.lean = side; r.u += side * dt;
  if (r.to) { const wy = Math.max(ry + ly + ((r.i * 3) % 7 - 3) * 1.6, Math.max(0, height(r.u, r.d + r.v * .4)) + 9); r.y += clamp((wy - r.y) * 2, -34, 34) * dt; } else r.y = Math.max(ry, r.y - (12 + 34 * ss(0, 14, r.y - ry)) * dt); if (r.y < ry + .6 && !r.to) r.y = ry;
  pad(r, d0); return cross(r, d0);
}
/** cars and jets that touch push each other aside */
export function bump(all, touch) { for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) { const a = all[i], b = all[k], air = a.m > .5 || b.m > .5, w = air ? 6 : 2.1, u = b.u - a.u; if (Math.abs(a.d - b.d) < 4.6 && Math.abs(u) < w && Math.abs(a.y - b.y) < 1.6) { const p = (w - Math.abs(u)) * .12 * (u < 0 ? -1 : 1); a.u -= p; b.u += p; touch?.(a, b); } } }

/** the racer a rocket of r would go for: the nearest one ahead in sight */
export function lock(r, all) { let best = null; for (const o of all) { const a = o.d - r.d; if (o !== r && !o.done && a > 12 && a < 420 && !(o.stun > 0) && Math.abs(o.u - r.u) < 25 + a * .3 && (!best || a < best.d - r.d)) best = o; } return best; }
export function fire(r, all, rockets) { const to = lock(r, all); if (!r.ammo || r.stun > 0) return; r.ammo--; const k = { by: r, to, d: r.d + 3, u: r.u, y: r.y + .7, v: r.v + 60, life: 4.5, off: to?.i && Math.random() < .2 ? 7 : 0 }; rockets.push(k); return k; }
/** moves the rockets; hit(k) and miss(k) are called at the end of a flight. A sharp turn or a barrel roll shakes a rocket off */
export function fly(rockets, dt, hit, miss) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const k = rockets[i], o = k.to; k.life -= dt; k.v += (Math.max(260, (o?.v || 0) + 110) - k.v) * Math.min(1, dt * 2.5); k.d += k.v * dt; if (o?.roll) k.to = null;
    if (k.to) { const s = o.m > .5 ? 34 : 13; k.u += clamp((o.u + k.off - k.u) * 6, -s, s) * dt; k.y += clamp((o.y + .7 - k.y) * 6, -40, 40) * dt; if (k.d >= o.d) { if (Math.abs(o.u - k.u) < (o.m > .5 ? 4.5 : 2.3) && Math.abs(o.y + .7 - k.y) < 5) { o.stun = STUN; o.spin = 1; k.by.shot++; rockets.splice(i, 1); hit(k); continue; } k.to = null; k.life = Math.min(k.life, .6); } }
    else k.y = Math.max(k.y, roadY(k.d) + .5);
    if (k.life <= 0) { rockets.splice(i, 1); miss(k); }
  }
}
/** do the computer racers shoot now? Never two rockets at the player within 20 s */
export function shoot(all, me, rockets, dt, t, state) { if (t < 12) return; for (const r of all) if (r !== me && r.ammo && !r.done && Math.random() < dt * .05) { const o = lock(r, all); if (!o || (o === me && (t - (state.last ?? -99) < 20 || me.done))) continue; if (o === me) state.last = t; fire(r, all, rockets); } }
