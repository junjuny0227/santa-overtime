import { Rng } from "../../vendor/pixelfx/core/index.js";
import { HOUSE_KINDS } from "./houses.js";
import { CROW, CROW_WARN, SLEIGH } from "./world.js";
import { VIEW_W } from "../config.js";
import { buildItems } from "./items.js";
import { buildOrders } from "./gifts.js";

// Event times: mean interval `every`, each step jittered by +-40%, and never before notBefore(the last event).
function timeline(rng, every, duration, make, notBefore = () => 0) {
  const out = [];
  if (every == null) return out;
  for (let t = every * rng.range(0.6, 1.4); t < duration; ) {
    const item = make(t);
    out.push(item);
    t = Math.max(t + every * rng.range(0.6, 1.4), notBefore(item));
  }
  return out;
}

// A flock: 1 bird, or stage.flock[0]..[1] birds in a loose slanted line, each a little behind and above or below
// the last. Its lane is not part of the course: while it is warned the world aims it at the sleigh, following it, and
// locks that aim when the flock enters.
function flock(rng, stage, t) {
  const [lo, hi] = stage.flock, n = rng.int(lo, hi), step = n > 1 ? rng.range(7, 10) * rng.sign() : 0;
  let dx = 0;
  const birds = Array.from({ length: n }, (_, i) => ({
    dx: i === 0 ? 0 : (dx += rng.range(18, 24)),
    dy: Math.round((i - (n - 1) / 2) * step),
    ph: n > 1 ? i * 1.1 : 0,
  }));
  return { t, wave: stage.wave, birds };
}

// With stage.stagger, a pair: an aimed flock, then stagger seconds later a flock on the far side of it (`opposite`
// seeds where; see aimFlock in world.js).
function crowGroup(rng, stage, t) {
  const first = flock(rng, stage, t);
  if (!stage.stagger) return [first];
  return [first, { ...flock(rng, stage, t + rng.range(...stage.stagger)), opposite: rng.next() }];
}

// When a group's last bird has flown past the sleigh's hit box. The next group is warned only after that, so a
// group's lanes, aimed from wherever the sleigh is, never meet a bird of the group before.
const CLEAR_MARGIN = 0.05;
function groupClears(stage, group) {
  const past = (f) => f.t + (VIEW_W + CROW.w / 2 + Math.max(...f.birds.map((b) => b.dx)) + CROW.hit.w / 2 - SLEIGH.x - SLEIGH.hit.dx) / (stage.scroll + CROW.speed);
  return Math.max(...group.map(past));
}

export function buildCourse(stage, seed) {
  const rng = new Rng(seed * 10 + stage.id);

  const houses = [];
  const end = stage.scroll * stage.duration + 320;
  for (let x = 320 + rng.range(0, 50); x <= end; x += rng.range(70, 120)) {
    houses.push({ x, kind: rng.int(0, HOUSE_KINDS.length - 1), lit: rng.next() < 0.3 });
  }

  const orders = buildOrders(stage, seed, houses.length);
  houses.forEach((h, i) => { h.order = orders[i]; });

  const crows = timeline(rng, stage.crowEvery, stage.duration, (t) => crowGroup(rng, stage, t), (g) => groupClears(stage, g) + CLEAR_MARGIN + CROW_WARN)
    .filter((group) => group.at(-1).t < stage.duration)
    .flat();
  const gusts = timeline(rng, stage.gustEvery, stage.duration, (t) => ({ t, dir: rng.sign(), dur: 1.5 }));
  const cocoas = timeline(rng, stage.cocoaEvery, stage.duration, (t) => ({ t, y: rng.range(30, 100) }));

  return { houses, crows, gusts, cocoas, items: buildItems(stage, seed) };
}
