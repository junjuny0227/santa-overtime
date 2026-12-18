import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCENE_IDS, runScene, createScenePlayer } from "../src/ui/howto-scenes.js";

const of = (events, type) => events.filter((e) => e.type === type);

test("there is a scene for pages 1-5", () => {
  assert.deepEqual(SCENE_IDS, ["goal", "controls", "score", "items", "danger"]);
});

test("goal: a gift goes down the chimney of a house that ordered it", () => {
  const { events } = runScene("goal");
  assert.ok(of(events, "deliver").length >= 1);
  assert.equal(of(events, "wrong").length, 0);
});

test("controls: the sleigh moves and drops a bear, a train and coal", () => {
  const { events } = runScene("controls");
  assert.deepEqual(of(events, "drop").map((e) => e.kind).sort(), ["bear", "coal", "train"]);
  assert.equal(of(events, "deliver").length, 3);
});

test("score: a dead-centre drop makes a PERFECT and the combo climbs", () => {
  const { events } = runScene("score");
  const delivers = of(events, "deliver");
  assert.ok(delivers.filter((e) => e.perfect).length >= 1);
  assert.ok(delivers.at(-1).mult > delivers[0].mult);
});

test("items: an item is picked up and used", () => {
  const { events } = runScene("items");
  assert.ok(of(events, "item-pick").length >= 1);
  assert.ok(of(events, "item-use").length >= 1);
});

test("danger: a warned crow is dodged, a warned gust pushes the sleigh, then a cocoa gives a heart back", () => {
  const { events, game } = runScene("danger");
  assert.ok(of(events, "crow-warn").length >= 1);
  assert.ok(game.world.next.crow >= 1); // it entered the screen
  assert.equal(of(events, "crow-hit").length, 0);
  const types = events.map((e) => e.type);
  assert.ok(types.indexOf("gust-warn") >= 0 && types.indexOf("gust-warn") < types.indexOf("gust"));
  assert.ok(types.indexOf("gust") < types.indexOf("cocoa")); // the pickup comes after the push
  assert.equal(game.score.hearts, 3); // set up with 2
});

test("every scene stays in play for a few seconds and replays the same", () => {
  for (const id of SCENE_IDS) {
    const a = runScene(id);
    assert.ok(a.duration >= 4 && a.duration <= 8, id);
    assert.ok(!a.events.some((e) => e.type === "mode"), id); // no countdown, stage end or game over inside a scene
    assert.deepEqual(runScene(id).events, a.events, id);
  }
});

test("scenes never reach the audio", () => {
  const src = readFileSync(new URL("../src/ui/howto-scenes.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /audio/);
});

function fakeRaf() {
  const pending = new Map();
  let id = 0, clock = 0;
  return {
    pending,
    raf: (cb) => (pending.set(++id, cb), id),
    caf: (n) => pending.delete(n),
    now: () => clock,
    // run the frames waiting now, at time t (ms)
    frame(t) {
      clock = t;
      const cbs = [...pending.values()];
      pending.clear();
      for (const cb of cbs) cb(t);
    },
  };
}

function fakeCanvas() {
  const puts = [];
  return {
    puts,
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img) => puts.push(img.data.some((b) => b !== 0)),
    }),
  };
}

test("the player keeps one frame waiting, swaps scenes, and stops", () => {
  const f = fakeRaf(), canvas = fakeCanvas();
  const player = createScenePlayer(canvas, { raf: f.raf, caf: f.caf, now: f.now });
  player.play("goal");
  assert.equal(f.pending.size, 1);
  player.play("score");
  assert.equal(f.pending.size, 1);
  for (let t = 0; t <= 200; t += 16) f.frame(t);
  assert.equal(f.pending.size, 1);
  assert.ok(canvas.puts.length > 0 && canvas.puts.every(Boolean)); // real pictures went to the canvas
  player.stop();
  assert.equal(f.pending.size, 0);
});

test("a scene loops back to its start after its duration", () => {
  const f = fakeRaf(), canvas = fakeCanvas();
  const player = createScenePlayer(canvas, { raf: f.raf, caf: f.caf, now: f.now });
  player.play("goal");
  const { duration } = runScene("goal");
  // frames every 50 ms through two loops: the player keeps going
  for (let t = 0; t <= (duration * 2 + 0.5) * 1000; t += 50) f.frame(t);
  assert.equal(f.pending.size, 1);
  assert.ok(player.time() < duration);
  player.stop();
});

test("play draws the scene's first picture at once (no stale or blank frame)", () => {
  const f = fakeRaf(), canvas = fakeCanvas();
  const player = createScenePlayer(canvas, { raf: f.raf, caf: f.caf, now: f.now });
  player.play("goal");
  assert.deepEqual(canvas.puts, [true]);
  player.play("danger");
  assert.deepEqual(canvas.puts, [true, true]);
  player.stop();
});
