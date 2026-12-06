export const ACTIONS = ["up", "down", "bear", "train", "coal", "use", "pause", "mute"];

export const ACTION_NAMES = {
  up: "위",
  down: "아래",
  bear: "곰인형 던지기",
  train: "기차 던지기",
  coal: "석탄 던지기",
  use: "아이템",
  pause: "일시정지",
  mute: "음소거",
};

export const DEFAULT_KEYS = {
  up: ["ArrowUp"],
  down: ["ArrowDown"],
  bear: ["KeyA"],
  train: ["KeyS"],
  coal: ["KeyD"],
  use: ["ShiftLeft", "ShiftRight"],
  pause: ["Escape", "KeyP"],
  mute: ["KeyM"],
};

export const MAX_KEYS = 2;

/** Fixed keys that can't be bound (Backspace/Delete are "clear" in the key settings screen). */
export const RESERVED = [
  "Enter", "NumpadEnter", "Tab", "KeyF", "KeyH", "KeyC", "Backspace", "Delete",
  "ControlLeft", "ControlRight", "MetaLeft", "MetaRight",
];

export function bindable(code) {
  return typeof code === "string" && /^[A-Za-z0-9]{1,24}$/.test(code) && !RESERVED.includes(code);
}

export function cleanKeys(raw) {
  const isObj = raw !== null && typeof raw === "object" && !Array.isArray(raw);
  const used = new Set();
  const out = {};
  for (const action of ACTIONS) {
    const src = isObj && Array.isArray(raw[action]) ? raw[action].filter(bindable) : DEFAULT_KEYS[action];
    const list = [];
    for (const code of src) {
      if (used.has(code) || list.includes(code)) continue;
      list.push(code);
      if (list.length === MAX_KEYS) break;
    }
    for (const code of list) used.add(code);
    out[action] = list;
  }
  return out;
}

function without(keys, code) {
  const out = {};
  for (const action of ACTIONS) out[action] = keys[action].filter((c) => c !== code);
  return out;
}

export function assignKey(keys, action, slot, code) {
  // already in this action's other slot: the two swap, so neither key is lost
  const at = keys[action].indexOf(code);
  if (at !== -1 && slot < keys[action].length) {
    const out = {};
    for (const a of ACTIONS) out[a] = [...keys[a]];
    [out[action][at], out[action][slot]] = [out[action][slot], out[action][at]];
    return out;
  }
  const out = without(keys, code);
  const list = out[action];
  if (slot < list.length) list[slot] = code;
  else list.push(code);
  out[action] = list.slice(0, MAX_KEYS);
  return out;
}

export function clearKey(keys, action, slot) {
  const out = {};
  for (const a of ACTIONS) out[a] = [...keys[a]];
  out[action].splice(slot, 1);
  return out;
}

/** The keys in force: the player's, or the defaults before login. */
export function keysFor(progress) {
  return progress?.keys ?? DEFAULT_KEYS;
}

export function actionFor(keys, code) {
  return ACTIONS.find((a) => keys[a].includes(code)) ?? null;
}

const LABELS = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  ShiftLeft: "왼Shift",
  ShiftRight: "오른Shift",
  Escape: "Esc",
};

export function keyLabel(code) {
  if (LABELS[code]) return LABELS[code];
  const m = /^(?:Key|Digit)([A-Z0-9])$/.exec(code);
  return m ? m[1] : code;
}

export function keysText(keys, action) {
  const list = keys[action];
  if (list.length === 0) return "없음";
  if (list.length === 2 && list.includes("ShiftLeft") && list.includes("ShiftRight")) return "Shift";
  return list.map(keyLabel).join("/");
}
