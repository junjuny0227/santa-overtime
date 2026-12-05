import { test } from "node:test";
import assert from "node:assert/strict";
import { SONGS, STAGE_SONGS, compileSong, melodyNames, chordTones, parseBar } from "../src/audio/songs.js";
import { STAGES } from "../src/game/stages.js";

test("a bar token is a note or rest with a length in 16ths (the song's unit by default)", () => {
  assert.deepEqual(parseBar("B4 D5:2 -:6 G4", 4), [
    { note: "B4", len: 4 },
    { note: "D5", len: 2 },
    { note: null, len: 6 },
    { note: "G4", len: 4 },
  ]);
});

test("chord symbols give pitch classes, root first", () => {
  assert.deepEqual(chordTones("G"), [7, 11, 2]);
  assert.deepEqual(chordTones("Am"), [9, 0, 4]);
  assert.deepEqual(chordTones("D7"), [2, 6, 9, 0]);
  assert.deepEqual(chordTones("F#m"), [6, 9, 1]);
  assert.deepEqual(chordTones("Bb"), [10, 2, 5]);
});

test("every bar of every melody fills its meter exactly, so loops are seamless", () => {
  for (const [name, s] of Object.entries(SONGS)) {
    const per = s.beats * 4;
    s.melody.forEach((bar, i) => {
      const len = parseBar(bar, s.unit).reduce((a, t) => a + t.len, 0);
      assert.equal(len, per, `${name} bar ${i + 1}`);
    });
    assert.equal(s.chords.length, s.melody.length, `${name} has a chord line per bar`);
  }
});

test("looping songs are at least 16 bars; the finale fanfare does not loop", () => {
  for (const name of ["title", ...STAGE_SONGS]) {
    assert.equal(SONGS[name].loop, true, name);
    assert.ok(SONGS[name].melody.length * SONGS[name].parts.length >= 16, name);
  }
  assert.equal(SONGS.finale.loop, false);
});

test("one song per stage; the title is calmest and stage 3 the fastest", () => {
  assert.equal(STAGE_SONGS.length, STAGES.length);
  assert.equal(new Set(STAGE_SONGS).size, STAGE_SONGS.length);
  const bpm = (n) => SONGS[n].bpm;
  assert.ok(bpm("title") < bpm("stage1"));
  assert.ok(bpm("stage1") < bpm("stage2"));
  assert.ok(bpm("stage2") < bpm("stage3"));
});

test("compiled songs span every bar, in every part, with lead, bass, harmony and drums", () => {
  for (const [name, s] of Object.entries(SONGS)) {
    const c = compileSong(s);
    assert.equal(c.steps, s.melody.length * s.beats * 4 * s.parts.length, name);
    assert.equal(c.stepSec, 60 / s.bpm / 4, name);
    assert.equal(c.loop, s.loop);
    for (const v of ["lead", "bass", "harm", "drum"]) assert.ok(c.notes.some((n) => n.voice === v), `${name} ${v}`);
    for (const n of c.notes) {
      assert.ok(n.step >= 0 && n.step + n.len <= c.steps, `${name} note inside the song`);
      assert.ok(n.len > 0);
      if (n.voice === "drum") assert.match(n.drum, /^[ksh]$/);
      else assert.ok(n.midi >= 36 && n.midi <= 96, `${name} ${n.voice} ${n.midi} in range`);
    }
    // sorted by start step
    for (let i = 1; i < c.notes.length; i++) assert.ok(c.notes[i].step >= c.notes[i - 1].step);
  }
});

test("bass sits below the lead; harmony never covers the lead's top", () => {
  for (const [name, s] of Object.entries(SONGS)) {
    const c = compileSong(s);
    const partLen = c.steps / s.parts.length;
    for (let p = 0; p < s.parts.length; p++) {
      const midis = (v) => c.notes.filter((n) => n.voice === v && Math.floor(n.step / partLen) === p).map((n) => n.midi);
      assert.ok(Math.max(...midis("bass")) < Math.min(...midis("lead")), `${name} part ${p} bass`);
      assert.ok(Math.max(...midis("harm")) <= Math.max(...midis("lead")), `${name} part ${p} harmony`);
    }
  }
});

test("the melodies open as the carols do", () => {
  // O Tannenbaum (title): the pickup D sits at the end of the loop, so bar 1 starts on the downbeat
  assert.deepEqual(melodyNames(SONGS.title, 4), [
    ["G4", "G4", "G4", "A4"],
    ["B4", "B4", "B4", "B4"],
    ["A4", "B4", "C5", "F#4"],
    ["A4", "G4", "D4"],
  ]);
  // Jingle Bells (stage 1): verse "Dashing through the snow", then the chorus
  assert.deepEqual(melodyNames(SONGS.stage1, 4), [
    ["D4", "B4", "A4", "G4"],
    ["D4", "D4", "D4"],
    ["D4", "B4", "A4", "G4"],
    ["E4"],
  ]);
  assert.deepEqual(melodyNames(SONGS.stage1, 20).slice(16), [
    ["B4", "B4", "B4"],
    ["B4", "B4", "B4"],
    ["B4", "D5", "G4", "A4"],
    ["B4"],
  ]);
  // Deck the Halls (stage 2)
  assert.deepEqual(melodyNames(SONGS.stage2, 4), [
    ["D5", "C5", "B4", "A4"],
    ["G4", "A4", "B4", "G4"],
    ["A4", "B4", "C5", "A4", "B4", "A4"],
    ["G4", "F#4", "G4"],
  ]);
  // We Wish You a Merry Christmas (stage 3, 3/4)
  assert.deepEqual(melodyNames(SONGS.stage3, 4), [
    ["G4", "G4", "A4", "G4", "F#4"],
    ["E4", "E4", "E4"],
    ["A4", "A4", "B4", "A4", "G4"],
    ["F#4", "D4", "D4"],
  ]);
  // Joy to the World (finale fanfare): the descending scale
  assert.deepEqual(melodyNames(SONGS.finale, 2), [
    ["C6", "B5", "A5", "G5", "F5"],
    ["E5", "D5", "C5"],
  ]);
});

test("stage 3 repeats a whole step higher for the climax", () => {
  const s = SONGS.stage3;
  assert.deepEqual(s.parts, [0, 2]);
  const c = compileSong(s);
  const half = c.steps / 2;
  const lead = c.notes.filter((n) => n.voice === "lead");
  const first = lead.filter((n) => n.step < half), second = lead.filter((n) => n.step >= half);
  assert.equal(first.length, second.length);
  first.forEach((n, i) => {
    assert.equal(second[i].midi, n.midi + 2);
    assert.equal(second[i].step, n.step + half);
  });
});
