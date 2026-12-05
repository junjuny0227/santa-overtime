export const BASE_POINTS = 100;
export const LIT_BONUS = 1.5;
export const MAX_MULT = 5;
export const MAX_HEARTS = 3;
export const COMBO_STEP = 3;

export function newScore() {
  return { score: 0, streak: 0, maxStreak: 0, delivered: 0, hearts: MAX_HEARTS };
}

export function multiplier(streak) {
  return Math.min(MAX_MULT, 1 + Math.floor(streak / COMBO_STEP));
}

/** Points use the streak before this delivery is counted. */
export function onDeliver(s, { lit }) {
  const points = Math.round(BASE_POINTS * (lit ? LIT_BONUS : 1) * multiplier(s.streak));
  s.streak++;
  s.maxStreak = Math.max(s.maxStreak, s.streak);
  s.delivered++;
  s.score += points;
  return points;
}

export function onMiss(s) {
  s.streak = 0;
}

/** Returns the hearts left after the hit. */
export function onHit(s) {
  s.hearts = Math.max(0, s.hearts - 1);
  s.streak = 0;
  return s.hearts;
}

/** Returns the hearts after adding one, capped at MAX_HEARTS. */
export function onCocoa(s) {
  s.hearts = Math.min(MAX_HEARTS, s.hearts + 1);
  return s.hearts;
}
