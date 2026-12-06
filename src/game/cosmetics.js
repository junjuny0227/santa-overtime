// Sleigh colors and hats: which are unlocked (by the achievements that reward them) and cleaning a look that came
// from storage or from a peer.
import { ACHIEVEMENTS } from "./achievements.js";

export const SLEIGHS = ["red", "green", "blue", "gold"];
export const HATS = ["santa", "antler", "soot", "crown"];
export const DEFAULT_LOOK = Object.freeze({ sleigh: "red", hat: "santa" });

const SLOT_SETS = { sleigh: "sleighs", hat: "hats" };

/** The sleighs and hats these achievements unlock; the defaults always. */
export function unlocked(achievements) {
  const out = { sleighs: new Set([DEFAULT_LOOK.sleigh]), hats: new Set([DEFAULT_LOOK.hat]) };
  for (const a of ACHIEVEMENTS) if (a.reward && achievements.has(a.id)) out[SLOT_SETS[a.reward.slot]].add(a.reward.id);
  return out;
}

const pick = (list, v, fallback) => (typeof v === "string" && list.includes(v) ? v : fallback);

/** A known { sleigh, hat }, each part falling back to the default. */
export function cleanLook(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return { sleigh: pick(SLEIGHS, r.sleigh, DEFAULT_LOOK.sleigh), hat: pick(HATS, r.hat, DEFAULT_LOOK.hat) };
}

/** The name of the achievement that unlocks this item ("" for a default). */
export function lockReason(slot, id) {
  return ACHIEVEMENTS.find((a) => a.reward?.slot === slot && a.reward.id === id)?.name ?? "";
}
