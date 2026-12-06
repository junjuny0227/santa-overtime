const KEY_ACTIONS = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "drop",
  ShiftLeft: "use",
  ShiftRight: "use",
  Escape: "pause",
  KeyP: "pause",
  KeyM: "mute",
  KeyQ: "swap",
};

export function keyToAction(code) {
  return KEY_ACTIONS[code] ?? null;
}

/** Is this keydown target a text field (the ranking nickname input)? Keys typed there are text, not game input. */
export function isTextEntry(target) {
  return Boolean(target?.closest?.("input, textarea"));
}

/** Action-based keyboard input. `target` is any EventTarget (e.g. window). */
export function createInput(target) {
  const down = new Set();
  const pressed = new Set();

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey) return; // keep browser shortcuts working
    if (isTextEntry(e.target)) return; // typing a nickname: Space, M, P, Esc and W/S are just letters
    const action = keyToAction(e.code);
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    down.add(action);
    pressed.add(action);
  }

  function onKeyUp(e) {
    const action = keyToAction(e.code);
    if (!action) return;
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
      pressed.clear();
    },
    dispose() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}
