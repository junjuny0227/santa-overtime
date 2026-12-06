import { test } from "node:test";
import assert from "node:assert/strict";
import { cuesFor, comboNote, deliverNote, createLimiter, COUNT_TICKS, GO_AT } from "../src/audio/cues.js";
import { createGame, startGame, stepGame } from "../src/game/state.js";
import { STAGE_SONGS } from "../src/audio/songs.js";
import { SFX } from "../src/audio/synth.js";
import { MAX_MULT } from "../src/game/score.js";

const DT = 1 / 120;
const play = { mode: "play", timer: 1 };
const inPlay = { mode: "play", timer: 1.01 };
const sfx = (cues) => cues.filter((c) => c.sfx).map((c) => c.sfx);

test("the delivery chime climbs with every combo multiplier", () => {
  const notes = [];
  for (let m = 1; m <= MAX_MULT; m++) notes.push(comboNote(m));
  for (let i = 1; i < notes.length; i++) assert.ok(notes[i] > notes[i - 1], `x${i + 1} above x${i}`);
  assert.equal(comboNote(MAX_MULT + 3), comboNote(MAX_MULT));
  const [cue] = cuesFor([{ type: "deliver", lit: false, mult: 3, points: 300 }], inPlay, play);
  assert.deepEqual(cue, { sfx: "deliver", note: comboNote(3) });
});

test("a mid drop lifts the chime a step and a high drop two, over the combo pitch, never above D7", () => {
  for (let m = 1; m <= MAX_MULT; m++) {
    assert.equal(deliverNote(m, 0), comboNote(m));
    assert.ok(deliverNote(m, 1) > deliverNote(m, 0) && deliverNote(m, 2) > deliverNote(m, 1), `x${m}`);
    assert.ok(deliverNote(m, 2) - deliverNote(m, 0) <= 5, `x${m}: at most a fourth up`);
  }
  assert.equal(deliverNote(MAX_MULT + 3, 2), deliverNote(MAX_MULT, 2));
  assert.equal(deliverNote(MAX_MULT, 2), 98);
  const [cue] = cuesFor([{ type: "deliver", lit: false, mult: 3, points: 360, height: 1 }], inPlay, play);
  assert.deepEqual(cue, { sfx: "deliver", note: deliverNote(3, 1) });
});

test("a high drop adds a small sparkle of its own; a mid one does not", () => {
  const ev = (lit, height) => [{ type: "deliver", lit, mult: 1, points: 100, height }];
  assert.deepEqual(sfx(cuesFor(ev(false, 1), inPlay, play)), ["deliver"]);
  assert.deepEqual(sfx(cuesFor(ev(false, 2), inPlay, play)), ["deliver", "highSparkle"]);
  assert.deepEqual(sfx(cuesFor(ev(true, 2), inPlay, play)), ["deliver", "sparkle", "highSparkle"]);
});

test("a gift into an already delivered chimney makes no sound", () => {
  assert.deepEqual(cuesFor([{ type: "deliver-dup", x: 70, y: 110 }], inPlay, play), []);
});

test("a lit house adds a sparkle over the chime", () => {
  assert.deepEqual(sfx(cuesFor([{ type: "deliver", lit: true, mult: 1, points: 150 }], inPlay, play)), ["deliver", "sparkle"]);
});

test("each world event has its own sound; the two warnings differ", () => {
  const map = {
    drop: "drop",
    miss: "miss",
    "crow-hit": "hit",
    cocoa: "cocoa",
    "gust-warn": "gustWarn",
    gust: "gust",
    "crow-warn": "caw",
    "item-pick": "itemPick",
    "item-use": "itemUse",
    "item-end": "itemEnd",
    "scarf-block": "scarfBlock",
  };
  for (const name of ["itemPick", "itemUse", "itemEnd", "scarfBlock"]) assert.ok(SFX[name], `${name} in the sfx table`);
  for (const [type, name] of Object.entries(map)) assert.deepEqual(sfx(cuesFor([{ type }], inPlay, play)), [name], type);
  assert.notEqual(map["gust-warn"], map["crow-warn"]);
});

/** Drive a real game like main.js does and collect [time, cue] pairs. */
function drive(g, seconds, startCues = []) {
  const out = startCues.map((c) => [0, c]);
  for (let t = 0; t < seconds; t += DT) {
    const prev = { mode: g.mode, timer: g.timer };
    const events = stepGame(g, DT, {});
    for (const c of cuesFor(events, g, prev)) out.push([t + DT, c]);
  }
  return out;
}

test("the countdown ticks 3-2-1 with the numbers, then a higher go, then the stage song", () => {
  const g = createGame(1225);
  const start = cuesFor(startGame(g), g, { mode: "title", timer: 0 });
  assert.deepEqual(start.filter((c) => "music" in c), [{ music: null }], "the title song stops");
  const got = drive(g, 3.2, start);
  const ticks = got.filter(([, c]) => c.sfx === "tick").map(([t]) => t);
  const go = got.filter(([, c]) => c.sfx === "go").map(([t]) => t);
  assert.equal(ticks.length, COUNT_TICKS.length);
  ticks.forEach((t, i) => assert.ok(Math.abs(t - COUNT_TICKS[i]) <= DT + 1e-9, `tick ${i} at ${t}`));
  assert.equal(go.length, 1);
  assert.ok(Math.abs(go[0] - GO_AT) <= DT + 1e-9);
  const music = got.filter(([, c]) => "music" in c).map(([, c]) => c.music);
  assert.deepEqual(music, [null, STAGE_SONGS[0]]);
});

test("a paused countdown makes no ticks", () => {
  const g = createGame(1225);
  startGame(g);
  g.paused = true;
  assert.deepEqual(drive(g, 2), []);
});

test("each stage plays its own song; a transition fades it out under a jingle", () => {
  STAGE_SONGS.forEach((song, i) => {
    const g = { mode: "play", stageIndex: i, timer: 0 };
    assert.deepEqual(cuesFor([{ type: "mode", mode: "play", stageIndex: i }], g, { mode: "countdown", timer: 3.1 }), [{ music: song }]);
  });
  const g = { mode: "transition", stageIndex: 0, timer: 0 };
  assert.deepEqual(cuesFor([{ type: "mode", mode: "transition", stageIndex: 0 }], g, inPlay), [{ music: null }, { sfx: "jingle" }]);
});

test("the finale plays its fanfare and a firework pop with every firework", () => {
  const g = createGame(1225);
  g.mode = "play";
  g.stageIndex = 2;
  const start = cuesFor([{ type: "mode", mode: "finale", stageIndex: 2 }], Object.assign(g, { mode: "finale", timer: 0 }), inPlay);
  assert.deepEqual(start, [{ music: "finale" }]);
  const got = drive(g, 9.99);
  const pops = got.filter(([, c]) => c.sfx === "firework").map(([t]) => t);
  // fx.js launches the first firework at 0.4 s and one every 0.8 s after
  assert.equal(pops.length, 12);
  assert.ok(Math.abs(pops[0] - 0.4) <= DT + 1e-9);
  assert.ok(Math.abs(pops[1] - 1.2) <= DT + 1e-9);
});

test("the result: a fanfare when cleared, a sad phrase on game over, a sparkle for a new best, then the title song", () => {
  const ev = [{ type: "mode", mode: "result", stageIndex: 2 }];
  const g = { mode: "result", stageIndex: 2, timer: 0 };
  const cleared = cuesFor(ev, g, { mode: "finale", timer: 10 }, { cleared: true, isNewBest: false });
  assert.deepEqual(sfx(cleared), ["fanfare"]);
  assert.ok(cleared.some((c) => c.music === "title" && c.delay > 0));
  const over = cuesFor([{ type: "gameover" }, ...ev], g, inPlay, { cleared: false, isNewBest: true });
  assert.deepEqual(sfx(over), ["sadTrombone", "newBest"]);
  const best = over.find((c) => c.sfx === "newBest");
  assert.ok(best.delay > 0, "the sparkle follows the phrase");
  assert.ok(over.some((c) => c.music === "title" && c.delay > 0));
});

test("the limiter caps simultaneous voices", () => {
  const lim = createLimiter({ maxVoices: 3, minGap: 0 });
  assert.equal(lim.admit("a", 0, 1), true);
  assert.equal(lim.admit("b", 0, 1), true);
  assert.equal(lim.admit("c", 0, 1), true);
  assert.equal(lim.admit("d", 0.5, 1), false, "three still sounding");
  assert.equal(lim.admit("d", 1.01, 1), true, "the first three have ended");
});

test("the limiter drops a repeat of the same sound inside the gap", () => {
  const lim = createLimiter({ maxVoices: 10, minGap: 0.05 });
  assert.equal(lim.admit("hit", 0, 0.1), true);
  assert.equal(lim.admit("hit", 0.03, 0.1), false);
  assert.equal(lim.admit("deliver", 0.03, 0.1), true, "other sounds are not held back");
  assert.equal(lim.admit("hit", 0.06, 0.1), true);
});

test("a hit always sounds, even over a full voice cap", () => {
  const lim = createLimiter({ maxVoices: 2, minGap: 0.04, always: ["hit"] });
  assert.equal(lim.admit("deliver", 0, 1), true);
  assert.equal(lim.admit("drop", 0, 1), true);
  assert.equal(lim.admit("caw", 0.1, 1), false);
  assert.equal(lim.admit("hit", 0.1, 1), true);
});

test("starting or retrying a run cancels effects still waiting from the result", () => {
  const g = createGame(1225);
  g.mode = "result";
  const start = cuesFor(startGame(g), g, { mode: "result", timer: 0.5 });
  assert.ok(start.some((c) => c.cancelDelayed), "countdown start cancels delayed effects");
});

test("swap clicks, wrong buzzes, perfect chimes", () => {
  assert.deepEqual(sfx(cuesFor([{ type: "swap", kind: "train" }], inPlay, play)), ["ui"]);
  assert.deepEqual(sfx(cuesFor([{ type: "wrong", x: 1, y: 1, want: "bear", got: "coal" }], inPlay, play)), ["miss"]);
  const plain = sfx(cuesFor([{ type: "deliver", lit: false, mult: 1, points: 100, height: 0 }], inPlay, play));
  const perfect = sfx(cuesFor([{ type: "deliver", lit: false, mult: 1, points: 120, height: 0, perfect: true }], inPlay, play));
  assert.deepEqual(perfect, [...plain, "perfect"]);
  for (const name of ["ui", "miss", "perfect"]) assert.ok(SFX[name], `${name} in the sfx table`);
});
