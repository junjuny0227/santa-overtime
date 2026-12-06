import { test } from "node:test";
import assert from "node:assert/strict";
import { createSessionStore } from "../src/auth/session.js";

const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const boom = () => { throw new Error("blocked"); };
const throwing = { getItem: boom, setItem: boom, removeItem: boom };

test("session token persists in local storage and clears", () => {
  const local = mem();
  const a = createSessionStore(local, mem());
  assert.equal(a.token(), null);
  a.set("tok");
  assert.equal(createSessionStore(local, mem()).token(), "tok");
  assert.equal(local.getItem("santa-overtime:session"), "tok");
  a.clear();
  assert.equal(a.token(), null);
  assert.equal(createSessionStore(local, mem()).token(), null);
});

test("session store survives a throwing storage in memory", () => {
  const s = createSessionStore(throwing, throwing);
  assert.equal(s.token(), null);
  s.set("tok");
  assert.equal(s.token(), "tok");
  s.pendingRoom.set("ABCD");
  assert.equal(s.pendingRoom.get(), "ABCD");
  s.pendingResult.set({ score: 5, unlocked: ["x"], coal: 1 });
  assert.deepEqual(s.pendingResult.get(), { score: 5, unlocked: ["x"], coal: 1 });
  s.clear();
  assert.equal(s.token(), null);
  s.pendingRoom.clear();
  assert.equal(s.pendingRoom.get(), null);
  assert.doesNotThrow(() => createSessionStore(undefined, undefined).set("x"));
});

test("pending result round-trips and clears", () => {
  const local = mem();
  const s = createSessionStore(local, mem());
  assert.equal(s.pendingResult.get(), null);
  const r = { score: 12, unlocked: ["a", "b"], coal: 3 };
  s.pendingResult.set(r);
  assert.deepEqual(createSessionStore(local, mem()).pendingResult.get(), r);
  s.pendingResult.clear();
  assert.equal(s.pendingResult.get(), null);
  assert.equal(local.getItem("santa-overtime:pending-result"), null);
});

test("pending room lives in session storage and clears", () => {
  const sess = mem();
  const s = createSessionStore(mem(), sess);
  s.pendingRoom.set("R1");
  assert.equal(sess.getItem("santa-overtime:pending-room"), "R1");
  s.pendingRoom.clear();
  assert.equal(s.pendingRoom.get(), null);
});

test("corrupt pending result reads as null", () => {
  const local = mem();
  local.setItem("santa-overtime:pending-result", "{nope");
  assert.equal(createSessionStore(local, mem()).pendingResult.get(), null);
});
