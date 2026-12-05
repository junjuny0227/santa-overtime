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

test("stage 1 has no gusts or cocoas", () => {
  const c = buildCourse(s1, 1225);
  assert.deepEqual([c.gusts, c.cocoas], [[], []]);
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

// stage 3 sends crows in pairs of flocks, the others one flock at a time
const groups = (s) => {
  const flocks = buildCourse(s, 1225).crows, n = s.stagger ? 2 : 1;
  return Array.from({ length: flocks.length / n }, (_, i) => flocks.slice(i * n, i * n + n));
};
const birds = (s) => buildCourse(s, 1225).crows.reduce((n, f) => n + f.birds.length, 0);

test("each stage sends more crows than the one before", () => {
  assert.ok(birds(s1) > 0);
  assert.ok(birds(s2) > birds(s1));
  assert.ok(birds(s3) > birds(s2));
});

test("stage 1 sends single crows that clearly wave up and down", () => {
  const flocks = buildCourse(s1, 1225).crows;
  assert.ok(flocks.length >= 6, `${flocks.length} crows`);
  for (const f of flocks) {
    assert.equal(f.birds.length, 1);
    assert.ok(f.wave >= 12 && f.wave <= 16, `wave ${f.wave}`);
    assert.deepEqual(f.birds[0], { dx: 0, dy: 0, ph: 0 });
  }
});

test("stage 2 sends loose flocks of 2-3 with a gentle wave", () => {
  for (const f of buildCourse(s2, 1225).crows) {
    assert.ok(f.birds.length >= 2 && f.birds.length <= 3, `${f.birds.length} birds`);
    assert.ok(f.wave > 0 && f.wave <= 10, `wave ${f.wave}`);
    for (let i = 1; i < f.birds.length; i++) assert.ok(f.birds[i].dx - f.birds[i - 1].dx >= CROW.w, "spaced, not stacked");
  }
});

test("stage 3 sends two stage-2 flocks together, one high and one low, the second slightly behind", () => {
  const pairs = groups(s3);
  assert.equal(pairs.flat().length, buildCourse(s3, 1225).crows.length, "whole pairs only");
  const mid = (CROW.top + CROW.bottom) / 2;
  for (const [a, b] of pairs) {
    for (const f of [a, b]) {
      assert.ok(f.birds.length >= 2 && f.birds.length <= 3, `${f.birds.length} birds`);
      assert.equal(f.wave, s2.wave);
    }
    assert.ok(Math.min(a.y, b.y) < mid && Math.max(a.y, b.y) > mid, `lanes ${a.y} ${b.y} straddle the middle`);
    assert.ok(Math.abs(a.y - b.y) >= 24, `lanes ${a.y} ${b.y} differ`);
    const lag = b.t - a.t;
    assert.ok(lag >= s3.stagger[0] && lag <= s3.stagger[1], `lag ${lag}`);
    assert.ok(b.t < s3.duration);
  }
  assert.ok(new Set(pairs.map(([a]) => a.y < mid)).size === 2, "sometimes the high flock leads, sometimes the low one");
});

test("flocks come in time order", () => {
  for (const s of STAGES) {
    const ts = buildCourse(s, 1225).crows.map((f) => f.t);
    assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
  }
});

test("every bird flies within the sleigh's reachable band, and no flock fills it", () => {
  // sleigh y values whose hit box a crow centered at y can touch
  const reach = SLEIGH.maxY - SLEIGH.minY;
  for (const s of STAGES)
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
