export const BEST_KEY = "santa-overtime:best";

// A logged-in player's best is the server's (me() and submit_score): never this browser's, which on a shared PC is
// someone else's. loadBest/saveBest (localStorage) are for the ?dev player only.

/** The best from me()'s player (`best` is null before the first score); 0 for anything else. */
export function serverBest(player) {
  const n = player?.best;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}

/** A finished run against the best held for this player: the new best and whether it is a 신기록. */
export function judgeRun(best, score) {
  return { best: Math.max(best, score), isNewBest: score > best };
}

/** After the result screen's submit answered: the server's best if it said one, else max(best, score). */
export function bestAfterSubmit(best, score, r) {
  return r?.status === "ok" && Number.isFinite(r.best) ? r.best : Math.max(best, score);
}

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
