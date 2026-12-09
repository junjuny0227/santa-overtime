const ERROR = { status: "error" };

const answer = (r, statuses) => (r && statuses.includes(r.status) ? { status: r.status } : ERROR);

/**
 * The nickname leaderboard (supabase/nickname.sql: nick_submit, nick_top), and until the login code goes, the school
 * RPCs (supabase/school.sql) and the datagsm-login edge function, over plain fetch (no supabase-js).
 * Every failure (network, HTTP, timeout, odd body) comes back as `{ status: "error" }`; nothing throws into the game.
 * `session` is the game session token from login; `auth` means it is unknown or expired.
 * The login call gets longer (`loginTimeoutMs`): a cold Edge Function makes three upstream calls, and by then the
 * single-use DataGSM code is already spent.
 */
export function createRankingApi({ url, anonKey, fetch, loginUrl = `${url}/functions/v1/datagsm-login`, timeoutMs = 6000, loginTimeoutMs = 15000 }) {
  // undefined on any failure; null for an empty (void) answer
  async function post(target, headers, body, ms = timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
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
    /** `{ status: "ok", player }` ({ display_name, sleigh, hat, achievements, coal_total, best, keys }), or auth / error. */
    async me(session) {
      const r = await rpc("me", { p_session: session });
      if (r?.status === "ok") return typeof r.player?.display_name === "string" ? { status: "ok", player: r.player } : ERROR;
      return answer(r, ["auth"]);
    },
    /** `{ status: "ok", best, rank }`, or `{ status }` with auth / invalid / too_fast / error. */
    async sessionSubmit(session, score) {
      const r = await rpc("submit_score", { p_session: session, p_score: score });
      if (r?.status === "ok") return Number.isFinite(r.best) && Number.isFinite(r.rank) ? { status: "ok", best: r.best, rank: r.rank } : ERROR;
      return answer(r, ["auth", "invalid", "too_fast"]);
    },
    /** `{ status: "ok", rows: [{ display_name, score }] }` (TOP 20, best first), or auth (real names: players only) / error. */
    async sessionTop(session) {
      const r = await rpc("top_scores", { p_session: session });
      if (r?.status === "ok") return Array.isArray(r.rows) ? { status: "ok", rows: r.rows } : ERROR;
      return answer(r, ["auth"]);
    },
    /** ok / auth / error. */
    async saveProgress(session, unlocked, coal) {
      return answer(await rpc("save_progress", { p_session: session, p_unlocked: unlocked, p_coal: coal }), ["ok", "auth"]);
    },
    /** ok / auth / locked / error. */
    async setCosmetics(session, sleigh, hat) {
      return answer(await rpc("set_cosmetics", { p_session: session, p_sleigh: sleigh, p_hat: hat }), ["ok", "auth", "locked"]);
    },
    /** ok / auth / invalid / error. */
    async setKeys(session, keys) {
      return answer(await rpc("set_keys", { p_session: session, p_keys: keys }), ["ok", "auth", "invalid"]);
    },
    /** ok / error (revoke_session returns nothing). */
    async revoke(session) {
      return (await rpc("revoke_session", { p_session: session })) === undefined ? ERROR : { status: "ok" };
    },
    /** `{ status: "ok", token, player }`, `{ status: "not_allowed" }` (not a GSM student or teacher) or error. */
    async login(code, verifier, redirectUri) {
      const r = await post(loginUrl, {}, { code, code_verifier: verifier, redirect_uri: redirectUri }, loginTimeoutMs);
      if (r?.status === 403 && r.json?.error === "not_allowed") return { status: "not_allowed" };
      const { token, player } = r?.ok ? r.json ?? {} : {};
      if (typeof token !== "string" || token === "" || typeof player?.display_name !== "string") return ERROR;
      return { status: "ok", token, player };
    },
  };
}
