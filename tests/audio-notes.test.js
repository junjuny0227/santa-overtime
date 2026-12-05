import { test } from "node:test";
import assert from "node:assert/strict";
import { midiOf, freqOf, noteName, pulseWave } from "../src/audio/notes.js";

test("note names map to MIDI numbers", () => {
  assert.equal(midiOf("C4"), 60);
  assert.equal(midiOf("A4"), 69);
  assert.equal(midiOf("F#4"), 66);
  assert.equal(midiOf("Bb3"), 58);
  assert.equal(midiOf("C#5"), 73);
  assert.equal(midiOf("G2"), 43);
});

test("MIDI numbers map to equal-tempered frequencies", () => {
  assert.equal(freqOf(69), 440);
  assert.equal(freqOf(81), 880);
  assert.ok(Math.abs(freqOf(60) - 261.6256) < 1e-3);
});

test("noteName is the inverse of midiOf (sharps)", () => {
  for (const n of ["C4", "F#4", "B4", "C#5", "G2", "A6"]) assert.equal(noteName(midiOf(n)), n);
});

test("a 50% pulse has only odd harmonics; a 25% pulse has even ones too", () => {
  const sq = pulseWave(0.5, 8);
  assert.equal(sq.real.length, 8);
  assert.equal(sq.imag.length, 8);
  assert.equal(sq.real[0], 0);
  assert.ok(Math.abs(sq.real[1]) > 0.5);
  assert.ok(Math.abs(sq.real[2]) < 1e-9);
  assert.ok(Math.abs(sq.real[3]) > 0.1);
  const p25 = pulseWave(0.25, 8);
  assert.ok(Math.abs(p25.real[2]) > 0.1);
  assert.ok(Math.abs(p25.real[4]) < 1e-9);
});
