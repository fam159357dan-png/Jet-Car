import assert from "node:assert/strict";
import { LAP, RIDGE, zone, height, roadY, roadX, slope, corridor } from "./world.js";
for (let d = -500; d < 2 * LAP; d += 7) {
  const z = zone(d), y = roadY(d); assert(Math.abs(z[0] + z[1] + z[2] - 1) < 1e-9 && z.every(w => w >= 0), "weights " + d);
  for (const u of [-8, -4, 0, 4, 8]) { const h = height(u, d); assert(Number.isFinite(h) && h < y + .35 && h > y - 1.2, `ground covers or leaves the road: d=${d} u=${u} h=${h} y=${y}`); }
  assert(Math.abs(slope(roadX, d)) < .5 && Math.abs(slope(roadY, d)) < .13, "road too steep " + d);
  const c = corridor(d); assert(c.l < 0 && c.r > 0 && c.top > y + 60);
}
assert(height(0, RIDGE) < 14 && height(40, RIDGE) > 120 && height(-40, RIDGE) > 120, "gap in the ridge");
assert(height(120, 1500) < 0, "sea beside the coast road"); assert(height(150, 5800) < 0, "lake"); assert(Math.abs(height(60, 8000) - 10) < 1, "flat city");
console.log("ok");
