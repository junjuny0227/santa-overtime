// Tuned with headless bots; the current thresholds are from the last note below. Task 11 first set them so random/idle
// play stays 인턴 요정, a careful run lands in 정규직 루돌프, and 산타 본부장 needs a near-perfect combo run.
// Task 14 (harder crows): 팀장 눈사람 35000 -> 30000, so a strong run that falls late in stage 3 keeps its tier.
// Task 20 (height bonus up to x1.5; only a house's first gift scores): 팀장 눈사람 30000 -> 40000, 산타 본부장
// 70000 -> 110000. On seed 1225, one gift into each of the 149 reachable houses with no combo break scores 82250 all
// low, 98700 all mid and 123375 all high. So 본부장 needs high drops on top of a perfect combo: at best about 37-40% of
// them (the rest mid, the highs on lit houses at x5), and half or more in real play with a break or two (each costs about
// 4000). A flawless bot dropping mostly from mid height (102770) stays 팀장, one that cruises high (65% high drops,
// 113945) makes it. Careful bots stay 정규직 루돌프 (max 37060); good bots are 팀장, and 7 of 10 good bots that hug the
// roofs reach it too (the rest 루돌프).
// Later (user playtest: past 20-30k felt out of reach): a missed gift now costs one combo step instead of the whole
// combo (crow hits still reset it). Flawless runs are unchanged (102770 / 113945); careful bots rose from 15700-34600 to
// 16950-60790. 팀장 눈사람 40000 -> 30000 (careful bots that clear stage 3 reach it, the ones that fall stay 루돌프),
// 산타 본부장 110000 -> 80000 (a flawless combo run, or a strong one with a few misses).
export const RANKS = [
  { min: 0, title: "인턴 요정" },
  { min: 5000, title: "신입 엘프" },
  { min: 12000, title: "정규직 루돌프" },
  { min: 30000, title: "팀장 눈사람" },
  { min: 80000, title: "산타 본부장" },
];

/** Title of the highest RANKS entry whose min <= score. */
export function rankFor(score) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (score >= r.min) title = r.title;
  }
  return title;
}
