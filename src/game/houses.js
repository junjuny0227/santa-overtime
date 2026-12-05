import { GROUND_Y } from "../config.js";

export const HOUSE_KINDS = [
  { w: 40, h: 34, cx: 26 },
  { w: 48, h: 40, cx: 32 },
  { w: 36, h: 46, cx: 22 },
];

export function bodyRect(house, screenX) {
  const { w, h } = HOUSE_KINDS[house.kind];
  return { x: screenX, y: GROUND_Y - h, w, h };
}

export function chimneyRect(house, screenX) {
  const { h, cx } = HOUSE_KINDS[house.kind];
  return { x: screenX + cx, y: GROUND_Y - h - 10, w: 8, h: 4 };
}
