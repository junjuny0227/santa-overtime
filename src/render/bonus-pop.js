// The lit-chimney bonus pop: a small firework, a white flash and a ring of gold, red and green stars that fly
// out, brake, droop and dither away. A pixelfx effect module (meta + create), a pure function of time and seed.
import { Rng, TAU, hex } from "../../vendor/pixelfx/core/index.js";
import { XMAS } from "./palette.js";

export const meta = {
  name: "Bonus pop",
  origin: [0, 0],
  duration: 0.6,
  loop: false,
  options: { seed: 1, light: 0.7 },
};

const WHITE = hex("#ffffff");
const RAMPS = [XMAS.red, XMAS.green, XMAS.gold].map((r) => r.map(hex));
const N = 12, REACH = 22, BRAKE = 7, TRAIL = 0.12;
const dist = (t) => (REACH * (1 - Math.exp(-BRAKE * t))) / (1 - Math.exp(-BRAKE * 0.5));

export function create(o) {
  const R = new Rng(o.seed);
  const stars = Array.from({ length: N }, (_, i) => ({
    a: (i / N) * TAU + R.range(-0.15, 0.15), k: R.range(0.75, 1.05), life: R.range(0.42, 0.58), ramp: RAMPS[i % 3],
  }));
  const at = (s, t) => {
    const d = dist(Math.min(t, s.life)) * s.k;
    return [Math.cos(s.a) * d, Math.sin(s.a) * d + 14 * t * t];
  };

  return {
    draw(p, t) {
      if (t < 0.1) {
        const k = t / 0.1;
        p.disc(0, 0, 4 - k * 2.5, WHITE, 1 - k * 0.4);
        p.glow(0, 0, 20, RAMPS[0][4], 0.6 * (1 - k));
      }
      for (const s of stars) {
        if (t > s.life) continue;
        const k = t / s.life, a = Math.min(1, (1 - k) * 2.2), [x, y] = at(s, t), [tx, ty] = at(s, Math.max(0, t - TRAIL));
        p.line(tx, ty, x, y, s.ramp[4], a);
        p.line(tx, ty + 1, x, y + 1, s.ramp[3], a);
        const head = k < 0.5 ? s.ramp[5] : s.ramp[4];
        p.rect(x - 1, y - 1, 2, 2, head, a);
        if (k < 0.6) p.dot(x, y, WHITE, a);
        p.glow(x, y, 4, s.ramp[4], 0.5 * (1 - k));
      }
    },
  };
}
