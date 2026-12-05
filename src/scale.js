import { VIEW_W, VIEW_H } from "./config.js";

/** Largest integer k >= 1 such that the 320x180 view fits in winW x winH. */
export function fitScale(winW, winH) {
  return Math.max(1, Math.floor(Math.min(winW / VIEW_W, winH / VIEW_H)));
}
