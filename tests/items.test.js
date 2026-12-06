import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore, multiplier } from "../src/game/score.js";
import { STAGES } from "../src/game/stages.js";
import { HOUSE_KINDS, chimneyRect } from "../src/game/houses.js";
import { ITEM_KINDS, ITEM_DUR, DRINK_SPEED, DRINK_COOLDOWN, buildItems, MAGNET, magnetTarget } from "../src/game/items.js";
import { SLEIGH, INVULN, createWorld, stepWorld } from "../src/game/world.js";
import { VIEW_W } from "../src/config.js";
import { createGame, startGame, stepGame } from "../src/game/state.js";

const DT = 1 / 60;
const STAGE = { id: 9, duration: 99, scroll: 40 };
const NONE = { up: false, down: false, throw: null, use: false };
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
    if (items.length >= 4) assert.deepEqual([...new Set(items.map((it) => it.kind))].sort(), [...ITEM_KINDS].sort(), `stage ${s.id} mix`);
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
  // the "- 1" puts the chimney centre 3 px off the gift (just past PERFECT_PX), so this drop is not perfect and keeps its plain point table
  w.course.houses.push({ x: STAGE.scroll * T + SLEIGH.x + 12 + 3 - 1 - HOUSE_KINDS[kind].cx, kind, lit: false, order: "bear" });
  stepWorld(w, DT, { ...NONE, throw: "bear" });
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
  const drop = { ...NONE, throw: "bear" };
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

// a still world (no scroll) with one house whose chimney centre is `off` px right of where a gift is dropped
const GIFT_CX = SLEIGH.x + 12 + 3;
function stillWorld(off, magnet, scroll = 0) {
  const house = { x: GIFT_CX + off - HOUSE_KINDS[0].cx - 4, kind: 0, lit: false, order: "bear" };
  const score = newScore();
  const w = createWorld({ ...STAGE, scroll }, { ...emptyCourse(), houses: [house] }, score);
  w.effects.magnet = magnet;
  return { w, house, score };
}
const dropOnce = { ...NONE, throw: "bear" };

test("magnet steers a gift into a chimney it would miss", () => {
  const on = stillWorld(20, 6);
  stepWorld(on.w, DT, dropOnce);
  const ev = run(on.w, 2);
  assert.equal(types(ev, "deliver").length, 1);
  assert.equal(types(ev, "miss").length, 0);

  const off = stillWorld(20, 0);
  stepWorld(off.w, DT, dropOnce);
  const ev2 = run(off.w, 2);
  assert.equal(types(ev2, "deliver").length, 0);
  assert.equal(types(ev2, "miss").length, 1);
});

test("drink adds one to the combo multiplier, past the x5 cap", () => {
  const deliver = (drink) => {
    const { w, score } = stillWorld(0, 0);
    w.effects.drink = drink;
    score.streak = 12; // x5
    stepWorld(w, DT, dropOnce);
    return types(run(w, 2), "deliver")[0];
  };
  const on = deliver(8), off = deliver(0);
  assert.equal(off.mult, 5);
  assert.equal(on.mult, 6);
  assert.equal(on.points, Math.round((off.points * 6) / 5));
});

test("during the drink a miss keeps the combo", () => {
  const miss = (drink) => {
    const { w, score } = stillWorld(80, 0);
    w.effects.drink = drink;
    score.streak = 12;
    stepWorld(w, DT, dropOnce);
    assert.equal(types(run(w, 2), "miss").length, 1);
    return score.streak;
  };
  assert.equal(miss(8), 12);
  assert.ok(miss(0) < 12);
});

test("magnet ignores delivered houses and far ones", () => {
  const done = stillWorld(20, 6);
  done.w.delivered.add(done.house);
  const gift = { x: SLEIGH.x + 12, y: 60, vy: 0, vx: 0, y0: 60, kind: "bear" };
  assert.equal(magnetTarget(done.w, gift), null);
  done.w.gifts.push(gift);
  stepWorld(done.w, DT, NONE);
  assert.equal(gift.vx, 0);

  const far = stillWorld(MAGNET.reach + 12, 6);
  assert.equal(magnetTarget(far.w, { x: SLEIGH.x + 12, y: 60, vy: 0, vx: 0, y0: 60, kind: "bear" }), null);
  const near = stillWorld(20, 6);
  assert.equal(magnetTarget(near.w, { x: SLEIGH.x + 12, y: 60, vy: 0, vx: 0, y0: 60, kind: "bear" }), near.house);
});

test("magnet steers a gift into a scrolling chimney at every real stage speed", () => {
  for (const { scroll } of STAGES) {
    // the chimney drifts about scroll/2 px left during the fall, so this one lands 20 px left of the gift
    const drop = (magnet) => {
      const { w } = stillWorld(scroll / 2 - 20, magnet, scroll);
      stepWorld(w, DT, dropOnce);
      return types(run(w, 2.5), "deliver").length;
    };
    assert.equal(drop(6), 1, `magnet on, scroll ${scroll}`);
    assert.equal(drop(0), 0, `magnet off, scroll ${scroll}`);
  }
});

test("magnet leaves a gift aimed to meet a scrolling chimney alone", () => {
  for (const { scroll } of STAGES) {
    // the chimney drifts scroll * T left during a straight fall, so it arrives centred under the gift
    // (counted in frames, as the game integrates the fall)
    const top = chimneyRect({ kind: 0 }, 0).y;
    let n = 0, y = SLEIGH.minY + 12 + 6, vy = 0;
    while (y < top) { vy += 220 * DT; y += vy * DT; n++; }
    const T = n * DT;
    for (const magnet of [6, 0]) {
      const { w } = stillWorld(0, magnet, scroll);
      w.sleigh.y = SLEIGH.minY;
      w.course.houses[0].x += scroll * T;
      stepWorld(w, DT, dropOnce);
      let maxVx = 0;
      const ev = [];
      for (let i = 0; i < 150; i++) {
        ev.push(...stepWorld(w, DT, NONE));
        for (const g of w.gifts) maxVx = Math.max(maxVx, Math.abs(g.vx));
      }
      assert.equal(types(ev, "deliver").length, 1, `scroll ${scroll} magnet ${magnet}`);
      assert.ok(maxVx < 1, `vx ${maxVx} at scroll ${scroll}`);
    }
  }
});

test("magnet never sends a gift off screen and caps its steering speed", () => {
  const { w } = stillWorld(MAGNET.reach - 2, 6);
  w.gifts.push({ x: 0, y: 20, vy: 0, vx: 0, y0: 20 });
  w.gifts.push({ x: VIEW_W - 6, y: 20, vy: 0, vx: 0, y0: 20 });
  w.gifts.push({ x: SLEIGH.x + 12, y: 20, vy: 0, vx: 0, y0: 20 });
  for (let i = 0; i < 120; i++) {
    stepWorld(w, DT, NONE);
    for (const g of w.gifts) {
      assert.ok(Math.abs(g.vx) <= MAGNET.maxVx + 1e-9, `vx ${g.vx}`);
      assert.ok(g.x >= 0 && g.x <= VIEW_W, `x ${g.x}`);
    }
  }
});

test("after the magnet ends a gift keeps its sideways speed", () => {
  const { w } = stillWorld(30, 0.05);
  const gift = { x: SLEIGH.x + 12, y: 20, vy: 0, vx: 0, y0: 20, kind: "bear" };
  w.gifts.push(gift);
  run(w, 0.1);
  assert.equal(w.effects.magnet, 0);
  assert.notEqual(gift.vx, 0);
  const vx = gift.vx;
  const x = gift.x;
  stepWorld(w, DT, NONE);
  assert.equal(gift.vx, vx);
  assert.ok(Math.abs(gift.x - (x + vx * DT)) < 1e-9);
});

test("effects end with the stage, silently", () => {
  const score = newScore();
  const w = createWorld({ ...STAGE, duration: 1 }, emptyCourse(), score);
  w.effects.nose = 8;
  w.effects.magnet = 8;
  const ev = run(w, 1.2);
  assert.equal(w.done, true);
  assert.deepEqual(w.effects, { nose: 0, scarf: 0, magnet: 0, drink: 0 });
  assert.equal(types(ev, "item-end").length, 0);
});

test("magnet only pulls toward a house that ordered the gift's kind", () => {
  // coal-order house 10 px right of the drop, bear-order house 30 px right
  const mk = (bearOff) => {
    const near = stillWorld(10, 6).house;
    near.order = "coal";
    const far = stillWorld(bearOff, 6).house;
    far.order = "bear";
    const w = createWorld({ ...STAGE, scroll: 0 }, { ...emptyCourse(), houses: [near, far] }, newScore());
    w.effects.magnet = 6;
    return { w, near, far };
  };
  const gift = (kind) => ({ x: SLEIGH.x + 12, y: 60, vy: 0, vx: 0, y0: 60, kind });
  const a = mk(30);
  assert.equal(magnetTarget(a.w, gift("bear")), a.far);
  assert.equal(magnetTarget(a.w, gift("coal")), a.near);
  assert.equal(magnetTarget(a.w, gift("train")), null);
  const b = mk(MAGNET.reach + 12); // the bear house is out of range: no pull at all
  assert.equal(magnetTarget(b.w, gift("bear")), null);
  const g = gift("bear");
  b.w.gifts.push(g);
  stepWorld(b.w, DT, NONE);
  assert.equal(g.vx, 0);
  assert.notEqual(g.steered, true);
});
