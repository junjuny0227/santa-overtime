import { test } from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";

const [s1, s2, s3] = STAGES;

test("same seed gives a deep-equal course", () => {
  assert.deepEqual(buildCourse(s2, 1225), buildCourse(s2, 1225));
});

test("different seed gives a different course", () => {
  assert.notDeepEqual(buildCourse(s2, 1225), buildCourse(s2, 1226));
});

test("stage 1 has no icicles, gusts or cocoas", () => {
  const c = buildCourse(s1, 1225);
  assert.deepEqual([c.icicles, c.gusts, c.cocoas], [[], [], []]);
});

test("house gaps are in [70,120] and the first house is at >= 320", () => {
  for (const s of STAGES) {
    const { houses } = buildCourse(s, 1225);
    assert.ok(houses[0].x >= 320);
    for (let i = 1; i < houses.length; i++) {
      const gap = houses[i].x - houses[i - 1].x;
      assert.ok(gap >= 70 && gap <= 120, `gap ${gap}`);
    }
  }
});

test("last house x is within scroll*duration + 320", () => {
  for (const s of STAGES) {
    const { houses } = buildCourse(s, 1225);
    assert.ok(houses.at(-1).x <= s.scroll * s.duration + 320);
  }
});

test("lit ratio over stage 3 is in [0.15,0.45]", () => {
  const { houses } = buildCourse(s3, 1225);
  const r = houses.filter((h) => h.lit).length / houses.length;
  assert.ok(r >= 0.15 && r <= 0.45, `ratio ${r}`);
});

test("stage 3 has more icicles than stage 2", () => {
  assert.ok(buildCourse(s3, 1225).icicles.length > buildCourse(s2, 1225).icicles.length);
});

test("event fields stay in range", () => {
  const c = buildCourse(s3, 1225);
  for (const i of c.icicles) assert.ok(i.x >= 120 && i.x <= 300 && i.t < s3.duration);
  for (const g of c.gusts) assert.ok((g.dir === 1 || g.dir === -1) && g.dur === 1.5);
  for (const k of c.cocoas) assert.ok(k.y >= 30 && k.y <= 100);
});
