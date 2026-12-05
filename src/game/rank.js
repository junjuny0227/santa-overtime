// Thresholds are provisional; they are tuned in Task 11.
export const RANKS = [
  { min: 0, title: "인턴 요정" },
  { min: 2000, title: "신입 엘프" },
  { min: 6000, title: "정규직 루돌프" },
  { min: 12000, title: "팀장 눈사람" },
  { min: 20000, title: "산타 본부장" },
];

/** Title of the highest RANKS entry whose min <= score. */
export function rankFor(score) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (score >= r.min) title = r.title;
  }
  return title;
}
