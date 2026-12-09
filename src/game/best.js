export const BEST_KEY = "santa-overtime:best";

/** Stored best score; 0 when storage is missing, blocked or holds junk. */
export function loadBest(storage) {
  try {
    const n = Number(storage?.getItem(BEST_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep the higher score. A throwing storage just means the best isn't kept there; `known` is the best the
 * caller already holds in memory, so blocked storage doesn't make every run a new best.
 */
export function saveBest(storage, score, known = 0) {
  const prev = Math.max(loadBest(storage), known);
  const isNewBest = score > prev;
  if (isNewBest) {
    try {
      storage.setItem(BEST_KEY, String(score));
    } catch {
      // private mode or blocked storage: play on without saving
    }
  }
  return { best: Math.max(prev, score), isNewBest };
}
