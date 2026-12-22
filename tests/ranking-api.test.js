import { test } from "node:test";
import assert from "node:assert/strict";
import { createRankingApi } from "../src/ranking/api.js";
import * as config from "../src/ranking/config.js";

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

test("the api is the nickname leaderboard only: submit, top and me (no login, session or progress RPCs)", () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({})) });
  assert.deepEqual(Object.keys(api).sort(), ["me", "submit", "top"]);
});

test("me posts the token to nick_me and passes ok, none and invalid through", async () => {
  const f = fakeFetch(() => json({ status: "ok", best: 336, rank: 27 }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.me("ab".repeat(16)), { status: "ok", best: 336, rank: 27 });
  assert.equal(f.calls[0].url, `${URL}/rest/v1/rpc/nick_me`);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_token: "ab".repeat(16) });
  for (const status of ["none", "invalid"]) {
    const a = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status })) });
    assert.deepEqual(await a.me("t"), { status });
  }
  for (const body of [null, {}, { status: "ok" }, { status: "ok", best: 1 }, { status: "weird" }]) {
    const a = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json(body)) });
    assert.deepEqual(await a.me("t"), { status: "error" }, JSON.stringify(body));
  }
  const net = createRankingApi({ url: URL, anonKey: KEY, fetch: async () => { throw new TypeError("Failed to fetch"); } });
  assert.deepEqual(await net.me("t"), { status: "error" });
});

test("the ranking config holds only the Supabase URL and publishable key", () => {
  assert.deepEqual(Object.keys(config), ["RANKING"]);
  assert.deepEqual(Object.keys(config.RANKING).sort(), ["anonKey", "url"]);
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

test("submit sends the combo and gift count when given, and leaves them out otherwise", async () => {
  const f = fakeFetch(() => json({ status: "ok", best: 1200, rank: 3 }));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  await api.submit("산타", "ab".repeat(16), 1200, { maxStreak: 149, delivered: 149 });
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_nickname: "산타", p_token: "ab".repeat(16), p_score: 1200, p_max_streak: 149, p_delivered: 149 });
});

test("submit passes taken, invalid and too_fast through", async () => {
  for (const status of ["taken", "invalid", "too_fast"]) {
    const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => json({ status })) });
    assert.deepEqual(await api.submit("a", "t", 1), { status });
  }
});

test("top posts p_limit to nick_top (default 20) and returns its rows", async () => {
  const rows = [{ nickname: "a", score: 300 }, { nickname: "b", score: 200 }];
  const f = fakeFetch(() => json(rows));
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: f });
  assert.deepEqual(await api.top(), { status: "ok", rows });
  assert.equal(f.calls[0].url, `${URL}/rest/v1/rpc/nick_top`);
  assert.equal(f.calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_limit: 20 });
  await api.top(1000);
  assert.deepEqual(JSON.parse(f.calls[1].init.body), { p_limit: 1000 });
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

test("an empty 200 answer is status error for submit and top", async () => {
  const api = createRankingApi({ url: URL, anonKey: KEY, fetch: fakeFetch(() => ({ ok: true, status: 200, text: async () => "" })) });
  assert.deepEqual(await api.submit("a", "t", 1), { status: "error" });
  assert.deepEqual(await api.top(), { status: "error" });
});
