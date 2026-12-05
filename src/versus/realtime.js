// A minimal Supabase Realtime client (Phoenix protocol, JSON serializer 1.0.0) for one public Broadcast topic.
// No supabase-js: join, broadcast out and in, the 25 s socket heartbeat. No Presence, no Postgres changes.
const HEARTBEAT_MS = 25_000;
const JOIN_TIMEOUT_MS = 5_000;
const JOIN_REF = "1";

/** The websocket endpoint for a Supabase project URL and its publishable key. */
export function realtimeUrl(projectUrl, apiKey) {
  const host = new URL(projectUrl).host;
  return `wss://${host}/realtime/v1/websocket?apikey=${encodeURIComponent(apiKey)}&vsn=1.0.0`;
}

/**
 * Joins `realtime:<topic>` and relays its broadcasts. `onStatus` gets "joined" once the join is accepted, "error" if it
 * is refused or not answered in 5 s, and "closed" if the socket or channel fails after that. Each is reported once,
 * and never after our own close(). `WebSocket` and `timers` are injectable for the tests.
 */
export function createRealtime({ url, topic, WebSocket, timers = globalThis, onStatus, onMessage }) {
  const full = `realtime:${topic}`;
  let ref = Number(JOIN_REF);
  let joined = false;
  let done = false; // a status that ends the connection was reported, or we closed it
  let beat = null;
  let joinTimer = null;
  let ws = null;
  const api = { sent: 0, send, close };

  const push = (msg) => ws.send(JSON.stringify(msg));
  const nextRef = () => String(++ref);

  function stop() {
    done = true;
    joined = false;
    if (beat !== null) timers.clearInterval(beat);
    if (joinTimer !== null) timers.clearTimeout(joinTimer);
    beat = joinTimer = null;
    try {
      ws?.close();
    } catch {
      // already gone
    }
  }

  function fail(status) {
    if (done) return;
    stop();
    onStatus(status);
  }

  try {
    ws = new WebSocket(url);
  } catch {
    fail("closed");
    return api;
  }

  ws.onopen = () => {
    if (done) return;
    push({
      topic: full,
      event: "phx_join",
      payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false } },
      ref: JOIN_REF,
      join_ref: JOIN_REF,
    });
    beat = timers.setInterval(() => push({ topic: "phoenix", event: "heartbeat", payload: {}, ref: nextRef() }), HEARTBEAT_MS);
  };
  joinTimer = timers.setTimeout(() => fail("error"), JOIN_TIMEOUT_MS);

  ws.onmessage = (e) => {
    if (done) return;
    let m;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }
    if (m?.topic !== full) return;
    if (m.event === "phx_reply" && m.ref === JOIN_REF && !joined) {
      timers.clearTimeout(joinTimer);
      joinTimer = null;
      if (m.payload?.status !== "ok") return fail("error");
      joined = true;
      onStatus("joined");
    } else if (m.event === "broadcast" && m.payload?.type === "broadcast" && joined) {
      onMessage(m.payload.event, m.payload.payload);
    } else if (m.event === "phx_error" || m.event === "phx_close") {
      fail(joined ? "closed" : "error");
    }
  };
  ws.onerror = () => fail(joined ? "closed" : "error");
  ws.onclose = () => fail(joined ? "closed" : "error");

  /** Broadcast `event` with `payload` to the others on the topic. False when not joined (nothing is queued). */
  function send(event, payload) {
    if (!joined || done || ws.readyState !== 1) return false;
    push({ topic: full, event: "broadcast", payload: { type: "broadcast", event, payload }, ref: nextRef(), join_ref: JOIN_REF });
    api.sent++;
    return true;
  }

  function close() {
    if (done) return;
    stop();
  }

  return api;
}
