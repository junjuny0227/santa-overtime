const KEY = "santa-overtime:muted";

/** Sound is on unless a mute was saved; missing, blocked or junk storage means on. */
export function loadMuted(storage) {
  try {
    return storage?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Remember the setting; a throwing storage just means it is kept in memory only. */
export function saveMuted(storage, muted) {
  try {
    storage?.setItem(KEY, muted ? "1" : "0");
  } catch {
    // private mode or blocked storage
  }
}
