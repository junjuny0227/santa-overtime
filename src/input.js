import { actionFor } from "./keymap.js";

/** Is this keydown target a text field (the ranking nickname input)? Keys typed there are text, not game input. */
export function isTextEntry(target) {
  return Boolean(target?.closest?.("input, textarea"));
}

/** Action-based keyboard input. `target` is any EventTarget (e.g. window). */
export function createInput(target, getKeys) {
  const down = new Set();
  const held = new Map(); // code -> action recorded at keydown, so keyup releases it even if the keys were remapped meanwhile
  const pressed = new Set();

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey) return; // keep browser shortcuts working
    if (isTextEntry(e.target)) return; // typing a nickname: Space, M, P, Esc and W/S are just letters
    const action = actionFor(getKeys(), e.code);
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    held.set(e.code, action);
    down.add(action);
    pressed.add(action);
  }

  function onKeyUp(e) {
    const action = held.get(e.code);
    if (!action) return;
    held.delete(e.code);
    down.delete(action);
  }

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);

  return {
    isDown: (a) => down.has(a),
    consumePressed: (a) => pressed.delete(a),
    /** Forget held and pending keys (e.g. when the window loses focus). */
    reset() {
      down.clear();
      held.clear();
      pressed.clear();
    },
    dispose() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}
