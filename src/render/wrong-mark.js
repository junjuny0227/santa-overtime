// A wrong gift: a red X over the chimney for 0.6 s (the house is closed: its bubble is gone and it gets no present).
// Outlined in dark red so it reads on every night sky; it blinks out over the last third. A pixelfx effect module,
// origin at the chimney centre.
import { hex } from "../../vendor/pixelfx/core/index.js";
import { XMAS } from "./palette.js";

export const meta = {
  name: "Wrong mark",
  origin: [0, 0],
  duration: 0.6,
  loop: false,
  options: { seed: 1 },
};

const RED = hex(XMAS.red[4]), EDGE = hex(XMAS.red[0]);
// 7 x 7, two pixels thick
const X = ["##...##", "###.###", ".#####.", "..###..", ".#####.", "###.###", "##...##"];
// its bottom row sits this far above the chimney centre (the centre is 2 px under the chimney top)
const ABOVE = 5;

export function create() {
  return {
    draw(p, t) {
      if (t > meta.duration * 0.66 && Math.floor(t * 20) % 2) return;
      const x0 = -3, y0 = -ABOVE - X.length;
      for (const pass of [EDGE, RED])
        X.forEach((row, r) => [...row].forEach((ch, q) => {
          if (ch !== "#") return;
          if (pass === EDGE) p.rect(x0 + q - 1, y0 + r - 1, 3, 3, EDGE);
          else p.rect(x0 + q, y0 + r, 1, 1, RED);
        }));
    },
  };
}
