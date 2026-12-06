import { Rng } from "../../vendor/pixelfx/core/index.js";

export const ITEM_KINDS = ["nose", "scarf", "magnet", "drink"];
// seconds an item's effect lasts once used
export const ITEM_DUR = { nose: 8, scarf: 10, magnet: 6, drink: 8 };
export const DRINK_SPEED = 135;
export const DRINK_COOLDOWN = 0.2;
export const ITEM_SIZE = 8;

// Pickup times and heights for a stage: about one every 18 s, never twice the same kind in a row. It has its own Rng,
// seeded off the course's (seed * 10 + stage.id) times a prime, so it never moves a house, crow, gust or cocoa.
export function buildItems(stage, seed) {
  const rng = new Rng((seed * 10 + stage.id) * 7919 + 1);
  const items = [];
  let prev = null;
  for (let t = 8; t <= stage.duration - 6; t += 18 * rng.range(0.6, 1.4)) {
    let kind;
    do kind = rng.pick(ITEM_KINDS); while (kind === prev);
    items.push({ t, y: rng.range(24, 100), kind });
    prev = kind;
  }
  return items;
}
