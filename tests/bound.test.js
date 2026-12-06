import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maxScoreBound } from "../src/game/bound.js";
import { COURSE_SEED } from "../src/config.js";
import { SCORE_CAP } from "../src/ranking/validate.js";
import { newScore, onDeliver } from "../src/game/score.js";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";

test("the leaderboard cap covers the best possible run", () => {
  const sql = readFileSync(new URL("../supabase/leaderboard.sql", import.meta.url), "utf8");
  const cap = Number(/score_cap constant int := (\d+)/.exec(sql)[1]);
  const bound = maxScoreBound(COURSE_SEED);
  assert.ok(cap >= bound, `cap ${cap} < bound ${bound}`);
  assert.ok(cap <= bound * 1.1, `cap ${cap} > 1.1 * bound ${bound}`);
});

test("the bound counts the drink's extra combo step on top of a perfect x5 run", () => {
  const s = newScore();
  for (const stage of STAGES) for (const _ of buildCourse(stage, COURSE_SEED).houses) onDeliver(s, { lit: true, height: 2 });
  assert.ok(maxScoreBound(COURSE_SEED) > s.score, `${maxScoreBound(COURSE_SEED)} <= ${s.score}`);
});

test("the versus peer score cap equals the SQL score_cap", () => {
  const sql = readFileSync(new URL("../supabase/leaderboard.sql", import.meta.url), "utf8");
  assert.equal(SCORE_CAP, Number(/score_cap constant int := (\d+)/.exec(sql)[1]));
});

test("the bound counts perfect drops", () => {
  const withDrinks = 176400; // the bound before perfect drops
  const bound = maxScoreBound(COURSE_SEED);
  assert.ok(Math.abs(bound - withDrinks * 1.2) <= withDrinks * 1.2 * 0.01, `${bound} vs ${withDrinks * 1.2}`);
});
