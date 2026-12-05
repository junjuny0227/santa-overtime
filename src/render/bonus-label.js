// The floating "x1.5" of a lit delivery: gold letters with a dark outline rise about 12 px and fade out.
import { hex } from "../../vendor/pixelfx/core/index.js";
import { XMAS } from "./palette.js";

export const meta = {
  name: "Bonus label",
  origin: [0, 0],
  duration: 0.8,
  loop: false,
  options: { seed: 1 },
};

const GOLD = hex(XMAS.gold[4]), INK = hex("#1a0e04");
const RISE = 12, FADE_AT = 0.55;

export function create() {
  return {
    draw(p, t) {
      const k = t / meta.duration, up = RISE * (1 - Math.pow(1 - k, 3));
      const a = k < FADE_AT ? 1 : Math.max(0, 1 - (k - FADE_AT) / (1 - FADE_AT));
      // the font's 1 px point vanishes at screen size, so "x1.5" is drawn as "x1", a 2x2 dot and "5"
      const y = -14 - up, opt = { font: "big", outline: INK, a };
      const [w1] = p.measure("x1", opt), [w2] = p.measure("5", opt), left = -Math.round((w1 + 5 + w2) / 2);
      p.text("x1", left, y, GOLD, opt);
      p.rect(left + w1 + 1, y + 4, 4, 4, INK, a);
      p.rect(left + w1 + 2, y + 5, 2, 2, GOLD, a);
      p.text("5", left + w1 + 5, y, GOLD, opt);
    },
  };
}
