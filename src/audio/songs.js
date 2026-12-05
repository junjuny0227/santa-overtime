// The background music: public-domain carol melodies in original 8-bit arrangements. Pure data plus the
// compiler that turns a song into timed notes; node tests import it.
//
// A melody bar is a list of tokens: a note ("F#4") or a rest ("-"), with an optional length in 16ths after a
// colon ("B4:8"); without one a token lasts the song's `unit`. Each bar has a chord line ("G", or "C,G" for a
// bar split evenly between chords). The bass, harmony and drums are one-bar patterns on the 16th grid, played
// over the chords: a symbol lasts until the next symbol, "." holds, "-" rests.
//   bass:    R root, F fifth, O root an octave up
//   harmony: 1 3 5 7 chord tones (7 falls back to the octave on a triad), 8 the octave, x a stab of 3rd + 5th
//   drums:   k kick, s snare, h hat
// `parts` lists transpositions in semitones: the whole song plays once per part. The last `pickup` 16ths of each
// part (the upbeat and the chord under it) take the next part's key, so every pass leads into the one after it.
import { midiOf, noteName } from "./notes.js";

const BASS_FLOOR = 38; // D2: bass roots sit in D2..C#3
const HARM_FLOOR = 55; // G3: harmony roots sit in G3..F#4

export const SONGS = {
  // O Tannenbaum, slow and soft: a music-box arpeggio over a waltz bass. The pickup "O" closes the loop.
  title: {
    bpm: 84,
    beats: 3,
    unit: 4,
    loop: true,
    parts: [0],
    melody: [
      "G4:3 G4:1 G4:6 A4:2", "B4:3 B4:1 B4:6 B4:2", "A4:2 B4:2 C5 F#4", "A4 G4 D4",
      "G4:3 G4:1 G4:6 A4:2", "B4:3 B4:1 B4:6 B4:2", "A4:2 B4:2 C5 F#4", "A4 G4 D5",
      "D5:2 B4:2 E5:6 D5:2", "D5:2 C5:2 C5:6 C5:2", "C5:2 A4:2 D5:6 C5:2", "C5:2 B4:2 B4 D4",
      "G4:3 G4:1 G4:6 A4:2", "B4:3 B4:1 B4:6 B4:2", "A4:2 B4:2 C5 F#4", "A4 G4 D4",
    ],
    chords: [
      "G", "G", "D7", "D7,G,G",
      "G", "G", "D7", "D7,G,G",
      "G,C,C", "D7", "D7", "D7,G,G",
      "G", "G", "D7", "D7,G,G",
    ],
    bass: "R...F...F...",
    harm: "1.3.5.8.5.3.",
    drums: ["h...........", "h.....h.....", "h...........", "h.....h....."],
  },

  // Jingle Bells, verse then chorus: a polka, bass on the beats and chord stabs on the off-beats.
  stage1: {
    bpm: 120,
    beats: 4,
    unit: 4,
    loop: true,
    parts: [0],
    melody: [
      "D4 B4 A4 G4", "D4:12 D4:2 D4:2", "D4 B4 A4 G4", "E4:16",
      "E4 C5 B4 A4", "F#4:16", "D5 D5 C5 A4", "B4:16",
      "D4 B4 A4 G4", "D4:16", "D4 B4 A4 G4", "E4:12 E4",
      "E4 C5 B4 A4", "D5 D5 D5 D5", "E5 D5 C5 A4", "G4:16",
      "B4 B4 B4:8", "B4 B4 B4:8", "B4 D5 G4:6 A4:2", "B4:16",
      "C5 C5 C5:6 C5:2", "C5 B4 B4 B4:2 B4:2", "B4 A4 A4 B4", "A4:8 D5:8",
      "B4 B4 B4:8", "B4 B4 B4:8", "B4 D5 G4:6 A4:2", "B4:16",
      "C5 C5 C5:6 C5:2", "C5 B4 B4 B4:2 B4:2", "D5 D5 C5 A4", "G4:16",
    ],
    chords: [
      "G", "G", "G", "C", "Am", "D", "D7", "G",
      "G", "G", "G", "C", "Am", "D7", "D7", "G",
      "G", "G", "G", "G", "C", "G", "A7", "D7",
      "G", "G", "G", "G", "C", "G", "D7", "G",
    ],
    bass: "R...F...R...F...",
    harm: "--x---x---x---x-",
    drums: ["k...h...s...h...", "k...h...s...h...", "k...h...s...h...", "k...h...s.s.s.ss"],
  },

  // Deck the Halls, busier: a walking eighth-note bass and sixteenth-note arpeggios.
  stage2: {
    bpm: 138,
    beats: 4,
    unit: 4,
    loop: true,
    parts: [0],
    melody: [
      "D5:6 C5:2 B4 A4", "G4 A4 B4 G4", "A4:2 B4:2 C5:2 A4:2 B4:6 A4:2", "G4 F#4 G4:8",
      "D5:6 C5:2 B4 A4", "G4 A4 B4 G4", "A4:2 B4:2 C5:2 A4:2 B4:6 A4:2", "G4 F#4 G4:8",
      "A4:6 B4:2 C5 A4", "B4:6 C5:2 D5 A4", "B4:2 C#5:2 D5 E5:2 F#5:2 G5", "F#5 E5 D5:8",
      "D5:6 C5:2 B4 A4", "G4 A4 B4 G4", "E5:2 E5:2 E5:2 E5:2 D5:6 C5:2", "B4 A4 G4:8",
    ],
    chords: [
      "G", "C,G", "D7,G", "D7,G",
      "G", "C,G", "D7,G", "D7,G",
      "D7", "G,D", "Em,A7", "D",
      "G", "C,G", "C,G", "D7,G",
    ],
    bass: "R.F.O.F.R.F.O.F.",
    harm: "1358135813581358",
    drums: ["k.h.s.h.k.h.s.hh", "k.h.s.h.k.h.s.hh", "k.h.s.h.k.h.s.hh", "k.h.s.h.k.s.s.ss"],
  },

  // We Wish You a Merry Christmas, the climax: fast, a pumping octave bass, and a second time round a whole
  // step higher.
  stage3: {
    bpm: 168,
    beats: 3,
    unit: 4,
    loop: true,
    parts: [0, 2],
    pickup: 4,
    melody: [
      "G4 G4:2 A4:2 G4:2 F#4:2", "E4 E4 E4", "A4 A4:2 B4:2 A4:2 G4:2", "F#4 D4 D4",
      "B4 B4:2 C5:2 B4:2 A4:2", "G4 E4 D4:2 D4:2", "E4 A4 F#4", "G4:8 D4",
      "G4 G4 G4", "F#4:8 F#4", "G4 F#4 E4", "D4:8 A4",
      "B4 A4 G4", "D5 D4 D4:2 D4:2", "E4 A4 F#4", "G4:8 D4",
    ],
    chords: [
      "G", "C", "A7", "D", "B7", "Em", "C,D7,D7", "G",
      "G", "D", "A7", "D", "G", "D7", "C,D7,D7", "G,G,D7",
    ],
    bass: "R.O.R.O.F.O.",
    harm: "1.3.5.3.5.3.",
    drums: ["k.h.s.h.s.h.", "k.h.s.h.s.h.", "k.h.s.h.s.h.", "k.s.s.s.ssss"],
  },

  // Joy to the World, once: the falling scale and a closing flourish.
  finale: {
    bpm: 100,
    beats: 4,
    unit: 4,
    loop: false,
    parts: [0],
    melody: ["C6 B5:3 A5:1 G5:6 F5:2", "E5 D5 C5:8", "G5:2 G5:2 G5:2 G5:2 C6:8"],
    chords: ["C", "C,G7,C,C", "G,G,C,C"],
    bass: "R...F...R...F...",
    harm: "x...x...x...x...",
    drums: ["k...s...k...s...", "k...s...k...s...", "k.s.s.s.ssssk..."],
  },
};

/** The song for each stage, by stage index. */
export const STAGE_SONGS = ["stage1", "stage2", "stage3"];

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITY = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };

function chord(sym) {
  const m = /^([A-G])([#b]?)(m7|m|7|)$/.exec(sym);
  if (!m) throw new Error(`bad chord ${sym}`);
  const root = (PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  return { root, iv: QUALITY[m[3]] };
}

/** Pitch classes of a chord symbol, root first: "D7" -> [2, 6, 9, 0]. */
export function chordTones(sym) {
  const { root, iv } = chord(sym);
  return iv.map((i) => (root + i) % 12);
}

/** One melody bar -> [{ note, len }], note null for a rest, len in 16ths. */
export function parseBar(bar, unit) {
  return bar.split(/\s+/).map((tok) => {
    const [n, l] = tok.split(":");
    return { note: n === "-" ? null : n, len: l === undefined ? unit : Number(l) };
  });
}

/** A one-bar pattern -> [[step, len, symbol]]; "." holds the symbol before it, "-" is silence. */
function pattern(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    if (str[i] === ".") continue;
    let j = i + 1;
    while (j < str.length && str[j] === ".") j++;
    if (str[i] !== "-") out.push([i, j - i, str[i]]);
  }
  return out;
}

const above = (pc, floor) => floor + ((pc - floor + 120) % 12);

function bassNote({ root, iv }, sym) {
  const r = above(root, BASS_FLOOR);
  return { R: r, F: r + iv[2], O: r + 12 }[sym];
}

function harmNotes({ root, iv }, sym) {
  const r = above(root, HARM_FLOOR);
  if (sym === "x") return [r + iv[1], r + iv[2]];
  if (sym === "8") return [r + 12];
  const k = { 1: 0, 3: 1, 5: 2, 7: 3 }[sym];
  return [k < iv.length ? r + iv[k] : r + 12];
}

/**
 * Song -> { bpm, stepSec, steps, loop, notes }, each note { voice, step, len, midi } (drums: { drum } instead of
 * midi), sorted by step. A step is a 16th.
 */
export function compileSong(s) {
  const per = s.beats * 4;
  const songSteps = s.melody.length * per;
  for (const p of [s.bass, s.harm, ...s.drums]) if (p.length !== per) throw new Error(`pattern ${p} is not one bar`);
  const notes = [];
  const pickupFrom = songSteps - (s.pickup ?? 0);
  s.parts.forEach((shift, part) => {
    const next = s.parts[(part + 1) % s.parts.length];
    s.melody.forEach((bar, i) => {
      const base = part * songSteps + i * per;
      const keyAt = (k) => (i * per + k >= pickupFrom ? next : shift);
      let at = 0;
      for (const t of parseBar(bar, s.unit)) {
        if (t.note) notes.push({ voice: "lead", step: base + at, len: t.len, midi: midiOf(t.note) + keyAt(at) });
        at += t.len;
      }
      const chords = s.chords[i].split(",").map(chord);
      const chordAt = (k) => chords[Math.floor((k * chords.length) / per)];
      for (const [k, len, sym] of pattern(s.bass)) {
        notes.push({ voice: "bass", step: base + k, len, midi: bassNote(chordAt(k), sym) + keyAt(k) });
      }
      for (const [k, len, sym] of pattern(s.harm)) {
        for (const m of harmNotes(chordAt(k), sym)) notes.push({ voice: "harm", step: base + k, len, midi: m + keyAt(k) });
      }
      for (const [k, , sym] of pattern(s.drums[i % s.drums.length])) notes.push({ voice: "drum", step: base + k, len: 1, drum: sym });
    });
  });
  notes.sort((a, b) => a.step - b.step);
  return { bpm: s.bpm, stepSec: 60 / s.bpm / 4, steps: songSteps * s.parts.length, loop: s.loop, notes };
}

/** The first `bars` bars of a melody as note names, rests left out. */
export function melodyNames(s, bars) {
  return s.melody.slice(0, bars).map((bar) => parseBar(bar, s.unit).filter((t) => t.note).map((t) => noteName(midiOf(t.note))));
}
