// Crows: every `crowEvery` s (jittered) a flock of `flock` birds waving `wave` px. With `stagger`, a second flock
// follows the first that many seconds later at another height, so the player weaves between the two.
export const STAGES = [
  { id: 1, name: "저녁 마을", duration: 90, scroll: 40, bg: "snow", crowEvery: 10, flock: [1, 1], wave: 14, stagger: null, gustEvery: null, cocoaEvery: null },
  { id: 2, name: "눈보라 숲", duration: 90, scroll: 55, bg: "blizzard", crowEvery: 3.5, flock: [2, 3], wave: 6, stagger: null, gustEvery: 9, cocoaEvery: 25 },
  { id: 3, name: "오로라 북극", duration: 90, scroll: 70, bg: "aurora", crowEvery: 4.25, flock: [2, 3], wave: 6, stagger: [0.6, 0.9], gustEvery: 6, cocoaEvery: 25 },
];

export const FINALE_DURATION = 10;
