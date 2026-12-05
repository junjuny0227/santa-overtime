import { test } from "node:test";
import assert from "node:assert/strict";
import { SFX } from "../src/audio/synth.js";
import { createAudio } from "../src/audio/engine.js";

// A minimal stand-in for the Web Audio graph: records what the engine builds and when sources start.
class Param {
  constructor(v = 0) {
    this.value = v;
    this.target = v;
  }
  setValueAtTime(v) { this.target = v; return this; }
  linearRampToValueAtTime(v) { this.target = v; return this; }
  exponentialRampToValueAtTime(v) { this.target = v; return this; }
  setTargetAtTime(v) { this.target = v; return this; }
  cancelScheduledValues() { return this; }
}
class Node {
  connect(n) { return n; }
  disconnect() {}
}
function fakeContextClass({ resumeFails = false } = {}) {
  return class FakeContext {
    static made = 0;
    constructor() {
      FakeContext.made++;
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = "running";
      this.destination = new Node();
      this.started = []; // { kind, at }
      this.stopped = []; // stop times
    }
    source(kind, extra) {
      const n = Object.assign(new Node(), extra, {
        start: (at = 0) => this.started.push({ kind, at }),
        stop: (at = 0) => this.stopped.push(at),
      });
      return n;
    }
    createGain() { return Object.assign(new Node(), { gain: new Param(1) }); }
    createOscillator() { return this.source("osc", { type: "sine", frequency: new Param(440), detune: new Param(), setPeriodicWave() {} }); }
    createBufferSource() { return this.source("noise", { buffer: null, playbackRate: new Param(1), loop: false }); }
    createBiquadFilter() { return Object.assign(new Node(), { type: "lowpass", frequency: new Param(350), Q: new Param(1) }); }
    createDynamicsCompressor() {
      return Object.assign(new Node(), { threshold: new Param(), knee: new Param(), ratio: new Param(), attack: new Param(), release: new Param() });
    }
    createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; }
    createPeriodicWave() { return {}; }
    resume() {
      if (resumeFails) return Promise.reject(new Error("not allowed"));
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      this.state = "suspended";
      return Promise.resolve();
    }
  };
}
const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
function timers() {
  let id = 0;
  const timeouts = new Map(), intervals = new Map();
  return {
    setTimeout: (f) => (timeouts.set(++id, f), id),
    clearTimeout: (i) => timeouts.delete(i),
    setInterval: (f) => (intervals.set(++id, f), id),
    clearInterval: (i) => intervals.delete(i),
    flush() {
      const fs = [...timeouts.values()];
      timeouts.clear();
      for (const f of fs) f();
    },
    tick() {
      for (const f of intervals.values()) f();
    },
    get intervals() { return intervals.size; },
  };
}
const make = (opts = {}) => {
  const AC = opts.AudioContext ?? fakeContextClass();
  const t = timers();
  const audio = createAudio({ AudioContext: AC, storage: opts.storage ?? store(), ...t });
  return { audio, AC, t };
};

test("no AudioContext until the first gesture, then exactly one", () => {
  const { audio, AC } = make();
  audio.cue([{ sfx: "drop" }, { music: "title" }]);
  audio.setActive(false);
  audio.setActive(true);
  assert.equal(AC.made, 0);
  assert.equal(audio.context, null);
  audio.unlock();
  audio.unlock();
  assert.equal(AC.made, 1);
  assert.equal(audio.context.state, "running");
});

test("without Web Audio, or with a context that throws, everything is a silent no-op", () => {
  const Throwing = class { constructor() { throw new Error("blocked"); } };
  for (const AudioContext of [undefined, null, Throwing]) {
    const t = timers();
    const audio = createAudio({ AudioContext, storage: store(), ...t });
    assert.doesNotThrow(() => {
      audio.unlock();
      audio.cue([{ sfx: "hit" }, { music: "stage1" }, { music: null }]);
      audio.setActive(false);
      t.flush();
      audio.setActive(true);
      audio.toggleMute();
      t.tick();
    });
    assert.equal(audio.context, null);
  }
});

test("a refused resume is swallowed", async () => {
  const { audio, t } = make({ AudioContext: fakeContextClass({ resumeFails: true }) });
  audio.unlock();
  audio.setActive(false);
  t.flush();
  audio.setActive(true);
  await new Promise((r) => setImmediate(r)); // an unhandled rejection would fail the test run
});

test("a sound effect starts its sources on the audio clock", () => {
  const { audio } = make();
  audio.unlock();
  const ctx = audio.context;
  ctx.currentTime = 5;
  audio.cue([{ sfx: "deliver", note: 84 }]);
  assert.ok(ctx.started.length > 0);
  for (const s of ctx.started) assert.ok(s.at >= 5 && s.at < 5.5, `starts at ${s.at}`);
});

test("a delayed cue is scheduled ahead", () => {
  const { audio } = make();
  audio.unlock();
  const ctx = audio.context;
  ctx.currentTime = 2;
  audio.cue([{ sfx: "newBest", delay: 1 }]);
  assert.ok(ctx.started.length > 0);
  for (const s of ctx.started) assert.ok(s.at >= 3, `starts at ${s.at}`);
});

test("every cue name the game uses has a sound", () => {
  const { audio } = make();
  audio.unlock();
  const ctx = audio.context;
  const names = ["drop", "deliver", "sparkle", "highSparkle", "miss", "hit", "cocoa", "gustWarn", "gust", "caw", "tick", "go", "jingle",
    "firework", "fanfare", "sadTrombone", "newBest", "ui", "confirm"];
  for (const name of names) {
    const before = ctx.started.length;
    ctx.currentTime += 5; // keep the limiter out of it
    audio.cue([{ sfx: name, note: 84 }]);
    assert.ok(ctx.started.length > before, name);
  }
});

test("the sparkles declare how long they really sound, for the voice limiter", () => {
  for (const name of ["sparkle", "highSparkle"]) {
    const { audio } = make();
    audio.unlock();
    const ctx = audio.context;
    ctx.currentTime = 1;
    audio.cue([{ sfx: name }]);
    const end = Math.max(...ctx.stopped) - 0.02 - 1; // each note stops 0.02 s after its envelope closes
    assert.ok(Math.abs(end - SFX[name].dur) < 0.01, `${name}: sounds ${end.toFixed(3)} s, declares ${SFX[name].dur}`);
  }
});

test("mute silences the master, skips new effects and is remembered", () => {
  const storage = store();
  const { audio } = make({ storage });
  audio.unlock();
  assert.equal(audio.muted, false);
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.master.gain.target, 0);
  const n = audio.context.started.length;
  audio.cue([{ sfx: "hit" }]);
  assert.equal(audio.context.started.length, n);
  const again = make({ storage }).audio;
  assert.equal(again.muted, true);
  assert.equal(again.toggleMute(), false);
  assert.equal(make({ storage }).audio.muted, false);
});

test("inactive (paused, blurred or hidden) suspends the context; active resumes it", () => {
  const { audio, t } = make();
  audio.unlock();
  audio.setActive(false);
  assert.equal(audio.master.gain.target, 0, "fades out first");
  t.flush();
  assert.equal(audio.context.state, "suspended");
  audio.setActive(true);
  assert.equal(audio.context.state, "running");
  assert.equal(audio.master.gain.target, 1);
  // coming back before the fade ends cancels the suspend
  audio.setActive(false);
  audio.setActive(true);
  t.flush();
  assert.equal(audio.context.state, "running");
});

test("unlocking while inactive leaves the context suspended", () => {
  const { audio, t } = make();
  audio.setActive(false);
  audio.unlock();
  t.flush();
  assert.equal(audio.context.state, "suspended");
});

test("music is scheduled ahead on a timer, only a short window at a time, and stops on cue", () => {
  const { audio, t } = make();
  audio.unlock();
  const ctx = audio.context;
  audio.cue([{ music: "stage1" }]);
  assert.equal(t.intervals, 1);
  t.tick();
  const first = ctx.started.length;
  assert.ok(first > 0, "the first notes are scheduled");
  for (const s of ctx.started) assert.ok(s.at < 0.3, `within the lookahead: ${s.at}`);
  t.tick();
  assert.equal(ctx.started.length, first, "the clock has not moved: nothing new");
  ctx.currentTime = 4;
  t.tick();
  assert.ok(ctx.started.length > first);
  for (const s of ctx.started) assert.ok(s.at < 4.3);
  audio.cue([{ music: null }]);
  ctx.currentTime = 8;
  const stopped = ctx.started.length;
  t.tick();
  assert.equal(ctx.started.length, stopped);
});

test("a song asked for before the first gesture starts on unlock", () => {
  const { audio, t } = make();
  audio.cue([{ music: "title" }]);
  audio.unlock();
  t.tick();
  assert.ok(audio.context.started.length > 0);
});

test("asking for the song already playing does not restart it", () => {
  const { audio, t } = make();
  audio.unlock();
  const ctx = audio.context;
  audio.cue([{ music: "stage2" }]);
  t.tick();
  const n = ctx.started.length;
  audio.cue([{ music: "stage2" }]);
  t.tick();
  assert.equal(ctx.started.length, n);
});

test("muted music keeps time without building nodes, and picks up in place on unmute", () => {
  const { audio, t } = make();
  audio.unlock();
  const ctx = audio.context;
  audio.cue([{ music: "stage1" }]);
  t.tick();
  audio.toggleMute();
  const n = ctx.started.length;
  for (let s = 1; s <= 40; s++) {
    ctx.currentTime = s * 0.1;
    t.tick();
  }
  assert.equal(ctx.started.length, n, "no nodes while muted");
  audio.toggleMute();
  for (const now of [4.1, 4.2, 4.3, 4.4, 4.5]) {
    ctx.currentTime = now;
    t.tick();
  }
  const fresh = ctx.started.slice(n);
  assert.ok(fresh.length > 0, "music again after unmute");
  // only notes from after the unmute: nothing held back from the muted stretch comes out in a burst
  for (const s of fresh) assert.ok(s.at >= 4.1 && s.at < 4.62, `on the beat it would have reached: ${s.at}`);
});

test("a hit gets through even when eight other effects are sounding", () => {
  const { audio } = make();
  audio.unlock();
  const ctx = audio.context;
  ctx.currentTime = 1;
  for (const name of ["drop", "deliver", "sparkle", "cocoa", "gustWarn", "caw", "go", "jingle"]) audio.cue([{ sfx: name, note: 84 }]);
  const n = ctx.started.length;
  audio.cue([{ sfx: "miss" }]);
  assert.equal(ctx.started.length, n, "the cap holds for ordinary effects");
  audio.cue([{ sfx: "hit" }]);
  assert.ok(ctx.started.length > n);
});

test("cancelDelayed silences effects scheduled for later, not ones already playing", () => {
  const { audio } = make();
  audio.unlock();
  const ctx = audio.context;
  ctx.currentTime = 1;
  audio.cue([{ sfx: "newBest", delay: 1.6 }]);
  const pending = audio.pendingDelayed;
  assert.equal(pending.length, 1);
  audio.cue([{ cancelDelayed: true }]);
  assert.equal(pending[0].gain.gain.target, 0);
  assert.equal(audio.pendingDelayed.length, 0);
});
