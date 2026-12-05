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
} from "../src/game/score.js";

test("constants match the spec", () => {
  assert.equal(BASE_POINTS, 100);
  assert.equal(LIT_BONUS, 1.5);
  assert.equal(MAX_MULT, 5);
  assert.equal(MAX_HEARTS, 3);
});

test("newScore starts empty with full hearts", () => {
  assert.deepEqual(newScore(), { score: 0, streak: 0, maxStreak: 0, delivered: 0, hearts: 3 });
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

test("a miss resets the streak and keeps maxStreak", () => {
  const s = newScore();
  for (let i = 0; i < 5; i++) onDeliver(s, { lit: false });
  onMiss(s);
  assert.equal(s.streak, 0);
  assert.equal(s.maxStreak, 5);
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
