import { Rng } from "../../vendor/pixelfx/core/index.js";
import { HOUSE_KINDS } from "./houses.js";
import { CROW } from "./world.js";

// Event times: mean interval `every`, each step jittered by +-40%.
function timeline(rng, every, duration, make) {
  const out = [];
  if (every == null) return out;
  for (let t = every * rng.range(0.6, 1.4); t < duration; t += every * rng.range(0.6, 1.4)) {
    out.push(make(t));
  }
  return out;
}

// A flock: 1 bird, or stage.flock[0]..[1] birds in a loose slanted line, each a little behind and above or below
// the last, centered on lane y. The lane keeps every bird, wave included, inside CROW.top..bottom.
function flock(rng, stage, t) {
  const [lo, hi] = stage.flock, n = rng.int(lo, hi), step = n > 1 ? rng.range(7, 10) * rng.sign() : 0;
  let dx = 0;
  const birds = Array.from({ length: n }, (_, i) => ({
    dx: i === 0 ? 0 : (dx += rng.range(18, 24)),
    dy: Math.round((i - (n - 1) / 2) * step),
    ph: n > 1 ? i * 1.1 : 0,
  }));
  const spread = Math.max(...birds.map((b) => Math.abs(b.dy))) + stage.wave;
  return { t, y: Math.round(rng.range(CROW.top + spread, CROW.bottom - spread)), wave: stage.wave, birds };
}

export function buildCourse(stage, seed) {
  const rng = new Rng(seed * 10 + stage.id);

  const houses = [];
  const end = stage.scroll * stage.duration + 320;
  for (let x = 320 + rng.range(0, 50); x <= end; x += rng.range(70, 120)) {
    houses.push({ x, kind: rng.int(0, HOUSE_KINDS.length - 1), lit: rng.next() < 0.3 });
  }

  const crows = timeline(rng, stage.crowEvery, stage.duration, (t) => flock(rng, stage, t));
  const gusts = timeline(rng, stage.gustEvery, stage.duration, (t) => ({ t, dir: rng.sign(), dur: 1.5 }));
  const cocoas = timeline(rng, stage.cocoaEvery, stage.duration, (t) => ({ t, y: rng.range(30, 100) }));

  return { houses, crows, gusts, cocoas };
}
