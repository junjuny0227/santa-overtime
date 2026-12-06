import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASE_POINTS,
  LIT_BONUS,
  MAX_MULT,
  MAX_HEARTS,
  newScore,
  multiplier,
  onDeliver,
  onMiss,
  onHit,
  onCocoa,
  HEIGHT_BONUS,
  HEIGHT_MID,
  HEIGHT_HIGH,
  heightTier,
} from "../src/game/score.js";

test("constants match the spec", () => {
  assert.equal(BASE_POINTS, 100);
  assert.equal(LIT_BONUS, 1.5);
  assert.equal(MAX_MULT, 5);
  assert.equal(MAX_HEARTS, 3);
});

test("newScore starts empty with full hearts", () => {
  assert.deepEqual(newScore(), { score: 0, streak: 0, maxStreak: 0, delivered: 0, hearts: 3, item: null, held: "bear" });
});

test("multiplier grows every 3 streak and caps at 5", () => {
  assert.equal(multiplier(0), 1);
  assert.equal(multiplier(3), 2);
  assert.equal(multiplier(12), 5);
  assert.equal(multiplier(100), 5);
});

test("four plain deliveries give 100,100,100,200", () => {
  const s = newScore();
  const points = [1, 2, 3, 4].map(() => onDeliver(s, { lit: false }));
  assert.deepEqual(points, [100, 100, 100, 200]);
  assert.equal(s.streak, 4);
  assert.equal(s.maxStreak, 4);
  assert.equal(s.delivered, 4);
  assert.equal(s.score, 500);
});

test("a lit delivery at streak 0 gives 150", () => {
  const s = newScore();
  assert.equal(onDeliver(s, { lit: true }), 150);
});

test("the multiplier caps at 5 at streak 12", () => {
  const s = newScore();
  s.streak = 12;
  assert.equal(onDeliver(s, { lit: false }), 500);
  assert.equal(s.streak, 13);
});

test("a miss drops the combo one step (to the start of the step below) and keeps maxStreak", () => {
  const s = newScore();
  for (let i = 0; i < 5; i++) onDeliver(s, { lit: false });
  onMiss(s); // x2 -> x1
  assert.equal(s.streak, 0);
  assert.equal(s.maxStreak, 5);
  s.streak = 14; // x5
  onMiss(s);
  assert.equal(s.streak, 9);
  assert.equal(multiplier(s.streak), 4);
  s.streak = 6; // x3, at the step's start
  onMiss(s);
  assert.equal(multiplier(s.streak), 2);
  s.streak = 20; // past the x5 cap: still one step down, to x4
  onMiss(s);
  assert.equal(s.streak, 9);
  s.streak = 2; // x1 stays x1
  onMiss(s);
  assert.equal(s.streak, 0);
});

test("a hit from 1 heart gives 0 hearts", () => {
  const s = newScore();
  s.hearts = 1;
  assert.equal(onHit(s), 0);
  assert.equal(s.hearts, 0);
});

test("a hit at 0 hearts stays at 0", () => {
  const s = newScore();
  s.hearts = 0;
  assert.equal(onHit(s), 0);
});

test("a hit resets the streak", () => {
  const s = newScore();
  onDeliver(s, { lit: false });
  onHit(s);
  assert.equal(s.streak, 0);
});

test("cocoa at 3 hearts stays at 3", () => {
  const s = newScore();
  assert.equal(onCocoa(s), 3);
  assert.equal(s.hearts, 3);
});

test("cocoa adds one heart below the max", () => {
  const s = newScore();
  s.hearts = 1;
  assert.equal(onCocoa(s), 2);
});

test("height tiers: low under HEIGHT_MID px of fall, mid from it, high from HEIGHT_HIGH", () => {
  assert.deepEqual(HEIGHT_BONUS, [1, 1.2, 1.5]);
  assert.equal(HEIGHT_MID, 20);
  assert.equal(HEIGHT_HIGH, 52);
  const cases = [[-6, 0], [0, 0], [19.99, 0], [20, 1], [20.01, 1], [51.99, 1], [52, 2], [82, 2]];
  for (const [fall, tier] of cases) assert.equal(heightTier(fall), tier, `fall ${fall}`);
});

test("points = base x lit x combo x height, for every lit/height mix at x1 and at the cap", () => {
  // [lit][height] at streak 0 (x1) and streak 12 (x5)
  const x1 = { false: [100, 120, 150], true: [150, 180, 225] };
  const x5 = { false: [500, 600, 750], true: [750, 900, 1125] };
  for (const lit of [false, true]) {
    for (const height of [0, 1, 2]) {
      for (const [streak, table] of [[0, x1], [12, x5]]) {
        const s = newScore();
        s.streak = streak;
        assert.equal(onDeliver(s, { lit, height }), table[lit][height], `lit ${lit} height ${height} streak ${streak}`);
        assert.equal(s.score, table[lit][height]);
      }
    }
  }
});

test("a delivery without a height scores as low", () => {
  assert.equal(onDeliver(newScore(), { lit: false }), 100);
});

test("a perfect drop multiplies the points by 1.2", () => {
  assert.equal(onDeliver(newScore(), { lit: true, height: 2, perfect: true }), 270);
  assert.equal(onDeliver(newScore(), { lit: true, height: 2 }), 225);
});
