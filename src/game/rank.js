// Tuned in Task 11 with headless bots: random/idle play stays 인턴 요정, a careful run
// lands in 정규직 루돌프, and 산타 본부장 needs a near-perfect combo run.
// Task 14 (harder crows): 팀장 눈사람 35000 -> 30000, so a strong run that falls late in stage 3 keeps its tier.
export const RANKS = [
  { min: 0, title: "인턴 요정" },
  { min: 5000, title: "신입 엘프" },
  { min: 12000, title: "정규직 루돌프" },
  { min: 30000, title: "팀장 눈사람" },
  { min: 70000, title: "산타 본부장" },
];

/** Title of the highest RANKS entry whose min <= score. */
export function rankFor(score) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (score >= r.min) title = r.title;
  }
  return title;
}
