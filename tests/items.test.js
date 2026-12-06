import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore, multiplier } from "../src/game/score.js";
import { STAGES } from "../src/game/stages.js";
import { HOUSE_KINDS, chimneyRect } from "../src/game/houses.js";
import { ITEM_KINDS, ITEM_DUR, DRINK_SPEED, DRINK_COOLDOWN, buildItems } from "../src/game/items.js";
import { SLEIGH, INVULN, createWorld, stepWorld } from "../src/game/world.js";
import { createGame, startGame, stepGame } from "../src/game/state.js";

const DT = 1 / 60;
const STAGE = { id: 9, duration: 99, scroll: 40 };
const NONE = { up: false, down: false, drop: false, use: false };
const emptyCourse = () => ({ houses: [], crows: [], gusts: [], cocoas: [] });
const make = (course = emptyCourse()) => {
  const score = newScore();
  return { w: createWorld(STAGE, course, score), score };
};
function run(w, seconds, actions = NONE) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...stepWorld(w, DT, actions));
  return events;
}
const types = (events, type) => events.filter((e) => e.type === type);
// a pickup right on the sleigh
const onSleigh = (w, kind) => ({ x: SLEIGH.x + 8, y: w.sleigh.y + 4, kind });

test("buildItems is seeded and stays in the rules", () => {
  const kinds = new Set();
  for (const s of STAGES) {
    const items = buildItems(s, 1225);
    assert.deepEqual(items, buildItems(s, 1225));
    assert.ok(items.length >= 3 && items.length <= 7, `${items.length} items`);
    items.forEach((it, i) => {
      assert.ok(it.t >= 8 && it.t <= s.duration - 6, `t ${it.t}`);
      assert.ok(it.y >= 24 && it.y <= 100, `y ${it.y}`);
      if (i) assert.notEqual(it.kind, items[i - 1].kind);
      kinds.add(it.kind);
    });
  }
  assert.deepEqual([...kinds].sort(), [...ITEM_KINDS].sort());
});

test("an item is taken only into an empty slot", () => {
  let { w, score } = make();
  w.items = [onSleigh(w, "nose")];
  const ev = stepWorld(w, DT, NONE);
  assert.equal(score.item, "nose");
  assert.equal(types(ev, "item-pick").length, 1);
  assert.equal(ev.find((e) => e.type === "item-pick").kind, "nose");
  assert.equal(w.items.length, 0);

  ({ w, score } = make());
  score.item = "scarf";
  w.items = [onSleigh(w, "nose")];
  const ev2 = stepWorld(w, DT, NONE);
  assert.equal(score.item, "scarf");
  assert.equal(w.items.length, 1);
  assert.equal(types(ev2, "item-pick").length, 0);
});

test("a course item spawns at the right edge when its time comes", () => {
  const course = { ...emptyCourse(), items: [{ t: 1, y: 50, kind: "drink" }] };
  const { w } = make(course);
  run(w, 0.9);
  assert.equal(w.items.length, 0);
  run(w, 0.2);
  assert.equal(w.items.length, 1);
  assert.equal(w.items[0].kind, "drink");
  assert.equal(w.items[0].y, 50);
});

test("use with an empty slot does nothing", () => {
  const { w } = make();
  const ev = stepWorld(w, DT, { ...NONE, use: true });
  assert.equal(types(ev, "item-use").length, 0);
  assert.deepEqual(w.effects, { nose: 0, scarf: 0, magnet: 0, drink: 0 });
});

test("use starts the effect, empties the slot, same kind restarts", () => {
  const { w, score } = make();
  score.item = "nose";
  const ev = stepWorld(w, DT, { ...NONE, use: true });
  assert.equal(w.effects.nose, ITEM_DUR.nose);
  assert.equal(score.item, null);
  assert.deepEqual(types(ev, "item-use").map((e) => e.kind), ["nose"]);
  run(w, 3);
  assert.ok(w.effects.nose < 5.1 && w.effects.nose > 4.9);
  score.item = "nose";
  stepWorld(w, 0, { ...NONE, use: true });
  assert.equal(w.effects.nose, 8);
  const ends = run(w, 8.2).filter((e) => e.type === "item-end");
  assert.deepEqual(ends.map((e) => e.kind), ["nose"]);
  assert.equal(w.effects.nose, 0);
});

test("nose makes every delivery lit", () => {
  const { w, score } = make();
  w.effects.nose = 8;
  score.streak = 3;
  const mult = multiplier(score.streak);
  const y = SLEIGH.minY;
  w.sleigh.y = y;
  const kind = 0, top = chimneyRect({ kind }, 0).y, fall = top - (y + 12 + 6);
  const T = Math.sqrt((2 * fall) / 220);
  w.course.houses.push({ x: STAGE.scroll * T + SLEIGH.x + 12 + 3 - 4 - HOUSE_KINDS[kind].cx, kind, lit: false });
  stepWorld(w, DT, { ...NONE, drop: true });
  const [d] = types(run(w, 2), "deliver");
  assert.equal(d.lit, true);
  assert.equal(d.points, Math.round(100 * 1.5 * mult * 1.5));
});

test("drink speeds the sleigh and the drops", () => {
  const { w } = make();
  w.sleigh.y = 60;
  w.effects.drink = 8;
  run(w, 0.1, { ...NONE, up: true });
  assert.ok(Math.abs(60 - w.sleigh.y - DRINK_SPEED * 0.1) < 1e-6, `moved ${60 - w.sleigh.y}`);

  const { w: w2 } = make();
  w2.effects.drink = 8;
  const drop = { ...NONE, drop: true };
  stepWorld(w2, DT, drop);
  run(w2, DRINK_COOLDOWN + 0.01); // a hair over, so float drift cannot matter; still well under GIFT_COOLDOWN
  stepWorld(w2, DT, drop);
  assert.equal(w2.gifts.length, 2);
});

test("scarf blocks one crow hit", () => {
  const { w, score } = make();
  w.effects.scarf = 10;
  score.streak = 4;
  const lane = w.sleigh.y + 8;
  w.crows.push({ x: 80, y: lane, lane, amp: 0, ph: 0 }, { x: 82, y: lane, lane, amp: 0, ph: 0 });
  const ev = stepWorld(w, DT, NONE);
  assert.equal(score.hearts, 3);
  assert.equal(score.streak, 4);
  assert.equal(types(ev, "scarf-block").length, 1);
  assert.equal(types(ev, "crow-hit").length, 0);
  assert.equal(w.effects.scarf, 0);
  assert.equal(w.invuln, INVULN);
});

test("the slot survives a stage, a new run clears it", () => {
  const g = createGame(1225);
  startGame(g);
  while (g.mode !== "play") stepGame(g, DT);
  g.score.item = "magnet";
  g.world.t = STAGES[0].duration;
  stepGame(g, DT);
  assert.equal(g.mode, "transition");
  while (g.mode !== "countdown") stepGame(g, DT);
  assert.equal(g.stageIndex, 1);
  assert.equal(g.score.item, "magnet");
  startGame(g);
  assert.equal(g.score.item, null);
});
