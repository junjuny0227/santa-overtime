import { test } from "node:test";
import assert from "node:assert/strict";
import { createFxManager } from "../src/render/fx.js";

test("a deliver event starts one effect", () => {
  const fxm = createFxManager();
  fxm.handle([{ type: "deliver", x: 100, y: 100, lit: false, points: 100 }]);
  assert.equal(fxm.count(), 1);
});

test("one-shot effects are gone after 5 s", () => {
  const fxm = createFxManager();
  fxm.handle([{ type: "deliver", x: 100, y: 100, lit: false, points: 100 }]);
  fxm.update(5);
  assert.equal(fxm.count(), 0);
});

test("the background loop does not count", () => {
  const fxm = createFxManager();
  fxm.setBackground("snow");
  assert.equal(fxm.count(), 0);
  fxm.update(1);
  assert.equal(fxm.count(), 0);
});
