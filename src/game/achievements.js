import { buildCourse } from "./spawn.js";
import { STAGES } from "./stages.js";
import { RANKS } from "./rank.js";
import { COURSE_SEED } from "../config.js";

export const ACHIEVEMENTS = [
  { id: "first", name: "첫 배달", desc: "맞는 선물 1개", reward: null },
  { id: "perfect1", name: "정중앙!", desc: "퍼펙트 1회", reward: null },
  { id: "perfect10", name: "퍼펙트 장인", desc: "한 판에 퍼펙트 10회", reward: { slot: "sleigh", id: "gold" } },
  { id: "combo30", name: "콤보 마스터", desc: "한 판 최고 콤보 30", reward: { slot: "sleigh", id: "blue" } },
  { id: "coal20", name: "공정한 산타", desc: "석탄을 맞게 누적 20개", reward: { slot: "hat", id: "soot" } },
  { id: "nomiss", name: "노 미스", desc: "한 스테이지를 miss·틀린 선물 0으로 완주", reward: { slot: "sleigh", id: "green" } },
  { id: "nocrow", name: "까마귀 무시", desc: "3스테이지까지 완주하며 까마귀에 한 번도 안 맞음", reward: { slot: "hat", id: "antler" } },
  { id: "items4", name: "아이템 수집가", desc: "한 판에 아이템 4종 모두 사용", reward: null },
  { id: "clear", name: "야근 끝", desc: "3스테이지까지 완주", reward: null },
  { id: "boss", name: "산타 본부장", desc: "최고 등급 점수 달성", reward: { slot: "hat", id: "crown" } },
];

export const COAL_GOAL = 20;

// Coal houses on the shared course (seed 1225, all stages): the most coal one run can deliver.
export const COAL_MAX_PER_RUN = STAGES.reduce(
  (sum, stage) => sum + buildCourse(stage, COURSE_SEED).houses.filter((h) => h.order === "coal").length,
  0,
);

const ITEM_KINDS = ["nose", "scarf", "magnet", "drink"];

export function newRunStats() {
  return { delivered: 0, perfect: 0, maxStreak: 0, coal: 0, stageMisses: 0, cleanStages: 0, crowHits: 0, itemsUsed: new Set(), cleared: false, score: 0 };
}

/** Folds one frame's events (and the game's running score) into the run's stats. */
export function trackEvents(stats, events, game) {
  for (const e of events) {
    switch (e.type) {
      case "deliver":
        stats.delivered++;
        if (e.perfect) stats.perfect++;
        if (e.order === "coal") stats.coal++;
        break;
      case "wrong":
      case "miss":
        stats.stageMisses++;
        break;
      case "crow-hit":
        stats.crowHits++;
        break;
      case "item-use":
        stats.itemsUsed.add(e.kind);
        break;
      case "mode":
        if (e.mode === "countdown") stats.stageMisses = 0;
        else if (e.mode === "transition" || e.mode === "finale") {
          if (stats.stageMisses === 0) stats.cleanStages++;
        } else if (e.mode === "result") stats.cleared = game.cleared;
        break;
    }
  }
  stats.score = game.score.score;
  stats.maxStreak = game.score.maxStreak;
}

const RULES = {
  first: (s) => s.delivered >= 1,
  perfect1: (s) => s.perfect >= 1,
  perfect10: (s) => s.perfect >= 10,
  combo30: (s) => s.maxStreak >= 30,
  coal20: (s, saved) => saved.coalTotal + s.coal >= COAL_GOAL,
  nomiss: (s) => s.cleanStages >= 1,
  nocrow: (s) => s.cleared && s.crowHits === 0,
  items4: (s) => ITEM_KINDS.every((k) => s.itemsUsed.has(k)),
  clear: (s) => s.cleared,
  boss: (s) => s.score >= RANKS.at(-1).min,
};

/** Ids of achievements the run has earned that are not yet saved. */
export function unlockedNow(stats, saved) {
  return ACHIEVEMENTS.filter((a) => !saved.achievements.has(a.id) && RULES[a.id](stats, saved)).map((a) => a.id);
}
