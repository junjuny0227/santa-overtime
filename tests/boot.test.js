import { test } from "node:test";
import assert from "node:assert/strict";
import { bootStep, loginErrorFor, mergePending, submitPending } from "../src/auth/boot.js";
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

test("pending results merge: best score, union of ids, coal summed", () => {
  assert.deepEqual(mergePending(null, { score: 10, unlocked: ["a"], coal: 1 }), { score: 10, unlocked: ["a"], coal: 1 });
  assert.deepEqual(mergePending({ score: 30, unlocked: ["a"], coal: 1 }, { score: 10, unlocked: ["a", "b"], coal: 2 }), { score: 30, unlocked: ["a", "b"], coal: 3 });
  assert.deepEqual(mergePending({ junk: true }, { score: 5, unlocked: [], coal: 0 }), { score: 5, unlocked: [], coal: 0 });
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
    submit: async (...a) => (calls.push(["submit", ...a]), { status }),
    saveProgress: async (...a) => (calls.push(["saveProgress", ...a]), { status }),
  };
  assert.equal(await submitPending(api, store, "s1"), "none");
  assert.deepEqual(calls, []);
  store.pendingResult.set({ score: 1200, unlocked: ["clear"], coal: 2 });
  assert.equal(await submitPending(api, store, "s1"), "kept");
  assert.deepEqual(store.pendingResult.get(), { score: 1200, unlocked: ["clear"], coal: 2 });
  status = "ok";
  calls.length = 0;
  assert.equal(await submitPending(api, store, "s2"), "sent");
  assert.deepEqual(calls, [["submit", "s2", 1200], ["saveProgress", "s2", ["clear"], 2]]);
  assert.equal(store.pendingResult.get(), null);
  calls.length = 0;
  assert.equal(await submitPending(api, store, "s2"), "none");
  assert.deepEqual(calls, []);
});

test("submitPending: no progress to save sends only the score; a network error keeps it", async () => {
  const store = createSessionStore(mem(), mem());
  const calls = [];
  let status = "error";
  const api = {
    submit: async (...a) => (calls.push(["submit", ...a]), { status }),
    saveProgress: async (...a) => (calls.push(["saveProgress", ...a]), { status: "ok" }),
  };
  store.pendingResult.set({ score: 50, unlocked: [], coal: 0 });
  assert.equal(await submitPending(api, store, "s"), "kept");
  status = "too_fast"; // a final answer: retrying later would not help
  assert.equal(await submitPending(api, store, "s"), "sent");
  assert.deepEqual(calls, [["submit", "s", 50], ["submit", "s", 50]]);
});
