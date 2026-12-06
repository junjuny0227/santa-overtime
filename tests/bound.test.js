import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maxScoreBound } from "../src/game/bound.js";
import { COURSE_SEED } from "../src/config.js";

test("the leaderboard cap covers the best possible run", () => {
  const sql = readFileSync(new URL("../supabase/leaderboard.sql", import.meta.url), "utf8");
  const cap = Number(/score_cap constant int := (\d+)/.exec(sql)[1]);
  const bound = maxScoreBound(COURSE_SEED);
  assert.ok(cap >= bound, `cap ${cap} < bound ${bound}`);
  assert.ok(cap <= bound * 1.1, `cap ${cap} > 1.1 * bound ${bound}`);
});
