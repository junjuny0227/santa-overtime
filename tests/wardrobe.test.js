import { test } from "node:test";
import assert from "node:assert/strict";
import { createWardrobe } from "../src/ui/wardrobe.js";
import { ACHIEVEMENTS } from "../src/game/achievements.js";
import { fakeDom, fakeUi } from "./fake-dom.js";

function setup(progress) {
  const root = fakeDom(), ui = fakeUi(root);
  const picks = [];
  let closed = 0;
  const w = createWardrobe(ui, { onPick: (slot, id) => picks.push([slot, id]), onClose: () => closed++ });
  w.show({ achievements: new Set(), coalTotal: 0, look: { sleigh: "red", hat: "santa" }, ...progress });
  const panel = ui.screens[0];
  const item = (slot, id) => panel.findAll((n) => n.tagName === "BUTTON" && n.dataset.slot === slot && n.dataset.id === id)[0];
  return { w, panel, picks, item, closed: () => closed };
}

test("locked items are not selectable and show their achievement", () => {
  const { panel, picks, item } = setup({ achievements: new Set(["combo30"]) });
  assert.ok(panel.shown);
  assert.equal(panel.byClass("ward-item").length, 8, "4 sleighs and 4 hats");
  const gold = item("sleigh", "gold");
  assert.equal(gold.disabled, true);
  assert.ok(gold.classList.contains("locked"));
  assert.ok(gold.byClass("ward-why").some((n) => n.shown && n.textContent === "퍼펙트 장인"), gold.textContent);
  assert.equal(gold.byClass("lock").filter((n) => n.shown).length, 1, "a lock icon");
  const crown = item("hat", "crown");
  assert.equal(crown.disabled, true);
  assert.ok(crown.textContent.includes("산타 본부장"));
  gold.click();
  crown.click();
  assert.deepEqual(picks, []);
  // the one unlocked by combo30, and the defaults, are open
  for (const [slot, id] of [["sleigh", "red"], ["sleigh", "blue"], ["hat", "santa"]]) {
    assert.equal(item(slot, id).disabled, false, id);
    assert.equal(item(slot, id).byClass("lock").filter((n) => n.shown).length, 0, id);
    assert.ok(!item(slot, id).byClass("ward-why").some((n) => n.shown), id);
  }
});

test("picking an unlocked one calls onPick(slot, id)", () => {
  const { picks, item, w } = setup({ achievements: new Set(["nocrow", "nomiss"]), look: { sleigh: "red", hat: "santa" } });
  assert.equal(item("sleigh", "red").getAttribute("aria-pressed"), "true", "the worn one is marked");
  assert.equal(item("hat", "antler").getAttribute("aria-pressed"), "false");
  item("hat", "antler").click();
  item("sleigh", "green").click();
  assert.deepEqual(picks, [["hat", "antler"], ["sleigh", "green"]]);
  // shown again with the new look, the mark moves
  w.show({ achievements: new Set(["nocrow", "nomiss"]), coalTotal: 0, look: { sleigh: "green", hat: "antler" } });
  assert.equal(item("hat", "antler").getAttribute("aria-pressed"), "true");
  assert.equal(item("hat", "santa").getAttribute("aria-pressed"), "false");
});

test("achievements list shows coal progress n/20", () => {
  const { panel, w } = setup({ achievements: new Set(["first", "clear"]), coalTotal: 7 });
  const rows = panel.byClass("ach");
  assert.equal(rows.length, ACHIEVEMENTS.length);
  ACHIEVEMENTS.forEach((a, i) => {
    assert.ok(rows[i].textContent.includes(a.name), a.name);
    assert.ok(rows[i].textContent.includes(a.desc), a.desc);
    assert.equal(rows[i].classList.contains("done"), a.id === "first" || a.id === "clear", a.id);
  });
  const coal = rows[ACHIEVEMENTS.findIndex((a) => a.id === "coal20")];
  assert.ok(coal.textContent.includes("7/20"), coal.textContent);
  w.show({ achievements: new Set(["coal20"]), coalTotal: 31, look: { sleigh: "red", hat: "santa" } });
  assert.ok(panel.byClass("ach")[4].textContent.includes("20/20"));
});

test("the close button calls onClose", () => {
  const { panel, closed } = setup({});
  panel.findAll((n) => n.tagName === "BUTTON" && n.textContent === "닫기")[0].click();
  assert.equal(closed(), 1);
});
