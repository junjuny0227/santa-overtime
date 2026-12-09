import { BEST_KEY } from "../game/best.js";

// What the page does first (the login gate), and a finished run that waits for a login.

const DEV_HOSTS = ["localhost", "127.0.0.1"];

/**
 * "dev": ?dev on this machine skips the login (fake player, local progress, nothing sent).
 * "exchange": back from DataGSM with a code. "check": a stored session to confirm with me(). "login": the login screen.
 */
export function bootStep({ hasSession, callback, dev, host }) {
  if (dev && DEV_HOSTS.includes(host)) return "dev";
  if (callback?.ok) return "exchange";
  if (hasSession) return "check";
  return "login";
}

/** The login screen's error for a callback that failed; a used one (a reload) or no callback at all is none. */
export function loginErrorFor(callback) {
  if (!callback || callback.ok || callback.error === "not_callback" || callback.error === "already_handled") return null;
  return "failed";
}

const okRun = (r) => r && typeof r === "object" && Number.isFinite(r.score) && Array.isArray(r.unlocked) && Number.isFinite(r.coal);

/**
 * A run that could not be sent, folded into one already waiting for the same player (`owner`, the display name me()
 * gave): the best score, all ids, the coal summed. Another player's waiting run is replaced, never merged.
 */
export function mergePending(old, run) {
  if (!okRun(old) || old.owner !== run.owner) return { owner: run.owner, score: run.score, unlocked: [...run.unlocked], coal: run.coal };
  return {
    owner: run.owner,
    score: Math.max(old.score, run.score),
    unlocked: [...new Set([...old.unlocked, ...run.unlocked])],
    coal: old.coal + run.coal,
  };
}

const RETRY = new Set(["auth", "error"]);

/**
 * Sends the run kept in `store.pendingResult` (once, after me() confirmed who `session` belongs to: `owner`).
 * "discarded": it was another player's (a shared PC), so it is dropped unsent; "kept": the server said auth or could
 * not be reached, so it stays for the next time; "sent": it got an answer and is cleared; "none": nothing was waiting.
 */
export async function submitPending(api, store, session, owner) {
  const run = store.pendingResult.get();
  if (!okRun(run)) {
    if (run !== null) store.pendingResult.clear();
    return "none";
  }
  if (typeof run.owner !== "string" || run.owner !== owner) {
    store.pendingResult.clear();
    return "discarded";
  }
  const r = await api.sessionSubmit(session, run.score);
  if (RETRY.has(r.status)) return "kept";
  if (run.unlocked.length > 0 || run.coal > 0) {
    const p = await api.saveProgress(session, run.unlocked, run.coal);
    if (RETRY.has(p.status)) return "kept";
  }
  store.pendingResult.clear();
  return "sent";
}

/**
 * The result screen's submit came back. `sentWith` is the session it went out with, `current` the session now: if
 * they differ (logged out, someone else in) the answer is stale and nothing happens (null). Otherwise an auth answer
 * keeps the run for `owner` and reads `{ status: "auth" }`; any other answer is the submit's own.
 */
export function settleRun({ store, sentWith, current, owner, score, unsent, r, saved }) {
  if (current !== sentWith) return null;
  if (r.status !== "auth" && saved.status !== "auth") return r;
  store.pendingResult.set(mergePending(store.pendingResult.get(), { owner, score, ...unsent() }));
  return { status: "auth" };
}

/** Logout: the session, a run kept for its player and this browser's best score all go (a shared school PC). */
export function forgetPlayer(store, local) {
  store.clear();
  store.pendingResult.clear();
  try {
    local?.removeItem(BEST_KEY);
  } catch {
    // blocked storage: nothing was kept there
  }
}
