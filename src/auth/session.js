const SESSION_KEY = "santa-overtime:session";
const ROOM_KEY = "santa-overtime:pending-room";
const RESULT_KEY = "santa-overtime:pending-result";

/**
 * Login session token (local), the room code to rejoin after login (session) and a finished run waiting for
 * login (local). Storage may be missing or throw; then values live in memory for this page load only.
 */
export function createSessionStore(local, sessionStore) {
  const slot = (storage, key, encode = (v) => v, decode = (v) => v) => {
    let memory = null;
    return {
      get() {
        try {
          const raw = storage?.getItem(key);
          if (raw != null) return decode(raw);
        } catch {
          // fall through to memory
        }
        return memory;
      },
      set(value) {
        memory = value;
        try {
          storage?.setItem(key, encode(value));
        } catch {
          // blocked storage: kept in memory only
        }
      },
      clear() {
        memory = null;
        try {
          storage?.removeItem(key);
        } catch {
          // blocked storage
        }
      },
    };
  };
  const json = (storage, key) =>
    slot(storage, key, JSON.stringify, (raw) => {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    });

  const session = slot(local, SESSION_KEY);
  return {
    token: () => session.get(),
    set: (token) => session.set(token),
    clear: () => session.clear(),
    pendingRoom: slot(sessionStore, ROOM_KEY),
    pendingResult: json(local, RESULT_KEY),
  };
}
