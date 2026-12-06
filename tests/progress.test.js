import { test } from "node:test";
import assert from "node:assert/strict";
import { createLocalProgress } from "../src/game/progress.js";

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
  await p.flush();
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
