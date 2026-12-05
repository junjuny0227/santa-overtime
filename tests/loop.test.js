import { test } from "node:test";
import assert from "node:assert/strict";
import { createLoop } from "../src/loop.js";

function make() {
  const c = { steps: 0, renders: 0 };
  const loop = createLoop({ step() { c.steps++; }, render() { c.renders++; } });
  return { c, loop };
}

test("first tick only records time", () => {
  const { c, loop } = make();
  loop.tick(0);
  assert.equal(c.steps, 0);
});

test("0.05s yields exactly 6 steps at dt 1/120", () => {
  const { c, loop } = make();
  loop.tick(0);
  loop.tick(0.05);
  assert.equal(c.steps, 6);
});

test("a huge frame gap is clamped to 0.1s (12 steps)", () => {
  const { c, loop } = make();
  loop.tick(0);
  loop.tick(10);
  assert.equal(c.steps, 12);
});

test("render is called once per tick after the first", () => {
  const { c, loop } = make();
  loop.tick(0);
  loop.tick(0.016);
  loop.tick(0.032);
  assert.equal(c.renders, 2);
});
