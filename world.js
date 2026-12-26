// Shape of the route. Pure maths: no three.js, so it can be tested with node. d = metres driven, u = metres right of the road axis.
export const LAP = 9600, RIDGE = 4900, BRIDGES = [7650, 8050, 8450, 8850];
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const mod = (d, m = LAP) => ((d % m) + m) % m;
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rnd = hash;
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), e = hash(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + e) * f * g;
}
export const fbm = (x, y, n = 4) => { let s = 0, a = .5, t = 0; for (let k = 0; k < n; k++) { s += a * noise(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s / t; };
// ridged noise, each octave damped where the ground is already low: gullies and sharp crests like eroded rock
export const ridged = (x, y, n = 5) => { let s = 0, a = .5, w = 1; for (let k = 0; k < n; k++) { let r = 1 - Math.abs(2 * noise(x, y) - 1); r *= r * w; w = clamp(r * 1.8, 0, 1); s += a * r; const t = x * 1.72 - y * 1.1; y = x * 1.1 + y * 1.72 + 5.3; x = t + 3.1; a *= .5; } return s; };

/** weights of the three scenes: [coast road, valley, city] */
export function zone(d) { const m = mod(d), back = ss(LAP - 400, LAP, m), a = m < 5000 ? 1 - ss(3300, 3700, m) : back, c = ss(6700, 7100, m) * (1 - back); return [a, Math.max(0, 1 - a - c), c]; }
export function roadX(d) { const m = mod(d), straight = m < 700 ? 1 - ss(0, 700, m) : ss(6200, 7000, m); return (60 * Math.sin(d / 420) + 34 * Math.sin(d / 190 + 1)) * (1 - straight); }
export function roadY(d) { const [a, b, c] = zone(d); return a * (30 + 5 * Math.sin(d / 260)) + b * (9 + 2 * Math.sin(d / 180)) + c * 10; }
export const slope = (f, d) => (f(d + 2) - f(d - 2)) / 4;

export function height(u, d) {
  const [a, b, c] = zone(d), m = mod(d), y = roadY(d), au = Math.abs(u), x = roadX(d) + u; let h = 0;
  if (a > 0) {
    let s;
    if (u < 0) {
      const q = Math.max(0, au - 9.5), n = fbm(x * .03, d * .03), hill = Math.max(0, q - 7) * (.3 + .5 * fbm(x * .004 + 7, d * .004));
      s = y + ss(0, 8, q) * (7 + 13 * n) + 190 * (1 - Math.exp(-hill / 190)) + ss(8, 60, q) * (ridged(x * .012, d * .012) - .3) * 34;
    } else {
      const q = Math.max(0, u - 11), n = fbm(x * .02 + 40, d * .02);
      s = y - ss(1, 14 + 26 * n, q) * (y + 9) + ss(4, 12, q) * (1 - ss(20, 60, q)) * (n - .5) * 22;
      s = Math.max(s, -9 + ss(260, 700, u) * Math.max(0, fbm(x * .0022, d * .0022 + 3) - .5) * 700);
    }
    h += a * s;
  }
  if (b > 0) {
    let s = y - .8 * ss(8, 15, au) + (fbm(x * .012, d * .012) - .5) * 14 * ss(14, 80, au);
    const g = Math.exp(-(((u - 78 - 28 * Math.sin(d / 230)) / 17) ** 2)); s = s * (1 - g) - 5 * g;
    s += ss(130, 800, au) * (60 + 560 * ridged(x * .0026, d * .0026 + 11));
    s += Math.exp(-(((m - RIDGE) / 75) ** 2)) * ss(15, 27, au) * (150 + 230 * noise(x * .035, d * .02) + 60 * noise(x * .11, d * .06));
    const lake = ss(5180, 5400, m) * (1 - ss(6250, 6550, m)) * ss(14, 44, u) * (1 - ss(480, 760, u + 90 * noise(d * .01, 4))); s += (-8 - s) * lake;
    h += b * s;
  }
  if (c > 0) h += c * (y - .15 + ss(330, 900, au) * 160 * ridged(x * .004, d * .004));
  return h;
}

/** where the jet may fly: left, right, floor above the ground, ceiling */
export function corridor(d) {
  const [a, b, c] = zone(d), m = mod(d), near = 1 - ss(110, 480, Math.abs(m - RIDGE)), side = 170 + (7 - 170) * near;
  return { l: -(a * 8 + b * side + c * 17), r: a * 260 + b * side + c * 17, top: a * 170 + b * 230 + c * 125 };
}
