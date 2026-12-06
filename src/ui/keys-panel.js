// The 키 설정 panel: one row per action with its 2 key slots. Click a slot, then press the key for it.
// Touches the DOM only when called; main.js sends it every keydown first (see handleKey).
import { ACTIONS, ACTION_NAMES, DEFAULT_KEYS, MAX_KEYS, bindable, assignKey, clearKey, keyLabel } from "../keymap.js";

const HINT = "칸을 누르고 쓸 키를 누르세요 · Esc 취소 · Backspace 지우기";
const REFUSED = "쓸 수 없는 키예요";
const REFUSED_MS = 2000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", () => onClick(b));
  return b;
}

/**
 * `ui` is the overlay (the panel is adopted as one of its screens). `getKeys()` is the current action→keys map,
 * `onChange(keys)` saves a new one (getKeys returns it afterwards), `onClose()` leaves the panel.
 */
export function createKeysPanel(ui, { getKeys, onChange, onClose }) {
  const panel = el("section", "screen panel keyset");
  let capturing = null; // null, or { action, slot } waiting for a key
  let hintTimer = null;
  // a Space keydown taken as a key leaves its keyup on the focused slot, and Firefox may click it (capture again)
  let swallowSpaceUp = false;

  const rows = ACTIONS.map((action) => {
    const row = el("div", "key-row");
    const none = el("span", "key-none", "없음");
    const slots = [];
    for (let slot = 0; slot < MAX_KEYS; slot++) {
      const b = button("", "btn key-slot", () => {
        capturing = { action, slot };
        draw();
      });
      b.dataset.action = action;
      b.dataset.slot = String(slot);
      slots.push(b);
    }
    const name = el("span", "key-name", ACTION_NAMES[action]);
    row.append(name, none, ...slots);
    return { row, action, none, slots };
  });

  const list = el("div", "key-list");
  list.append(...rows.map((r) => r.row));
  const hint = el("p", "key-hint", HINT);
  const buttons = el("div", "buttons");
  const closeBtn = button("닫기", "btn primary", (b) => {
    b.blur();
    onClose();
  });
  buttons.append(
    button("기본값으로", "btn", () => change(DEFAULT_KEYS)),
    closeBtn,
  );
  panel.append(el("h2", "", "키 설정"), list, hint, buttons);
  ui.adopt(panel);
  panel.addEventListener("keyup", (e) => {
    if (!swallowSpaceUp || e.code !== "Space") return;
    e.preventDefault();
    swallowSpaceUp = false;
  });

  function draw() {
    const keys = getKeys();
    for (const { action, none, slots } of rows) {
      none.hidden = keys[action].length > 0;
      slots.forEach((b, slot) => {
        const waiting = capturing?.action === action && capturing.slot === slot;
        b.textContent = waiting ? "키 입력…" : keys[action][slot] ? keyLabel(keys[action][slot]) : "—";
        b.classList.toggle("capturing", waiting);
      });
    }
  }

  function setHint(text) {
    clearTimeout(hintTimer);
    hint.textContent = text;
    if (text !== HINT) hintTimer = setTimeout(() => (hint.textContent = HINT), REFUSED_MS);
  }

  function change(keys) {
    capturing = null;
    onChange(keys);
    draw();
  }

  return {
    show() {
      capturing = null;
      setHint(HINT);
      draw();
      ui.hideAll();
      panel.hidden = false;
      closeBtn.focus();
    },
    hide() {
      capturing = null;
      swallowSpaceUp = false;
      panel.hidden = true;
    },
    isOpen() {
      return !panel.hidden;
    },
    isCapturing() {
      return capturing !== null;
    },
    /**
     * Every keydown while the panel is open is the panel's (true): none may reach the game or the title.
     * It cancels the browser's default too, except Tab, and Enter or Space on a button (keyboard use of the panel),
     * and shortcuts with Ctrl/Cmd. NumpadEnter is Enter.
     */
    handleKey(e) {
      if (panel.hidden) return false;
      if (e.ctrlKey || e.metaKey) return true;
      const onButton = Boolean(e.target?.closest?.("button"));
      if (!capturing) {
        const enter = e.code === "Enter" || e.code === "NumpadEnter";
        if (e.code === "Tab" || ((enter || e.code === "Space") && onButton)) return true;
        e.preventDefault();
        if (e.code === "Escape" || enter) onClose();
        return true;
      }
      e.preventDefault();
      if (e.code === "Space") swallowSpaceUp = true;
      const { action, slot } = capturing;
      if (e.code === "Escape") {
        capturing = null;
        draw();
      } else if (e.code === "Backspace" || e.code === "Delete") change(clearKey(getKeys(), action, slot));
      else if (!bindable(e.code)) setHint(REFUSED);
      else change(assignKey(getKeys(), action, slot, e.code));
      return true;
    },
  };
}
