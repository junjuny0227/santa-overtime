import { test } from "node:test";
import assert from "node:assert/strict";
import { createView, ITEM_SLOT } from "../src/render/renderer.js";
import { ITEM_TINT } from "../src/render/sprites.js";
import { ITEM_DUR } from "../src/game/items.js";
import { createFxManager } from "../src/render/fx.js";
import { createGame, startGame, stepGame } from "../src/game/state.js";
import { STAGES } from "../src/game/stages.js";
import { newScore } from "../src/game/score.js";
import { createWorld, stepWorld, SLEIGH } from "../src/game/world.js";
import { buildCourse } from "../src/game/spawn.js";
import { VIEW_W, VIEW_H, GROUND_Y } from "../src/config.js";
import { HOUSE_KINDS } from "../src/game/houses.js";

// The crow "!" for a low flock, drawn at the right edge, with or without a house right under it.
function drawWarning(houses, y = 105) {
  const game = createGame(1225);
  const flock = { t: 1, y: 105, wave: 6, birds: [{ dx: 0, dy: 0, ph: 0 }] };
  game.world = createWorld(STAGES[2], { houses, crows: [flock], gusts: [], cocoas: [] }, newScore());
  game.world.crowWarn = [{ y, at: 1 }];
  game.world.sleigh.y = 20;
  game.mode = "play";
  game.stageIndex = 2;
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}

// The marker for a flock on lane 105: a 23x23 ring at (VIEW_W - 25, 94), and inside it the 7x13 "!" at (+8, +5): its
// fill in columns 2-4, rows 1-6 (stem) and 10-11 (dot).
const RX = VIEW_W - 25, RY = 94, BX = RX + 8, BY = RY + 5;
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb = (out, x, y) => [...out.slice((y * VIEW_W + x) * 4, (y * VIEW_W + x) * 4 + 3)];
// the "!" is the palest, hottest red (RED[5]), the ring a bright coral (RED[4]), the edges dark red (RED[0])
const pale = ([r, g, b]) => r >= 240 && g >= 130 && g <= 210 && b < g && r - g >= 40;
const coral = ([r, g, b]) => r >= 220 && g >= 60 && g < 130 && b < 120;
const darkRed = ([r, g, b]) => Math.max(r, g, b) < 130 && r > 2 * g && r > 2 * b; // RED[0] lifted by the glow
const sky = (c) => !pale(c) && !coral(c) && !darkRed(c);

test("the crow warning is a pale hot-red ! inside a coral ring with dark edges, the sky showing between them", () => {
  const out = drawWarning([]), at = (x, y) => rgb(out, x, y);
  for (const [from, to] of [[1, 6], [10, 11]])
    for (let y = BY + from; y <= BY + to; y++) for (let x = BX + 2; x <= BX + 4; x++) assert.ok(pale(at(x, y)), `! fill ${x},${y}: ${at(x, y)}`);
  for (const [x, y] of [[BX + 1, BY + 3], [BX + 5, BY + 3], [BX + 3, BY], [BX + 3, BY + 7], [BX + 3, BY + 9]]) assert.ok(darkRed(at(x, y)), `! outline ${x},${y}: ${at(x, y)}`);
  assert.ok(sky(at(BX + 3, BY + 8)), "a gap between stem and dot");
  // the ring at its four sides: the dark edge outside, red inside it, then sky
  for (const [ex, ey, rx, ry, gx, gy] of [
    [RX, RY + 11, RX + 1, RY + 11, RX + 4, RY + 11],
    [RX + 22, RY + 11, RX + 21, RY + 11, RX + 18, RY + 11],
    [RX + 11, RY, RX + 11, RY + 1, RX + 11, RY + 3],
    [RX + 11, RY + 22, RX + 11, RY + 21, RX + 11, RY + 19],
  ]) {
    assert.ok(darkRed(at(ex, ey)), `ring edge ${ex},${ey}: ${at(ex, ey)}`);
    assert.ok(coral(at(rx, ry)), `ring ${rx},${ry}: ${at(rx, ry)}`);
    assert.ok(sky(at(gx, gy)), `sky inside the ring ${gx},${gy}: ${at(gx, gy)}`);
  }
});

test("a crow warning for a high lane stays below the HUD band", () => {
  const out = drawWarning([], 10), at = (x, y) => rgb(out, x, y);
  assert.ok(darkRed(at(RX + 11, 22)), `ring top edge on row 22: ${at(RX + 11, 22)}`);
  for (let y = 28; y <= 33; y++) assert.ok(pale(at(BX + 3, y)), `stem ${y}: ${at(BX + 3, y)}`);
});

test("the crow warning is drawn at full strength over a house at the right edge", () => {
  const open = drawWarning([]), housed = drawWarning([{ x: 290, kind: 2, lit: false }]);
  // the "!" and the ring's left and right sides
  const marker = [];
  for (let y = BY; y < BY + 13; y++) for (let x = BX + 1; x <= BX + 5; x++) marker.push([x, y]);
  for (let y = RY + 8; y <= RY + 14; y++) marker.push([RX, y], [RX + 1, y], [RX + 2, y], [RX + 20, y], [RX + 21, y], [RX + 22, y]);
  for (const [x, y] of marker) {
    const i = (y * VIEW_W + x) * 4;
    assert.deepEqual([...housed.slice(i, i + 3)], [...open.slice(i, i + 3)], `pixel ${x},${y}`);
  }
});

test("crows aimed at the sleigh draw at any time in every stage", () => {
  for (const [i, stage] of STAGES.entries()) {
    const game = createGame(1225);
    game.world = createWorld(stage, { ...buildCourse(stage, 1225), houses: [] }, newScore());
    game.mode = "play";
    game.stageIndex = i;
    const view = createView(), fx = createFxManager(), out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
    for (let n = 0; n < stage.duration * 20; n++) {
      game.world.invuln = Infinity;
      stepWorld(game.world, 1 / 20, {});
      if (game.world.crows.length) assert.doesNotThrow(() => view.render(game, fx, game.world.t, out), `stage ${stage.id} at ${game.world.t.toFixed(2)} s`);
    }
  }
});

// A delivered house: a small red present with a white ribbon on the snow by its door, and nothing else changes.
function drawHouse(delivered, kind = 1) {
  const game = createGame(1225);
  const house = { x: 100, kind, lit: false };
  game.world = createWorld(STAGES[0], { houses: [house], crows: [], gusts: [], cocoas: [] }, newScore());
  game.world.sleigh.y = 20;
  if (delivered) game.world.delivered.add(house);
  game.mode = "play";
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}

test("a delivered house gets a small red present by its door, inside its own footprint near the ground", () => {
  for (const kind of [0, 1, 2]) {
    const a = drawHouse(false, kind), b = drawHouse(true, kind), diff = [];
    for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) diff.push([x, y]);
    assert.ok(diff.length >= 10 && diff.length <= 25, `kind ${kind}: ${diff.length} px changed`);
    for (const [x, y] of diff) assert.ok(x >= 100 && x < 100 + 48 && y >= 150 && y < 160, `kind ${kind}: changed ${x},${y}`);
    const cols = diff.map(([x, y]) => rgb(b, x, y));
    assert.ok(cols.some(([r, g, bl]) => r > 180 && g < 110 && bl < 110), `kind ${kind}: red box`);
    assert.ok(cols.some(([r, g, bl]) => Math.min(r, g, bl) > 220), `kind ${kind}: white ribbon`);
  }
});

test("while the red nose is on, every house is drawn lit, the way it scores", () => {
  const draw = (lit, nose) => {
    const game = createGame(1225);
    game.world = createWorld(STAGES[0], { houses: [{ x: 100, kind: 1, lit, order: "bear" }], crows: [], gusts: [], cocoas: [] }, newScore());
    game.world.sleigh.y = 20;
    game.world.effects.nose = nose;
    game.mode = "play";
    const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
    createView().render(game, createFxManager(), 0, out);
    return out;
  };
  // only the reindeer's nose glow (near the sleigh) may differ; the house area must match a lit house
  const litHouse = draw(true, 0), noseOn = draw(false, 4), dark = draw(false, 0);
  let same = 0, total = 0, changed = 0;
  for (let y = 100; y < VIEW_H; y++)
    for (let x = 90; x < 160; x++) {
      total++;
      if (rgb(litHouse, x, y).join() === rgb(noseOn, x, y).join()) same++;
      if (rgb(dark, x, y).join() !== rgb(noseOn, x, y).join()) changed++;
    }
  assert.equal(same, total, `${total - same} px differ from a lit house`);
  assert.ok(changed > 20, `the house looks lit: ${changed} px changed`);
});

test("a house that took a wrong gift gets no present by its door, and no bubble", () => {
  for (const kind of [0, 1, 2]) {
    const draw = (delivered, wrong) => {
      const game = createGame(1225);
      const house = { x: 100, kind, lit: false, order: "bear" };
      game.world = createWorld(STAGES[0], { houses: [house], crows: [], gusts: [], cocoas: [] }, newScore());
      game.world.sleigh.y = 20;
      if (delivered) game.world.delivered.add(house);
      if (wrong) game.world.wrong.add(house);
      game.mode = "play";
      const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
      createView().render(game, createFxManager(), 0, out);
      return out;
    };
    const right = draw(true, false), wrong = draw(true, true), open = draw(false, false);
    const near = (a, b) => {
      let n = 0;
      for (let y = 150; y < 160; y++) for (let x = 100; x < 148; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) n++;
      return n;
    };
    assert.ok(near(right, open) >= 10, `kind ${kind}: a right delivery leaves a present`);
    assert.equal(near(wrong, open), 0, `kind ${kind}: no present for a wrong gift`);
    // the bubble is gone all the same
    const sky = (a, b) => {
      let n = 0;
      for (let y = 0; y < 150; y++) for (let x = 100; x < 148; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) n++;
      return n;
    };
    assert.equal(sky(wrong, right), 0, `kind ${kind}: same as a delivered house above the ground`);
  }
});

// ---- items: the HUD slot, the effect bars and the pickups
function itemFrame(setup) {
  const game = createGame(1225);
  startGame(game);
  stepGame(game, 3.2);
  game.world.sleigh.y = 60;
  game.world.items = [];
  setup(game);
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}
const diffs = (a, b, x0 = 0, y0 = 0, x1 = VIEW_W, y1 = VIEW_H) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) n++;
  return n;
};
const inSlot = (x, y) => x >= ITEM_SLOT.x && x < ITEM_SLOT.x + ITEM_SLOT.w && y >= ITEM_SLOT.y && y < ITEM_SLOT.y + ITEM_SLOT.h;

test("the held item shows in the HUD slot, right of the hearts, and nowhere else", () => {
  const none = itemFrame(() => {}), held = itemFrame((g) => (g.score.item = "nose"));
  assert.ok(ITEM_SLOT.x >= 5 + 3 * 9, "clear of the hearts");
  let inside = 0, outside = 0;
  for (let y = 0; y < VIEW_H; y++)
    for (let x = 0; x < VIEW_W; x++) if (rgb(none, x, y).join() !== rgb(held, x, y).join()) inSlot(x, y) ? inside++ : outside++;
  assert.ok(inside > 10, `slot changed ${inside}`);
  assert.equal(outside, 0);
});

test("a pickup on screen is drawn at its position, and half see-through while the slot is full", () => {
  const spot = (g) => g.world.items.push({ x: 150, y: 60, kind: "magnet" });
  const none = itemFrame(() => {}), free = itemFrame(spot), full = itemFrame((g) => (spot(g), (g.score.item = "scarf")));
  const slotOnly = itemFrame((g) => (g.score.item = "scarf"));
  assert.ok(diffs(none, free, 150, 60, 158, 68) > 20, "drawn");
  assert.ok(diffs(free, full, 150, 60, 158, 68) > 5, "see-through when full");
  assert.ok(diffs(slotOnly, full, 150, 60, 158, 68) > 20, "still drawn when full");
});

test("an active effect draws a bar under the slot, filled in proportion to the time left", () => {
  const barY = ITEM_SLOT.y + ITEM_SLOT.h + 2, color = hexRgb(ITEM_TINT.drink[4]);
  // the frame's light pass shifts a channel a little, so match by closeness
  const near = (c) => c.every((v, i) => Math.abs(v - color[i]) < 32);
  const width = (left) => {
    const out = itemFrame((g) => (g.world.effects.drink = left));
    let n = 0;
    for (let x = ITEM_SLOT.x + 4; x < ITEM_SLOT.x + ITEM_SLOT.w; x++) if (near(rgb(out, x, barY))) n++;
    return n;
  };
  assert.equal(width(0), 0);
  assert.equal(width(ITEM_DUR.drink), ITEM_SLOT.w - 4);
  assert.equal(width(ITEM_DUR.drink / 2), (ITEM_SLOT.w - 4) / 2);
});

test("each running effect has a mark at the left of its bar, and the rows stack downward", () => {
  const none = itemFrame(() => {});
  const both = itemFrame((g) => ((g.world.effects.nose = 4), (g.world.effects.magnet = 3)));
  const top = ITEM_SLOT.y + ITEM_SLOT.h + 1;
  assert.ok(diffs(none, both, ITEM_SLOT.x, top, ITEM_SLOT.x + 3, top + 3) >= 5, "first mark");
  assert.ok(diffs(none, both, ITEM_SLOT.x, top + 4, ITEM_SLOT.x + 3, top + 7) >= 5, "second mark");
  assert.equal(diffs(none, both, ITEM_SLOT.x, top + 8, ITEM_SLOT.x + ITEM_SLOT.w, top + 11), 0, "no third row");
});

// ---- gifts by kind: the order bubble over a chimney, the gift held on the sleigh, the falling gift
function giftFrame(setup) {
  const game = createGame(1225);
  game.world = createWorld(STAGES[0], { houses: [], crows: [], gusts: [], cocoas: [] }, newScore());
  game.world.sleigh.y = 60;
  game.mode = "play";
  setup(game);
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}
const changed = (a, b) => {
  const out = [];
  for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) out.push([x, y]);
  return out;
};

test("an undelivered house on screen shows its order over the chimney; a delivered one does not", () => {
  for (const kind of [0, 1, 2]) {
    const { h, cx } = HOUSE_KINDS[kind], chimneyX = 150 + cx, chimneyTop = GROUND_Y - h - 10;
    const draw = (order, delivered) =>
      giftFrame((g) => {
        const house = { x: 150, kind, lit: false, order };
        g.world.course.houses.push(house);
        if (delivered) g.world.delivered.add(house);
      });
    const bear = draw("bear", false), coal = draw("coal", false), done = draw("bear", true);
    // the bubble sits right above the chimney, never over its opening
    const bubble = changed(done, bear).filter(([, y]) => y < GROUND_Y - 12);
    assert.ok(bubble.length >= 40, `kind ${kind}: bubble ${bubble.length} px`);
    for (const [x, y] of bubble) assert.ok(x >= chimneyX - 2 && x < chimneyX + 10 && y >= chimneyTop - 12 && y < chimneyTop, `kind ${kind}: ${x},${y}`);
    // white on all three night skies: it has near-white pixels
    assert.ok(bubble.some(([x, y]) => Math.min(...rgb(bear, x, y)) > 220), `kind ${kind}: white`);
    // the icon inside follows the order
    assert.ok(changed(bear, coal).length >= 8, `kind ${kind}: bear and coal differ`);
  }
});

test("the held gift is drawn by the sleigh and changes with Q", () => {
  const bear = giftFrame((g) => (g.score.held = "bear"));
  const train = giftFrame((g) => (g.score.held = "train"));
  const coal = giftFrame((g) => (g.score.held = "coal"));
  const x0 = SLEIGH.x + 2, y0 = 60 - 6;
  for (const [a, b] of [[bear, train], [train, coal], [bear, coal]]) {
    const d = changed(a, b);
    assert.ok(d.length >= 8, `${d.length} px differ`);
    // the 6 x 6 icon and its 1 px rim
    for (const [x, y] of d) assert.ok(x >= x0 - 1 && x <= x0 + 6 && y >= y0 - 1 && y <= y0 + 6, `changed ${x},${y}`);
  }
});

test("a falling gift is drawn by its kind", () => {
  const at = (kind) => giftFrame((g) => g.world.gifts.push({ x: 150, y: 80, vy: 0, vx: 0, y0: 80, kind }));
  const none = giftFrame(() => {}), bear = at("bear"), train = at("train"), coal = at("coal");
  for (const k of [bear, train, coal]) assert.ok(changed(none, k).length >= 20, "drawn");
  for (const [a, b] of [[bear, train], [train, coal], [bear, coal]]) {
    const d = changed(a, b);
    assert.ok(d.length >= 8, `${d.length} px differ`);
    for (const [x, y] of d) assert.ok(x >= 150 && x < 156 && y >= 80 && y < 86, `changed ${x},${y}`);
  }
});

test("the held gift has a light 1 px rim, so even coal reads on the darkest (aurora) sky", () => {
  const game = createGame(1225);
  game.world = createWorld(STAGES[2], { houses: [], crows: [], gusts: [], cocoas: [] }, newScore());
  game.world.sleigh.y = 60;
  game.stageIndex = 2;
  game.mode = "play";
  game.score.held = "coal";
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  const x0 = SLEIGH.x + 2, y0 = 60 - 6;
  // coal's art: row 2 starts at column 0, row 0 at column 1; the cells just outside them are rim
  for (const [x, y] of [[x0 - 1, y0 + 2], [x0 + 1, y0 - 1], [x0 + 6, y0 + 3]]) {
    const c = rgb(out, x, y);
    assert.ok(Math.min(...c) >= 140, `rim ${x},${y}: ${c}`);
  }
});

// ---- the look: sleigh color and hat (game.look; none means the default)
function lookFrame(look) {
  return giftFrame((g) => {
    g.score.held = null;
    if (look) g.look = look;
  });
}
// the sleigh at y = 60 is drawn from top = 58: the hull is frame rows 10-14 (its back curl at row 10, col 0), the
// hat area frame rows 1-5 over the head
const SX = SLEIGH.x, STOP = 60 - 2;

test("the sleigh color changes the hull, not Santa's coat", () => {
  const plain = lookFrame(null), red = lookFrame({ sleigh: "red", hat: "santa" });
  assert.equal(changed(plain, red).length, 0, "no look draws the default");
  const colors = ["green", "blue", "gold"].map((sleigh) => lookFrame({ sleigh, hat: "santa" }));
  for (const other of colors) {
    const d = changed(red, other);
    assert.ok(d.length >= 48, `${d.length} hull px change`);
    for (const [x, y] of d) assert.ok(x >= SX && x < SX + 19 && y >= STOP + 10 && y <= STOP + 14, `changed ${x},${y} outside the hull`);
  }
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) assert.ok(changed(colors[a], colors[b]).length >= 48, `colors ${a} and ${b} differ`);
});

test("each hat draws differently", () => {
  const hats = ["santa", "antler", "soot", "crown"].map((hat) => lookFrame({ sleigh: "red", hat }));
  for (let i = 0; i < hats.length; i++)
    for (let j = i + 1; j < hats.length; j++) {
      const d = changed(hats[i], hats[j]);
      assert.ok(d.length >= 8, `hats ${i} and ${j}: ${d.length} px differ`);
      for (const [x, y] of d) assert.ok(x >= SX && x < SX + 19 && y >= STOP && y <= STOP + 5, `changed ${x},${y} outside the hat area`);
    }
});
