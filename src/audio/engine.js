// The sound engine: one AudioContext made on the first user gesture, an SFX bus and a music bus under a master
// gain, a compressor before the speakers, and a lookahead scheduler for the songs. Every call is a silent no-op
// until the context exists, and stays one if Web Audio is missing or refused.
import { createLimiter } from "./cues.js";
import { SONGS, compileSong } from "./songs.js";
import { createCursor } from "./sequencer.js";
import { SFX, createKit, playNote } from "./synth.js";
import { loadMuted, saveMuted } from "./mute.js";

const LOOKAHEAD = 0.12; // seconds of music scheduled ahead of the audio clock
const TICK_MS = 25; // how often the scheduler tops it up
const SONG_LEAD_IN = 0.06; // a new song starts this far ahead, so its first notes are not late
const SONG_FADE = 0.04; // time constant of the fade when a song is switched off
const SUSPEND_AFTER_MS = 60; // the master fades out before the context is suspended, so pausing does not click
// music sits clearly under the effects
const SFX_LEVEL = 1;
const MUSIC_LEVEL = 0.1;
const OUTPUT_TRIM = 0.8;

export function createAudio({
  AudioContext: AC,
  storage,
  setTimeout = globalThis.setTimeout,
  clearTimeout = globalThis.clearTimeout,
  setInterval = globalThis.setInterval,
}) {
  let ctx = null;
  let master = null, sfxBus = null, musicBus = null, kit = null;
  let muted = loadMuted(storage);
  let active = true;
  let suspendTimer = null;
  let wanted = null; // the song the game asked for, kept for when the context is made
  let song = null; // { name, gain, start, cursor }
  const compiled = {};
  const limiter = createLimiter({ maxVoices: 8, minGap: 0.04, always: ["hit", "scarfBlock"] });
  let delayed = []; // { gain, at }: effects scheduled for later, each behind its own gain so it can be cancelled

  const level = () => (muted || !active ? 0 : 1);
  function applyLevel() {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(level(), now, 0.012);
  }
  function resume() {
    ctx.resume()?.catch?.(() => {});
  }

  function pump() {
    if (!song) return;
    const now = ctx.currentTime;
    // muted, the cursor still moves on (so unmuting picks up in time) but no nodes are made
    for (const n of song.cursor.take(now + LOOKAHEAD)) {
      if (!muted && n.time >= now - 0.005) playNote(ctx, kit, song.gain, n); // a late timer skips notes rather than bunching them
    }
  }

  function stopSong() {
    if (!song) return;
    const { gain, start } = song;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    if (now < start) gain.gain.setValueAtTime(0, now);
    else gain.gain.setTargetAtTime(0, now, SONG_FADE);
    setTimeout(() => gain.disconnect(), (LOOKAHEAD + SONG_FADE * 8) * 1000 + 200);
    song = null;
  }

  function music(name, delay = 0) {
    if (song && song.name === name) return;
    wanted = name;
    if (!ctx) return;
    stopSong();
    if (!name) return;
    const gain = ctx.createGain();
    gain.connect(musicBus);
    const start = ctx.currentTime + SONG_LEAD_IN + delay;
    compiled[name] ??= compileSong(SONGS[name]);
    song = { name, gain, start, cursor: createCursor(compiled[name], start) };
    pump();
  }

  function sfx(cue) {
    const r = SFX[cue.sfx];
    if (!ctx || muted || !active || !r) return;
    const t = ctx.currentTime + (cue.delay ?? 0);
    if (!limiter.admit(cue.sfx, t, r.dur)) return;
    let out = sfxBus;
    if (cue.delay > 0) {
      out = ctx.createGain();
      out.connect(sfxBus);
      delayed = delayed.filter((d) => d.at > ctx.currentTime);
      delayed.push({ gain: out, at: t });
    }
    r.play(ctx, kit, out, t, cue);
  }

  function cancelDelayed() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const d of delayed) {
      if (d.at <= now) continue; // already sounding: let it finish
      d.gain.gain.setValueAtTime(0, now);
      d.gain.disconnect();
    }
    delayed = [];
  }

  return {
    /** Call from a user gesture (keydown, pointerdown): makes the context once, and resumes it if the browser held it. */
    unlock() {
      if (ctx) {
        if (active) resume();
        return;
      }
      if (!AC) return;
      try {
        ctx = new AC();
      } catch {
        ctx = null;
        return;
      }
      master = ctx.createGain();
      master.gain.value = level();
      // a limiter, not a squeeze: it only catches stacked peaks (a high threshold keeps Chrome's makeup gain small,
      // so the music stays under the effects)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -4;
      comp.knee.value = 0;
      comp.ratio.value = 20;
      comp.attack.value = 0.002;
      comp.release.value = 0.15;
      const trim = ctx.createGain(); // headroom over the limiter's output
      trim.gain.value = OUTPUT_TRIM;
      master.connect(comp).connect(trim).connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_LEVEL;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_LEVEL;
      musicBus.connect(master);
      kit = createKit(ctx);
      setInterval(() => pump(), TICK_MS);
      if (active) resume();
      else ctx.suspend()?.catch?.(() => {});
      const w = wanted;
      wanted = null;
      if (w) music(w);
    },

    /** Play cues from cues.js: { sfx, note?, delay? } or { music, delay? }. */
    cue(cues) {
      for (const c of cues) {
        if (c.cancelDelayed) cancelDelayed();
        else if ("music" in c) music(c.music, c.delay);
        else sfx(c);
      }
    },

    /** Inactive (paused, blurred, hidden tab): fade out and suspend the context. Active again: resume. */
    setActive(on) {
      if (on === active) return;
      active = on;
      if (!ctx) return;
      clearTimeout(suspendTimer);
      suspendTimer = null;
      if (on) resume();
      applyLevel();
      if (!on) {
        suspendTimer = setTimeout(() => {
          suspendTimer = null;
          if (!active) ctx.suspend()?.catch?.(() => {});
        }, SUSPEND_AFTER_MS);
      }
    },

    toggleMute() {
      muted = !muted;
      saveMuted(storage, muted);
      if (ctx) applyLevel();
      return muted;
    },

    get muted() {
      return muted;
    },
    get context() {
      return ctx;
    },
    get master() {
      return master;
    },
    /** Delayed effects not yet cancelled (for tests). */
    get pendingDelayed() {
      return delayed;
    },
  };
}
