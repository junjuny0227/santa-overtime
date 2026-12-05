// Note names, MIDI numbers and frequencies, plus the chiptune pulse waves. Pure: node tests import it.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** "F#4" -> 66 (C4 = 60). */
export function midiOf(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

export function freqOf(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function noteName(midi) {
  return NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
}

/** Fourier terms of a pulse wave with the given duty, for createPeriodicWave (index 0 is DC, left 0). */
export function pulseWave(duty, n = 32) {
  const real = new Float32Array(n), imag = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return { real, imag };
}
