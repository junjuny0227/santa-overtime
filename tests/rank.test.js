import { test } from "node:test";
import assert from "node:assert/strict";
import { RANKS, rankFor } from "../src/game/rank.js";

test("rankFor maps scores to titles at the thresholds", () => {
  assert.equal(rankFor(0), "인턴 요정");
  assert.equal(rankFor(9999), "인턴 요정");
  assert.equal(rankFor(10000), "신입 엘프");
  assert.equal(rankFor(24999), "신입 엘프");
  assert.equal(rankFor(25000), "정규직 루돌프");
  assert.equal(rankFor(39999), "정규직 루돌프");
  assert.equal(rankFor(40000), "팀장 눈사람");
  assert.equal(rankFor(84999), "팀장 눈사람");
  assert.equal(rankFor(85000), "산타 본부장");
});

test("RANKS is ordered by ascending min", () => {
  const mins = RANKS.map((r) => r.min);
  assert.deepEqual(mins, [...mins].sort((a, b) => a - b));
});
