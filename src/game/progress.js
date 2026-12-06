const KEY = "santa-overtime:progress";
const DEFAULT_LOOK = { sleigh: "red", hat: "santa" };

/**
 * Achievements, delivered-coal total and the chosen look, kept in localStorage. Storage may be missing or throw
 * (private mode); then everything lives in memory for this page load only.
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
    look: { ...DEFAULT_LOOK, ...(saved.look && typeof saved.look === "object" ? saved.look : {}) },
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
    async flush() {},
  };

  function save() {
    try {
      storage?.setItem(KEY, JSON.stringify({ achievements: [...progress.achievements], coalTotal: progress.coalTotal, look: progress.look }));
    } catch {
      // blocked storage: kept in memory only
    }
  }

  return progress;
}
