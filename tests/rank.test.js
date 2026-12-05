import { test } from "node:test";
import assert from "node:assert/strict";
import { RANKS, rankFor } from "../src/game/rank.js";

test("rankFor maps scores to titles at the thresholds", () => {
  assert.equal(rankFor(0), "인턴 요정");
  assert.equal(rankFor(1999), "인턴 요정");
  assert.equal(rankFor(2000), "신입 엘프");
  assert.equal(rankFor(20000), "산타 본부장");
});

test("RANKS is ordered by ascending min", () => {
  const mins = RANKS.map((r) => r.min);
  assert.deepEqual(mins, [...mins].sort((a, b) => a - b));
});
