import { VIEW_W, VIEW_H } from "./config.js";

/**
 * The scale that makes the 320x180 view as big as winW x winH allows, keeping 16:9. Not whole numbers: at today's
 * sizes a view pixel spans 4-8 screen pixels, so one a pixel wider than its neighbour is not something you see,
 * and a full screen beats crisp-but-boxed (the user's call).
 */
export function fitScale(winW, winH) {
  return Math.min(winW / VIEW_W, winH / VIEW_H);
}
