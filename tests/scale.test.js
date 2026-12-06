import { test } from "node:test";
import assert from "node:assert/strict";
import { fitScale } from "../src/scale.js";

test("fitScale fills the window as far as 16:9 allows: the tighter side decides", () => {
  assert.equal(fitScale(1920, 1080), 6);
  assert.equal(fitScale(1280, 720), 4);
  assert.equal(fitScale(1512, 982), 1512 / 320); // a 16:10 MacBook: full width, thin bands above and below
  assert.equal(fitScale(2000, 900), 5); // wider than 16:9: full height
});

test("fitScale shrinks below 1 in a tiny window, so nothing is cut off", () => {
  assert.equal(fitScale(160, 90), 0.5);
});
