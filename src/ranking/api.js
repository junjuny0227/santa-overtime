const ERROR = { status: "error" };

const answer = (r, statuses) => (r && statuses.includes(r.status) ? { status: r.status } : ERROR);

/**
 * The nickname leaderboard (supabase/nickname.sql: nick_submit, nick_top) over plain fetch (no supabase-js).
 * Every failure (network, HTTP, timeout, odd body) comes back as `{ status: "error" }`; nothing throws into the game.
 */
export function createRankingApi({ url, anonKey, fetch, timeoutMs = 6000 }) {
  // the RPC's JSON answer, or undefined on any failure (network, HTTP, timeout, a body that is not JSON)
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
      return res.ok ? JSON.parse(await res.text()) : undefined;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** `{ status: "ok", best, rank }`, or `{ status }` with taken / invalid / too_fast / error. */
    async submit(nickname, token, score, { maxStreak, delivered } = {}) {
      const r = await rpc("nick_submit", { p_nickname: nickname, p_token: token, p_score: score, p_max_streak: maxStreak, p_delivered: delivered });
      if (r?.status === "ok") return Number.isFinite(r.best) && Number.isFinite(r.rank) ? { status: "ok", best: r.best, rank: r.rank } : ERROR;
      return answer(r, ["taken", "invalid", "too_fast"]);
    },
    /** `{ status: "ok", rows: [{ nickname, score }] }` (best first, `limit` rows, default TOP 20) or `{ status: "error" }`. */
    async top(limit = 20) {
      const r = await rpc("nick_top", { p_limit: limit });
      return Array.isArray(r) ? { status: "ok", rows: r } : ERROR;
    },
    /** `{ status: "ok", best, rank }` for this token's best row, or `{ status }` with none / invalid / error. */
    async me(token) {
      const r = await rpc("nick_me", { p_token: token });
      if (r?.status === "ok") return Number.isFinite(r.best) && Number.isFinite(r.rank) ? { status: "ok", best: r.best, rank: r.rank } : ERROR;
      return answer(r, ["none", "invalid"]);
    },
  };
}
