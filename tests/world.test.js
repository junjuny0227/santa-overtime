import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore } from "../src/game/score.js";
import { HOUSE_KINDS } from "../src/game/houses.js";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { VIEW_W } from "../src/config.js";
import { SLEIGH, GIFT_COOLDOWN, GUST_WARN, CROW, CROW_WARN, INVULN, createWorld, stepWorld, screenX } from "../src/game/world.js";

const DT = 1 / 60;
const STAGE = { id: 9, duration: 5, scroll: 40 };
const NONE = { up: false, down: false, drop: false };
const emptyCourse = () => ({ houses: [], crows: [], gusts: [], cocoas: [] });
const single = (t, y) => ({ t, y, wave: 0, birds: [{ dx: 0, dy: 0, ph: 0 }] });
// the sleigh y that centers its hit box on a lane
const parkOn = (lane) => lane - SLEIGH.hit.dy - SLEIGH.hit.h / 2;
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

test("a crow enters beyond the right edge on its lane, flies left faster than the scroll and leaves", () => {
  const { w } = make({ ...emptyCourse(), crows: [single(0, 30)] }, { ...STAGE, duration: 99 });
  stepWorld(w, DT, NONE);
  assert.equal(w.crows.length, 1);
  const c = w.crows[0];
  assert.ok(c.x - CROW.w / 2 >= VIEW_W - 3, `enters off screen, x ${c.x}`);
  assert.equal(c.y, 30);
  const x0 = c.x;
  run(w, 1);
  assert.ok(Math.abs(x0 - c.x - (STAGE.scroll + CROW.speed)) < 1, "flies at scroll + its own speed");
  assert.equal(c.y, 30, "a single crow flies straight");
  const events = run(w, 4);
  assert.equal(w.crows.length, 0, "removed past the left edge");
  assert.equal(events.filter((e) => e.type === "crow-hit").length, 0, "the sleigh at y 60 is clear of lane 30");
});

test("a crow in the sleigh's lane costs a heart, bursts, and the next one passes during invulnerability", () => {
  const lane = 60 + SLEIGH.hit.dy + SLEIGH.hit.h / 2;
  const { w, score } = make({ ...emptyCourse(), crows: [single(0, lane), single(0.3, lane)] });
  const events = run(w, 4);
  const hits = events.filter((e) => e.type === "crow-hit");
  assert.equal(hits.length, 1);
  assert.equal(score.hearts, 2);
  assert.ok(INVULN > 0.3);
  assert.ok(Math.abs(hits[0].y - lane) < 1 && hits[0].x > SLEIGH.x && hits[0].x < SLEIGH.x + 40, "burst where the crow met the sleigh");
  assert.equal(w.crows.length, 0);
});

test("a crow is warned CROW_WARN seconds before it enters, and the warning hands off to the bird", () => {
  assert.equal(CROW_WARN, 1.0);
  const { w } = make({ ...emptyCourse(), crows: [single(3, 90)] }, { ...STAGE, duration: 99 });
  const before = run(w, 1.9);
  assert.deepEqual(w.crowWarn, []);
  assert.equal(before.filter((e) => e.type === "crow-warn").length, 0);
  const warned = run(w, 0.2);
  assert.deepEqual(w.crowWarn, [{ y: 90, at: 3 }]);
  assert.deepEqual(warned.filter((e) => e.type === "crow-warn"), [{ type: "crow-warn", y: 90 }]);
  // it stays up while the bird flies in under it, then goes
  run(w, 0.95);
  assert.equal(w.crows.length, 1);
  assert.deepEqual(w.crowWarn, [{ y: 90, at: 3 }]);
  const after = run(w, 0.3);
  assert.deepEqual(w.crowWarn, []);
  assert.equal(after.filter((e) => e.type === "crow-warn").length, 0);
});

test("a crow earlier than CROW_WARN is warned from the first step", () => {
  const { w } = make({ ...emptyCourse(), crows: [single(0.5, 40)] });
  assert.deepEqual(stepWorld(w, DT, NONE), [{ type: "crow-warn", y: 40 }]);
  assert.deepEqual(w.crowWarn, [{ y: 40, at: 0.5 }]);
});

test("a flock flies in formation with a gentle wave around each bird's lane", () => {
  const flock = { t: 0, y: 70, wave: 6, birds: [{ dx: 0, dy: -8, ph: 0 }, { dx: 18, dy: 8, ph: 1.1 }] };
  const { w } = make({ ...emptyCourse(), crows: [flock] }, { ...STAGE, duration: 99 });
  w.sleigh.y = SLEIGH.minY;
  stepWorld(w, DT, NONE);
  const [a, b] = w.crows;
  assert.ok(Math.abs(b.x - a.x - 18) < 1e-9);
  const ys = [[], []];
  for (let i = 0; i < 90; i++) {
    stepWorld(w, DT, NONE);
    ys[0].push(a.y);
    ys[1].push(b.y);
  }
  for (const [k, lane] of [[0, 62], [1, 78]]) {
    assert.ok(Math.max(...ys[k].map((y) => Math.abs(y - lane))) <= 6 + 1e-9, "stays within the wave");
    assert.ok(Math.max(...ys[k]) - Math.min(...ys[k]) > 4, "visibly waves");
  }
});

// Every crow in the real courses: parked on its lane the sleigh is hit (a real threat), and fleeing to the far
// side at SLEIGH.speed once the warning shows always gets clear (a passable gap, in time).
for (const stage of STAGES.filter((s) => s.crowEvery != null)) {
  for (const seed of [1225, 1, 2]) {
    const flocks = buildCourse(stage, seed).crows;
    const mid = (CROW.top + CROW.bottom) / 2;
    const alone = (f) => make({ ...emptyCourse(), crows: [{ ...f, t: 1.2 }] }, { ...stage, duration: 99 });

    test(`stage ${stage.id} seed ${seed}: every crow is a threat on its lane`, () => {
      assert.ok(flocks.length > 0);
      for (const f of flocks)
        for (const b of f.birds) {
          const { w } = alone(f);
          w.sleigh.y = parkOn(f.y + b.dy);
          const hits = run(w, 6).filter((e) => e.type === "crow-hit");
          assert.ok(hits.length >= 1, `flock at ${f.t.toFixed(1)} s, bird lane ${f.y + b.dy}`);
        }
    });

    test(`stage ${stage.id} seed ${seed}: every flock can be dodged after its warning`, () => {
      for (const f of flocks) {
        const { w } = alone(f);
        w.sleigh.y = Math.min(SLEIGH.maxY, Math.max(SLEIGH.minY, parkOn(f.y)));
        let act = NONE;
        const events = [];
        for (let i = 0; i < 6 / DT; i++) {
          for (const e of stepWorld(w, DT, act)) {
            events.push(e);
            if (e.type === "crow-warn") act = e.y > mid ? { ...NONE, up: true } : { ...NONE, down: true };
          }
        }
        assert.equal(events.filter((e) => e.type === "crow-hit").length, 0, `flock at ${f.t.toFixed(1)} s, lane ${f.y}`);
      }
    });
  }
}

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
