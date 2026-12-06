import { cleanLook } from "./cosmetics.js";
import { cleanKeys } from "../keymap.js";

const KEY = "santa-overtime:progress";

/**
 * Achievements, delivered-coal total, the chosen look and the key settings, kept in localStorage (the ?dev bypass). Storage may be
 * missing or throw (private mode); then everything lives in memory for this page load only.
 */
export function createLocalProgress(storage) {
  let saved = {};
  try {
    saved = JSON.parse(storage?.getItem(KEY) ?? "{}") ?? {};
  } catch {
    saved = {};
  }

  const progress = {
    achievements: new Set(Array.isArray(saved.achievements) ? saved.achievements : []),
    coalTotal: Number.isFinite(saved.coalTotal) ? saved.coalTotal : 0,
    look: cleanLook(saved.look),
    keys: cleanKeys(saved.keys),
    unlock(ids) {
      ids.forEach((id) => progress.achievements.add(id));
      save();
    },
    addCoal(n) {
      progress.coalTotal += n;
      save();
    },
    setLook(look) {
      progress.look = { ...look };
      save();
    },
    setKeys(keys) {
      progress.keys = cleanKeys(keys);
      save();
    },
    async flush() {
      return { status: "none" };
    },
    unsent: () => ({ unlocked: [], coal: 0 }),
  };

  function save() {
    try {
      storage?.setItem(KEY, JSON.stringify({ achievements: [...progress.achievements], coalTotal: progress.coalTotal, look: progress.look, keys: progress.keys }));
    } catch {
      // blocked storage: kept in memory only
    }
  }

  return progress;
}

/**
 * The logged-in player's progress, starting from me()'s `player`. A run's unlocks and coal stay in memory until
 * `flush()` (the result screen) sends them in one save_progress; a failed flush keeps them for the next one.
 * A new look or key map is saved at once.
 */
export function createServerProgress({ api, session, player }) {
  let newIds = new Set();
  let newCoal = 0;

  const progress = {
    achievements: new Set(Array.isArray(player.achievements) ? player.achievements : []),
    coalTotal: Number.isFinite(player.coal_total) ? player.coal_total : 0,
    look: cleanLook(player),
    keys: cleanKeys(player.keys),
    unlock(ids) {
      for (const id of ids) {
        if (progress.achievements.has(id)) continue;
        progress.achievements.add(id);
        newIds.add(id);
      }
    },
    addCoal(n) {
      progress.coalTotal += n;
      newCoal += n;
    },
    setLook(look) {
      progress.look = { ...look };
      return api.setCosmetics(session, look.sleigh, look.hat);
    },
    setKeys(keys) {
      progress.keys = cleanKeys(keys);
      return api.setKeys(session, progress.keys);
    },
    /** `{ status: "none" }` when the run added nothing, else save_progress's answer. */
    async flush() {
      if (newIds.size === 0 && newCoal === 0) return { status: "none" };
      const ids = newIds;
      const coal = newCoal;
      newIds = new Set();
      newCoal = 0;
      const r = await api.saveProgress(session, [...ids], coal);
      if (r.status !== "ok") {
        for (const id of ids) newIds.add(id);
        newCoal += coal;
      }
      return r;
    },
    /** What no flush has saved yet: kept with a run that waits for a new login. */
    unsent: () => ({ unlocked: [...newIds], coal: newCoal }),
  };
  return progress;
}
