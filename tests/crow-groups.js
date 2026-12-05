// Stage 3 sends its flocks in pairs (stage.stagger), the other stages one at a time. course.crows lists the flocks
// flat and in time order, so a group is that many adjacent flocks. This holds while a pair's second flock comes
// before the next pair's first: stagger[1] < 0.6 * crowEvery, the shortest jittered interval (tests assert it).
export function crowGroups(stage, flocks) {
  const n = stage.stagger ? 2 : 1;
  return Array.from({ length: Math.ceil(flocks.length / n) }, (_, i) => flocks.slice(i * n, i * n + n));
}
