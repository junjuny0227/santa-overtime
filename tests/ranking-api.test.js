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
const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("submit posts to the submit_score RPC with the anon key and returns the server's answer", async () => {
  const f = fakeFetch(() => json({ status: "ok", best: 1200, rank: 3 }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.submit("산타", "ab".repeat(16), 1200), { status: "ok", best: 1200, rank: 3 });
  const [{ url, init }] = f.calls;
  assert.equal(url, `${URL}/rest/v1/rpc/submit_score`);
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

test("top returns the rows from top_scores", async () => {
  const rows = [{ nickname: "a", score: 300 }, { nickname: "b", score: 200 }];
  const f = fakeFetch(() => json(rows));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.top(), { status: "ok", rows });
  assert.equal(f.calls[0].url, `${URL}/rest/v1/rpc/top_scores`);
  assert.equal(f.calls[0].init.method, "POST");
});

test("an HTTP error is status error, never a throw", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ message: "boom" }, 500)) });
  assert.deepEqual(await api.submit("a", "t", 1), { status: "error" });
  assert.deepEqual(await api.top(), { status: "error" });
});

test("a network error is status error", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: async () => { throw new TypeError("Failed to fetch"); } });
  assert.deepEqual(await api.submit("a", "t", 1), { status: "error" });
  assert.deepEqual(await api.top(), { status: "error" });
});

test("an unexpected body is status error", async () => {
  for (const body of [null, {}, { status: "weird" }, { status: "ok" }, "x"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await api.submit("a", "t", 1), { status: "error" }, JSON.stringify(body));
  }
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ rows: [] })) });
  assert.deepEqual(await api.top(), { status: "error" });
  const bad = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => ({ ok: true, json: async () => { throw new SyntaxError("bad json"); } })) });
  assert.deepEqual(await bad.top(), { status: "error" });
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
  assert.deepEqual(await api.top(), { status: "error" });
  assert.equal(signal.aborted, true);
  assert.ok(Date.now() - t0 < 1000);
});

test("the default timeout is about 6 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = false;
  const hang = (url, init) =>
    new Promise((_, reject) => init.signal.addEventListener("abort", () => { aborted = true; reject(new Error("abort")); }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: hang });
  const p = api.top();
  t.mock.timers.tick(5900);
  assert.equal(aborted, false);
  t.mock.timers.tick(200);
  assert.deepEqual(await p, { status: "error" });
  assert.equal(aborted, true);
});
