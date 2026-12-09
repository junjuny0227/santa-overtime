import { test } from "node:test";
import assert from "node:assert/strict";
import * as progressModule from "../src/game/progress.js";
import { createLocalProgress } from "../src/game/progress.js";
import { DEFAULT_KEYS, cleanKeys } from "../src/keymap.js";

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
};

test("unlock/addCoal/setLook persist across createLocalProgress calls on the same storage", async () => {
  const st = memStorage();
  const p = createLocalProgress(st);
  assert.equal(p.coalTotal, 0);
  p.unlock(["first", "boss"]);
  p.addCoal(3);
  p.addCoal(4);
  p.setLook({ sleigh: "gold", hat: "crown" });
  const q = createLocalProgress(st);
  assert.deepEqual([...q.achievements].sort(), ["boss", "first"]);
  assert.equal(q.coalTotal, 7);
  assert.deepEqual(q.look, { sleigh: "gold", hat: "crown" });
});

test("a throwing storage keeps everything in memory", () => {
  const boom = { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); } };
  const p = createLocalProgress(boom);
  p.unlock(["first"]);
  p.addCoal(2);
  p.setLook({ sleigh: "blue", hat: "none" });
  assert.ok(p.achievements.has("first"));
  assert.equal(p.coalTotal, 2);
  assert.deepEqual(p.look, { sleigh: "blue", hat: "none" });
  assert.doesNotThrow(() => createLocalProgress(undefined).unlock(["x"]));
});

test("corrupt stored JSON falls back to defaults", () => {
  const st = { getItem: () => "{nope", setItem() {} };
  const p = createLocalProgress(st);
  assert.equal(p.coalTotal, 0);
  assert.equal(p.achievements.size, 0);
});

test("a stored look with an unknown hat or sleigh loads as the default", () => {
  const st = { getItem: () => JSON.stringify({ look: { sleigh: "pink", hat: "none" } }), setItem() {} };
  assert.deepEqual(createLocalProgress(st).look, { sleigh: "red", hat: "santa" });
});

test("progress is local only: no server progress, nothing to flush", () => {
  assert.deepEqual(Object.keys(progressModule), ["createLocalProgress"]);
  const p = createLocalProgress(memStorage());
  assert.equal(p.flush, undefined);
  assert.equal(p.unsent, undefined);
});

test("old login-build keys in the same storage do not disturb the local progress", () => {
  const st = memStorage();
  st.setItem("santa-overtime:session", "a".repeat(64));
  st.setItem("santa-overtime:pending-result", "{nope");
  const p = createLocalProgress(st);
  assert.equal(p.coalTotal, 0);
  assert.deepEqual(p.keys, DEFAULT_KEYS);
});

test("local setKeys persists across createLocalProgress calls on the same storage", () => {
  const st = memStorage();
  const p = createLocalProgress(st);
  assert.deepEqual(p.keys, DEFAULT_KEYS);
  assert.equal(p.setKeys({ bear: ["KeyQ"] }), undefined);
  assert.deepEqual(p.keys, cleanKeys({ bear: ["KeyQ"] }));
  assert.deepEqual(createLocalProgress(st).keys, cleanKeys({ bear: ["KeyQ"] }));
});

test("stored keys that are junk load as the defaults", () => {
  const st = { getItem: () => JSON.stringify({ keys: "junk" }), setItem() {} };
  assert.deepEqual(createLocalProgress(st).keys, DEFAULT_KEYS);
});
