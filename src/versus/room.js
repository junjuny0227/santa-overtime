// The 2-player room as a pure reducer with explicit time (seconds). No sockets, no DOM: the session feeds it
// actions and sends what it returns. Every message carries `from` (the sender's random id); anything not from
// the peer is ignored, except a hello (host) and a welcome or full addressed `to` me (guest).
//
// Broadcast is at-most-once, so no one-shot message is trusted alone. Every state and hb carries the race `round`
// (one per start), and every hb also carries where I am (`phase`), my final run once I am in the result, and whether
// I asked for a rematch. They repeat every 2 s at most, and the receiver applies them idempotently: a lost start, final
// state or rematch is made good by the next hb or state. Everything a peer sends is cleaned first (cleanRun, peerCard).
import { VIEW_H } from "../config.js";
import { MAX_HEARTS } from "../game/score.js";
import { STAGES } from "../game/stages.js";
import { cleanNickname, nicknameOk, SCORE_CAP } from "../ranking/validate.js";
import { cleanLook } from "../game/cosmetics.js";

/** Room code letters: no 0/O, 1/I/L. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LEN = 4;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LEN}}$`);

export const HELLO_EVERY = 1; // a guest repeats its hello until welcomed
export const JOIN_WAIT = 3; // no welcome this long after joining: the room is not there
export const HB_EVERY = 2; // heartbeat in the lobby and the result; states stand in for it during the race
export const SILENCE = 5; // nothing heard this long: the peer is lost
export const STATE_EVERY = 1 / 8; // 8 Hz race state
// the session's 125 ms timer fires a few ms early or late; a tick that comes early must not skip a whole state
const STATE_SLACK = 0.03;

export function makeCode(getRandomValues) {
  const bytes = getRandomValues(new Uint8Array(CODE_LEN));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function cleanCode(raw) {
  return String(raw ?? "").trim().toUpperCase();
}

export function codeOk(code) {
  return CODE_RE.test(code);
}

const RUN_STATES = new Set(["play", "out", "done", "away"]);
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(v)));

/** A peer's race state, cleaned: finite numbers in range, a known state; null if it cannot be trusted at all. */
export function cleanRun(p) {
  if (!p || typeof p !== "object") return null;
  const { t, y, score, hearts, stage, state } = p;
  if (![t, y, score, hearts, stage].every(Number.isFinite)) return null;
  if (typeof state !== "string" || !RUN_STATES.has(state)) return null;
  return {
    t: Math.max(0, t),
    y: Math.min(VIEW_H, Math.max(0, y)),
    score: clampInt(score, 0, SCORE_CAP),
    hearts: clampInt(hearts, 0, MAX_HEARTS),
    stage: clampInt(stage, 0, STAGES.length - 1),
    state,
  };
}

/**
 * What a peer says about itself in a hello or welcome, cleaned: a name under the ranking's nickname rules ("친구" when
 * it breaks them or is not text; it is shown with textContent only), and a known look.
 */
export function peerCard(p) {
  const name = cleanNickname(typeof p?.name === "string" ? p.name : "");
  return { name: nicknameOk(name) ? name : "친구", look: cleanLook(p) };
}

const idOk = (id) => typeof id === "string" && id.length > 0 && id.length <= 64;
const roundOk = (n) => Number.isInteger(n) && n >= 0;
const finished = (run) => run?.state === "out" || run?.state === "done";

/**
 * phase: connecting -> waiting (host) / joining (guest) -> lobby -> play -> result -> lobby ...; or error / left.
 * error: "unreachable" | "notfound" | "full" | "lost". `lost`: the peer went quiet mid-race; `gone`: they left, or my
 * result was settled while they were lost (that result stands: they are not listened to again). `round` counts starts.
 */
export function createRoom({ role, code, me }) {
  return {
    role,
    code,
    me,
    peer: null,
    phase: "connecting",
    error: null,
    lost: false,
    gone: false,
    peerRun: null, // the peer's last state { t, y, score, hearts, stage, state }
    mine: null, // my last sent state
    rematch: { me: false, peer: false },
    round: 0,
    at: { joined: 0, hello: -Infinity, heard: 0, hb: -Infinity, state: -Infinity },
  };
}

const fresh = (r) => ({ ...r, lost: false, gone: false, peerRun: null, mine: null, rematch: { me: false, peer: false } });

/** One action -> { room, send: [{ event, payload }], events: [{ type, ... }] }. The input room is not changed. */
export function reduce(room, action) {
  const now = action.now;
  let r = { ...room, at: { ...room.at } };
  const send = [];
  const events = [];
  const out = (event, payload = {}) => send.push({ event, payload: { from: r.me.id, ...payload } });
  const fail = (error) => {
    r.phase = "error";
    r.error = error;
    events.push({ type: "error", error });
  };
  const racing = () => r.phase === "play" || r.phase === "result";

  switch (action.type) {
    case "joined":
      r.at.joined = now;
      if (r.role === "host") r.phase = "waiting";
      else {
        r.phase = "joining";
        r.at.hello = now;
        out("hello", card());
      }
      break;

    case "fail":
      if (racing()) r.lost = true;
      else if (r.phase !== "left" && r.phase !== "error") fail("unreachable");
      break;

    case "recv":
      receive(action.event, action.payload ?? {});
      break;

    case "start":
      if (r.role === "host" && r.phase === "lobby" && r.peer) {
        out("start", { round: r.round + 1 });
        beginRace(r.round + 1);
      }
      break;

    case "tick":
      tick(action.mine);
      break;

    case "state":
      if (r.phase === "play" && action.mine) sendState(action.mine);
      break;

    case "finish":
      if (r.phase === "play") {
        sendState(action.mine);
        r.phase = "result";
        r.at.hb = now;
        settle();
      }
      break;

    case "rematch":
      if (r.phase === "result" && !r.gone && !r.rematch.me) {
        r.rematch = { ...r.rematch, me: true };
        out("rematch");
        if (r.rematch.peer) toLobby();
      }
      break;

    case "leave":
      if (r.phase !== "connecting" && r.phase !== "error" && r.phase !== "left") out("bye");
      r.phase = "left";
      break;
  }
  return { room: r, send, events };

  // who I am, for a hello or welcome
  function card() {
    return { name: r.me.name, sleigh: r.me.sleigh, hat: r.me.hat };
  }

  function sendState(mine) {
    r.mine = mine;
    r.at.state = now;
    out("state", { round: r.round, ...mine });
  }

  function beginRace(round) {
    r = { ...fresh(r), phase: "play", round };
    events.push({ type: "start" });
  }

  // in my result with the peer lost and not finished: the result is decided by the disconnect and must not flip
  // later, so the peer is dropped (gone) and told so (bye) in case they can still hear me. A peer whose run is already
  // final cannot flip anything: a quiet spell then just waits for them to come back (rematch still works).
  function settle() {
    if (r.phase !== "result" || !r.lost || r.gone || finished(r.peerRun)) return;
    r.gone = true;
    out("bye");
  }

  // the peer asked for a rematch (a message, an hb flag, or an hb from the lobby they already went back to)
  // (they may ask while I still play: it is kept for when I finish)
  function peerRematch() {
    if (!racing() || r.gone) return;
    r.rematch = { ...r.rematch, peer: true };
    if (r.phase === "result" && r.rematch.me) toLobby();
  }

  function toLobby() {
    r = { ...fresh(r), phase: "lobby" };
    r.at.hb = now;
    events.push({ type: "lobby" });
  }

  function tick(mine) {
    if (r.phase === "joining") {
      if (now - r.at.joined >= JOIN_WAIT) return fail("notfound");
      if (now - r.at.hello >= HELLO_EVERY) {
        r.at.hello = now;
        out("hello", card());
      }
      return;
    }
    if (r.peer && !r.lost && now - r.at.heard >= SILENCE) peerQuit(false);
    if (r.phase === "play" && mine && now - r.at.state >= STATE_EVERY - STATE_SLACK) sendState(mine);
    // no hb to a peer who is gone: one that missed the bye then sees me go quiet and times out as well
    if ((r.phase === "lobby" || r.phase === "result") && r.peer && !r.gone && now - r.at.hb >= HB_EVERY - 1e-9) {
      r.at.hb = now;
      const hb = { round: r.round, phase: r.phase };
      if (r.phase === "result") Object.assign(hb, { final: r.mine, rematch: r.rematch.me });
      out("hb", hb);
    }
  }

  // the peer went quiet (`left`: said bye). In the lobby the host waits for someone new and a guest is done;
  // mid-race their last state stands, marked lost.
  function peerQuit(left) {
    if (r.phase === "lobby" || r.phase === "waiting") {
      if (r.role === "host") {
        r.peer = null;
        r.phase = "waiting";
        events.push({ type: "lobby" });
      } else fail("lost");
      return;
    }
    r.lost = true;
    r.gone = r.gone || left;
    settle();
    events.push({ type: "lost" });
  }

  function receive(event, p) {
    const sender = p.from;
    if (!idOk(sender)) return;
    if (event === "hello" && r.role === "host") {
      if (r.phase !== "waiting" && r.phase !== "lobby" && r.phase !== "play" && r.phase !== "result") return;
      if (r.peer && r.peer.id !== sender) return out("full", { to: sender });
      if (r.peer && r.gone) return;
      const first = !r.peer;
      r.peer = { id: sender, ...peerCard(p) };
      r.at.heard = now;
      r.lost = false;
      out("welcome", { ...card(), to: sender });
      if (first) {
        r.phase = "lobby";
        r.at.hb = now;
        events.push({ type: "peer" });
      }
      return;
    }
    if (r.role === "guest" && r.phase === "joining") {
      if (p.to !== r.me.id) return;
      if (event === "welcome") {
        r.peer = { id: sender, ...peerCard(p) };
        r.phase = "lobby";
        r.at.heard = r.at.hb = now;
        events.push({ type: "peer" });
      } else if (event === "full") fail("full");
      return;
    }
    if (!r.peer || sender !== r.peer.id || r.gone) return;
    if ((event === "start" || event === "state" || event === "hb") && !roundOk(p.round)) return;
    r.at.heard = now;
    r.lost = false;
    // a guest that missed the host's start learns of the new round from it, or from the first state of that round
    const newRound = r.role === "guest" && (r.phase === "lobby" || r.phase === "result") && p.round > r.round;
    switch (event) {
      case "start":
        if (newRound) beginRace(p.round);
        break;
      case "state": {
        const s = cleanRun(p);
        if (!s) break;
        if (newRound) beginRace(p.round);
        if (!racing() || p.round !== r.round) break;
        r.peerRun = s;
        events.push({ type: "peerState", s });
        break;
      }
      case "hb":
        if (p.round !== r.round || !racing()) break;
        if (p.phase === "result") {
          const s = cleanRun(p.final);
          if (s && finished(s) && !finished(r.peerRun)) {
            r.peerRun = s;
            events.push({ type: "peerState", s });
          }
          if (p.rematch === true) peerRematch();
        } else if (p.phase === "lobby") peerRematch();
        break;
      case "rematch":
        peerRematch();
        break;
      case "bye":
        peerQuit(true);
        break;
    }
  }
}
