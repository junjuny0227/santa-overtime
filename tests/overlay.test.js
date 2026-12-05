import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible } from "../src/ui/overlay.js";

test("banner shows only early in the countdown and never while paused", () => {
  assert.equal(bannerVisible({ mode: "countdown", timer: 0.2, paused: false }), true);
  assert.equal(bannerVisible({ mode: "countdown", timer: 1.5, paused: false }), false);
  assert.equal(bannerVisible({ mode: "countdown", timer: 0.2, paused: true }), false);
  assert.equal(bannerVisible({ mode: "play", timer: 0.2, paused: false }), false);
});
