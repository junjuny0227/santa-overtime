const ERROR = { status: "error" };

const answer = (r, statuses) => (r && statuses.includes(r.status) ? { status: r.status } : ERROR);

/**
 * The nickname leaderboard (supabase/nickname.sql: nick_submit, nick_top) over plain fetch (no supabase-js).
 * Every failure (network, HTTP, timeout, odd body) comes back as `{ status: "error" }`; nothing throws into the game.
 */
export function createRankingApi({ url, anonKey, fetch, timeoutMs = 6000 }) {
  // undefined on any failure; null for an empty (void) answer
  async function post(target, headers, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(target, {
        method: "POST",
        headers: { apikey: anonKey, ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      const json = text === "" ? null : JSON.parse(text);
      return { ok: res.ok, status: res.status, json };
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  async function rpc(fn, body) {
    const r = await post(`${url}/rest/v1/rpc/${fn}`, { Authorization: `Bearer ${anonKey}` }, body);
    return r?.ok ? r.json : undefined;
  }

  return {
    /** `{ status: "ok", best, rank }`, or `{ status }` with taken / invalid / too_fast / error. */
    async submit(nickname, token, score) {
      const r = await rpc("nick_submit", { p_nickname: nickname, p_token: token, p_score: score });
      if (r?.status === "ok") return Number.isFinite(r.best) && Number.isFinite(r.rank) ? { status: "ok", best: r.best, rank: r.rank } : ERROR;
      return answer(r, ["taken", "invalid", "too_fast"]);
    },
    /** `{ status: "ok", rows: [{ nickname, score }] }` (TOP 20, best first) or `{ status: "error" }`. */
    async top() {
      const r = await rpc("nick_top", {});
      return Array.isArray(r) ? { status: "ok", rows: r } : ERROR;
    },
  };
}
