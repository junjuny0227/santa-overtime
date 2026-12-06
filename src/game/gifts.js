import { Rng } from "../../vendor/pixelfx/core/index.js";

export const GIFT_KINDS = ["bear", "train", "coal"];
// about this share of houses order coal; the rest split evenly between bear and train
export const COAL_SHARE = 0.15;

// One order per house, in house order. It has its own Rng, seeded off the course's (seed * 10 + stage.id) times a
// prime, so it never moves a house, crow, gust, cocoa or item.
export function buildOrders(stage, seed, n) {
  const rng = new Rng((seed * 10 + stage.id) * 104729 + 7);
  return Array.from({ length: n }, () => (rng.next() < COAL_SHARE ? "coal" : rng.next() < 0.5 ? "bear" : "train"));
}
