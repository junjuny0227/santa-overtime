import { test } from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { CROW, SLEIGH } from "../src/game/world.js";

const [s1, s2, s3] = STAGES;

test("same seed gives a deep-equal course", () => {
  assert.deepEqual(buildCourse(s2, 1225), buildCourse(s2, 1225));
});

test("different seed gives a different course", () => {
  assert.notDeepEqual(buildCourse(s2, 1225), buildCourse(s2, 1226));
});

test("stage 1 has no crows, gusts or cocoas", () => {
  const c = buildCourse(s1, 1225);
  assert.deepEqual([c.crows, c.gusts, c.cocoas], [[], [], []]);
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

test("stage 3 has more crows than stage 2", () => {
  const birds = (s) => buildCourse(s, 1225).crows.reduce((n, f) => n + f.birds.length, 0);
  assert.ok(birds(s3) > birds(s2));
});

test("stage 2 sends single crows on a straight line", () => {
  for (const f of buildCourse(s2, 1225).crows) {
    assert.equal(f.birds.length, 1);
    assert.equal(f.wave, 0);
    assert.deepEqual(f.birds[0], { dx: 0, dy: 0, ph: 0 });
  }
});

test("stage 3 sends loose flocks of 2-3 with a gentle wave", () => {
  for (const f of buildCourse(s3, 1225).crows) {
    assert.ok(f.birds.length >= 2 && f.birds.length <= 3, `${f.birds.length} birds`);
    assert.ok(f.wave > 0 && f.wave <= 10, `wave ${f.wave}`);
    for (let i = 1; i < f.birds.length; i++) assert.ok(f.birds[i].dx - f.birds[i - 1].dx >= CROW.w, "spaced, not stacked");
  }
});

test("every bird flies within the sleigh's reachable band, and no flock fills it", () => {
  // sleigh y values whose hit box a crow centered at y can touch
  const reach = SLEIGH.maxY - SLEIGH.minY;
  for (const s of [s2, s3])
    for (const f of buildCourse(s, 1225).crows) {
      const ys = f.birds.map((b) => f.y + b.dy);
      const lo = Math.min(...ys) - f.wave, hi = Math.max(...ys) + f.wave;
      assert.ok(lo >= CROW.top && hi <= CROW.bottom, `lane ${lo}..${hi}`);
      const blocked = hi - lo + CROW.hit.h + SLEIGH.hit.h;
      assert.ok(blocked <= reach / 2, `blocks ${blocked} of ${reach}`);
    }
  // and the band itself is a real threat zone: a crow at its edges still touches a sleigh at minY / maxY
  assert.ok(CROW.top - CROW.hit.h / 2 < SLEIGH.minY + SLEIGH.hit.dy + SLEIGH.hit.h);
  assert.ok(CROW.bottom + CROW.hit.h / 2 > SLEIGH.maxY + SLEIGH.hit.dy);
});

test("event fields stay in range", () => {
  const c = buildCourse(s3, 1225);
  for (const f of c.crows) assert.ok(f.t < s3.duration);
  for (const g of c.gusts) assert.ok((g.dir === 1 || g.dir === -1) && g.dur === 1.5);
  for (const k of c.cocoas) assert.ok(k.y >= 30 && k.y <= 100);
});
