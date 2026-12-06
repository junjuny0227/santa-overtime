import { buildCourse } from "./spawn.js";
import { STAGES } from "./stages.js";
import { newScore, onDeliver } from "./score.js";

/** Upper bound on any honest run: every house on every course gets a gift, all lit and all from high up, never a break. */
export function maxScoreBound(seed) {
  const s = newScore();
  for (const stage of STAGES) {
    for (const _ of buildCourse(stage, seed).houses) onDeliver(s, { lit: true, height: 2 });
  }
  return s.score;
}
