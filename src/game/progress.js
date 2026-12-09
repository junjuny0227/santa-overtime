import { cleanLook } from "./cosmetics.js";
import { cleanKeys } from "../keymap.js";

const KEY = "santa-overtime:progress";

/**
 * Achievements, delivered-coal total, the chosen look and the key settings, kept in this browser's localStorage. Storage may be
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

