export const BASE_POINTS = 100;
export const LIT_BONUS = 1.5;
export const MAX_MULT = 5;
export const MAX_HEARTS = 3;
export const COMBO_STEP = 3;
// Height bonus by how far a gift fell, in px, from its drop to the chimney opening it entered: low, mid, high.
// The longest falls are 82/76/70 px over the three house kinds (sleigh at minY). Mid starts once the sleigh's bottom
// is a sleigh-height (about 18 px) clear of the chimney; high is roughly the top third of the range (a 0.69 s fall).
export const HEIGHT_BONUS = [1, 1.2, 1.5];
export const HEIGHT_MID = 20;
export const HEIGHT_HIGH = 52;
// A gift whose centre lands within PERFECT_PX of the chimney centre (unaided by the magnet) is worth PERFECT_BONUS more.
export const PERFECT_PX = 2;
export const PERFECT_BONUS = 1.2;

export function newScore() {
  return { score: 0, streak: 0, maxStreak: 0, delivered: 0, hearts: MAX_HEARTS, item: null, held: "bear" };
}

export function multiplier(streak) {
  return Math.min(MAX_MULT, 1 + Math.floor(streak / COMBO_STEP));
}

/** Height tier (an index into HEIGHT_BONUS) of a gift that fell `fall` px into a chimney. */
export function heightTier(fall) {
  return fall >= HEIGHT_HIGH ? 2 : fall >= HEIGHT_MID ? 1 : 0;
}

/** Points use the streak before this delivery is counted. `height` is the heightTier; `boost` adds combo steps
 * on top of the multiplier (the energy drink's +1, which may pass MAX_MULT). */
export function onDeliver(s, { lit, height = 0, boost = 0, perfect = false }) {
  const points = Math.round(BASE_POINTS * (lit ? LIT_BONUS : 1) * (multiplier(s.streak) + boost) * HEIGHT_BONUS[height] * (perfect ? PERFECT_BONUS : 1));
  s.streak++;
  s.maxStreak = Math.max(s.maxStreak, s.streak);
  s.delivered++;
  s.score += points;
  return points;
}

/** A missed gift costs one combo step, not the whole combo: the streak drops to the start of the step below. */
export function onMiss(s) {
  s.streak = Math.max(0, (multiplier(s.streak) - 2) * COMBO_STEP);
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
