import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore } from "../src/game/score.js";
import { HOUSE_KINDS } from "../src/game/houses.js";
import { SLEIGH, GIFT_COOLDOWN, ICICLE_G, GUST_WARN, createWorld, stepWorld, screenX } from "../src/game/world.js";

const DT = 1 / 60;
const STAGE = { id: 9, duration: 5, scroll: 40 };
const NONE = { up: false, down: false, drop: false };
const emptyCourse = () => ({ houses: [], icicles: [], gusts: [], cocoas: [] });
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

test("a gift landing in a chimney delivers 100 points", () => {
  // Free fall from y=28 (sleigh y 16): gift bottom reaches chimney top (116) at d = 82.
  const { w, score } = make();
  w.sleigh.y = SLEIGH.minY;
  const kind = 0;
  const T = Math.sqrt((2 * (116 - 6 - (SLEIGH.minY + 12))) / 220);
  const chimneyCenterX = SLEIGH.x + 12 + 3;
  const x = STAGE.scroll * T + chimneyCenterX - 4 - HOUSE_KINDS[kind].cx;
  w.course.houses.push({ x, kind, lit: false });
  stepWorld(w, DT, { ...NONE, drop: true });
  const events = run(w, 2);
  const delivers = events.filter((e) => e.type === "deliver");
  assert.equal(delivers.length, 1);
  assert.equal(delivers[0].points, 100);
  assert.equal(delivers[0].lit, false);
  assert.equal(events.filter((e) => e.type === "miss").length, 0);
  assert.equal(score.delivered, 1);
  assert.equal(w.gifts.length, 0);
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

test("an icicle hit costs a heart, with invulnerability for 1.5 s", () => {
  // both spawn so the scroll carries them onto the sleigh as they reach its height
  const x = SLEIGH.x + 12 + STAGE.scroll * Math.sqrt((2 * (60 + SLEIGH.hit.dy)) / ICICLE_G);
  const { w, score } = make({ ...emptyCourse(), icicles: [{ t: 0, x }, { t: 0.3, x }] });
  const events = run(w, 3);
  assert.equal(events.filter((e) => e.type === "hit").length, 1);
  assert.equal(score.hearts, 2);
  assert.equal(events.filter((e) => e.type === "icicle-land").length, 1);
});

test("icicles scroll with the world: one spawned ahead falls into the sleigh", () => {
  // Spawned at y = -14 (bottom 0), its bottom meets the hit box top (sleigh y 60 + dy 3) after falling 63 px.
  const T = Math.sqrt((2 * (60 + SLEIGH.hit.dy)) / ICICLE_G);
  const x = SLEIGH.x + 12 + STAGE.scroll * T;
  assert.ok(x > SLEIGH.x + SLEIGH.hit.dx + SLEIGH.hit.w, "starts clear of the sleigh");
  const { w, score } = make({ ...emptyCourse(), icicles: [{ t: 0, x }] });
  const events = run(w, 3);
  assert.equal(events.filter((e) => e.type === "hit").length, 1);
  assert.equal(score.hearts, 2);
});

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
