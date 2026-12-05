const STATUSES = new Set(["ok", "taken", "invalid", "too_fast"]);
const ERROR = { status: "error" };

/**
 * The leaderboard RPCs over plain fetch (no supabase-js). Every failure (network, HTTP, timeout, odd body)
 * comes back as `{ status: "error" }`; nothing throws into the game.
 */
export function createRankingApi({ url, anonKey, fetch, timeoutMs = 6000 }) {
  async function rpc(fn, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** `{ status: "ok", best, rank }`, or `{ status }` with taken / invalid / too_fast / error. */
    async submit(nickname, token, score) {
      const r = await rpc("submit_score", { p_nickname: nickname, p_token: token, p_score: score });
      if (!r || !STATUSES.has(r.status)) return ERROR;
      if (r.status !== "ok") return { status: r.status };
      if (!Number.isFinite(r.best) || !Number.isFinite(r.rank)) return ERROR;
      return { status: "ok", best: r.best, rank: r.rank };
    },
    /** `{ status: "ok", rows: [{ nickname, score }] }` (TOP 20, best first) or `{ status: "error" }`. */
    async top() {
      const r = await rpc("top_scores", {});
      return Array.isArray(r) ? { status: "ok", rows: r } : ERROR;
    },
  };
}
