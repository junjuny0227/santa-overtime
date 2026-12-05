/** True on a touch-only device or a very narrow window; the game needs a keyboard. */
export function isPhone({ coarse, fine, width }) {
  return (coarse && !fine) || width < 700;
}
