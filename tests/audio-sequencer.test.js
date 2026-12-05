import { test } from "node:test";
import assert from "node:assert/strict";
import { notesBetween, createCursor } from "../src/audio/sequencer.js";

// a 4-step song: steps of 0.5 s, so it is 2 s long
const SONG = {
  stepSec: 0.5,
  steps: 4,
  loop: true,
  notes: [
    { voice: "lead", step: 0, len: 1, midi: 60 },
    { voice: "bass", step: 0, len: 4, midi: 48 },
    { voice: "lead", step: 2, len: 2, midi: 64 },
  ],
};

test("notes starting inside the window, at absolute times", () => {
  const got = notesBetween(SONG, 10, 10, 11);
  assert.deepEqual(got.map((n) => [n.voice, n.time, n.dur, n.midi]), [
    ["lead", 10, 0.5, 60],
    ["bass", 10, 2, 48],
  ]);
  assert.deepEqual(notesBetween(SONG, 10, 10.5, 11.5).map((n) => n.time), [11]);
});

test("a looping song wraps", () => {
  const got = notesBetween(SONG, 0, 1.5, 4.5);
  assert.deepEqual(got.map((n) => [n.time, n.midi]), [
    [2, 60], [2, 48], [3, 64], [4, 60], [4, 48],
  ]);
});

test("a one-shot song ends", () => {
  const once = { ...SONG, loop: false };
  assert.equal(notesBetween(once, 0, 0, 100).length, 3);
  assert.deepEqual(notesBetween(once, 0, 2, 100), []);
});

test("nothing before the song starts", () => {
  assert.deepEqual(notesBetween(SONG, 5, 0, 5), []);
  assert.deepEqual(notesBetween(SONG, 5, 0, 5.1).map((n) => n.time), [5, 5]);
});

test("a cursor fed uneven windows schedules each note exactly once", () => {
  const cur = createCursor(SONG, 1);
  const seen = [];
  let t = 0;
  const steps = [0.03, 0.11, 0.4, 0.025, 0.7, 0.2, 1.3, 0.05, 0.9, 1.6, 0.33];
  for (const d of steps) {
    t += d;
    seen.push(...cur.take(t + 0.1));
    seen.push(...cur.take(t + 0.05)); // a window that does not move forward adds nothing
  }
  const whole = notesBetween(SONG, 1, 1, t + 0.1);
  assert.deepEqual(seen.map((n) => [n.time, n.midi]), whole.map((n) => [n.time, n.midi]));
});
