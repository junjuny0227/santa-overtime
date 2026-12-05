import { test } from "node:test";
import assert from "node:assert/strict";
import { isPhone } from "../src/ui/mobile.js";

test("touch-only device is a phone", () => {
  assert.equal(isPhone({ coarse: true, fine: false, width: 390 }), true);
});
test("desktop is not a phone", () => {
  assert.equal(isPhone({ coarse: false, fine: true, width: 1366 }), false);
});
test("touch laptop is not a phone", () => {
  assert.equal(isPhone({ coarse: true, fine: true, width: 1366 }), false);
});
test("narrow window counts as phone", () => {
  assert.equal(isPhone({ coarse: false, fine: true, width: 600 }), true);
});
