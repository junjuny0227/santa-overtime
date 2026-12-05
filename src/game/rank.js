// Tuned in Task 11 with headless bots: random/idle play stays 인턴 요정, a careful run
// lands in 정규직 루돌프, and 산타 본부장 needs a near-perfect combo run.
// Task 14 (harder crows): 팀장 눈사람 35000 -> 30000, so a strong run that falls late in stage 3 keeps its tier.
// Task 20 (height bonus, up to x1.5): 팀장 눈사람 30000 -> 35000 and 산타 본부장 70000 -> 110000. Every house at x1.5 is
// 122625 on seed 1225 (81750 all low), so 본부장 needs at least half the drops high with an unbroken combo; a perfect
// run from mid height (98100 per house) stays 팀장. Careful bots stay 정규직 루돌프, low-flying good bots 루돌프/팀장.
export const RANKS = [
  { min: 0, title: "인턴 요정" },
  { min: 5000, title: "신입 엘프" },
  { min: 12000, title: "정규직 루돌프" },
  { min: 35000, title: "팀장 눈사람" },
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
