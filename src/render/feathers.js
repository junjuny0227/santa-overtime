// A crow bursting on the sleigh: a white pop, a puff of pale down, and dark feathers with light edges flung out
// that brake, then flutter down. A pixelfx effect module (meta + create), a pure function of time and seed.
import { Rng, TAU, hex } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Feather burst",
  origin: [0, 0],
  duration: 1.4,
  loop: false,
  options: { seed: 1, light: 0.5 },
};

const INK = hex("#15111f"), MID = hex("#4a4668"), RIM = hex("#c8d4f0"), WHITE = hex("#ffffff");
const DRAG = 5;

export function create(o) {
  const R = new Rng(o.seed);
  const feathers = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU + R.range(-0.25, 0.25), sp = R.range(90, 150);
    return {
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75 - 15,
      fall: R.range(14, 22), sway: R.range(2, 3.5), w: R.range(6, 10), ph: R.range(0, TAU),
      len: i % 3 === 0 ? 3 : 5, life: R.range(1.0, 1.35),
    };
  });
  const tufts = Array.from({ length: 8 }, () => ({ a: R.range(0, TAU), sp: R.range(40, 80), life: R.range(0.2, 0.4) }));
  const dist = (t) => (1 - Math.exp(-DRAG * t)) / DRAG; // distance factor under drag

  return {
    draw(p, t) {
      // the pop: a white flash and a ring of light, in the first beats only
      if (t < 0.1) {
        const k = t / 0.1;
        p.disc(0, 0, 6 - k * 3, WHITE, 1 - k * 0.5);
        p.glow(0, 0, 18, RIM, 0.7 * (1 - k));
      }
      for (const d of tufts) {
        if (t > d.life) continue;
        const r = d.sp * dist(t), a = 1 - t / d.life;
        p.dot(Math.cos(d.a) * r, Math.sin(d.a) * r, WHITE, a);
        p.dot(Math.cos(d.a) * r + 1, Math.sin(d.a) * r, RIM, a);
      }
      for (const f of feathers) {
        if (t > f.life) continue;
        const s = Math.sin(f.w * t + f.ph), a = Math.min(1, (f.life - t) / 0.35);
        const x = f.vx * dist(t) + f.sway * s, y = f.vy * dist(t) + f.fall * t;
        // a dark vane, two rows thick, that rocks as it falls: a pale edge along its top front, a pale quill tip
        const tilt = s * 0.5;
        for (let j = 0; j < f.len; j++) {
          const px = x + j, py = y + Math.round(j * tilt), tip = j === f.len - 1;
          if (j < 2) p.dot(px, py - 1, RIM, a);
          p.dot(px, py, tip ? RIM : INK, a);
          if (!tip && j > 0) p.dot(px, py + 1, MID, a);
        }
      }
    },
  };
}
