// The 꾸미기·업적 panel: 4 sleigh colors and 4 hats (locked ones show a lock and the achievement that unlocks them),
// a preview of the sleigh as it will fly, and the 10 achievements with the coal count. Touches the DOM only when called.
import { SLEIGHS, HATS, unlocked, lockReason } from "../game/cosmetics.js";
import { ACHIEVEMENTS, COAL_GOAL } from "../game/achievements.js";
import { SLEIGH_LOOKS, SLEIGH_HULLS, PALS } from "../render/sprites.js";

export const ITEM_NAMES = {
  sleigh: { red: "빨간 썰매", green: "초록 썰매", blue: "파란 썰매", gold: "금색 썰매" },
  hat: { santa: "산타 모자", antler: "순록 뿔", soot: "숯검댕 모자", crown: "왕관" },
};

// a pixel padlock
const LOCK = `<svg viewBox="0 0 7 8" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="M2 0h3v1H2zM1 1h1v3H1zM5 1h1v3H5zM0 4h7v4H0z"/></svg>`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** `ui` is the overlay (the panel is adopted as one of its screens). Handlers: onPick(slot, id), onClose(). */
export function createWardrobe(ui, { onPick, onClose }) {
  const panel = el("section", "screen panel wardrobe");
  const preview = el("canvas", "ward-preview");
  preview.width = SLEIGH_LOOKS.santa[0][0].length;
  preview.height = SLEIGH_LOOKS.santa[0].length;

  const items = [];
  const group = (slot, ids, label) => {
    const row = el("div", "ward-row");
    row.append(el("span", "vs-label", label));
    for (const id of ids) {
      const b = el("button", "btn ward-item");
      b.type = "button";
      b.dataset.slot = slot;
      b.dataset.id = id;
      const swatch = el("span", "ward-swatch");
      if (slot === "sleigh") swatch.style.background = SLEIGH_HULLS[id].H;
      const lock = el("span", "lock");
      lock.innerHTML = LOCK;
      const why = el("span", "ward-why", lockReason(slot, id));
      if (slot === "sleigh") b.append(swatch);
      b.append(el("span", "ward-name", ITEM_NAMES[slot][id]), lock, why);
      // focus stays on the button, so the arrow-free keyboard path (Tab, Enter) keeps its place
      b.addEventListener("click", () => {
        if (!b.disabled) onPick(slot, id);
      });
      items.push({ slot, id, b, lock, why });
      row.append(b);
    }
    return row;
  };
  const left = el("div", "ward-left");
  left.append(preview, group("sleigh", SLEIGHS, "썰매"), group("hat", HATS, "모자"));

  const list = el("ol", "ach-list");
  const rows = ACHIEVEMENTS.map((a) => {
    const li = el("li", "ach");
    const count = el("span", "ach-count");
    const reward = a.reward ? el("span", "ach-reward", ITEM_NAMES[a.reward.slot][a.reward.id]) : "";
    li.append(el("span", "ach-name", a.name), el("span", "ach-desc", a.desc), count, reward);
    list.append(li);
    return { a, li, count };
  });

  const body = el("div", "ward-body");
  body.append(left, list);
  const closeBtn = el("button", "btn primary", "닫기");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", () => {
    closeBtn.blur();
    onClose();
  });
  panel.append(el("h2", "", "꾸미기·업적"), body, closeBtn);
  ui.adopt(panel);

  function drawPreview(look) {
    const ctx = preview.getContext("2d");
    if (!ctx) return;
    const pal = { ...PALS.sleigh, ...SLEIGH_HULLS[look.sleigh] };
    ctx.clearRect(0, 0, preview.width, preview.height);
    SLEIGH_LOOKS[look.hat][0].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!pal[row[x]]) continue;
        ctx.fillStyle = pal[row[x]];
        ctx.fillRect(x, y, 1, 1);
      }
    });
  }

  return {
    /** Shows (or refreshes) the panel for `progress` ({ achievements, coalTotal, look }). */
    show(progress) {
      const open = unlocked(progress.achievements);
      for (const { slot, id, b, lock, why } of items) {
        const free = (slot === "sleigh" ? open.sleighs : open.hats).has(id);
        b.disabled = !free;
        b.classList.toggle("locked", !free);
        lock.hidden = why.hidden = free;
        b.setAttribute("aria-pressed", String(progress.look[slot] === id));
      }
      for (const { a, li, count } of rows) {
        li.classList.toggle("done", progress.achievements.has(a.id));
        count.textContent = a.id === "coal20" ? `${Math.min(progress.coalTotal, COAL_GOAL)}/${COAL_GOAL}` : "";
        count.hidden = a.id !== "coal20";
      }
      drawPreview(progress.look);
      if (panel.hidden) {
        ui.hideAll();
        panel.hidden = false;
        closeBtn.focus();
      }
    },
    get open() {
      return !panel.hidden;
    },
  };
}
