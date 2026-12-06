import { buildCourse } from "./spawn.js";
import { STAGES } from "./stages.js";
import { newScore, onDeliver, BASE_POINTS, LIT_BONUS, HEIGHT_BONUS, PERFECT_BONUS } from "./score.js";
import { ITEM_DUR } from "./items.js";
import { VIEW_W } from "../config.js";

/**
 * Upper bound on any honest run: every house on every course gets a gift, all lit, all from high up and all perfect, never a
 * break; plus, for each energy drink on a stage, one more combo step on the most houses one drink can span. A drink
 * lasts ITEM_DUR.drink s, so the houses it covers lie within scroll x that of each other, plus a screen width for
 * where along the screen each chimney is hit. Counting every drink at the best window over-counts, which is safe.
 */
export function maxScoreBound(seed) {
  const s = newScore();
  let extra = 0;
  const step = BASE_POINTS * LIT_BONUS * HEIGHT_BONUS[2] * PERFECT_BONUS;
  for (const stage of STAGES) {
    const course = buildCourse(stage, seed), xs = course.houses.map((h) => h.x).sort((a, b) => a - b);
    for (const _ of xs) onDeliver(s, { lit: true, height: 2, perfect: true });
    const span = stage.scroll * ITEM_DUR.drink + VIEW_W;
    let best = 0;
    for (let i = 0, j = 0; i < xs.length; i++) {
      while (j < xs.length && xs[j] - xs[i] <= span) j++;
      best = Math.max(best, j - i);
    }
    extra += course.items.filter((it) => it.kind === "drink").length * best * step;
  }
  return Math.round(s.score + extra);
}
