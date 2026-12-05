import { test } from "node:test";
import assert from "node:assert/strict";
import { newScore } from "../src/game/score.js";
import { HOUSE_KINDS } from "../src/game/houses.js";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { VIEW_W } from "../src/config.js";
import { STEP_DT } from "../src/loop.js";
import { crowGroups } from "./crow-groups.js";
import { overlaps } from "../src/game/collide.js";
import { SLEIGH, GIFT_COOLDOWN, GUST_PUSH, GUST_WARN, CROW, CROW_WARN, INVULN, createWorld, stepWorld, screenX } from "../src/game/world.js";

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

test("a released gift emits one drop event; a press inside the cooldown emits none", () => {
  const drop = { ...NONE, drop: true };
  const { w } = make();
  assert.deepEqual(stepWorld(w, DT, drop).filter((e) => e.type === "drop"), [{ type: "drop" }]);
  run(w, 0.1);
  assert.deepEqual(stepWorld(w, DT, drop).filter((e) => e.type === "drop"), []);
});

test("a delivery reports the combo multiplier it scored with", () => {
  const { w, score } = make();
  score.streak = 6; // x3
  w.sleigh.y = SLEIGH.minY;
  const T = Math.sqrt((2 * (116 - 6 - (SLEIGH.minY + 12))) / 220);
  const x = STAGE.scroll * T + SLEIGH.x + 12 + 3 - 4 - HOUSE_KINDS[0].cx;
  w.course.houses.push({ x, kind: 0, lit: false });
  stepWorld(w, DT, { ...NONE, drop: true });
  const [d] = run(w, 2).filter((e) => e.type === "deliver");
  assert.equal(d.mult, 3);
  assert.equal(d.points, 300);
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

test("two flocks close together each get their own warning", () => {
  const flocks = [single(2, 40), single(2.8, 100)];
  const { w } = make({ ...emptyCourse(), crows: flocks }, { ...STAGE, duration: 99 });
  const events = run(w, 1.85);
  assert.deepEqual(w.crowWarn, [{ y: 40, at: 2 }, { y: 100, at: 2.8 }]);
  assert.deepEqual(events.filter((e) => e.type === "crow-warn"), [{ type: "crow-warn", y: 40 }, { type: "crow-warn", y: 100 }]);
});

// ---- exact passability search, at the game's own step
// Every sleigh height lies on a 0.125-px grid: the sleigh starts at y 60, moves 0.75 px a 1/120-s step under input
// and 0.375 px under a gust, and clamps at 16 and 112. Searching that grid over {up, none, down} each step is
// therefore exhaustive.
const SDT = STEP_DT;
const GRID = 0.125;
const BINS = (SLEIGH.maxY - SLEIGH.minY) / GRID + 1;
const MOVE = SLEIGH.speed * SDT / GRID, PUSH = GUST_PUSH * SDT / GRID;
const yOf = (b) => SLEIGH.minY + b * GRID;
const binOf = (y) => Math.round((y - SLEIGH.minY) / GRID);
const ACTS = { [-1]: { ...NONE, up: true }, 0: NONE, 1: { ...NONE, down: true } };
const moveBin = (b, a, push) => Math.min(BINS - 1, Math.max(0, b + Math.round(a * MOVE + push * PUSH)));
const sleighBox = (y) => ({ x: SLEIGH.x + SLEIGH.hit.dx, y: y + SLEIGH.hit.dy, w: SLEIGH.hit.w, h: SLEIGH.hit.h });
const crowBox = (c) => ({ x: c.x - CROW.hit.w / 2, y: c.y - CROW.hit.h / 2, w: CROW.hit.w, h: CROW.hit.h });

test("the search grid holds every sleigh height exactly, at the game's step", () => {
  for (const v of [MOVE, PUSH, (SLEIGH.maxY - SLEIGH.minY) / GRID, (60 - SLEIGH.minY) / GRID])
    assert.ok(Math.abs(v - Math.round(v)) < 1e-9, `${v} is a whole number of grid steps`);
});

// The heights b (as a bin range lo..hi) whose sleigh box a crow box overlaps, or null. Same strict test as overlaps().
function blockedBins(box) {
  const s = sleighBox(0);
  if (!(box.x < s.x + s.w && s.x < box.x + box.w)) return null;
  // overlap in y  <=>  box.y - s.y - s.h < y < box.y + box.h - s.y
  const lo = Math.max(0, Math.floor((box.y - s.y - s.h - SLEIGH.minY) / GRID) + 1);
  const hi = Math.min(BINS - 1, Math.ceil((box.y + box.h - s.y - SLEIGH.minY) / GRID) - 1);
  return lo <= hi ? [lo, hi] : null;
}

test("the blocked-bin interval matches overlaps() height by height", () => {
  for (let cy = 10; cy <= 130; cy += 0.37)
    for (const cx of [40, 60.5, 84, 90]) {
      const box = crowBox({ x: cx, y: cy }), r = blockedBins(box);
      for (let b = 0; b < BINS; b++)
        assert.equal(r !== null && b >= r[0] && b <= r[1], overlaps(box, sleighBox(yOf(b))), `crow ${cx},${cy} bin ${b}`);
    }
});

// What the sleigh meets at each step does not depend on the sleigh: which heights a crow box covers, and the gust
// push. The world's own code moves crows and gusts; hits are switched off so every bird flies its full path.
// `from`: start the world clock there (crows are placed by their entry time, a gust under way at `from` starts at once).
function hazards(stage, course, steps, from = 0) {
  const { w } = make({ ...course, gusts: course.gusts.filter((g) => g.t + g.dur > from) }, { ...stage, duration: 999 });
  w.t = from;
  const out = [];
  for (let i = 0; i < steps; i++) {
    w.invuln = Infinity;
    const warned = stepWorld(w, SDT, NONE).some((e) => e.type === "crow-warn");
    const blocked = new Uint8Array(BINS);
    for (const c of w.crows) {
      const r = blockedBins(crowBox(c));
      if (r) blocked.fill(1, r[0], r[1] + 1);
    }
    out.push({ push: w.gust ? w.gust.dir : 0, blocked, warned });
  }
  return out;
}

// safe[i][b] = 1: from height b after step i, some sequence of inputs takes no hit through the last step.
function safeSets(hz) {
  const safe = new Array(hz.length);
  safe[hz.length - 1] = hz.at(-1).blocked.map((x) => 1 - x);
  for (let i = hz.length - 2; i >= 0; i--) {
    const cur = new Uint8Array(BINS), next = safe[i + 1], push = hz[i + 1].push;
    for (let b = 0; b < BINS; b++)
      if (!hz[i].blocked[b] && (next[moveBin(b, -1, push)] || next[moveBin(b, 0, push)] || next[moveBin(b, 1, push)])) cur[b] = 1;
    safe[i] = cur;
  }
  return safe;
}

test("the search finds the trap in a wall of crows, and the gap when one bird is missing", () => {
  const wall = (lanes) => [{ t: 1.2, y: 0, wave: 0, birds: lanes.map((y) => ({ dx: 0, dy: y, ph: 0 })) }];
  const trapped = (lanes) => {
    const hz = hazards(STAGES[2], { ...emptyCourse(), crows: wall(lanes) }, Math.round(5 / SDT));
    return [...safeSets(hz)[hz.findIndex((h) => h.warned)]].filter((ok) => !ok).length;
  };
  assert.equal(trapped([30, 44, 58, 72, 86, 100, 114]), BINS, "no height survives a wall");
  assert.equal(trapped([30, 44, 58, 86, 100, 114]), 0, "every height reaches the gap in time");
});

for (const stage of STAGES.filter((s) => s.crowEvery != null)) {
  for (const seed of [1225, 1, 2, 3, 4]) {
    const course = buildCourse(stage, seed);
    const flocks = course.crows;
    const groups = crowGroups(stage, flocks);
    const mid = (CROW.top + CROW.bottom) / 2;
    const alone = (f) => make({ ...emptyCourse(), crows: [{ ...f, t: 1.2 }] }, { ...stage, duration: 99 });

    test(`stage ${stage.id} seed ${seed}: flocks come in whole, adjacent groups`, () => {
      const size = stage.stagger ? 2 : 1;
      if (stage.stagger) assert.ok(stage.stagger[1] < 0.6 * stage.crowEvery, "a pair ends before the next one starts");
      groups.forEach((g, i) => {
        assert.equal(g.length, size);
        if (stage.stagger) {
          const lag = g[1].t - g[0].t;
          assert.ok(lag >= stage.stagger[0] && lag <= stage.stagger[1], `lag ${lag}`);
        }
        if (i > 0) assert.ok(g[0].t > groups[i - 1].at(-1).t, "groups do not interleave");
      });
    });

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

    // Each group alone, at its real time and with the stage's real gusts: from every height the sleigh can be at when
    // the group's first warning shows, there is a hitless way through it. The search knows every gust in advance,
    // including ones not yet warned when the crows' warning shows. A separate check (Task 14 fix 1 report) found no
    // case where a gust's own warning, arriving mid-group, turns a then-safe height into a trap.
    test(`stage ${stage.id} seed ${seed}: from any height at the first warning, every crow group can be passed, gusts included`, () => {
      for (const group of groups) {
        const from = Math.max(0, group[0].t - CROW_WARN - 0.5);
        const hz = hazards(stage, { ...emptyCourse(), crows: group, gusts: course.gusts }, Math.round((group.at(-1).t + 4 - from) / SDT), from);
        const warn = hz.findIndex((h) => h.warned);
        const trapped = [...safeSets(hz)[warn]].flatMap((ok, b) => (ok ? [] : [yOf(b)]));
        assert.deepEqual(trapped, [], `group at ${group[0].t.toFixed(2)} s, lanes ${group.map((f) => f.y)}`);
      }
    });

    // The whole stage, every group and gust together, at the game's step: a hitless run from the start exists, and
    // replaying it in the world takes no hit (this checks the search against the game code).
    test(`stage ${stage.id} seed ${seed}: a hitless run through the whole stage exists, and the world agrees`, () => {
      const n = Math.round(stage.duration / SDT);
      const hz = hazards(stage, { ...course, houses: [] }, n);
      const via = new Int8Array(n * BINS); // action + 2 that first reached bin b at step i, 0 if unreached
      let reach = new Uint8Array(BINS);
      reach[binOf(60)] = 1;
      for (let i = 0; i < n; i++) {
        const next = new Uint8Array(BINS);
        let any = false;
        for (let b = 0; b < BINS; b++) {
          if (!reach[b]) continue;
          for (const a of [0, -1, 1]) {
            const nb = moveBin(b, a, hz[i].push);
            if (!hz[i].blocked[nb] && !next[nb]) {
              next[nb] = 1;
              via[i * BINS + nb] = a + 2;
              any = true;
            }
          }
        }
        assert.ok(any, `no hitless way past ${(i * SDT).toFixed(2)} s`);
        reach = next;
      }
      const acts = new Array(n);
      for (let i = n - 1, b = reach.indexOf(1); i >= 0; i--) {
        const a = via[i * BINS + b] - 2;
        acts[i] = a;
        // undo the move: the previous bin is the reached one that moveBin maps to b
        if (i > 0) {
          let prev = -1;
          for (let p = 0; p < BINS && prev < 0; p++) if (via[(i - 1) * BINS + p] && moveBin(p, a, hz[i].push) === b) prev = p;
          b = prev;
        }
      }
      const { w } = make(course, stage);
      const hits = acts.flatMap((a) => stepWorld(w, SDT, ACTS[a])).filter((e) => e.type === "crow-hit");
      assert.equal(hits.length, 0);
    });

    // A first-timer's move: wait for the "!", then hold away from it. Enough for any single flock.
    if (!stage.stagger)
      test(`stage ${stage.id} seed ${seed}: fleeing from the warning dodges every flock`, () => {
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
