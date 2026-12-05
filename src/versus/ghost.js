// The opponent's sleigh height over time. Samples arrive at about 8 Hz with network jitter; the ghost is drawn a
// little in the past so there is nearly always a sample on each side to interpolate between.
export const GHOST_DELAY = 0.15;
const KEEP = 16;

export function createGhostTrack() {
  let samples = []; // { y, at } by arrival time (seconds)
  return {
    push(y, at) {
      if (samples.length && at < samples.at(-1).at) return;
      samples.push({ y, at });
      if (samples.length > KEEP) samples = samples.slice(-KEEP);
    },
    /** The height to draw at `now`, or null before any sample. */
    yAt(now) {
      if (!samples.length) return null;
      const t = now - GHOST_DELAY;
      if (t <= samples[0].at) return samples[0].y;
      for (let i = 1; i < samples.length; i++) {
        const b = samples[i];
        if (t > b.at) continue;
        const a = samples[i - 1], k = b.at === a.at ? 1 : (t - a.at) / (b.at - a.at);
        return a.y + (b.y - a.y) * k;
      }
      return samples.at(-1).y;
    },
    size: () => samples.length,
    reset() {
      samples = [];
    },
  };
}
