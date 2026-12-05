// Tuned in Task 11 with headless bots: random/idle play stays 인턴 요정, a careful run
// lands in 정규직 루돌프, and 산타 본부장 needs a near-perfect combo run.
// Task 14 (harder crows): 팀장 눈사람 35000 -> 30000, so a strong run that falls late in stage 3 keeps its tier.
// Task 20 (height bonus up to x1.5; only a house's first gift scores): 팀장 눈사람 30000 -> 40000, 산타 본부장
// 70000 -> 110000. On seed 1225, one gift into every house with no combo break scores 81750 all low, 98100 all mid and
// 122625 all high, so 본부장 needs about half the drops high even with a perfect combo: a flawless bot dropping mostly
// from mid height (102770) stays 팀장, one that cruises high (65% high drops, 113945) makes it. Careful bots stay
// 정규직 루돌프 (max 37060); good bots are 팀장, and 7 of 10 good bots that hug the roofs reach it too (the rest 루돌프).
export const RANKS = [
  { min: 0, title: "인턴 요정" },
  { min: 5000, title: "신입 엘프" },
  { min: 12000, title: "정규직 루돌프" },
  { min: 40000, title: "팀장 눈사람" },
  { min: 110000, title: "산타 본부장" },
];

/** Title of the highest RANKS entry whose min <= score. */
export function rankFor(score) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (score >= r.min) title = r.title;
  }
  return title;
}
