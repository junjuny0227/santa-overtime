import { Rng } from "../../vendor/pixelfx/core/index.js";
import { HOUSE_KINDS } from "./houses.js";

// Event times: mean interval `every`, each step jittered by +-40%.
function timeline(rng, every, duration, make) {
  const out = [];
  if (every == null) return out;
  for (let t = every * rng.range(0.6, 1.4); t < duration; t += every * rng.range(0.6, 1.4)) {
    out.push(make(t));
  }
  return out;
}

export function buildCourse(stage, seed) {
  const rng = new Rng(seed * 10 + stage.id);

  const houses = [];
  const end = stage.scroll * stage.duration + 320;
  for (let x = 320 + rng.range(0, 50); x <= end; x += rng.range(70, 120)) {
    houses.push({ x, kind: rng.int(0, HOUSE_KINDS.length - 1), lit: rng.next() < 0.3 });
  }

  const icicles = timeline(rng, stage.icicleEvery, stage.duration, (t) => ({ t, x: rng.range(120, 300) }));
  const gusts = timeline(rng, stage.gustEvery, stage.duration, (t) => ({ t, dir: rng.sign(), dur: 1.5 }));
  const cocoas = timeline(rng, stage.cocoaEvery, stage.duration, (t) => ({ t, y: rng.range(30, 100) }));

  return { houses, icicles, gusts, cocoas };
}
