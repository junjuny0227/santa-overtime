import { test } from "node:test";
import assert from "node:assert/strict";
import { chimneyRect, bodyRect } from "../src/game/houses.js";
import { overlaps } from "../src/game/collide.js";

test("chimneyRect puts the 8x4 opening above the roof", () => {
  assert.deepEqual(chimneyRect({ kind: 0 }, 100), { x: 126, y: 116, w: 8, h: 4 });
});

test("bodyRect sits on the ground", () => {
  assert.deepEqual(bodyRect({ kind: 1 }, 10), { x: 10, y: 120, w: 48, h: 40 });
});

test("overlaps is true for a corner overlap", () => {
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 10, h: 10 }), true);
});

test("overlaps is false for touching edges", () => {
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 10, w: 10, h: 10 }), false);
});
