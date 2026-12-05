import { test } from "node:test";
import assert from "node:assert/strict";
import { createFrame } from "../vendor/pixelfx/core/index.js";
import { createFxManager, SHAKE } from "../src/render/fx.js";
import { CROW_FRAMES } from "../src/render/sprites.js";
import { CROW } from "../src/game/world.js";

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

test("a crow hit starts one feather burst and asks for a shake", () => {
  const fxm = createFxManager();
  assert.equal(fxm.handle([{ type: "crow-hit", x: 70, y: 60 }]), SHAKE);
  assert.equal(fxm.count(), 1);
  fxm.update(2);
  assert.equal(fxm.count(), 0);
});

test("the feather burst is deterministic and stays below the HUD", () => {
  const draw = () => {
    const fxm = createFxManager();
    fxm.handle([{ type: "crow-hit", x: 70, y: 24 }]);
    fxm.update(0.25);
    const frame = createFrame(320, 180);
    fxm.draw(frame, "front");
    return frame;
  };
  const a = draw(), b = draw();
  assert.deepEqual(a.color, b.color);
  assert.ok(a.color.some((c) => c !== 0), "feathers drawn");
  assert.ok(a.color.subarray(0, 22 * 320).every((c) => c === 0), "nothing above y 22");
});

test("a crow at the top of its band draws no pixel in the HUD band", () => {
  // drawn centered: its top row lands at round(y - rows / 2)
  for (const art of CROW_FRAMES) assert.ok(Math.round(CROW.top - art.length / 2) >= 22, `top row at ${Math.round(CROW.top - art.length / 2)}`);
});
