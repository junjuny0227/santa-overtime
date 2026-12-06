// Browser full screen for the whole page: the view then fits the bigger integer scale (resize picks it up).
import { isTextEntry } from "../input.js";

// `doc` is the document; iPhone Safari has no element full screen, so there is no button there.

export function canFullscreen(doc) {
  return Boolean(doc.fullscreenEnabled && doc.documentElement?.requestFullscreen);
}

/** In when windowed, out when full. A refused request (no user gesture, a browser policy) is ignored. */
export async function toggleFullscreen(doc) {
  if (!canFullscreen(doc)) return;
  try {
    if (doc.fullscreenElement) await doc.exitFullscreen();
    else await doc.documentElement.requestFullscreen();
  } catch {
    // stay as we are
  }
}

/** F, outside a text field, on any screen. Checked on keydown itself: full screen needs the key press as its gesture. */
export function fullscreenKey(e) {
  return e.code === "KeyF" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !isTextEntry(e.target);
}
