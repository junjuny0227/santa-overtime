import { test } from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS, COAL_GOAL, COAL_MAX_PER_RUN, newRunStats, trackEvents, unlockedNow } from "../src/game/achievements.js";
import { buildCourse } from "../src/game/spawn.js";
import { STAGES } from "../src/game/stages.js";
import { RANKS } from "../src/game/rank.js";
import { COURSE_SEED } from "../src/config.js";

const saved = (ids = [], coalTotal = 0) => ({ achievements: new Set(ids), coalTotal });
const game = (o = {}) => ({ cleared: false, score: { score: 0, streak: 0, maxStreak: 0 }, ...o });
const deliver = (o = {}) => ({ type: "deliver", lit: false, points: 100, mult: 1, height: 0, order: "bear", perfect: false, ...o });
const mode = (m, stageIndex = 0) => ({ type: "mode", mode: m, stageIndex });

test("first: one right delivery", () => {
  const s = newRunStats();
  assert.deepEqual(unlockedNow(s, saved()), []);
  trackEvents(s, [deliver()], game());
  assert.deepEqual(unlockedNow(s, saved()), ["first"]);
});

test("perfect1 and perfect10 need perfects in one run", () => {
  const s = newRunStats();
  trackEvents(s, [deliver({ perfect: true })], game());
  assert.ok(unlockedNow(s, saved()).includes("perfect1"));
  assert.ok(!unlockedNow(s, saved()).includes("perfect10"));
  trackEvents(s, Array.from({ length: 9 }, () => deliver({ perfect: true })), game());
  assert.ok(unlockedNow(s, saved()).includes("perfect10"));
});

test("combo30 from maxStreak 30", () => {
  const s = newRunStats();
  trackEvents(s, [], game({ score: { score: 0, streak: 0, maxStreak: 29 } }));
  assert.ok(!unlockedNow(s, saved()).includes("combo30"));
  trackEvents(s, [], game({ score: { score: 0, streak: 0, maxStreak: 30 } }));
  assert.ok(unlockedNow(s, saved()).includes("combo30"));
});

test("coal20 counts the saved total plus this run", () => {
  const s = newRunStats();
  trackEvents(s, Array.from({ length: 5 }, () => deliver({ order: "coal" })), game());
  assert.equal(s.coal, 5);
  assert.ok(!unlockedNow(s, saved([], 14)).includes("coal20"));
  assert.ok(unlockedNow(s, saved([], 15)).includes("coal20"));
});

test("nomiss: a stage ended with no miss or wrong gift", () => {
  const s = newRunStats();
  trackEvents(s, [mode("countdown"), { type: "miss", x: 0, y: 0 }, mode("transition")], game());
  assert.ok(!unlockedNow(s, saved()).includes("nomiss"));
  trackEvents(s, [mode("countdown", 1), { type: "wrong", want: "bear", got: "train", x: 0, y: 0 }, mode("transition", 1)], game());
  assert.ok(!unlockedNow(s, saved()).includes("nomiss"));
  trackEvents(s, [mode("countdown", 2), deliver(), mode("finale", 2)], game());
  assert.ok(unlockedNow(s, saved()).includes("nomiss"));
});

test("nocrow only with a clear and zero crow hits", () => {
  const s = newRunStats();
  trackEvents(s, [mode("result")], game({ cleared: true }));
  assert.ok(unlockedNow(s, saved()).includes("nocrow"));
  const hit = newRunStats();
  trackEvents(hit, [{ type: "crow-hit" }, mode("result")], game({ cleared: true }));
  assert.ok(!unlockedNow(hit, saved()).includes("nocrow"));
  const quit = newRunStats();
  trackEvents(quit, [mode("result")], game({ cleared: false }));
  assert.ok(!unlockedNow(quit, saved()).includes("nocrow"));
});

test("items4 needs all four kinds used", () => {
  const s = newRunStats();
  trackEvents(s, ["nose", "scarf", "magnet", "nose"].map((kind) => ({ type: "item-use", kind })), game());
  assert.ok(!unlockedNow(s, saved()).includes("items4"));
  trackEvents(s, [{ type: "item-use", kind: "drink" }], game());
  assert.ok(unlockedNow(s, saved()).includes("items4"));
});

test("clear needs game.cleared", () => {
  const s = newRunStats();
  trackEvents(s, [mode("result")], game());
  assert.ok(!unlockedNow(s, saved()).includes("clear"));
  trackEvents(s, [mode("result")], game({ cleared: true }));
  assert.ok(unlockedNow(s, saved()).includes("clear"));
});

test("boss follows RANKS' top min", () => {
  const top = RANKS.at(-1).min;
  const s = newRunStats();
  trackEvents(s, [], game({ score: { score: top - 1, streak: 0, maxStreak: 0 } }));
  assert.ok(!unlockedNow(s, saved()).includes("boss"));
  trackEvents(s, [], game({ score: { score: top, streak: 0, maxStreak: 0 } }));
  assert.ok(unlockedNow(s, saved()).includes("boss"));
});

test("an achievement already saved is never returned again", () => {
  const s = newRunStats();
  trackEvents(s, [deliver({ perfect: true })], game());
  assert.deepEqual(unlockedNow(s, saved(["first"])), ["perfect1"]);
});

test("ACHIEVEMENTS lists the ten in spec order with rewards", () => {
  assert.deepEqual(ACHIEVEMENTS.map((a) => a.id), ["first", "perfect1", "perfect10", "combo30", "coal20", "nomiss", "nocrow", "items4", "clear", "boss"]);
  const rewards = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a.reward]));
  assert.deepEqual(rewards.perfect10, { slot: "sleigh", id: "gold" });
  assert.deepEqual(rewards.combo30, { slot: "sleigh", id: "blue" });
  assert.deepEqual(rewards.coal20, { slot: "hat", id: "soot" });
  assert.deepEqual(rewards.nomiss, { slot: "sleigh", id: "green" });
  assert.deepEqual(rewards.nocrow, { slot: "hat", id: "antler" });
  assert.deepEqual(rewards.boss, { slot: "hat", id: "crown" });
  assert.equal(rewards.first, null);
  assert.equal(COAL_GOAL, 20);
});

test("COAL_MAX_PER_RUN equals the coal orders on seed 1225", () => {
  const n = STAGES.reduce((sum, st) => sum + buildCourse(st, COURSE_SEED).houses.filter((h) => h.order === "coal").length, 0);
  assert.equal(COAL_MAX_PER_RUN, n);
  assert.ok(n > 0);
});
