import { test } from "node:test";
import assert from "node:assert/strict";
import { fitScale } from "../src/scale.js";

test("fitScale picks the largest integer scale that fits", () => {
  assert.equal(fitScale(1920, 1080), 6);
  assert.equal(fitScale(1366, 768), 4);
  assert.equal(fitScale(1280, 720), 4);
});

test("fitScale never goes below 1", () => {
  assert.equal(fitScale(300, 100), 1);
});
