import { test } from "node:test";
import assert from "node:assert/strict";
import { loadBest, saveBest, serverBest, judgeRun, bestAfterSubmit } from "../src/game/best.js";

const fake = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const broken = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

test("saveBest keeps the highest score and flags new bests", () => {
  const s = fake();
  assert.equal(loadBest(s), 0);
  assert.deepEqual(saveBest(s, 500), { best: 500, isNewBest: true });
  assert.deepEqual(saveBest(s, 300), { best: 500, isNewBest: false });
  assert.deepEqual(saveBest(s, 900), { best: 900, isNewBest: true });
  assert.equal(loadBest(s), 900);
});

test("a first run scoring 0 is not a new best", () => {
  assert.deepEqual(saveBest(fake(), 0), { best: 0, isNewBest: false });
});

test("blocked or missing storage never throws", () => {
  assert.equal(loadBest(broken), 0);
  assert.equal(loadBest(null), 0);
  assert.deepEqual(saveBest(broken, 700), { best: 700, isNewBest: true });
  assert.doesNotThrow(() => saveBest(null, 10));
});

test("a known best (kept in memory) counts when storage is blocked", () => {
  assert.deepEqual(saveBest(broken, 700, 0), { best: 700, isNewBest: true });
  assert.deepEqual(saveBest(broken, 500, 700), { best: 700, isNewBest: false });
  assert.deepEqual(saveBest(broken, 900, 700), { best: 900, isNewBest: true });
});

test("the higher of stored and known best wins", () => {
  const s = fake();
  saveBest(s, 800);
  assert.deepEqual(saveBest(s, 600, 300), { best: 800, isNewBest: false });
});

test("serverBest: me()'s best (null before the first score) is the player's best, never this browser's", () => {
  assert.equal(serverBest({ best: 80000 }), 80000);
  assert.equal(serverBest({ best: null }), 0);
  for (const junk of [undefined, null, {}, { best: "9" }, { best: -1 }, { best: NaN }]) assert.equal(serverBest(junk), 0, JSON.stringify(junk));
});

test("judgeRun: 신기록 only above the best held for this player", () => {
  assert.deepEqual(judgeRun(80000, 5000), { best: 80000, isNewBest: false });
  assert.deepEqual(judgeRun(80000, 90000), { best: 90000, isNewBest: true });
  assert.deepEqual(judgeRun(0, 0), { best: 0, isNewBest: false });
  assert.deepEqual(judgeRun(0, 10), { best: 10, isNewBest: true });
});

test("bestAfterSubmit: the server's best when the submit says one, else max(best, score)", () => {
  assert.equal(bestAfterSubmit(5000, 3000, { status: "ok", best: 7000, rank: 2 }), 7000);
  assert.equal(bestAfterSubmit(5000, 3000, { status: "ok" }), 5000);
  assert.equal(bestAfterSubmit(5000, 6000, { status: "error" }), 6000);
  assert.equal(bestAfterSubmit(5000, 6000, { status: "too_fast" }), 6000);
});
