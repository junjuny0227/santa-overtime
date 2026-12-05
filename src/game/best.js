const KEY = "santa-overtime:best";

/** Stored best score; 0 when storage is missing, blocked or holds junk. */
export function loadBest(storage) {
  try {
    const n = Number(storage?.getItem(KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Keep the higher score. A throwing storage just means the best isn't kept. */
export function saveBest(storage, score) {
  const prev = loadBest(storage);
  const isNewBest = score > prev;
  if (isNewBest) {
    try {
      storage.setItem(KEY, String(score));
    } catch {
      // private mode or blocked storage: play on without saving
    }
  }
  return { best: Math.max(prev, score), isNewBest };
}
