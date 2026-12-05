// Glue between the room reducer and the socket: one session per room visit. DOM-free; the clock, timers and
// WebSocket come in from main.js (or a test).
import { createRealtime, realtimeUrl } from "./realtime.js";
import { createRoom, reduce } from "./room.js";

const TICK_MS = 125; // the room's clock: 8 Hz states, heartbeats, timeouts (a hidden tab slows it to ~1 Hz)

/**
 * `sample()` is my current race state (or null outside a race); `onChange(room, events)` follows every action.
 * close() says bye and drops the socket.
 */
export function createSession({ ranking, WebSocket, timers, now, role, code, me, sample, onChange }) {
  let room = createRoom({ role, code, me });
  let rt = null;
  let tick = null;
  let closed = false;
  const stats = { sent: 0, received: 0 };

  function dispatch(action) {
    if (closed) return;
    const r = reduce(room, { ...action, now: now() });
    room = r.room;
    for (const m of r.send) if (rt?.send(m.event, m.payload)) stats.sent++;
    if (room.phase === "error") stop();
    onChange(room, r.events);
  }

  function stop() {
    closed = true;
    if (tick !== null) timers.clearInterval(tick);
    rt?.close();
  }

  rt = createRealtime({
    url: realtimeUrl(ranking.url, ranking.anonKey),
    topic: `santa-${code}`,
    WebSocket,
    timers,
    onStatus: (s) => dispatch({ type: s === "joined" ? "joined" : "fail" }),
    onMessage(event, payload) {
      stats.received++;
      dispatch({ type: "recv", event, payload });
    },
  });
  if (!closed) tick = timers.setInterval(() => dispatch({ type: "tick", mine: sample() }), TICK_MS);

  return {
    get room() {
      return room;
    },
    stats,
    dispatch,
    close() {
      dispatch({ type: "leave" });
      stop();
    },
  };
}
