// Chiptune voices on a Web Audio context: pulse, triangle and noise with short envelopes. Nothing runs at import,
// so node tests can load it with a fake context.
import { freqOf, pulseWave } from "./notes.js";

const SILENT = 0.0001; // exponential ramps cannot reach 0

/** Shared assets for one context: a second of white noise and the 12.5% and 25% pulse waves. */
export function createKit(ctx) {
  const len = ctx.sampleRate;
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let x = 0x9e3779b9; // xorshift: the same hiss every time
  for (let i = 0; i < len; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    data[i] = ((x >>> 0) / 0xffffffff) * 2 - 1;
  }
  const wave = (duty) => {
    const { real, imag } = pulseWave(duty, 32);
    return ctx.createPeriodicWave(real, imag);
  };
  return { noise, p12: wave(0.125), p25: wave(0.25), grain: 0 };
}

/**
 * A gain envelope from t: up to `vol` in `attack`, then either an exponential decay to silence at t + dur
 * ("pluck") or a held level that eases off and closes at t + dur ("hold").
 */
function envelope(ctx, t, dur, vol, attack = 0.004, shape = "pluck") {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  if (shape === "hold") {
    const end = Math.max(t + attack + 0.01, t + dur - 0.02);
    g.gain.linearRampToValueAtTime(vol * 0.7, end);
    g.gain.linearRampToValueAtTime(0, t + dur);
  } else {
    g.gain.exponentialRampToValueAtTime(SILENT, t + dur);
  }
  return g;
}

/** One oscillator note. `wave`: "p12" | "p25" (pulse) or an OscillatorNode type. f1 glides there by t + dur. */
function tone(ctx, kit, out, { wave, f0, f1, t, dur, vol, attack, shape, vibrato }) {
  const o = ctx.createOscillator();
  if (wave === "p12" || wave === "p25") o.setPeriodicWave(kit[wave]);
  else o.type = wave;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = envelope(ctx, t, dur, vol, attack, shape);
  o.connect(g).connect(out);
  if (vibrato) {
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.setValueAtTime(vibrato.rate, t);
    depth.gain.setValueAtTime(vibrato.depth, t);
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.02);
  }
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Filtered noise. f1 sweeps the filter there by t + dur. */
function hiss(ctx, kit, out, { t, dur, vol, type = "bandpass", f0, f1, q = 1, attack, shape }) {
  const s = ctx.createBufferSource();
  s.buffer = kit.noise;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  f.Q.setValueAtTime(q, t);
  const g = envelope(ctx, t, dur, vol, attack, shape);
  s.connect(f).connect(g).connect(out);
  // start somewhere else in the buffer each time, so repeats do not sound identical
  kit.grain = (kit.grain + 0.377) % 0.9;
  s.start(t, kit.grain);
  s.stop(t + dur + 0.02);
}

const hz = freqOf;

/** A run of notes `gap` s apart. */
function run(ctx, kit, out, t, midis, gap, o) {
  midis.forEach((m, i) => tone(ctx, kit, out, { ...o, f0: hz(m), t: t + i * gap }));
}

/** Sound effects: `dur` is how long each sounds (for the voice limiter); play(ctx, kit, out, t, cue). */
export const SFX = {
  drop: { dur: 0.07, play: (c, k, o, t) => tone(c, k, o, { wave: "triangle", f0: 990, f1: 520, t, dur: 0.07, vol: 0.35 }) },

  deliver: {
    dur: 0.26,
    play(c, k, o, t, cue) {
      tone(c, k, o, { wave: "p25", f0: hz(cue.note), t, dur: 0.1, vol: 0.3 });
      tone(c, k, o, { wave: "p25", f0: hz(cue.note + 7), t: t + 0.06, dur: 0.2, vol: 0.27 });
      tone(c, k, o, { wave: "triangle", f0: hz(cue.note - 12), t, dur: 0.18, vol: 0.4 });
    },
  },

  sparkle: { dur: 0.27, play: (c, k, o, t) => run(c, k, o, t + 0.08, [96, 100, 103, 108], 0.035, { wave: "triangle", dur: 0.08, vol: 0.14 }) },

  // a high drop: a thin rising flick after the chime, in a pulse so it stays apart from the lit sparkle's triangle
  highSparkle: { dur: 0.25, play: (c, k, o, t) => run(c, k, o, t + 0.12, [91, 96, 103], 0.03, { wave: "p12", dur: 0.07, vol: 0.08 }) },

  // a dead-centre drop: two bright high bells after the chime, apart from the lit and high sparkles
  perfect: { dur: 0.3, play: (c, k, o, t) => run(c, k, o, t + 0.16, [100, 107], 0.07, { wave: "p25", dur: 0.12, vol: 0.12 }) },

  miss: { dur: 0.1, play: (c, k, o, t) => tone(c, k, o, { wave: "triangle", f0: 170, f1: 70, t, dur: 0.1, vol: 0.3 }) },

  hit: {
    dur: 0.32,
    play(c, k, o, t) {
      hiss(c, k, o, { t, dur: 0.22, vol: 0.55, type: "lowpass", f0: 4000, f1: 300, q: 0.8 });
      tone(c, k, o, { wave: "p25", f0: 520, f1: 70, t, dur: 0.32, vol: 0.28 });
      tone(c, k, o, { wave: "triangle", f0: 260, f1: 50, t, dur: 0.28, vol: 0.4 });
    },
  },

  cocoa: { dur: 0.36, play: (c, k, o, t) => run(c, k, o, t, [72, 76, 79, 84], 0.06, { wave: "p12", dur: 0.18, vol: 0.24 }) },

  // pick up: a quick bright climb; use: a short rising whoosh; end: a soft falling pair; scarf block: a thud and a chime
  itemPick: { dur: 0.2, play: (c, k, o, t) => run(c, k, o, t, [79, 84, 88], 0.05, { wave: "p12", dur: 0.12, vol: 0.22 }) },

  itemUse: {
    dur: 0.3,
    play(c, k, o, t) {
      tone(c, k, o, { wave: "p25", f0: 330, f1: 990, t, dur: 0.18, vol: 0.22 });
      run(c, k, o, t + 0.12, [88, 95], 0.07, { wave: "triangle", dur: 0.12, vol: 0.2 });
    },
  },

  itemEnd: { dur: 0.2, play: (c, k, o, t) => run(c, k, o, t, [79, 72], 0.08, { wave: "triangle", dur: 0.12, vol: 0.18 }) },

  scarfBlock: {
    dur: 0.3,
    play(c, k, o, t) {
      tone(c, k, o, { wave: "triangle", f0: 220, f1: 90, t, dur: 0.14, vol: 0.35 });
      run(c, k, o, t + 0.06, [88, 95], 0.06, { wave: "p12", dur: 0.14, vol: 0.18 });
    },
  },

  gustWarn: {
    dur: 0.95,
    play: (c, k, o, t) => hiss(c, k, o, { t, dur: 0.95, vol: 0.55, f0: 300, f1: 2600, q: 2.5, attack: 0.75 }),
  },

  gust: { dur: 0.4, play: (c, k, o, t) => hiss(c, k, o, { t, dur: 0.4, vol: 0.5, f0: 2200, f1: 380, q: 1.5, attack: 0.04 }) },

  caw: {
    dur: 0.24,
    play(c, k, o, t) {
      tone(c, k, o, { wave: "p25", f0: 1150, f1: 640, t, dur: 0.09, vol: 0.24 });
      tone(c, k, o, { wave: "p25", f0: 1050, f1: 560, t: t + 0.13, dur: 0.11, vol: 0.24 });
    },
  },

  tick: { dur: 0.08, play: (c, k, o, t) => tone(c, k, o, { wave: "p25", f0: hz(81), t, dur: 0.08, vol: 0.26 }) },

  go: {
    dur: 0.32,
    play(c, k, o, t) {
      tone(c, k, o, { wave: "p25", f0: hz(93), t, dur: 0.32, vol: 0.2, shape: "hold" });
      tone(c, k, o, { wave: "triangle", f0: hz(81), t, dur: 0.32, vol: 0.3, shape: "hold" });
    },
  },

  jingle: {
    dur: 0.65,
    play(c, k, o, t) {
      run(c, k, o, t, [79, 84, 88], 0.08, { wave: "p25", dur: 0.1, vol: 0.18 });
      tone(c, k, o, { wave: "p25", f0: hz(91), t: t + 0.24, dur: 0.4, vol: 0.18, shape: "hold" });
      run(c, k, o, t, [55, 60], 0.12, { wave: "triangle", dur: 0.2, vol: 0.3 });
      hiss(c, k, o, { t, dur: 0.5, vol: 0.06, type: "highpass", f0: 8000, q: 0.7 });
    },
  },

  firework: {
    dur: 0.7,
    play(c, k, o, t) {
      hiss(c, k, o, { t, dur: 0.18, vol: 0.45, type: "lowpass", f0: 1500, f1: 150, q: 0.7 });
      for (let i = 0; i < 6; i++) {
        hiss(c, k, o, { t: t + 0.22 + i * 0.07 + (i % 3) * 0.015, dur: 0.03, vol: 0.12, type: "highpass", f0: 5000, q: 0.7 });
      }
    },
  },

  fanfare: {
    dur: 1.6,
    play(c, k, o, t) {
      run(c, k, o, t, [72, 76, 79], 0.12, { wave: "p25", dur: 0.11, vol: 0.18 });
      tone(c, k, o, { wave: "p25", f0: hz(84), t: t + 0.36, dur: 0.4, vol: 0.18, shape: "hold" });
      tone(c, k, o, { wave: "p25", f0: hz(79), t: t + 0.8, dur: 0.12, vol: 0.18 });
      tone(c, k, o, { wave: "p25", f0: hz(84), t: t + 0.92, dur: 0.68, vol: 0.18, shape: "hold" });
      tone(c, k, o, { wave: "p12", f0: hz(76), t: t + 0.92, dur: 0.68, vol: 0.1, shape: "hold" });
      run(c, k, o, t, [48, 55, 60], 0.36, { wave: "triangle", dur: 0.34, vol: 0.32 });
      tone(c, k, o, { wave: "triangle", f0: hz(48), t: t + 0.92, dur: 0.68, vol: 0.32, shape: "hold" });
    },
  },

  sadTrombone: {
    dur: 2.1,
    play(c, k, o, t) {
      [67, 66, 65].forEach((m, i) => {
        tone(c, k, o, { wave: "p25", f0: hz(m), t: t + i * 0.38, dur: 0.34, vol: 0.14, shape: "hold" });
        tone(c, k, o, { wave: "triangle", f0: hz(m - 12), t: t + i * 0.38, dur: 0.34, vol: 0.26, shape: "hold" });
      });
      const end = { t: t + 1.14, dur: 0.95, shape: "hold", vibrato: { rate: 6, depth: 6 } };
      tone(c, k, o, { ...end, wave: "p25", f0: hz(64), vol: 0.14 });
      tone(c, k, o, { ...end, wave: "triangle", f0: hz(52), vol: 0.26, vibrato: { rate: 6, depth: 3 } });
    },
  },

  newBest: { dur: 0.5, play: (c, k, o, t) => run(c, k, o, t, [88, 91, 96, 100, 103, 108], 0.05, { wave: "triangle", dur: 0.12, vol: 0.16 }) },

  ui: { dur: 0.04, play: (c, k, o, t) => tone(c, k, o, { wave: "p25", f0: 1320, t, dur: 0.04, vol: 0.12 }) },

  confirm: { dur: 0.12, play: (c, k, o, t) => run(c, k, o, t, [88, 93], 0.05, { wave: "p25", dur: 0.06, vol: 0.12 }) },
};

/** Music voices: lead 25% pulse, harmony 12.5% pulse, triangle bass, noise drums. */
export function playNote(ctx, kit, out, n) {
  const t = n.time;
  switch (n.voice) {
    case "lead":
      return tone(ctx, kit, out, { wave: "p25", f0: hz(n.midi), t, dur: n.dur * 0.92, vol: 0.16, shape: "hold" });
    case "harm":
      return tone(ctx, kit, out, { wave: "p12", f0: hz(n.midi), t, dur: Math.min(n.dur * 0.9, 0.3), vol: 0.06 });
    case "bass":
      return tone(ctx, kit, out, { wave: "triangle", f0: hz(n.midi), t, dur: n.dur * 0.9, vol: 0.34, shape: "hold" });
    case "drum":
      if (n.drum === "k") return tone(ctx, kit, out, { wave: "sine", f0: 150, f1: 45, t, dur: 0.12, vol: 0.5 });
      if (n.drum === "s") return hiss(ctx, kit, out, { t, dur: 0.1, vol: 0.2, f0: 1800, q: 0.8 });
      return hiss(ctx, kit, out, { t, dur: 0.035, vol: 0.1, type: "highpass", f0: 7000, q: 0.7 });
  }
}
