import { test } from "node:test";
import assert from "node:assert/strict";
import { createRankingApi } from "../src/ranking/api.js";

const URL = "https://example.supabase.co";
const KEY = "anon-key";

function fakeFetch(respond) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  f.calls = calls;
  return f;
}
const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });

test("each RPC posts its p_ params with the anon key", async () => {
  const f = fakeFetch(() => json({ status: "ok", best: 1200, rank: 3 }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  await api.me("s1");
  await api.sessionSubmit("s1", 1200);
  await api.saveProgress("s1", ["first", "boss"], 3);
  await api.setCosmetics("s1", "gold", "crown");
  await api.setKeys("s1", { bear: ["KeyQ"] });
  await api.revoke("s1");
  await api.sessionTop("s1");
  const sent = f.calls.map((c) => [c.url.slice(`${URL}/rest/v1/rpc/`.length), JSON.parse(c.init.body)]);
  assert.deepEqual(sent, [
    ["me", { p_session: "s1" }],
    ["submit_score", { p_session: "s1", p_score: 1200 }],
    ["save_progress", { p_session: "s1", p_unlocked: ["first", "boss"], p_coal: 3 }],
    ["set_cosmetics", { p_session: "s1", p_sleigh: "gold", p_hat: "crown" }],
    ["set_keys", { p_session: "s1", p_keys: { bear: ["KeyQ"] } }],
    ["revoke_session", { p_session: "s1" }],
    ["top_scores", { p_session: "s1" }],
  ]);
  for (const { init } of f.calls) {
    assert.equal(init.method, "POST");
    assert.equal(init.headers.apikey, KEY);
    assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(init.headers["Content-Type"], "application/json");
  }
});

test("sessionSubmit, me and the progress RPCs return the server's answer", async () => {
  const player = { display_name: "2학년 홍길동", sleigh: "red", hat: "santa", achievements: [], coal_total: 0, best: null };
  const answers = { submit_score: { status: "ok", best: 1200, rank: 3 }, me: { status: "ok", player }, save_progress: { status: "ok", achievements: ["first"], coal_total: 3 }, set_cosmetics: { status: "locked" } };
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch((url) => json(answers[url.split("/").pop()])) });
  assert.deepEqual(await api.sessionSubmit("s", 1200), { status: "ok", best: 1200, rank: 3 });
  assert.deepEqual(await api.me("s"), { status: "ok", player });
  assert.deepEqual(await api.saveProgress("s", ["first"], 3), { status: "ok" });
  assert.deepEqual(await api.setCosmetics("s", "gold", "crown"), { status: "locked" });
});

test("auth status passes through", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status: "auth" })) });
  assert.deepEqual(await api.me("s"), { status: "auth" });
  assert.deepEqual(await api.sessionSubmit("s", 1), { status: "auth" });
  assert.deepEqual(await api.saveProgress("s", [], 1), { status: "auth" });
  assert.deepEqual(await api.setCosmetics("s", "red", "santa"), { status: "auth" });
});

test("sessionSubmit passes invalid and too_fast through", async () => {
  for (const status of ["invalid", "too_fast"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status })) });
    assert.deepEqual(await api.sessionSubmit("t", 1), { status });
  }
});

test("revoke is ok on an empty (void) answer", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => ({ ok: true, status: 204, text: async () => "" })) });
  assert.deepEqual(await api.revoke("s"), { status: "ok" });
});

test("sessionTop sends the session and returns the rows from top_scores", async () => {
  const rows = [{ display_name: "2학년 홍길동", score: 300 }, { display_name: "선생님 김철수", score: 200 }];
  const f = fakeFetch(() => json({ status: "ok", rows }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.sessionTop("s1"), { status: "ok", rows });
  assert.equal(f.calls[0].url, `${URL}/rest/v1/rpc/top_scores`);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_session: "s1" });
});

test("sessionTop: no live session is status auth", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status: "auth" })) });
  assert.deepEqual(await api.sessionTop("gone"), { status: "auth" });
});

test("login posts JSON to the function URL", async () => {
  const f = fakeFetch(() => json({ token: "tok", player: { display_name: "1학년 김산타" } }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.login("c0de", "v".repeat(43), "http://localhost:8080/"), { status: "ok", token: "tok", player: { display_name: "1학년 김산타" } });
  const [{ url, init }] = f.calls;
  assert.equal(url, `${URL}/functions/v1/datagsm-login`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(init.body), { code: "c0de", code_verifier: "v".repeat(43), redirect_uri: "http://localhost:8080/" });
});

test("login: not_allowed (403) is its own status; any other failure is error", async () => {
  const deny = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ error: "not_allowed" }, 403)) });
  assert.deepEqual(await deny.login("c", "v", "r"), { status: "not_allowed" });
  for (const [body, status] of [[{ error: "exchange" }, 401], [{ token: "" }, 200], [{ token: "t" }, 200], [null, 200]]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body, status)) });
    assert.deepEqual(await api.login("c", "v", "r"), { status: "error" }, JSON.stringify(body));
  }
});

test("an HTTP error is status error, never a throw", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ message: "boom" }, 500)) });
  assert.deepEqual(await api.sessionSubmit("t", 1), { status: "error" });
  assert.deepEqual(await api.me("t"), { status: "error" });
  assert.deepEqual(await api.sessionTop("t"), { status: "error" });
});

test("network failure → {status:'error'}", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: async () => { throw new TypeError("Failed to fetch"); } });
  for (const r of [api.me("s"), api.sessionSubmit("s", 1), api.sessionTop("s"), api.saveProgress("s", [], 0), api.setCosmetics("s", "red", "santa"), api.setKeys("s", {}), api.revoke("s"), api.login("c", "v", "r")]) {
    assert.deepEqual(await r, { status: "error" });
  }
});

test("an unexpected body is status error", async () => {
  for (const body of [null, {}, { status: "weird" }, { status: "ok" }, "x"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.sessionSubmit("t", 1), { status: "error" }, JSON.stringify(body));
  }
  for (const body of [{ status: "ok" }, { status: "ok", player: null }, { status: "ok", player: { display_name: 3 } }]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.me("t"), { status: "error" }, JSON.stringify(body));
  }
  for (const body of [{ rows: [] }, [], { status: "ok" }, { status: "ok", rows: null }, { status: "weird", rows: [] }]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.sessionTop("t"), { status: "error" }, JSON.stringify(body));
  }
  const bad = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => ({ ok: true, text: async () => "{nope" })) });
  assert.deepEqual(await bad.sessionTop("t"), { status: "error" });
});

test("a server that never answers times out as status error and the request is aborted", async () => {
  let signal;
  const hang = (url, init) =>
    new Promise((_, reject) => {
      signal = init.signal;
      init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: hang, timeoutMs: 20 });
  const t0 = Date.now();
  assert.deepEqual(await api.sessionTop("s"), { status: "error" });
  assert.equal(signal.aborted, true);
  assert.ok(Date.now() - t0 < 1000);
});

test("the default timeout is about 6 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = false;
  const hang = (url, init) =>
    new Promise((_, reject) => init.signal.addEventListener("abort", () => { aborted = true; reject(new Error("abort")); }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: hang });
  const p = api.sessionTop("s");
  t.mock.timers.tick(5900);
  assert.equal(aborted, false);
  t.mock.timers.tick(200);
  assert.deepEqual(await p, { status: "error" });
  assert.equal(aborted, true);
});

test("login waits about 15 seconds (cold start, three upstream calls) before giving up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = false;
  const hang = (url, init) =>
    new Promise((_, reject) => init.signal.addEventListener("abort", () => { aborted = true; reject(new Error("abort")); }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: hang });
  const p = api.login("c", "v", "r");
  t.mock.timers.tick(14900);
  assert.equal(aborted, false);
  t.mock.timers.tick(200);
  assert.deepEqual(await p, { status: "error" });
  assert.equal(aborted, true);
});

test("setKeys passes ok, auth and invalid through; anything else is error", async () => {
  for (const status of ["ok", "auth", "invalid"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status })) });
    assert.deepEqual(await api.setKeys("s", { up: ["KeyW"] }), { status });
  }
  for (const body of [null, {}, { status: "locked" }, { status: "weird" }]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.setKeys("s", {}), { status: "error" }, JSON.stringify(body));
  }
});

test("submit posts nickname, token and score to nick_submit with the anon key", async () => {
  const f = fakeFetch(() => json({ status: "ok", best: 1200, rank: 3 }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.submit("산타", "ab".repeat(16), 1200), { status: "ok", best: 1200, rank: 3 });
  const [{ url, init }] = f.calls;
  assert.equal(url, `${URL}/rest/v1/rpc/nick_submit`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers.apikey, KEY);
  assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(init.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(init.body), { p_nickname: "산타", p_token: "ab".repeat(16), p_score: 1200 });
});

test("submit passes taken, invalid and too_fast through", async () => {
  for (const status of ["taken", "invalid", "too_fast"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status })) });
    assert.deepEqual(await api.submit("a", "t", 1), { status });
  }
});

test("top posts {} to nick_top and returns its rows", async () => {
  const rows = [{ nickname: "a", score: 300 }, { nickname: "b", score: 200 }];
  const f = fakeFetch(() => json(rows));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.top(), { status: "ok", rows });
  assert.equal(f.calls[0].url, `${URL}/rest/v1/rpc/nick_top`);
  assert.equal(f.calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(f.calls[0].init.body), {});
});

test("submit and top: HTTP error, network error and odd bodies are status error", async () => {
  const http = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ message: "boom" }, 500)) });
  assert.deepEqual(await http.submit("a", "t", 1), { status: "error" });
  assert.deepEqual(await http.top(), { status: "error" });
  const net = createRankingApi({ url: URL, anonKey: KEY, fetch: async () => { throw new TypeError("Failed to fetch"); } });
  assert.deepEqual(await net.submit("a", "t", 1), { status: "error" });
  assert.deepEqual(await net.top(), { status: "error" });
  for (const body of [null, {}, { status: "weird" }, { status: "ok" }, { status: "auth" }, "x"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.submit("a", "t", 1), { status: "error" }, JSON.stringify(body));
  }
  for (const body of [null, { rows: [] }, { status: "ok", rows: [] }, "x"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.top(), { status: "error" }, JSON.stringify(body));
  }
  const bad = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => ({ ok: true, status: 200, text: async () => "{nope" })) });
  assert.deepEqual(await bad.top(), { status: "error" });
});

test("submit and top time out after about 6 seconds as status error", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = 0;
  const hang = (url, init) =>
    new Promise((_, reject) => init.signal.addEventListener("abort", () => { aborted++; reject(new Error("abort")); }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: hang });
  const ps = [api.submit("a", "t", 1), api.top()];
  t.mock.timers.tick(5900);
  assert.equal(aborted, 0);
  t.mock.timers.tick(200);
  for (const p of ps) assert.deepEqual(await p, { status: "error" });
  assert.equal(aborted, 2);
});
