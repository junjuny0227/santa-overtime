import { Rng } from "../../vendor/pixelfx/core/index.js";
import { chimneyRect } from "./houses.js";

export const ITEM_KINDS = ["nose", "scarf", "magnet", "drink"];
// seconds an item's effect lasts once used
export const ITEM_DUR = { nose: 8, scarf: 10, magnet: 6, drink: 8 };
export const DRINK_SPEED = 135;
export const DRINK_COOLDOWN = 0.2;
export const ITEM_SIZE = 8;
// magnet: reach is how far sideways (px) a chimney can be and still pull; pull is 1/s of vx per px; maxVx caps it
export const MAGNET = { reach: 48, pull: 6, maxVx: 60 };

// The undelivered house that ordered this gift's kind (coal included) whose chimney the gift should steer toward: nearest
// sideways, opening still below the gift. Houses that want something else never pull; with none in range, null.
export function magnetTarget(w, gift) {
  const gx = gift.x + 3;
  let best = null, bestD = MAGNET.reach;
  for (const house of w.course.houses) {
    if (w.delivered.has(house) || house.order !== gift.kind) continue;
    const c = chimneyRect(house, house.x - w.stage.scroll * w.t);
    if (c.y < gift.y + 6) continue; // the opening is already above the gift's bottom
    const d = Math.abs(c.x + c.w / 2 - gx);
    if (d <= bestD) { best = house; bestD = d; }
  }
  return best;
}

// Pickup times and heights for a stage: about one every 18 s. Kinds come from a shuffled cycle of all four (reshuffled
// when it runs out, never starting with the previous kind), so a stage has an even mix and no back-to-back repeat.
// It has its own Rng, seeded off the course's (seed * 10 + stage.id) times a prime, so it never moves a house, crow,
// gust or cocoa.
export function buildItems(stage, seed) {
  const rng = new Rng((seed * 10 + stage.id) * 7919 + 1);
  const items = [];
  let bag = [];
  let prev = null;
  const shuffle = () => {
    const a = [...ITEM_KINDS];
    for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  for (let t = 8; t <= stage.duration - 6; t += 18 * rng.range(0.6, 1.4)) {
    if (bag.length === 0) {
      do bag = shuffle(); while (bag[0] === prev);
    }
    const kind = bag.shift();
    items.push({ t, y: rng.range(24, 100), kind });
    prev = kind;
  }
  return items;
}
