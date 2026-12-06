// The floating bonus of a delivery: outlined letters rise about 12 px and fade out. The lit bonus is a gold "x1.5";
// the height bonus is an ice-blue up arrow and its multiplier ("↑x1.2", "↑x1.5"). `lift` raises a label, so the lit one
// stacks above the height one when a delivery has both. `text` draws a word instead of a multiplier (a gold "PERFECT!").
import { hex } from "../../vendor/pixelfx/core/index.js";
import { XMAS } from "./palette.js";

export const meta = {
  name: "Bonus label",
  origin: [0, 0],
  duration: 0.8,
  loop: false,
  options: { seed: 1, value: 1.5, color: XMAS.gold[4], arrow: false, lift: 0, text: null },
};

export const ICE = "#7ad8ff";
const INK = hex("#1a0e04");
const RISE = 12, FADE_AT = 0.55;
// an up arrow as tall as the big font: a 5 px head on a 3 px stem
const ARROW = ["..#..", ".###.", "#####", ".###.", ".###.", ".###.", ".###."];
const ARROW_GAP = 2;

export function create(o) {
  const color = hex(o.color);
  const [whole, frac] = String(o.value).split(".");
  return {
    draw(p, t) {
      const k = t / meta.duration, up = RISE * (1 - Math.pow(1 - k, 3));
      const a = k < FADE_AT ? 1 : Math.max(0, 1 - (k - FADE_AT) / (1 - FADE_AT));
      // the font's 1 px point vanishes at screen size, so "x1.5" is drawn as "x1", a 2x2 dot and "5"
      const y = -14 - o.lift - up, opt = { font: "big", outline: INK, a };
      if (o.text) {
        p.text(o.text, 0, y, color, { ...opt, align: "center" });
        return;
      }
      const [w1] = p.measure(`x${whole}`, opt), [w2] = p.measure(frac, opt);
      const aw = o.arrow ? ARROW[0].length + ARROW_GAP : 0;
      let left = -Math.round((aw + w1 + 5 + w2) / 2);
      if (o.arrow) {
        for (const pass of [INK, color])
          ARROW.forEach((row, r) => [...row].forEach((ch, q) => {
            if (ch === "#") pass === INK ? p.rect(left + q - 1, y + r - 1, 3, 3, INK, a) : p.rect(left + q, y + r, 1, 1, color, a);
          }));
        left += aw;
      }
      p.text(`x${whole}`, left, y, color, opt);
      p.rect(left + w1 + 1, y + 4, 4, 4, INK, a);
      p.rect(left + w1 + 2, y + 5, 2, 2, color, a);
      p.text(frac, left + w1 + 5, y, color, opt);
    },
  };
}
