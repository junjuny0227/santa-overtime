import { MAX_HEARTS, BASE_POINTS, LIT_BONUS, MAX_MULT, COMBO_STEP, HEIGHT_BONUS, PERFECT_BONUS } from "../game/score.js";
import { ITEM_DUR } from "../game/items.js";
import { RANKS } from "../game/rank.js";
import { STAGES, FINALE_DURATION } from "../game/stages.js";
import { DEFAULT_KEYS, keysText } from "../keymap.js";

const KEY = "santa-overtime:howto-seen";

/** First-visit flag. Storage may be missing or throw; then it is remembered for this page load only. */
export function createHowtoSeen(storage) {
  let seenInMemory = false;
  return {
    shouldShow() {
      if (seenInMemory) return false;
      try {
        return storage?.getItem(KEY) !== "1";
      } catch {
        return true;
      }
    },
    markSeen() {
      seenInMemory = true;
      try {
        storage?.setItem(KEY, "1");
      } catch {
        // blocked storage: it just shows again next visit
      }
    },
  };
}

export const STAGE_TRAITS = {
  1: "까마귀가 한 마리씩",
  2: "돌풍과 까마귀 편대",
  3: "가장 빠르고 편대가 둘씩",
};

/**
 * The how-to's pages as `{ id, title, scene, items }`, in order: pages 1-5 play their scene (howto-scenes.js) over a few
 * short lines, page 6 is a table (rows of "cell · cell"). The text is built from the real game constants and the
 * current keys.
 */
export function howtoPages(keys = DEFAULT_KEYS) {
  const k = (action) => keysText(keys, action);
  const minutes = Math.round((STAGES.reduce((t, s) => t + s.duration, 0) + FINALE_DURATION) / 60);
  return [
    {
      id: "goal",
      title: "목표",
      scene: "goal",
      items: [
        "크리스마스 이브 야근! 굴뚝에 선물을 넣어 점수를 모으세요.",
        `${STAGES.length}개 스테이지, 약 ${minutes}분.`,
        "말풍선의 선물을 그 선물 키로 던지기 (곰인형 · 기차 · 석탄)",
        "석탄은 나쁜 아이 집에! 틀린 선물은 실패",
      ],
    },
    {
      id: "controls",
      title: "조작",
      scene: "controls",
      items: [
        `${k("up")} 위 · ${k("down")} 아래`,
        `${k("bear")} 곰인형 · ${k("train")} 기차 · ${k("coal")} 석탄`,
        `${k("pause")} 일시정지 · ${k("mute")} 음소거 · ${k("use")} 아이템 · F 전체화면`,
      ],
    },
    {
      id: "score",
      title: "점수",
      scene: "score",
      items: [
        `선물 1개 ${BASE_POINTS}점 · 한 집에는 선물 하나만 점수`,
        `연속 배송 ${COMBO_STEP}개마다 콤보 배수 +1 (최대 x${MAX_MULT})`,
        "놓치면 콤보 배수 -1, 맞으면 콤보 초기화",
        `불 켜진 집은 x${LIT_BONUS} · 높이 던질수록 ↑x${HEIGHT_BONUS[1]}, 최대 ↑x${HEIGHT_BONUS[2]}`,
        `굴뚝 정중앙에 넣으면 PERFECT! 점수 x${PERFECT_BONUS} (자석으로 끌린 선물 제외)`,
      ],
    },
    {
      id: "items",
      title: "아이템",
      scene: "items",
      items: [
        keys.use.length ? `${k("use")} 키로 사용 · 한 번에 하나만 보관` : "아이템 키 없음 · 키 설정에서 지정",
        `빨간 코: ${ITEM_DUR.nose}초 동안 모든 집이 불 켜진 집 (x${LIT_BONUS})`,
        `목도리: ${ITEM_DUR.scarf}초 동안 까마귀 한 번 막기`,
        `선물 자석: ${ITEM_DUR.magnet}초 동안 선물이 주문한 집 굴뚝으로`,
        `에너지 드링크: ${ITEM_DUR.drink}초 동안 콤보 +1, 놓쳐도 콤보 유지`,
      ],
    },
    {
      id: "danger",
      title: "위험",
      scene: "danger",
      items: [
        `하트 ${MAX_HEARTS}개, 까마귀에 맞으면 -1`,
        "까마귀는 썰매 높이를 노리고 와요",
        "오른쪽 끝 빨간 ! 표시는 썰매를 따라오다가, 까마귀가 나타나면 그 높이에 멈춰요",
        "썰매 위/아래 화살표는 돌풍이 그 방향으로 민다는 신호",
        "핫초코를 먹으면 하트 +1",
      ],
    },
    {
      id: "stages",
      title: "스테이지·칭호",
      scene: null,
      items: [
        ...STAGES.map((s) => `${s.id}. ${s.name} · ${STAGE_TRAITS[s.id]}`),
        ...RANKS.map((r) => `${r.title} · ${r.min}점 이상`),
      ],
    },
  ];
}
