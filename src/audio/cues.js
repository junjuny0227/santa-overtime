// Game events and state -> sound cues. Pure: node tests import it.
// A cue is { sfx, note?, delay? } for a sound effect or { music, delay? } to switch songs (null for silence).
import { STAGE_SONGS } from "./songs.js";
import { MAX_MULT } from "../game/score.js";

// The countdown effect (pixelfx ui/countdown) slams a number in every 0.62 s from the start, then GO!.
export const COUNT_TICKS = [0, 0.62, 1.24];
export const GO_AT = 1.86;
// render/fx.js launches the first finale firework at 0.4 s and then one every 0.8 s.
const FIREWORK_FIRST = 0.4;
const FIREWORK_EVERY = 0.8;
// the result sounds, then the calm title song comes back
const NEW_BEST_DELAY = 1.6;
const TITLE_AFTER_RESULT = 3.5;

// the delivery chime climbs a major pentatonic from C6, one step per multiplier, and one more per height tier (mid,
// high). The scale ends at D7: x5 from high is the top note.
const COMBO_STEPS = [0, 2, 4, 7, 9, 12, 14];
const COMBO_ROOT = 84;

/** MIDI note of the delivery chime at combo multiplier `mult` (1..MAX_MULT) and height tier `height` (0..2). */
export function deliverNote(mult, height = 0) {
  const step = Math.min(Math.max(mult, 1), MAX_MULT) - 1 + height;
  return COMBO_ROOT + COMBO_STEPS[Math.min(step, COMBO_STEPS.length - 1)];
}

/** MIDI note of the delivery chime at combo multiplier `mult` from a low drop. */
export function comboNote(mult) {
  return deliverNote(mult, 0);
}

const SIMPLE = { drop: "drop", miss: "miss", "crow-hit": "hit", cocoa: "cocoa", "gust-warn": "gustWarn", gust: "gust", "crow-warn": "caw",
  "item-pick": "itemPick", "item-use": "itemUse", "item-end": "itemEnd", "scarf-block": "scarfBlock",
  // Q's click, and a wrong gift thuds like a miss (it costs like one)
  swap: "ui", wrong: "miss" };

function modeCues(e, game, summary, out) {
  switch (e.mode) {
    case "countdown":
      // a quick retry must not hear the result screen's late sparkle over the countdown
      out.push({ music: null }, { cancelDelayed: true });
      break;
    case "play":
      out.push({ music: STAGE_SONGS[e.stageIndex] });
      break;
    case "transition":
      out.push({ music: null }, { sfx: "jingle" });
      break;
    case "finale":
      out.push({ music: "finale" });
      break;
    case "result":
      out.push({ sfx: (summary?.cleared ?? game.cleared) ? "fanfare" : "sadTrombone" });
      if (summary?.isNewBest) out.push({ sfx: "newBest", delay: NEW_BEST_DELAY });
      out.push({ music: "title", delay: TITLE_AFTER_RESULT });
      break;
  }
}

/**
 * Cues for one step: `events` from stepGame/startGame, `game` after the step, `prev` = { mode, timer } before it,
 * `summary` the result summary when the step ended a run. Countdown ticks and finale pops follow the game timer,
 * so a paused game makes none.
 */
export function cuesFor(events, game, prev, summary = null) {
  const out = [];
  for (const e of events) {
    if (SIMPLE[e.type]) out.push({ sfx: SIMPLE[e.type] });
    else if (e.type === "deliver") {
      out.push({ sfx: "deliver", note: deliverNote(e.mult, e.height) });
      if (e.lit) out.push({ sfx: "sparkle" });
      if (e.height === 2) out.push({ sfx: "highSparkle" });
      if (e.perfect) out.push({ sfx: "perfect" });
    } else if (e.type === "mode") modeCues(e, game, summary, out);
  }
  // a mode that just began counts from before its zero
  const from = game.mode === prev.mode ? prev.timer : -1;
  const crossed = (t) => from < t && t <= game.timer;
  if (game.mode === "countdown") {
    for (const t of COUNT_TICKS) if (crossed(t)) out.push({ sfx: "tick" });
    if (crossed(GO_AT)) out.push({ sfx: "go" });
  } else if (game.mode === "finale") {
    for (let t = FIREWORK_FIRST; t <= game.timer; t += FIREWORK_EVERY) if (crossed(t)) out.push({ sfx: "firework" });
  }
  return out;
}

/**
 * Keeps the mix clean when events pile up: at most `maxVoices` effects at once, and no repeat inside `minGap`.
 * Names in `always` (heart loss) skip the voice cap.
 */
export function createLimiter({ maxVoices, minGap, always = [] }) {
  let ends = [];
  const last = new Map();
  return {
    admit(name, now, dur) {
      ends = ends.filter((e) => e > now);
      if (ends.length >= maxVoices && !always.includes(name)) return false;
      const l = last.get(name);
      if (l !== undefined && now - l < minGap) return false;
      last.set(name, now);
      ends.push(now + dur);
      return true;
    },
  };
}
