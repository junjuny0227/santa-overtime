import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore, onMiss } from "../src/game/score.js";
import { HOUSE_KINDS } from "../src/game/houses.js";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { VIEW_W, COURSE_SEED } from "../src/config.js";
import { STEP_DT } from "../src/loop.js";
import { crowGroups } from "./crow-groups.js";
import { overlaps } from "../src/game/collide.js";
import { chimneyRect } from "../src/game/houses.js";
import { SLEIGH, GIFT_COOLDOWN, GUST_PUSH, GUST_WARN, CROW, CROW_WARN, INVULN, PAIR_GAP, laneRange, aimFlock, createWorld, stepWorld, screenX } from "../src/game/world.js";

const DT = 1 / 60;
const STAGE = { id: 9, duration: 5, scroll: 40 };
const NONE = { up: false, down: false, drop: false };
const emptyCourse = () => ({ houses: [], crows: [], gusts: [], cocoas: [] });
const single = (t, wave = 0) => ({ t, wave, birds: [{ dx: 0, dy: 0, ph: 0 }] });
// the sleigh y that centers its hit box on a lane
const parkOn = (lane) => lane - SLEIGH.hit.dy - SLEIGH.hit.h / 2;
const HUGE = { ...STAGE, duration: 99 };
const make = (course = emptyCourse(), stage = STAGE) => {
  const score = newScore();
  return { w: createWorld(stage, course, score), score };
};
function run(w, seconds, actions = NONE) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...stepWorld(w, DT, actions));
  return events;
}

test("constants match the spec", () => {
  assert.equal(SLEIGH.x, 56);
  assert.equal(GIFT_COOLDOWN, 0.35);
});

test("holding up clamps the sleigh at minY", () => {
  const { w } = make(emptyCourse(), { ...STAGE, duration: 99 });
  run(w, 5, { ...NONE, up: true });
  assert.equal(w.sleigh.y, SLEIGH.minY);
  run(w, 5, { ...NONE, down: true });
  assert.equal(w.sleigh.y, SLEIGH.maxY);
});

test("drops 0.1 s apart make 1 gift, 0.4 s apart make 2", () => {
  const drop = { ...NONE, drop: true };
  let { w } = make();
  stepWorld(w, DT, drop);
  run(w, 0.1);
  stepWorld(w, DT, drop);
  assert.equal(w.gifts.length, 1);

  ({ w } = make());
  stepWorld(w, DT, drop);
  run(w, 0.4);
  stepWorld(w, DT, drop);
  assert.equal(w.gifts.length, 2);
});

test("a released gift emits one drop event; a press inside the cooldown emits none", () => {
  const drop = { ...NONE, drop: true };
  const { w } = make();
  assert.deepEqual(stepWorld(w, DT, drop).filter((e) => e.type === "drop"), [{ type: "drop" }]);
  run(w, 0.1);
  assert.deepEqual(stepWorld(w, DT, drop).filter((e) => e.type === "drop"), []);
});

test("a delivery reports the combo multiplier it scored with", () => {
  const { w, score } = make();
  score.streak = 6; // x3
  w.sleigh.y = SLEIGH.minY;
  const T = Math.sqrt((2 * (116 - 6 - (SLEIGH.minY + 12))) / 220);
// the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  const x = STAGE.scroll * T + SLEIGH.x + 12 + 3 - 1 - HOUSE_KINDS[0].cx;
  w.course.houses.push({ x, kind: 0, lit: false, order: "bear" });
  stepWorld(w, DT, { ...NONE, drop: true });
  const [d] = run(w, 2).filter((e) => e.type === "deliver");
  assert.equal(d.mult, 3);
  assert.equal(d.points, 450); // 100 x combo 3 x high drop 1.5
});

test("a gift landing in a chimney from the top delivers 150 points (100 x high drop 1.5)", () => {
  // Free fall from y=28 (sleigh y 16): gift bottom reaches chimney top (116) at d = 82.
  const { w, score } = make();
  w.sleigh.y = SLEIGH.minY;
  const kind = 0;
  const T = Math.sqrt((2 * (116 - 6 - (SLEIGH.minY + 12))) / 220);
  const chimneyCenterX = SLEIGH.x + 12 + 3;
// the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  const x = STAGE.scroll * T + chimneyCenterX - 1 - HOUSE_KINDS[kind].cx;
  w.course.houses.push({ x, kind, lit: false, order: "bear" });
  stepWorld(w, DT, { ...NONE, drop: true });
  const events = run(w, 2);
  const delivers = events.filter((e) => e.type === "deliver");
  assert.equal(delivers.length, 1);
  assert.equal(delivers[0].points, 150);
  assert.equal(delivers[0].lit, false);
  assert.equal(events.filter((e) => e.type === "miss").length, 0);
  assert.equal(score.delivered, 1);
  assert.equal(w.gifts.length, 0);
});

// Drop one gift from sleigh height y into a lone house of `kind`, placed so the gift meets the chimney's middle.
// `during` is held while the gift falls. Returns the deliver event (or undefined) and the score.
function dropInto(kind, y, { lit = false, during = NONE, order = "bear" } = {}) {
  const { w, score } = make(emptyCourse(), HUGE);
  w.sleigh.y = y;
  const top = chimneyRect({ kind }, 0).y, fall = top - (y + 12 + 6);
  const T = Math.sqrt((2 * Math.max(0, fall)) / 220);
// the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  w.course.houses.push({ x: STAGE.scroll * T + SLEIGH.x + 12 + 3 - 1 - HOUSE_KINDS[kind].cx, kind, lit, order });
  stepWorld(w, DT, { ...NONE, drop: true });
  const [d] = run(w, 2, during).filter((e) => e.type === "deliver");
  return { d, score, fall };
}

test("a delivery carries its height tier: high from the top, mid from halfway, low just over the roof", () => {
  // house kind 0: chimney opening at y 116
  const high = dropInto(0, SLEIGH.minY), mid = dropInto(0, 60), low = dropInto(0, 90);
  assert.deepEqual([high.fall, mid.fall, low.fall], [82, 38, 8]);
  assert.deepEqual([high.d.height, mid.d.height, low.d.height], [2, 1, 0]);
  assert.deepEqual([high.d.points, mid.d.points, low.d.points], [150, 120, 100]);
  assert.equal(high.score.score, 150);
});

test("the height bonus multiplies the lit bonus", () => {
  const { d } = dropInto(0, SLEIGH.minY, { lit: true });
  assert.equal(d.height, 2);
  assert.equal(d.points, 225);
});

test("the tier comes from the fall to the chimney opening, not the sleigh's height", () => {
  // from sleigh y 40 a gift falls 58 px into a low house (kind 0) but only 46 px into the tall one (kind 2)
  assert.equal(dropInto(0, 40).d.height, 2);
  assert.equal(dropInto(2, 40).d.height, 1);
});

test("the tier edges hold in the world: a 52 px fall is high, 51.75 px is mid", () => {
  const edge = dropInto(0, 46), under = dropInto(0, 46.25);
  assert.deepEqual([edge.fall, under.fall], [52, 51.75]);
  assert.equal(edge.d.height, 2);
  assert.equal(under.d.height, 1);
});

test("the gift keeps the height it was dropped from while the sleigh moves on", () => {
  const { d } = dropInto(0, SLEIGH.minY, { during: { ...NONE, down: true } });
  assert.equal(d.height, 2);
});

// Two real drops into one lone kind-0 house: from the top, then 22 steps (past the cooldown) later from sleigh y 64,
// timed so the second gift reaches the opening about 0.05 s after the first, while the chimney is still over the column.
function doubleTap({ lit = false, streak = 0 } = {}) {
  const { w, score } = make(emptyCourse(), HUGE);
  score.streak = streak;
  const T = Math.sqrt((2 * (116 - (SLEIGH.minY + 18))) / 220);
// the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  const house = { x: STAGE.scroll * T + SLEIGH.x + 12 + 3 - 1 - HOUSE_KINDS[0].cx, kind: 0, lit, order: "bear" };
  w.course.houses.push(house);
  w.sleigh.y = SLEIGH.minY;
  const events = stepWorld(w, DT, { ...NONE, drop: true });
  events.push(...run(w, 22 * DT));
  w.sleigh.y = 64;
  events.push(...stepWorld(w, DT, { ...NONE, drop: true }), ...run(w, 2));
  return { w, score, house, of: (type) => events.filter((e) => e.type === type) };
}

test("a double tap scores once: the second gift into a delivered chimney is worth nothing and is no miss", () => {
  const { w, score, house, of } = doubleTap();
  assert.equal(of("drop").length, 2, "both gifts were really dropped");
  assert.equal(of("deliver").length, 1);
  assert.equal(of("deliver-dup").length, 1, "the second gift entered the same chimney");
  assert.equal(of("miss").length, 0);
  assert.equal(score.score, 150);
  assert.deepEqual([score.delivered, score.streak, score.maxStreak], [1, 1, 1]);
  assert.ok(w.delivered.has(house));
  assert.equal(w.gifts.length, 0);
});

test("a duplicate leaves a running combo as it is, and the first gift keeps its lit and height bonuses", () => {
  const run5 = doubleTap({ streak: 5 });
  assert.deepEqual([run5.score.streak, run5.score.maxStreak, run5.score.delivered], [6, 6, 1]);
  assert.equal(run5.score.score, 300); // x2 combo x high 1.5, once
  const lit = doubleTap({ lit: true });
  assert.deepEqual(lit.of("deliver").map((e) => [e.points, e.height, e.lit]), [[225, 2, true]]);
  assert.equal(lit.score.score, 225);
});

test("a drop over empty ground misses and resets the streak", () => {
  const { w, score } = make();
  score.streak = 4;
  stepWorld(w, DT, { ...NONE, drop: true });
  const events = run(w, 2);
  assert.equal(events.filter((e) => e.type === "miss").length, 1);
  assert.equal(score.streak, 0);
  assert.equal(w.gifts.length, 0);
});

test("a crow enters beyond the right edge on its lane, flies left faster than the scroll and leaves", () => {
  const { w } = make({ ...emptyCourse(), crows: [single(0)] }, HUGE);
  w.sleigh.y = parkOn(30);
  stepWorld(w, DT, NONE);
  w.sleigh.y = 60;
  assert.equal(w.crows.length, 1);
  const c = w.crows[0];
  assert.ok(c.x - CROW.w / 2 >= VIEW_W - 3, `enters off screen, x ${c.x}`);
  assert.equal(c.y, 30);
  const x0 = c.x;
  run(w, 1);
  assert.ok(Math.abs(x0 - c.x - (STAGE.scroll + CROW.speed)) < 1, "flies at scroll + its own speed");
  assert.equal(c.y, 30, "a single crow flies straight");
  const events = run(w, 4);
  assert.equal(w.crows.length, 0, "removed past the left edge");
  assert.equal(events.filter((e) => e.type === "crow-hit").length, 0, "the sleigh at y 60 is clear of lane 30");
});

test("a crow in the sleigh's lane costs a heart, bursts, and the next one passes during invulnerability", () => {
  const lane = 60 + SLEIGH.hit.dy + SLEIGH.hit.h / 2;
  const { w, score } = make({ ...emptyCourse(), crows: [single(0), single(0.3)] });
  const events = run(w, 4);
  const hits = events.filter((e) => e.type === "crow-hit");
  assert.equal(hits.length, 1);
  assert.equal(score.hearts, 2);
  assert.ok(INVULN > 0.3);
  assert.ok(Math.abs(hits[0].y - lane) < 1 && hits[0].x > SLEIGH.x && hits[0].x < SLEIGH.x + 40, "burst where the crow met the sleigh");
  assert.equal(w.crows.length, 0);
});

test("a crow is warned CROW_WARN seconds before it enters, and the warning hands off to the bird", () => {
  assert.equal(CROW_WARN, 1.0);
  const { w } = make({ ...emptyCourse(), crows: [single(3)] }, HUGE);
  w.sleigh.y = parkOn(90);
  const before = run(w, 1.9);
  assert.deepEqual(w.crowWarn, []);
  assert.equal(before.filter((e) => e.type === "crow-warn").length, 0);
  const warned = run(w, 0.2);
  assert.deepEqual(w.crowWarn, [{ y: 90, at: 3 }]);
  assert.deepEqual(warned.filter((e) => e.type === "crow-warn"), [{ type: "crow-warn", y: 90 }]);
  // it stays up while the bird flies in under it, then goes
  run(w, 0.95);
  assert.equal(w.crows.length, 1);
  assert.deepEqual(w.crowWarn, [{ y: 90, at: 3 }]);
  const after = run(w, 0.3);
  assert.deepEqual(w.crowWarn, []);
  assert.equal(after.filter((e) => e.type === "crow-warn").length, 0);
});

test("a crow earlier than CROW_WARN is warned from the first step", () => {
  const { w } = make({ ...emptyCourse(), crows: [single(0.5)] });
  w.sleigh.y = parkOn(40);
  assert.deepEqual(stepWorld(w, DT, NONE), [{ type: "crow-warn", y: 40 }]);
  assert.deepEqual(w.crowWarn, [{ y: 40, at: 0.5 }]);
});

test("a flock flies in formation with a gentle wave around each bird's lane", () => {
  const flock = { t: 0, wave: 6, birds: [{ dx: 0, dy: -8, ph: 0 }, { dx: 18, dy: 8, ph: 1.1 }] };
  const { w } = make({ ...emptyCourse(), crows: [flock] }, HUGE);
  w.sleigh.y = parkOn(70);
  stepWorld(w, DT, NONE);
  w.sleigh.y = SLEIGH.minY;
  const [a, b] = w.crows;
  assert.ok(Math.abs(b.x - a.x - 18) < 1e-9);
  const ys = [[], []];
  for (let i = 0; i < 90; i++) {
    stepWorld(w, DT, NONE);
    ys[0].push(a.y);
    ys[1].push(b.y);
  }
  for (const [k, lane] of [[0, 62], [1, 78]]) {
    assert.ok(Math.max(...ys[k].map((y) => Math.abs(y - lane))) <= 6 + 1e-9, "stays within the wave");
    assert.ok(Math.max(...ys[k]) - Math.min(...ys[k]) > 4, "visibly waves");
  }
});

test("two flocks close together each get their own warning, each locked when it enters", () => {
  const flocks = [single(2), single(2.8)];
  const { w } = make({ ...emptyCourse(), crows: flocks }, HUGE);
  w.sleigh.y = parkOn(40);
  const events = run(w, 2.05);
  w.sleigh.y = parkOn(100);
  events.push(...run(w, 0.15));
  assert.deepEqual(w.crowWarn, [{ y: 40, at: 2 }, { y: 100, at: 2.8 }]);
  assert.deepEqual(events.filter((e) => e.type === "crow-warn"), [{ type: "crow-warn", y: 40 }, { type: "crow-warn", y: 40 }]);
});

// The order inside a step: the sleigh moves, a gust pushes it, it is clamped, and only then do the warned flocks read
// w.sleigh.y: every one not yet on screen re-aims, and a flock that enters on this step keeps that aim for good.
test("while a flock is warned its lane and wave timing follow the sleigh; they lock when it enters", () => {
  const stage = { ...STAGES[0], duration: 99 }, f = single(2, 14);
  const { w } = make({ ...emptyCourse(), crows: [f] }, stage);
  const lane = (y) => y + SLEIGH.hit.dy + SLEIGH.hit.h / 2;
  w.sleigh.y = 40;
  assert.deepEqual(run(w, 1.05).filter((e) => e.type === "crow-warn"), [{ type: "crow-warn", y: lane(40) }]);
  assert.deepEqual(w.crowWarn, [{ y: lane(40), at: 2 }]);
  w.sleigh.y = 70;
  stepWorld(w, DT, NONE);
  assert.deepEqual(w.crowWarn, [{ y: lane(70), at: 2 }], "the marker slides to the sleigh");
  assert.deepEqual(w.aims[0], aimFlock(f, stage, 70), "lane and phase both follow");
  const events = [];
  for (let i = 0; i < 18; i++) {
    events.push(...stepWorld(w, DT, { ...NONE, down: true }));
    assert.equal(w.crowWarn[0].y, aimFlock(f, stage, w.sleigh.y).lane, "every step, aimed from the sleigh's height after it moved");
  }
  while (!w.crows.length) events.push(...stepWorld(w, DT, { ...NONE, up: true }));
  const at = w.sleigh.y, aim = aimFlock(f, stage, at);
  assert.ok(at < 70, "it moved up until the entry step");
  assert.deepEqual(w.aims[0], aim, "locked to the height on the step it entered");
  assert.equal(w.crows[0].lane, aim.lane);
  assert.equal(w.crows[0].ph, aim.shift);
  events.push(...run(w, 0.2, { ...NONE, down: true }));
  assert.ok(w.sleigh.y > at + 10);
  assert.deepEqual(w.aims[0], aim, "after entry the sleigh no longer moves it");
  assert.equal(w.crows[0].lane, aim.lane);
  assert.deepEqual(w.crowWarn, [{ y: aim.lane, at: 2 }], "the marker hands off at the locked lane");
  assert.equal(events.filter((e) => e.type === "crow-warn").length, 0, "one warning event per flock");
});

test("a gust's push lands before the aim reads the sleigh", () => {
  const stage = { ...STAGES[0], duration: 99 }, f = single(0.5, 14);
  const { w } = make({ ...emptyCourse(), crows: [f], gusts: [{ t: 0, dir: 1, dur: 5 }] }, stage);
  while (!w.crows.length) stepWorld(w, DT, NONE);
  assert.deepEqual(w.aims[0], aimFlock(f, stage, w.sleigh.y));
  assert.ok(w.sleigh.y > 60 && w.aims[0].lane < laneRange(f)[1], "pushed, and not clamped");
});

test("an aimed lane stays in the range that keeps every bird, wave included, inside CROW.top..bottom", () => {
  const f = { t: 0, wave: 6, birds: [{ dx: 0, dy: -9, ph: 0 }, { dx: 20, dy: 0, ph: 1.1 }, { dx: 40, dy: 9, ph: 2.2 }] };
  assert.deepEqual(laneRange(f), [CROW.top + 15, CROW.bottom - 15]);
  assert.equal(aimFlock(f, STAGES[1], SLEIGH.minY).lane, CROW.top + 15);
  assert.equal(aimFlock(f, STAGES[1], SLEIGH.maxY).lane, CROW.bottom - 15);
  assert.equal(aimFlock(f, STAGES[1], 60).lane, 68);
});

test("a pair's second flock goes to the roomier side of the first, at least PAIR_GAP away, warned at its own lane", () => {
  const f = { t: 2, wave: 6, birds: [{ dx: 0, dy: 0, ph: 0 }] };
  const [lo, hi] = laneRange(f);
  const second = (prev, opposite) => aimFlock({ ...f, opposite }, STAGES[2], 0, prev).lane;
  assert.equal(second(50, 0), 50 + PAIR_GAP, "more room below");
  assert.equal(second(50, 1), hi);
  assert.equal(second(100, 0), 100 - PAIR_GAP, "more room above");
  assert.equal(second(100, 1), lo);
  for (const prev of [lo, 60, 73, 90, hi])
    for (const u of [0, 0.3, 0.999]) {
      const y = second(prev, u);
      assert.ok(Math.abs(y - prev) >= PAIR_GAP && y >= lo && y <= hi, `prev ${prev} u ${u} -> ${y}`);
    }
  const { w } = make({ ...emptyCourse(), crows: [f, { ...f, t: 2.7, opposite: 0.5 }] }, { ...STAGES[2], duration: 99 });
  w.sleigh.y = parkOn(50);
  const events = run(w, 1.8).filter((e) => e.type === "crow-warn");
  assert.deepEqual(events, [{ type: "crow-warn", y: 50 }, { type: "crow-warn", y: second(50, 0.5) }]);
  assert.deepEqual(w.crowWarn.map((c) => c.y), [50, second(50, 0.5)]);
});

test("a pair's second flock follows the first's moving lane on its far side, and locks when the first enters", () => {
  const f = { t: 2, wave: 6, birds: [{ dx: 0, dy: 0, ph: 0 }] }, g = { ...f, t: 2.7, opposite: 0.5 };
  const stage = { ...STAGES[2], duration: 99 }, second = (prev) => aimFlock(g, stage, 0, prev).lane;
  const { w } = make({ ...emptyCourse(), crows: [f, g] }, stage);
  w.sleigh.y = parkOn(50);
  run(w, 1.8);
  assert.deepEqual(w.crowWarn.map((c) => c.y), [50, second(50)]);
  w.sleigh.y = parkOn(90);
  stepWorld(w, DT, NONE);
  assert.deepEqual(w.crowWarn.map((c) => c.y), [90, second(90)], "both markers slide");
  while (!w.crows.length) stepWorld(w, DT, NONE);
  const locked = second(90);
  w.sleigh.y = parkOn(40);
  run(w, 0.3);
  assert.deepEqual(w.crowWarn.map((c) => c.y), [locked], "the second's lane is final before it enters");
  while (w.crows.length < 2) stepWorld(w, DT, NONE);
  assert.equal(w.crows[1].lane, locked);
  assert.deepEqual(w.aims[1], { lane: locked, shift: 0 });
});

test("an aimed single crow, whatever its timing, passes through the sleigh's height when it reaches the sleigh", () => {
  for (let t = 1.5; t < 3.1; t += 0.1) {
    const { w } = make({ ...emptyCourse(), crows: [single(t, 14)] }, { ...STAGES[0], duration: 99 });
    assert.equal(run(w, t + 3).filter((e) => e.type === "crow-hit").length, 1, `crow at ${t.toFixed(1)} s`);
  }
});

// ---- exact passability search, at the game's own step
// Every sleigh height lies on a 0.125-px grid: the sleigh starts at y 60, moves 0.75 px a 1/120-s step under input
// and 0.375 px under a gust, and clamps at 16 and 112. Searching that grid over {up, none, down} each step is
// therefore exhaustive.
const SDT = STEP_DT;
const GRID = 0.125;
const BINS = (SLEIGH.maxY - SLEIGH.minY) / GRID + 1;
const MOVE = SLEIGH.speed * SDT / GRID, PUSH = GUST_PUSH * SDT / GRID;
const yOf = (b) => SLEIGH.minY + b * GRID;
const binOf = (y) => Math.round((y - SLEIGH.minY) / GRID);
const ACTS = { [-1]: { ...NONE, up: true }, 0: NONE, 1: { ...NONE, down: true } };
const moveBin = (b, a, push) => Math.min(BINS - 1, Math.max(0, b + Math.round(a * MOVE + push * PUSH)));
const sleighBox = (y) => ({ x: SLEIGH.x + SLEIGH.hit.dx, y: y + SLEIGH.hit.dy, w: SLEIGH.hit.w, h: SLEIGH.hit.h });
const crowBox = (c) => ({ x: c.x - CROW.hit.w / 2, y: c.y - CROW.hit.h / 2, w: CROW.hit.w, h: CROW.hit.h });

test("the search grid holds every sleigh height exactly, at the game's step", () => {
  for (const v of [MOVE, PUSH, (SLEIGH.maxY - SLEIGH.minY) / GRID, (60 - SLEIGH.minY) / GRID])
    assert.ok(Math.abs(v - Math.round(v)) < 1e-9, `${v} is a whole number of grid steps`);
});

// The heights b (as a bin range lo..hi) whose sleigh box a crow box overlaps, or null. Same strict test as overlaps().
function blockedBins(box) {
  const s = sleighBox(0);
  if (!(box.x < s.x + s.w && s.x < box.x + box.w)) return null;
  // overlap in y  <=>  box.y - s.y - s.h < y < box.y + box.h - s.y
  const lo = Math.max(0, Math.floor((box.y - s.y - s.h - SLEIGH.minY) / GRID) + 1);
  const hi = Math.min(BINS - 1, Math.ceil((box.y + box.h - s.y - SLEIGH.minY) / GRID) - 1);
  return lo <= hi ? [lo, hi] : null;
}

test("the blocked-bin interval matches overlaps() height by height", () => {
  for (let cy = 10; cy <= 130; cy += 0.37)
    for (const cx of [40, 60.5, 84, 90]) {
      const box = crowBox({ x: cx, y: cy }), r = blockedBins(box);
      for (let b = 0; b < BINS; b++)
        assert.equal(r !== null && b >= r[0] && b <= r[1], overlaps(box, sleighBox(yOf(b))), `crow ${cx},${cy} bin ${b}`);
    }
});

// What the sleigh meets at each step does not depend on the sleigh: which heights a crow box covers, and the gust
// push. The world's own code moves crows and gusts; hits are switched off so every bird flies its full path.
// `from`: start the world clock there (crows are placed by their entry time, a gust under way at `from` starts at once).
// `hold`: the sleigh is held at this height until the first flock enters, which locks the crows' aim (`locked`: that
// step; `y`: where the sleigh is after a step).
function hazards(stage, course, steps, from = 0, hold = 60) {
  const { w } = make({ ...course, gusts: course.gusts.filter((g) => g.t + g.dur > from) }, { ...stage, duration: 999 });
  w.t = from;
  const out = [];
  for (let i = 0, lockedYet = false; i < steps; i++) {
    w.invuln = Infinity;
    if (!lockedYet) w.sleigh.y = hold;
    stepWorld(w, SDT, NONE);
    const locked = !lockedYet && w.next.crow > 0;
    lockedYet ||= locked;
    const blocked = new Uint8Array(BINS);
    for (const c of w.crows) {
      const r = blockedBins(crowBox(c));
      if (r) blocked.fill(1, r[0], r[1] + 1);
    }
    out.push({ push: w.gust ? w.gust.dir : 0, blocked, locked, y: w.sleigh.y });
  }
  return out;
}

// safe[i][b] = 1: from height b after step i, some sequence of inputs takes no hit through the last step.
function safeSets(hz) {
  const safe = new Array(hz.length);
  safe[hz.length - 1] = hz.at(-1).blocked.map((x) => 1 - x);
  for (let i = hz.length - 2; i >= 0; i--) {
    const cur = new Uint8Array(BINS), next = safe[i + 1], push = hz[i + 1].push;
    for (let b = 0; b < BINS; b++)
      if (!hz[i].blocked[b] && (next[moveBin(b, -1, push)] || next[moveBin(b, 0, push)] || next[moveBin(b, 1, push)])) cur[b] = 1;
    safe[i] = cur;
  }
  return safe;
}

test("the search finds the trap in a wall of crows, and the gap when one bird is missing", () => {
  const wall = (lanes) => [{ t: 1.2, wave: 0, birds: lanes.map((y) => ({ dx: 0, dy: y - 72, ph: 0 })) }];
  const trapped = (lanes) => {
    const hz = hazards(STAGES[2], { ...emptyCourse(), crows: wall(lanes) }, Math.round(5 / SDT), 0, parkOn(72));
    return [...safeSets(hz)[hz.findIndex((h) => h.locked)]].filter((ok) => !ok).length;
  };
  assert.equal(trapped([30, 44, 58, 72, 86, 100, 114]), BINS, "no height survives a wall");
  assert.equal(trapped([30, 44, 58, 86, 100, 114]), 0, "every height reaches the gap in time");
});

// ---- aimed crows. A group's lanes (and wave timing) follow the sleigh while it is warned and lock on the step its first
// flock enters the screen, so the proofs below run once per group per sleigh height on the grid at that lock step.
// Bitsets over the grid heights: bit b is height yOf(b).
const NW = Math.ceil(BINS / 32);
const bits = () => new Uint32Array(NW);
const hasBit = (a, b) => (a[b >> 5] >>> (b & 31)) & 1;
function fillBits(a, lo, hi) {
  const wl = lo >> 5, wh = hi >> 5, ml = ~0 << (lo & 31), mh = ~0 >>> (31 - (hi & 31));
  if (wl === wh) a[wl] |= ml & mh;
  else {
    a[wl] |= ml;
    a.fill(~0, wl + 1, wh);
    a[wh] |= mh;
  }
}
const FULL = bits();
fillBits(FULL, 0, BINS - 1);
// One step back, as in safeSets(): out[b] = 1 when b is not blocked and some input (with gust push p) moves the sleigh
// from b into next. A move of d bins reads next shifted by d; the sleigh's clamp at minY/maxY reads next's end bits.
function stepBack(next, p, blocked, out) {
  const ds = [-MOVE + PUSH * p, PUSH * p, MOVE + PUSH * p];
  out.fill(0);
  for (const d of ds) {
    const e = Math.abs(d);
    for (let i = 0; i < NW; i++) {
      const lo = next[i], up = i + 1 < NW ? next[i + 1] : 0, down = i > 0 ? next[i - 1] : 0;
      out[i] |= d === 0 ? lo : d > 0 ? (lo >>> e) | (up << (32 - e)) : (lo << e) | (down >>> (32 - e));
    }
    if (d > 0 && hasBit(next, BINS - 1)) fillBits(out, BINS - d, BINS - 1);
    if (d < 0 && hasBit(next, 0)) fillBits(out, 0, e - 1);
  }
  for (let i = 0; i < NW; i++) out[i] &= ~blocked[i] & FULL[i];
  return out;
}

// The aims the world locks for a group when the sleigh is at y on the step its first flock enters (a pair's second flock
// aims off the first, not the sleigh).
const aimsFrom = (stage, group, y) => group.reduce((a, f) => [...a, aimFlock(f, stage, y, a.at(-1)?.lane)], []);
// A group's trace spans from just before its first warning until its last bird is far past the sleigh.
const spanOf = (group, from = Math.max(0, group[0].t - CROW_WARN - 0.05)) => ({ from, steps: Math.round((group.at(-1).t + 3.5 - from) / SDT) });

// The group alone at its real time with the stage's real gusts, flown by the world's own code (hits off). Per step: the
// gust push, the clock, and each bird whose box is level with the sleigh's in x (its flock k, course bird b and x).
// None of that depends on the sleigh. Its height does, through the aims: blockedAt() places each bird as the world would.
// `lock`: the step its first flock enters and its aims lock.
// `start` 0 runs the clock from the stage's start, so step i is the world's own step i.
function groupTrace(stage, group, gusts, start) {
  const { from, steps: n } = spanOf(group, start);
  const { w } = make({ ...emptyCourse(), crows: group, gusts: gusts.filter((g) => g.t + g.dur > from) }, { ...stage, duration: 999 });
  w.t = from;
  const who = new Map(), s = sleighBox(0), steps = [];
  let lock = -1;
  for (let i = 0; i < n; i++) {
    w.invuln = Infinity;
    const entered = w.next.crow;
    stepWorld(w, SDT, NONE);
    if (w.next.crow > 0 && lock < 0) lock = i;
    let j = w.crows.length;
    for (let k = w.next.crow - 1; k >= entered; k--) for (const b of [...group[k].birds].reverse()) who.set(w.crows[--j], { k, b });
    const birds = w.crows.filter((c) => c.x - CROW.hit.w / 2 < s.x + s.w && s.x < c.x + CROW.hit.w / 2).map((c) => ({ ...who.get(c), x: c.x }));
    steps.push({ push: w.gust ? w.gust.dir : 0, t: w.t, birds });
  }
  const level = steps.flatMap((st, i) => (st.birds.length && i >= lock ? [i] : []));
  return { steps, lock, first: level[0], last: level.at(-1) };
}

function blockedAt(step, group, aims, out) {
  out.fill(0);
  for (const { k, b, x } of step.birds) {
    const f = group[k], a = aims[k];
    const y = a.lane + b.dy + f.wave * Math.sin(CROW.wave * step.t + (b.ph + a.shift)); // the world's own expression
    const r = blockedBins(crowBox({ x, y }));
    if (r) fillBits(out, r[0], r[1]);
  }
  return out;
}

// The safe sets, walked back from the group's last step with a bird level with the sleigh (after it every height is
// safe) to its lock step: yields [i, heights after step i from which some input sequence takes no hit].
function* safeBack(tr, group, aims) {
  let cur = FULL.slice(), nxt = bits();
  const bl = bits();
  for (let i = tr.last; i >= tr.lock; i--) {
    stepBack(cur, tr.steps[i + 1]?.push ?? 0, blockedAt(tr.steps[i], group, aims, bl), nxt);
    [cur, nxt] = [nxt, cur];
    yield [i, cur];
  }
}
function safeAtLock(tr, group, aims) {
  let safe;
  for ([, safe] of safeBack(tr, group, aims));
  return safe;
}
// A player's reaction time: after the lock the sleigh coasts this many steps (gusts still push it) before it dodges.
const REACT = Math.round(0.25 / SDT);
// Whether the sleigh at bin b0 on the lock step can pass when it coasts `react` steps first. Shortcut: once every height
// is safe before any bird is level with the sleigh (i <= first), every height stays safe back to the start.
function passable(tr, group, aims, b0, react = 0) {
  const start = tr.lock + react;
  let c = b0;
  for (let i = tr.lock + 1; i <= start; i++) c = moveBin(c, 0, tr.steps[i].push);
  for (const [i, safe] of safeBack(tr, group, aims)) {
    if (i === start) return hasBit(safe, c) === 1;
    if (i <= tr.first && safe.every((v, j) => v === FULL[j])) return true;
  }
}

test("the bitset step back is safeSets()' step, bin by bin", () => {
  const next = bits(), blocked = bits(), out = bits();
  for (const [lo, hi] of [[0, 0], [3, 40], [100, 101], [380, 420], [700, 768]]) fillBits(next, lo, hi);
  fillBits(blocked, 30, 35);
  fillBits(blocked, 410, 500);
  for (const p of [-1, 0, 1]) {
    stepBack(next, p, blocked, out);
    for (let b = 0; b < BINS; b++) {
      const ok = !hasBit(blocked, b) && [-1, 0, 1].some((a) => hasBit(next, moveBin(b, a, p)));
      assert.equal(hasBit(out, b), +ok, `push ${p} bin ${b}`);
    }
    for (let b = BINS; b < NW * 32; b++) assert.equal(hasBit(out, b), 0, "no stray bits past the grid");
  }
});

// Spot check of the model above against the world: with the sleigh held at a height until the lock, the bitset
// search over the trace gives the same safe heights as the per-bin search over the world's own crows, and a path
// extracted from those flies through the real world, hits on, without a hit.
test("the aimed search agrees with the per-bin search and with the world", () => {
  for (const stage of STAGES) {
    const course = buildCourse(stage, 1225);
    for (const group of crowGroups(stage, course.crows).slice(0, 3))
      for (const hold of [SLEIGH.minY, 33.5, 60, 87.25, SLEIGH.maxY]) {
        const { from, steps } = spanOf(group);
        const gusts = course.gusts.filter((g) => g.t + g.dur > from);
        const hz = hazards(stage, { ...emptyCourse(), crows: group, gusts }, steps, from, hold);
        const lock = hz.findIndex((h) => h.locked), y0 = hz[lock].y, b0 = binOf(y0);
        assert.equal(yOf(b0), y0, "the sleigh is on the grid");
        const tr = groupTrace(stage, group, course.gusts), aims = aimsFrom(stage, group, y0);
        assert.equal(tr.lock, lock);
        let wrong = -1, crossed = 0;
        for (let i = lock; i < hz.length && wrong < 0; i++) {
          const bl = blockedAt(tr.steps[i], group, aims, bits());
          for (let b = 0; b < BINS; b++) if (hasBit(bl, b) !== hz[i].blocked[b]) wrong = i;
          crossed += hz[i].blocked.includes(1);
        }
        assert.equal(wrong, -1, `group at ${group[0].t.toFixed(2)} s from ${y0}: the birds' heights differ at step ${wrong}`);
        assert.ok(crossed > 0, "some bird meets the sleigh's height range");
        const safe = safeSets(hz), mine = safeAtLock(tr, group, aims);
        for (let b = 0; b < BINS; b++) assert.equal(hasBit(mine, b), safe[lock][b], `group at ${group[0].t.toFixed(2)} s from ${y0}: bin ${b}`);
        assert.equal(safe[lock][b0], 1);
        const acts = [];
        for (let i = lock + 1, b = b0; i < hz.length; i++) {
          const a = [0, -1, 1].find((a) => safe[i][moveBin(b, a, hz[i].push)]);
          acts.push(a);
          b = moveBin(b, a, hz[i].push);
        }
        const { w } = make({ ...emptyCourse(), crows: group, gusts }, { ...stage, duration: 999 });
        w.t = from;
        const events = [];
        for (let i = 0; i < hz.length; i++) {
          if (i <= lock) w.sleigh.y = hold;
          events.push(...stepWorld(w, SDT, i <= lock ? NONE : ACTS[acts[i - lock - 1]]));
          if (i === lock) assert.equal(w.sleigh.y, y0);
        }
        assert.equal(events.filter((e) => e.type === "crow-hit").length, 0, `group at ${group[0].t.toFixed(2)} s from ${y0}`);
      }
  }
});

for (const stage of STAGES.filter((s) => s.crowEvery != null)) {
  for (const seed of [1225, 1, 2, 3, 4]) {
    const proved = [1225, 1, 2].includes(seed); // the exhaustive searches run on 3 seeds to keep the suite fast
    const course = buildCourse(stage, seed);
    const flocks = course.crows;
    const groups = crowGroups(stage, flocks);
    const mid = (CROW.top + CROW.bottom) / 2;
    const traces = new Map();
    const traceOf = (group) => traces.get(group) ?? traces.set(group, groupTrace(stage, group, course.gusts)).get(group);

    test(`stage ${stage.id} seed ${seed}: flocks come in whole, adjacent groups`, () => {
      const size = stage.stagger ? 2 : 1;
      if (stage.stagger) assert.ok(stage.stagger[1] < 0.6 * stage.crowEvery, "a pair ends before the next one starts");
      groups.forEach((g, i) => {
        assert.equal(g.length, size);
        if (stage.stagger) {
          const lag = g[1].t - g[0].t;
          assert.ok(lag >= stage.stagger[0] && lag <= stage.stagger[1], `lag ${lag}`);
        }
        if (i > 0) assert.ok(g[0].t > groups[i - 1].at(-1).t, "groups do not interleave");
      });
    });

    // Between groups: the next group is warned only once every bird before it has passed the sleigh, so from its warning
    // on, only its own birds can meet the sleigh. With the per-group proof below, wherever earlier groups left the
    // sleigh, each new group can be passed: no group can set a trap for the next.
    test(`stage ${stage.id} seed ${seed}: a group is warned only after every earlier bird has passed the sleigh`, () => {
      const { w } = make({ ...course, houses: [] }, stage);
      const firsts = new Set(groups.slice(1).map((g) => flocks.indexOf(g[0])));
      const past = SLEIGH.x + SLEIGH.hit.dx;
      for (let i = 0; i < Math.round(stage.duration / SDT); i++) {
        w.invuln = Infinity;
        const k = w.next.crowWarn;
        stepWorld(w, SDT, NONE);
        for (let j = k; j < w.next.crowWarn; j++) {
          if (!firsts.has(j)) continue;
          assert.equal(w.next.crow, j, "every earlier flock has entered");
          for (const c of w.crows) assert.ok(c.x + CROW.hit.w / 2 <= past, `at ${w.t.toFixed(2)} s a bird at x ${c.x.toFixed(1)} is not past`);
        }
      }
    });

    // Each group alone, at its real time and with the stage's real gusts: from every height the sleigh can be at on the
    // step the group locks (its first flock enters), the group locked there can be passed without a hit, even by a
    // player who only starts to dodge REACT later. Before the lock no bird of the group is on screen, and (notBefore) no
    // earlier bird can still reach the sleigh, so the lock height is all that matters; the reaction window is the birds'
    // flight in. The search knows every gust in advance, including ones not yet warned at the lock.
    if (proved)
    test(`stage ${stage.id} seed ${seed}: from every height at its lock, every aimed group can be passed after a 0.25 s reaction, gusts included`, () => {
      for (const group of groups) {
        const tr = traceOf(group);
        assert.ok(tr.first > tr.lock + REACT, "no bird reaches the sleigh before the player reacts");
        const trapped = [];
        for (let b = 0; b < BINS; b++) if (!passable(tr, group, aimsFrom(stage, group, yOf(b)), b, REACT)) trapped.push(yOf(b));
        assert.deepEqual(trapped, [], `group at ${group[0].t.toFixed(2)} s`);
      }
    });

    // Aiming really works: a sleigh that holds still at one height from the warning through the crossing (so it is there
    // when the group locks) is hit.
    test(`stage ${stage.id} seed ${seed}: a sleigh held still from the warning on is hit by every group`, () => {
      const bl = bits();
      for (const group of groups) {
        const tr = traceOf(group);
        const missed = [];
        for (let b = 0; b < BINS; b++) {
          const aims = aimsFrom(stage, group, yOf(b));
          let hit = false;
          for (let i = tr.first; i <= tr.last && !hit; i++) hit = !!hasBit(blockedAt(tr.steps[i], group, aims, bl), b);
          if (!hit) missed.push(yOf(b));
        }
        assert.deepEqual(missed, [], `group at ${group[0].t.toFixed(2)} s`);
      }
    });

    // End to end on the real course. While a group is warned the sleigh wanders (up for one group, down for the next), so
    // its lane moves; on the step the group's first flock enters the world locks it from wherever the sleigh is (the
    // history so far); a path through that group's safe sets is flown in the world with hits on, then the sleigh coasts
    // to the next warning. No hit in the whole stage: the per-group proofs compose through notBefore in spawn.js.
    if (seed === COURSE_SEED)
      test(`stage ${stage.id} seed ${seed}: per-group hitless paths, aims and history included, fly the whole stage without a hit`, () => {
        const { w } = make(course, stage);
        const firsts = new Map(groups.map((g) => [flocks.indexOf(g[0]), g]));
        const plans = [];
        let plan = null, wander = null;
        const events = [];
        for (let i = 0; i < Math.round(stage.duration / SDT); i++) {
          let act = NONE;
          if (wander) act = wander;
          else if (plan && i > plan.tr.lock && i <= plan.tr.last) {
            const b = binOf(w.sleigh.y), p = plan.tr.steps[i].push;
            act = ACTS[[0, -1, 1].find((a) => hasBit(plan.safe[i], moveBin(b, a, p)))];
          }
          const k = w.next.crowWarn, e = w.next.crow;
          events.push(...stepWorld(w, SDT, act));
          for (let j = k; j < w.next.crowWarn; j++) if (firsts.has(j)) wander = ACTS[plans.length % 2 ? 1 : -1];
          for (let j = e; j < w.next.crow; j++) {
            const group = firsts.get(j);
            if (!group) continue;
            const tr = groupTrace(stage, group, course.gusts, 0), aims = aimsFrom(stage, group, w.sleigh.y);
            assert.equal(tr.lock, i, "the trace runs on the world's own steps");
            assert.deepEqual(w.aims[j], aims[0], "the world locked as the search assumes");
            assert.equal(yOf(binOf(w.sleigh.y)), w.sleigh.y, "the sleigh is on the grid");
            const safe = [];
            for (const [s, set] of safeBack(tr, group, aims)) safe[s] = set.slice();
            assert.equal(hasBit(safe[i], binOf(w.sleigh.y)), 1, `group at ${group[0].t.toFixed(2)} s from ${w.sleigh.y}`);
            plans.push((plan = { tr, safe, j, aims }));
            wander = null;
          }
        }
        assert.ok(plan, "the stage has crows");
        for (const { j, aims } of plans) assert.deepEqual(w.aims.slice(j, j + aims.length), aims, "a pair's second flock kept the lane locked with the first");
        assert.deepEqual(events.filter((e) => e.type === "crow-hit"), []);
      });

    // A first-timer's move: the "!" follows the sleigh, so wait for the bird to come in, then hold away from its lane.
    // Enough for any single flock.
    if (!stage.stagger)
      test(`stage ${stage.id} seed ${seed}: fleeing from the bird once it enters dodges every flock`, () => {
        for (const f of flocks)
          for (const start of [SLEIGH.minY, 40, 60, 85, SLEIGH.maxY]) {
            const { w } = make({ ...emptyCourse(), crows: [{ ...f, t: 1.2 }] }, { ...stage, duration: 99 });
            w.sleigh.y = start;
            let act = NONE;
            const events = [];
            for (let i = 0; i < 6 / DT; i++) {
              events.push(...stepWorld(w, DT, act));
              if (act === NONE && w.crows.length) act = w.aims[0].lane > mid ? { ...NONE, up: true } : { ...NONE, down: true };
            }
            assert.equal(events.filter((e) => e.type === "crow-hit").length, 0, `flock at ${f.t.toFixed(1)} s from ${start}`);
          }
      });
  }
}

test("cocoa restores a heart", () => {
  const { w, score } = make({ ...emptyCourse(), cocoas: [{ t: 0, y: 64 }] }, { ...STAGE, duration: 99 });
  score.hearts = 2;
  const events = run(w, 8);
  assert.equal(events.filter((e) => e.type === "cocoa").length, 1);
  assert.equal(score.hearts, 3);
});

test("a downward gust pushes the sleigh with no input", () => {
  const { w } = make({ ...emptyCourse(), gusts: [{ t: 0, dir: 1, dur: 2 }] });
  const events = stepWorld(w, DT, NONE);
  assert.deepEqual(events, [{ type: "gust", dir: 1 }]);
  run(w, 1);
  assert.ok(w.sleigh.y > 60);
});

test("a gust is warned GUST_WARN seconds ahead, then the warning gives way to the gust", () => {
  assert.equal(GUST_WARN, 1.0);
  const { w } = make({ ...emptyCourse(), gusts: [{ t: 3, dir: -1, dur: 1.5 }] }, { ...STAGE, duration: 99 });
  const before = run(w, 1.9);
  assert.equal(w.gustWarn, null);
  assert.equal(before.filter((e) => e.type === "gust-warn").length, 0);
  const warned = run(w, 0.2);
  assert.deepEqual(w.gustWarn, { dir: -1, at: 3 });
  assert.deepEqual(warned.filter((e) => e.type === "gust-warn"), [{ type: "gust-warn", dir: -1 }]);
  const during = run(w, 1.0);
  assert.equal(w.gustWarn, null);
  assert.ok(w.gust);
  assert.equal(during.filter((e) => e.type === "gust-warn").length, 0);
  assert.equal(during.filter((e) => e.type === "gust").length, 1);
});

test("a gust earlier than GUST_WARN is warned from the first step", () => {
  const { w } = make({ ...emptyCourse(), gusts: [{ t: 0.5, dir: 1, dur: 1.5 }] });
  const events = stepWorld(w, DT, NONE);
  assert.deepEqual(events, [{ type: "gust-warn", dir: 1 }]);
  assert.deepEqual(w.gustWarn, { dir: 1, at: 0.5 });
});

test("done becomes true after the stage duration; screenX scrolls", () => {
  const { w } = make();
  run(w, 4.9);
  assert.equal(w.done, false);
  run(w, 0.2);
  assert.equal(w.done, true);
  assert.deepEqual(stepWorld(w, DT, NONE), []);
  assert.equal(screenX(w, 400), 400 - STAGE.scroll * w.t);
});

// --- gift orders ---
// A lone kind-0 house ordering `order`, placed so a gift dropped from the top meets its chimney; the sleigh holds `held`.
function orderedDrop({ order, held, streak = 0, drink = 0, again = false }) {
  const { w, score } = make(emptyCourse(), HUGE);
  score.held = held;
  score.streak = streak;
  w.effects.drink = drink;
  w.sleigh.y = SLEIGH.minY;
  const T = Math.sqrt((2 * (116 - 6 - (SLEIGH.minY + 12))) / 220);
// the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  const house = { x: STAGE.scroll * T + SLEIGH.x + 12 + 3 - 1 - HOUSE_KINDS[0].cx, kind: 0, lit: false, order };
  w.course.houses.push(house);
  const events = stepWorld(w, DT, { ...NONE, drop: true });
  if (again) {
    // as doubleTap: a second gift 22 steps later from y 64 reaches the opening while the chimney is still there
    events.push(...run(w, 22 * DT));
    w.sleigh.y = 64;
    events.push(...stepWorld(w, DT, { ...NONE, drop: true }));
  }
  events.push(...run(w, 2));
  return { w, score, house, of: (type) => events.filter((e) => e.type === type) };
}

test("a run starts holding a bear", () => {
  assert.equal(newScore().held, "bear");
});

test("Q cycles the held gift bear→train→coal→bear and a drop carries it", () => {
  const { w, score } = make(emptyCourse(), HUGE);
  const swaps = [];
  for (let i = 0; i < 4; i++) swaps.push(...stepWorld(w, DT, { ...NONE, swap: true }).filter((e) => e.type === "swap"));
  assert.deepEqual(swaps.map((e) => e.kind), ["train", "coal", "bear", "train"]);
  assert.equal(score.held, "train");
  stepWorld(w, DT, { ...NONE, drop: true });
  assert.equal(w.gifts[0].kind, "train");
  stepWorld(w, DT, { ...NONE, swap: true });
  assert.equal(w.gifts[0].kind, "train", "swapping after the drop does not change the gift in the air");
});

test("the right gift scores as before; the order rides the deliver event", () => {
  const { of, score } = orderedDrop({ order: "coal", held: "coal" });
  const [d] = of("deliver");
  assert.deepEqual([d.points, d.order], [150, "coal"]);
  assert.equal(of("wrong").length, 0);
  assert.equal(score.score, 150);
});

test("a wrong gift scores 0, costs one combo step, and closes the house", () => {
  const { w, score, house, of } = orderedDrop({ order: "train", held: "bear", streak: 7, again: true });
  const [e] = of("wrong");
  assert.deepEqual([e.want, e.got], ["train", "bear"]);
  assert.equal(typeof e.x, "number");
  assert.equal(typeof e.y, "number");
  assert.equal(of("deliver").length, 0);
  assert.equal(score.score, 0);
  const expected = newScore();
  expected.streak = 7;
  onMiss(expected);
  assert.equal(score.streak, expected.streak);
  assert.ok(w.delivered.has(house));
  assert.equal(w.gifts.length, 0);
  assert.equal(of("deliver-dup").length, 1, "a second gift into the closed chimney is a dup");
});

test("during the drink a wrong gift keeps the combo", () => {
  const { score, of } = orderedDrop({ order: "train", held: "bear", streak: 7, drink: 8 });
  assert.equal(of("wrong").length, 1);
  assert.equal(score.streak, 7);
  assert.equal(score.score, 0);
});

// --- perfect drops ---
// A still world (no scroll) with one "bear" house whose chimney centre is `off` px right of a gift dropped from the sleigh.
function perfectDrop(off, { magnet = 0, held = "bear", order = "bear", lit = false } = {}) {
  const house = { x: SLEIGH.x + 12 + 3 + off - HOUSE_KINDS[0].cx - 4, kind: 0, lit, order };
  const score = newScore();
  score.held = held;
  const w = createWorld({ ...STAGE, scroll: 0, duration: 99 }, { ...emptyCourse(), houses: [house] }, score);
  w.effects.magnet = magnet;
  w.sleigh.y = SLEIGH.minY;
  const events = [...stepWorld(w, DT, { ...NONE, drop: true }), ...run(w, 2)];
  return { score, of: (type) => events.filter((e) => e.type === type) };
}

test("a gift centered within 2 px of the chimney is perfect; 3 px off is not", () => {
  assert.equal(perfectDrop(0).of("deliver")[0].perfect, true);
  assert.equal(perfectDrop(2).of("deliver")[0].perfect, true);
  assert.equal(perfectDrop(-2).of("deliver")[0].perfect, true);
  assert.equal(perfectDrop(3).of("deliver")[0].perfect, false);
  assert.equal(perfectDrop(-3).of("deliver")[0].perfect, false);
});

test("a gift under the magnet (steered) is never perfect; the same centred drop without the magnet is", () => {
  const steered = perfectDrop(20, { magnet: 6 }).of("deliver");
  assert.equal(steered.length, 1);
  assert.equal(steered[0].perfect, false);
  // the magnet marks any gift it has a chimney to pull toward, even one already on course
  assert.equal(perfectDrop(0, { magnet: 6 }).of("deliver")[0].perfect, false);
  assert.equal(perfectDrop(0).of("deliver")[0].perfect, true);
});

test("a wrong gift is never perfect", () => {
  const { score, of } = perfectDrop(0, { held: "coal", order: "bear" });
  const [e] = of("wrong");
  assert.equal("perfect" in e, false);
  assert.equal(of("deliver").length, 0);
  assert.equal(score.score, 0);
});

test("a perfect delivery's points include the x1.2", () => {
  const perfect = perfectDrop(0, { lit: true }).of("deliver")[0];
  assert.equal(perfect.perfect, true);
  assert.equal(perfect.points, Math.round(100 * 1.5 * 1 * 1.5 * 1.2));
  const plain = perfectDrop(3, { lit: true }).of("deliver")[0];
  assert.equal(plain.points, Math.round(100 * 1.5 * 1 * 1.5));
});

test("a wrong gift puts the house in w.wrong (still delivered); a right one does not", () => {
  const bad = orderedDrop({ order: "train", held: "bear" });
  assert.ok(bad.w.wrong.has(bad.house));
  assert.ok(bad.w.delivered.has(bad.house));
  const good = orderedDrop({ order: "coal", held: "coal" });
  assert.equal(good.w.wrong.has(good.house), false);
  assert.ok(good.w.delivered.has(good.house));
});
