// Turning a compiled song into notes on the audio clock. Pure: node tests import it.

/**
 * Notes of `song` (from compileSong) started at audio time `start` that begin in [from, to), with absolute
 * times. A looping song repeats forever; a one-shot ends.
 */
export function notesBetween(song, start, from, to) {
  const len = song.steps * song.stepSec;
  const out = [];
  let k = Math.max(0, Math.floor((from - start) / len));
  for (; start + k * len < to; k++) {
    if (!song.loop && k > 0) break;
    const at = start + k * len;
    for (const n of song.notes) {
      const time = at + n.step * song.stepSec;
      if (time >= from && time < to) out.push({ voice: n.voice, time, dur: n.len * song.stepSec, midi: n.midi, drum: n.drum });
    }
  }
  return out;
}

/** Hands out each note once, however unevenly the scheduler's windows advance. */
export function createCursor(song, start) {
  let until = start;
  return {
    take(to) {
      if (to <= until) return [];
      const out = notesBetween(song, start, until, to);
      until = to;
      return out;
    },
  };
}
