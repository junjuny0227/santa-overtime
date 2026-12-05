import { test } from "node:test";
import assert from "node:assert/strict";
import { RANKS, rankFor } from "../src/game/rank.js";

test("rankFor maps scores to titles at the thresholds", () => {
  assert.equal(rankFor(0), "인턴 요정");
  assert.equal(rankFor(4999), "인턴 요정");
  assert.equal(rankFor(5000), "신입 엘프");
  assert.equal(rankFor(11999), "신입 엘프");
  assert.equal(rankFor(12000), "정규직 루돌프");
  assert.equal(rankFor(34999), "정규직 루돌프");
  assert.equal(rankFor(35000), "팀장 눈사람");
  assert.equal(rankFor(109999), "팀장 눈사람");
  assert.equal(rankFor(110000), "산타 본부장");
});

test("RANKS is ordered by ascending min", () => {
  const mins = RANKS.map((r) => r.min);
  assert.deepEqual(mins, [...mins].sort((a, b) => a - b));
});
