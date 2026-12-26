import assert from "node:assert/strict";
import { LAP, height, roadY, corridor } from "./world.js";
import { LAPS, START, FINISH, GATES, RING, next, line, racer, grid, engine, cross, drive, bump, pad, tow, graze, PADS, fire, fly, shoot, order, lock } from "./race.js";
// every ring hangs free in the air and inside the flying corridor, and the way between the gates stays above the ground
for (const g of GATES) if (g.air) { const c = corridor(g.m); assert(g.u >= c.l && g.u <= c.r, "ring outside " + g.m); assert(roadY(g.m) + g.y - RING > Math.max(0, height(g.u, g.m)), "ring in the ground " + g.m); }
for (let d = 0; d < 2 * LAP; d += 10) { const n = next(d); assert(n.at > d && n.at - d < 800, "gate distance " + d); assert(line(d).every(Number.isFinite)); }
{ const a = racer(0, { d: PADS[0][0] + 1, u: PADS[0][1], y: roadY(PADS[0][0] + 1), v: 80 }), b = racer(1, { d: a.d + 1, u: a.u + 2.6, y: a.y, v: 70 }); assert(pad(a, a.d - 3) && a.v > 100, "pad"); a.u += 4; assert(!pad(a, a.d - 3), "beside the pad"); a.u -= 4; const n = a.n; assert(graze(a, [a, b], .1) === b && a.n > n && !graze(a, [a, b], .1), "near miss pays once"); b.u = a.u; b.d = a.d + 20; assert(tow(a, [a, b]) > .5 && tow(b, [a, b]) === 0, "slipstream"); }
// a whole race: number 0 drives like a flawless human (kind "car+jet"), a slower one, or one who flies all the way as a jet
function race(kind) {
  const all = Array.from({ length: 12 }, (_, i) => racer(i)), me = all[0], rockets = [], st = {}; grid(all); let t = 0, misses = 0, hits = 0, lead = 0, near = 0, n = 0; const dt = 1 / 30;
  assert(order(all).at(-1) === me, "player starts last");
  while (t < 400 && all.some(r => !r.done)) {
    t += dt; for (const r of all) {
      if (r === me && kind === "jet") { const d0 = r.d; r.to = r.m = 1; const [u, y] = line(r.d); r.nitro = +(r.n > .05); engine(r, 1, r.n > .05, r.nitro, dt); r.d += r.v * dt; r.u += (u - r.u) * dt * 3; r.y = Math.max(roadY(r.d) + Math.max(y, 11)); if (cross(r, d0)?.ok === false) misses++; }
      else { const v = r.v, x = drive(r, all, me, dt, t); if (r === me && kind === "slow") { r.d -= r.v * dt * .06; } if (r !== me && x && !x.ok) misses++; }
      assert(Number.isFinite(r.d + r.u + r.y + r.v), "NaN"); if (r.d >= FINISH && !r.done) r.done = t;
    }
    if (!me.done && t > 20) { n++; const g = Math.min(...all.filter(r => r !== me).map(r => Math.abs(r.d - me.d))); lead += order(all)[0] === me; near += g < 60; }
    bump(all); if (kind !== "calm") { shoot(all, me, rockets, dt, t, st); } if (kind === "shooter" && me.ammo && lock(me, all) && Math.random() < dt) fire(me, all, rockets); fly(rockets, dt, () => hits++, () => {});
  }
  const o = order(all); return { place: o.indexOf(me) + 1, me: +me.done.toFixed(1), first: +o[0].done.toFixed(1), last: +o.at(-1).done.toFixed(1), misses, hits, lead: lead / n, near: near / n };
}
const R = {}; for (const k of ["calm", "normal", "slow", "jet", "shooter"]) { const n = Array.from({ length: 6 }, () => race(k)); R[k] = Object.fromEntries(Object.keys(n[0]).map(q => [q, +(n.reduce((a, x) => a + x[q], 0) / n.length).toFixed(1)])); console.log(k, JSON.stringify(R[k]), "places", n.map(x => x.place).join(" ")); }
assert(R.normal.last < 260 && R.normal.last - R.normal.first < 40, "field too spread"); assert(R.calm.misses < 12, "rivals miss gates"); assert(R.jet.me > R.calm.me + 5, "flying past the arches must not pay"); assert(R.slow.me > R.normal.me + 3, "slow driving must cost time"); assert(R.normal.near > .5, "nobody to fight with"); assert(R.normal.hits > 2, "rockets never hit");
console.log("ok");
