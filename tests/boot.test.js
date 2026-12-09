import { test } from "node:test";
import assert from "node:assert/strict";
import { bootStep, loginErrorFor, mergePending, submitPending, settleRun, forgetPlayer } from "../src/auth/boot.js";
import { createSessionStore } from "../src/auth/session.js";

const none = { ok: false, error: "not_callback" };

test("dev only on localhost with ?dev", () => {
  assert.equal(bootStep({ hasSession: false, callback: none, dev: true, host: "localhost" }), "dev");
  assert.equal(bootStep({ hasSession: true, callback: none, dev: true, host: "127.0.0.1" }), "dev");
  assert.equal(bootStep({ hasSession: false, callback: none, dev: true, host: "junjuny0227.github.io" }), "login");
  assert.equal(bootStep({ hasSession: true, callback: none, dev: true, host: "localhost.evil.com" }), "check");
  assert.equal(bootStep({ hasSession: false, callback: none, dev: false, host: "localhost" }), "login");
});

test("a callback is exchanged first", () => {
  const callback = { ok: true, code: "c", verifier: "v" };
  assert.equal(bootStep({ hasSession: true, callback, dev: false, host: "localhost" }), "exchange");
  assert.equal(bootStep({ hasSession: false, callback, dev: false, host: "x" }), "exchange");
});

test("already_handled with no session → login", () => {
  const callback = { ok: false, error: "already_handled" };
  assert.equal(bootStep({ hasSession: false, callback, dev: false, host: "x" }), "login");
  assert.equal(bootStep({ hasSession: true, callback, dev: false, host: "x" }), "check");
  assert.equal(bootStep({ hasSession: true, callback: none, dev: false, host: "x" }), "check");
});

test("a failed callback shows the login error; a reload of a used one does not", () => {
  for (const error of ["invalid_state", "access_denied", "missing_code"]) assert.equal(loginErrorFor({ ok: false, error }), "failed", error);
  assert.equal(loginErrorFor(none), null);
  assert.equal(loginErrorFor({ ok: false, error: "already_handled" }), null);
  assert.equal(loginErrorFor({ ok: true, code: "c", verifier: "v" }), null);
});

test("pending results merge: best score, union of ids, coal summed — only for the same player", () => {
  const A = "2학년 홍길동";
  assert.deepEqual(mergePending(null, { owner: A, score: 10, unlocked: ["a"], coal: 1 }), { owner: A, score: 10, unlocked: ["a"], coal: 1 });
  assert.deepEqual(mergePending({ owner: A, score: 30, unlocked: ["a"], coal: 1 }, { owner: A, score: 10, unlocked: ["a", "b"], coal: 2 }), { owner: A, score: 30, unlocked: ["a", "b"], coal: 3 });
  assert.deepEqual(mergePending({ junk: true }, { owner: A, score: 5, unlocked: [], coal: 0 }), { owner: A, score: 5, unlocked: [], coal: 0 });
  // another player's kept run is replaced, never folded in
  assert.deepEqual(mergePending({ owner: "선생님 김철수", score: 99, unlocked: ["x"], coal: 9 }, { owner: A, score: 5, unlocked: [], coal: 0 }), { owner: A, score: 5, unlocked: [], coal: 0 });
});

const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
};

test("submitPending: auth keeps it, ok clears it, a second call sends nothing", async () => {
  const store = createSessionStore(mem(), mem());
  const calls = [];
  let status = "auth";
  const api = {
    sessionSubmit: async (...a) => (calls.push(["submit", ...a]), { status }),
    saveProgress: async (...a) => (calls.push(["saveProgress", ...a]), { status }),
  };
  assert.equal(await submitPending(api, store, "s1", "A"), "none");
  assert.deepEqual(calls, []);
  store.pendingResult.set({ owner: "A", score: 1200, unlocked: ["clear"], coal: 2 });
  assert.equal(await submitPending(api, store, "s1", "A"), "kept");
  assert.deepEqual(store.pendingResult.get(), { owner: "A", score: 1200, unlocked: ["clear"], coal: 2 });
  status = "ok";
  calls.length = 0;
  assert.equal(await submitPending(api, store, "s2", "A"), "sent");
  assert.deepEqual(calls, [["submit", "s2", 1200], ["saveProgress", "s2", ["clear"], 2]]);
  assert.equal(store.pendingResult.get(), null);
  calls.length = 0;
  assert.equal(await submitPending(api, store, "s2", "A"), "none");
  assert.deepEqual(calls, []);
});

test("submitPending: no progress to save sends only the score; a network error keeps it", async () => {
  const store = createSessionStore(mem(), mem());
  const calls = [];
  let status = "error";
  const api = {
    sessionSubmit: async (...a) => (calls.push(["submit", ...a]), { status }),
    saveProgress: async (...a) => (calls.push(["saveProgress", ...a]), { status: "ok" }),
  };
  store.pendingResult.set({ owner: "A", score: 50, unlocked: [], coal: 0 });
  assert.equal(await submitPending(api, store, "s", "A"), "kept");
  status = "too_fast"; // a final answer: retrying later would not help
  assert.equal(await submitPending(api, store, "s", "A"), "sent");
  assert.deepEqual(calls, [["submit", "s", 50], ["submit", "s", 50]]);
});

const recorder = () => {
  const calls = [];
  const api = {
    sessionSubmit: async (...a) => (calls.push(["submit", ...a]), { status: "ok", best: 1, rank: 1 }),
    saveProgress: async (...a) => (calls.push(["saveProgress", ...a]), { status: "ok" }),
  };
  return { calls, api };
};

test("a pending result from player A is not submitted after player B logs in; it is discarded", async () => {
  const store = createSessionStore(mem(), mem());
  const { calls, api } = recorder();
  store.pendingResult.set({ owner: "2학년 홍길동", score: 9000, unlocked: ["boss"], coal: 3 });
  assert.equal(await submitPending(api, store, "token-of-B", "선생님 김철수"), "discarded");
  assert.deepEqual(calls, []);
  assert.equal(store.pendingResult.get(), null);
  // a kept run with no owner (saved before this fix) belongs to nobody: discarded too
  store.pendingResult.set({ score: 10, unlocked: [], coal: 0 });
  assert.equal(await submitPending(api, store, "t", "선생님 김철수"), "discarded");
  assert.deepEqual(calls, []);
});

test("the same player gets a pending result submitted exactly once", async () => {
  const store = createSessionStore(mem(), mem());
  const { calls, api } = recorder();
  store.pendingResult.set({ owner: "2학년 홍길동", score: 9000, unlocked: ["boss"], coal: 3 });
  assert.equal(await submitPending(api, store, "token-of-A", "2학년 홍길동"), "sent");
  assert.equal(await submitPending(api, store, "token-of-A", "2학년 홍길동"), "none");
  assert.deepEqual(calls, [["submit", "token-of-A", 9000], ["saveProgress", "token-of-A", ["boss"], 3]]);
});

test("logout clears pendingResult and this browser's best", () => {
  const local = mem();
  const store = createSessionStore(local, mem());
  store.set("tok");
  store.pendingResult.set({ owner: "A", score: 1, unlocked: [], coal: 0 });
  local.setItem("santa-overtime:best", "12000");
  forgetPlayer(store, local);
  assert.equal(store.token(), null);
  assert.equal(store.pendingResult.get(), null);
  assert.equal(local.getItem("santa-overtime:best"), null);
  assert.doesNotThrow(() => forgetPlayer(createSessionStore(null, null), null));
});

test("settleRun: an auth answer keeps the run for its player and ends the session", () => {
  const store = createSessionStore(mem(), mem());
  const line = settleRun({ store, sentWith: "tA", current: "tA", owner: "A", score: 500, unsent: () => ({ unlocked: ["clear"], coal: 1 }), r: { status: "auth" }, saved: { status: "auth" } });
  assert.deepEqual(line, { status: "auth" });
  assert.deepEqual(store.pendingResult.get(), { owner: "A", score: 500, unlocked: ["clear"], coal: 1 });
  assert.deepEqual(settleRun({ store, sentWith: "t", current: "t", owner: "A", score: 1, unsent: () => ({ unlocked: [], coal: 0 }), r: { status: "ok", rank: 2, best: 9 }, saved: { status: "none" } }), { status: "ok", rank: 2, best: 9 });
});

test("a late auth response after logout neither throws nor stores anything", () => {
  const store = createSessionStore(mem(), mem());
  let asked = false;
  const unsent = () => {
    asked = true;
    throw new TypeError("progress is gone");
  };
  for (const current of [null, "token-of-B"]) {
    assert.equal(settleRun({ store, sentWith: "token-of-A", current, owner: "A", score: 500, unsent, r: { status: "auth" }, saved: { status: "auth" } }), null);
  }
  assert.equal(asked, false);
  assert.equal(store.pendingResult.get(), null);
});
