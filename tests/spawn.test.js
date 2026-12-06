import { test } from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { CROW, SLEIGH, laneRange, aimFlock } from "../src/game/world.js";
import { crowGroups } from "./crow-groups.js";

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

const groups = (s) => crowGroups(s, buildCourse(s, 1225).crows);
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

test("stage 1 sends a crow about every 5 s", () => {
  for (const seed of [1225, 1, 2, 3, 4]) {
    const ts = buildCourse(s1, seed).crows.map((f) => f.t);
    const gaps = ts.slice(1).map((t, i) => t - ts[i]);
    const mean = gaps.reduce((a, g) => a + g, 0) / gaps.length;
    assert.ok(ts.length >= 14, `seed ${seed}: ${ts.length} crows`);
    assert.ok(mean >= 4 && mean <= 6, `seed ${seed}: mean gap ${mean.toFixed(2)} s`);
  }
});

test("stage 2 sends loose flocks of 2-3 with a gentle wave", () => {
  for (const f of buildCourse(s2, 1225).crows) {
    assert.ok(f.birds.length >= 2 && f.birds.length <= 3, `${f.birds.length} birds`);
    assert.ok(f.wave > 0 && f.wave <= 10, `wave ${f.wave}`);
    for (let i = 1; i < f.birds.length; i++) assert.ok(f.birds[i].dx - f.birds[i - 1].dx >= CROW.w, "spaced, not stacked");
  }
});

test("stage 3 sends two stage-2 flocks together, an aimed one, then one opposite it slightly behind", () => {
  const pairs = groups(s3);
  for (const [a, b] of pairs) {
    for (const f of [a, b]) {
      assert.ok(f.birds.length >= 2 && f.birds.length <= 3, `${f.birds.length} birds`);
      assert.equal(f.wave, s2.wave);
    }
    assert.equal(a.opposite, undefined, "the first flock is aimed");
    assert.ok(b.opposite >= 0 && b.opposite < 1, `opposite ${b.opposite}`);
    const lag = b.t - a.t;
    assert.ok(lag >= s3.stagger[0] && lag <= s3.stagger[1], `lag ${lag}`);
    assert.ok(b.t < s3.duration);
  }
  assert.ok(new Set(pairs.map(([, b]) => b.opposite)).size > 1, "the opposite flock's place varies");
});

test("the course holds no lanes: only times and shapes, the same whatever the player does", () => {
  for (const s of STAGES) for (const f of buildCourse(s, 1225).crows) assert.ok(!("y" in f), "no fixed lane");
  for (const f of [...buildCourse(s1, 1225).crows, ...buildCourse(s2, 1225).crows]) assert.equal(f.opposite, undefined, "aimed");
});

test("flocks come in time order", () => {
  for (const s of STAGES) {
    const ts = buildCourse(s, 1225).crows.map((f) => f.t);
    assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
  }
});

test("every bird, wherever it is aimed, flies within the sleigh's reachable band, and no flock fills it", () => {
  // sleigh y values whose hit box a crow centered at y can touch
  const reach = SLEIGH.maxY - SLEIGH.minY;
  for (const s of STAGES)
    for (const f of buildCourse(s, 1225).crows) {
      const [from, to] = laneRange(f);
      assert.ok(from <= to, `lane range ${from}..${to}`);
      for (let y = SLEIGH.minY; y <= SLEIGH.maxY; y += 4)
        for (const prev of f.opposite == null ? [undefined] : [from, 73, to]) {
          const { lane } = aimFlock(f, s, y, prev);
          const ys = f.birds.map((b) => lane + b.dy);
          const lo = Math.min(...ys) - f.wave, hi = Math.max(...ys) + f.wave;
          assert.ok(lo >= CROW.top && hi <= CROW.bottom, `lane ${lo}..${hi}`);
          const blocked = hi - lo + CROW.hit.h + SLEIGH.hit.h;
          assert.ok(blocked <= reach / 2, `blocks ${blocked} of ${reach}`);
        }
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

test("the course is unchanged by items", () => {
  // hashes of the course taken before items existed: adding items must not move a house, crow, gust or cocoa
  const pinned = [
    "d648e3ce35cc21629e48226c50a40a9b246259f022199be6a8810624a19b9f97",
    "8e40c45ae15fa8276438824f79b7178a4b2af2980c360365346884f3843d53df",
    "769f674df1a5cafa8a8738724ee22175f95f4b09ef94901ca48a9a355fde812f",
  ];
  STAGES.forEach((s, i) => {
    const course = buildCourse(s, 1225), { crows, gusts, cocoas } = course;
    const houses = course.houses.map(({ order, ...h }) => h); // orders came later and ride on the house
    const hash = createHash("sha256").update(JSON.stringify({ houses, crows, gusts, cocoas })).digest("hex");
    assert.equal(hash, pinned[i]);
  });
});

test("orders do not move a house", () => {
  // the houses of seed 1225 taken before orders existed (every stage, x to 3 places): length and sha256 of the JSON
  const fingerprint = JSON.stringify(STAGES.map((s) => buildCourse(s, 1225).houses.map((h) => [h.x.toFixed(3), h.kind, h.lit])));
  assert.equal(fingerprint.length, 3233);
  assert.equal(createHash("sha256").update(fingerprint).digest("hex"), "4e64213460828263c07c9a2440e01cd189ef7d0e15809b60ec3c48c0c8a541c4");
});
