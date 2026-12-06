import { test } from "node:test";
import assert from "node:assert/strict";
import { createFrame, createFx, hex } from "../vendor/pixelfx/core/index.js";
import * as pop from "../src/render/bonus-pop.js";
import * as label from "../src/render/bonus-label.js";
import { createFxManager, SHAKE } from "../src/render/fx.js";
import { CROW_FRAMES } from "../src/render/sprites.js";
import { CROW } from "../src/game/world.js";
import { XMAS } from "../src/render/palette.js";
const { ICE } = label;

test("a deliver event starts one effect", () => {
  const fxm = createFxManager();
  fxm.handle([{ type: "deliver", x: 100, y: 100, lit: false, points: 100 }]);
  assert.equal(fxm.count(), 1);
});

test("one-shot effects are gone after 5 s", () => {
  const fxm = createFxManager();
  fxm.handle([{ type: "deliver", x: 100, y: 100, lit: false, points: 100 }]);
  fxm.update(5);
  assert.equal(fxm.count(), 0);
});

test("the background loop does not count", () => {
  const fxm = createFxManager();
  fxm.setBackground("snow");
  assert.equal(fxm.count(), 0);
  fxm.update(1);
  assert.equal(fxm.count(), 0);
});

test("a crow hit starts one feather burst and asks for a shake", () => {
  const fxm = createFxManager();
  assert.equal(fxm.handle([{ type: "crow-hit", x: 70, y: 60 }]), SHAKE);
  assert.equal(fxm.count(), 1);
  fxm.update(2);
  assert.equal(fxm.count(), 0);
});

test("the feather burst is deterministic and stays below the HUD", () => {
  const draw = () => {
    const fxm = createFxManager();
    fxm.handle([{ type: "crow-hit", x: 70, y: 24 }]);
    fxm.update(0.25);
    const frame = createFrame(320, 180);
    fxm.draw(frame, "front");
    return frame;
  };
  const a = draw(), b = draw();
  assert.deepEqual(a.color, b.color);
  assert.ok(a.color.some((c) => c !== 0), "feathers drawn");
  assert.ok(a.color.subarray(0, 22 * 320).every((c) => c === 0), "nothing above y 22");
});

test("a crow at the top of its band draws no pixel in the HUD band", () => {
  // drawn centered: its top row lands at round(y - rows / 2)
  for (const art of CROW_FRAMES) assert.ok(Math.round(CROW.top - art.length / 2) >= 22, `top row at ${Math.round(CROW.top - art.length / 2)}`);
});

// ---- lit-chimney bonus: a small firework and a floating x1.5
const deliver = (lit, y = 100) => ({ type: "deliver", x: 100, y, lit, points: 150 });
const drawn = (fxm, layers = ["back", "front"]) => {
  const frame = createFrame(320, 180);
  for (const l of layers) fxm.draw(frame, l);
  return frame;
};

test("a lit delivery adds a firework and an x1.5 label to the collect burst", () => {
  const fxm = createFxManager();
  fxm.handle([deliver(true)]);
  assert.equal(fxm.count(), 3);
});

test("a normal delivery stays a lone collect burst", () => {
  const fxm = createFxManager();
  fxm.handle([deliver(false)]);
  assert.equal(fxm.count(), 1);
  fxm.update(0.2);
  assert.equal(fxm.count(), 1);
});

test("the bonus label lives about 0.8 s, then everything is gone", () => {
  const fxm = createFxManager();
  fxm.handle([deliver(true)]);
  fxm.update(0.6);
  assert.ok(fxm.count() >= 1);
  fxm.update(5);
  assert.equal(fxm.count(), 0);
  assert.ok(label.meta.duration >= 0.7 && label.meta.duration <= 0.9, `duration ${label.meta.duration}`);
});

test("the x1.5 label rises 10 to 14 px", () => {
  const top = (t) => {
    const fx = createFx(label, { x: 100, y: 100, seed: 1 });
    fx.update(t);
    const frame = createFrame(320, 180);
    fx.draw(frame);
    const i = frame.color.findIndex((c) => c !== 0);
    assert.ok(i >= 0, `label drawn at t=${t}`);
    return (i / 320) | 0;
  };
  const rise = top(0.02) - top(label.meta.duration * 0.6);
  assert.ok(rise >= 10 && rise <= 14, `rose ${rise} px`);
});

test("the bonus effects are deterministic and add nothing in the HUD band", () => {
  const run = (lit) => {
    const fxm = createFxManager();
    fxm.handle([deliver(lit, 24)]);
    const frames = [];
    for (let i = 0; i < 30; i++) {
      fxm.update(1 / 30);
      frames.push(drawn(fxm));
    }
    return frames;
  };
  const a = run(true), b = run(true), plain = run(false);
  a.forEach((f, i) => {
    assert.deepEqual(f.color, b[i].color);
    // the plain collect burst is the same in both runs, so any difference above y 22 would be the bonus
    assert.deepEqual(f.color.subarray(0, 22 * 320), plain[i].color.subarray(0, 22 * 320), `frame ${i}`);
  });
  assert.ok(a.some((f, i) => f.color.some((c, j) => c !== plain[i].color[j])), "the bonus draws something below the HUD");
});

test("the firework pop is small: it stays within 24 px of the chimney", () => {
  const fx = createFx(pop, { x: 160, y: 90, seed: 3 });
  const frame = createFrame(320, 180);
  for (let i = 0; i < 24; i++) {
    fx.update(1 / 30);
    fx.draw(frame);
  }
  const xs = [], ys = [];
  frame.color.forEach((c, i) => c && (xs.push(i % 320), ys.push((i / 320) | 0)));
  assert.ok(xs.length > 0);
  assert.ok(Math.min(...xs) >= 136 && Math.max(...xs) <= 184 && Math.min(...ys) >= 66 && Math.max(...ys) <= 114);
});

// ---- height bonus: an ice-blue up arrow and multiplier, stacked under the lit x1.5
const highDeliver = (lit, height, y = 100) => ({ type: "deliver", x: 100, y, lit, points: 150, height });
// rows of the pixels in `rgb` that a plain delivery's frame `base` does not have (the collect burst is gold too)
const colorRows = (frame, rgb, base) => {
  const rows = [];
  frame.color.forEach((c, i) => {
    if (c && c !== base.color[i] && (c & 0xffffff) === rgb) rows.push((i / 320) | 0);
  });
  return rows;
};
const packed = (h) => hex(h) & 0xffffff;

test("a mid or high delivery adds one height label; a low one adds none", () => {
  for (const [height, n] of [[0, 1], [1, 2], [2, 2]]) {
    const fxm = createFxManager();
    fxm.handle([highDeliver(false, height)]);
    assert.equal(fxm.count(), n, `height ${height}`);
  }
  const both = createFxManager();
  both.handle([highDeliver(true, 2)]);
  assert.equal(both.count(), 4, "burst, firework, x1.5 and the height label");
});

test("the height label is ice blue, and under a lit x1.5 in gold when the house is lit too", () => {
  const draw = (lit, height) => {
    const fxm = createFxManager();
    fxm.handle([highDeliver(lit, height)]);
    fxm.update(0.1);
    return drawn(fxm);
  };
  const ice = packed(ICE), gold = packed(XMAS.gold[4]), plain = draw(false, 0);
  const high = draw(false, 2);
  assert.ok(colorRows(high, ice, plain).length > 20, "ice-blue letters");
  assert.equal(colorRows(high, gold, plain).length, 0, "no gold label without a lit house");
  // the burst and the firework draw the same in a lit-only delivery, so what differs is the two labels
  const both = draw(true, 2), litOnly = draw(true, 0), g = colorRows(both, gold, litOnly), b = colorRows(both, ice, litOnly);
  assert.ok(g.length > 20 && b.length > 20);
  assert.ok(Math.max(...g) < Math.min(...b), `gold rows ${Math.min(...g)}..${Math.max(...g)} above ice ${Math.min(...b)}..${Math.max(...b)}`);
  assert.notDeepEqual(draw(false, 1).color, high.color, "x1.2 and x1.5 differ");
});

test("the height label adds nothing in the HUD band", () => {
  const plain = createFxManager(), high = createFxManager();
  plain.handle([highDeliver(false, 0, 24)]);
  high.handle([highDeliver(true, 2, 24)]);
  for (let i = 0; i < 30; i++) {
    plain.update(1 / 30);
    high.update(1 / 30);
    assert.deepEqual(drawn(high).color.subarray(0, 22 * 320), drawn(plain).color.subarray(0, 22 * 320), `frame ${i}`);
  }
});

test("a gift into an already delivered chimney starts no effect", () => {
  const fxm = createFxManager();
  fxm.handle([{ type: "deliver-dup", x: 100, y: 100 }]);
  assert.equal(fxm.count(), 0);
});

test("an item pick and a scarf block each start one effect", () => {
  for (const e of [{ type: "item-pick", kind: "nose", x: 90, y: 50 }, { type: "scarf-block", x: 90, y: 50 }]) {
    const fxm = createFxManager();
    assert.equal(fxm.handle([e]), 0, `${e.type} asks for no shake`);
    assert.equal(fxm.count(), 1, e.type);
  }
});

test("a scarf block is a plain green burst: pixel for pixel the scarf pick-up's, no feathers", () => {
  const draw = (e) => {
    const fxm = createFxManager();
    fxm.handle([e]);
    fxm.update(0.25);
    const frame = createFrame(320, 180);
    fxm.draw(frame, "front");
    return frame;
  };
  const block = draw({ type: "scarf-block", x: 90, y: 60 }), pick = draw({ type: "item-pick", kind: "scarf", x: 90, y: 60 });
  const hit = draw({ type: "crow-hit", x: 90, y: 60 });
  assert.ok(block.color.some((c) => c !== 0), "drawn");
  assert.deepEqual(block.color, pick.color);
  assert.notDeepEqual(block.color, hit.color);
});

// ---- gift kinds: a PERFECT! label for a centred drop, a red X for a wrong gift
test("a perfect delivery pops a PERFECT! label", () => {
  const draw = (e) => {
    const fxm = createFxManager();
    fxm.handle([e]);
    const n = fxm.count();
    fxm.update(0.1);
    return [n, drawn(fxm)];
  };
  const gold = packed(XMAS.gold[4]), ice = packed(ICE);
  const [n0, plain] = draw(highDeliver(false, 0)), [n1, perfect] = draw({ ...highDeliver(false, 0), perfect: true });
  assert.equal(n1, n0 + 1, "one more effect");
  assert.ok(colorRows(perfect, gold, plain).length > 30, "gold letters");
  // stacked on top of the height label
  const [, high] = draw(highDeliver(false, 2)), [, both] = draw({ ...highDeliver(false, 2), perfect: true });
  const g = colorRows(both, gold, high), b = colorRows(both, ice, plain);
  assert.ok(g.length > 30 && b.length > 20);
  assert.ok(Math.max(...g) < Math.min(...b), `gold rows ${Math.min(...g)}..${Math.max(...g)} above ice ${Math.min(...b)}..${Math.max(...b)}`);
});

test("a wrong gift shows an X", () => {
  const fxm = createFxManager();
  assert.equal(fxm.handle([{ type: "wrong", x: 100, y: 100, want: "bear", got: "coal" }]), 0, "no shake");
  assert.equal(fxm.count(), 1);
  fxm.update(0.1);
  const f = drawn(fxm), red = packed(XMAS.red[4]);
  const px = [];
  f.color.forEach((c, i) => (c & 0xffffff) === red && px.push([i % 320, (i / 320) | 0]));
  assert.ok(px.length >= 9, `red X: ${px.length} px`);
  // over the chimney (its centre is 2 px under its top), in its column
  for (const [x, y] of px) assert.ok(x >= 94 && x <= 106 && y < 98, `at ${x},${y}`);
  fxm.update(0.55);
  assert.equal(fxm.count(), 0, "gone after 0.6 s");
});
