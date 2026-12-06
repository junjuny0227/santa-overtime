// The shareable result card (1200x630) and its helpers. Nothing here touches the DOM until a function runs.
import { TITLE, GAME_URL, VIEW_W, VIEW_H, COURSE_SEED } from "../config.js";
import { createGame, startGame, stepGame, COUNTDOWN } from "../game/state.js";
import { createFxManager } from "../render/fx.js";
import { createView } from "../render/renderer.js";

const W = 1200, H = 630, K = 4;
const FONT = "Galmuri11";
// rows 22..179 (158 rows x4 = 632) of the 320x180 view, cropped to 630 by the canvas; the ground stays in
const CROP = { x: 10, y: 22, w: W / K, h: Math.ceil(H / K) };
const SCENE_SECONDS = 9;

export function shareText({ delivered, maxStreak, score, rank }) {
  return `🎅 ${TITLE} — 선물 ${delivered}개 배송 완료! 최고 콤보 x${maxStreak}, ${score}점으로 '${rank}' 달성. 이겨볼 사람?\n${GAME_URL}`;
}

// A frame of the real game (snow, houses, the sleigh) with no HUD, painted by the game's own renderer.
export function cardGame() {
  const game = createGame(COURSE_SEED);
  startGame(game);
  stepGame(game, COUNTDOWN + 0.01);
  for (let t = 0; t < SCENE_SECONDS; t += 1 / 60) stepGame(game, 1 / 60, {});
  game.world.sleigh.y = 52;
  game.world.invuln = 0;
  game.world.items = []; // no pickup in the card scene
  game.mode = "result"; // the HUD is hidden in result mode
  return game;
}

function sceneBytes() {
  const game = cardGame(), fxm = createFxManager(), view = createView();
  fxm.setBackground(game.world.stage.bg);
  for (let t = 0; t < 4; t += 1 / 30) fxm.update(1 / 30);
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  view.render(game, fxm, 0, out);
  return out;
}

// text with a hard (unblurred) offset shadow, so it stays crisp in the PNG
function text(ctx, str, x, y, size, color, shadow = "#0b0a14", offset = Math.max(2, Math.round(size / 14))) {
  ctx.font = `${size}px ${FONT}, sans-serif`;
  ctx.fillStyle = shadow;
  ctx.fillText(str, x + offset, y + offset);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export async function renderCard(summary) {
  await document.fonts.load(`48px ${FONT}`);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const src = document.createElement("canvas");
  src.width = VIEW_W;
  src.height = VIEW_H;
  src.getContext("2d").putImageData(new ImageData(sceneBytes(), VIEW_W, VIEW_H), 0, 0);
  ctx.fillStyle = "#0b0a14";
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, CROP.x, CROP.y, CROP.w, CROP.h, 0, 0, CROP.w * K, CROP.h * K);

  // a dark panel for the text, with a gold double edge
  const px = 130, py = 196, pw = W - 260, ph = 282;
  ctx.fillStyle = "rgba(10, 10, 26, 0.74)";
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = "#e8a828";
  ctx.fillRect(px, py, pw, 4);
  ctx.fillRect(px, py + ph - 4, pw, 4);
  ctx.fillStyle = "#b07018";
  ctx.fillRect(px, py + 4, pw, 4);
  ctx.fillRect(px, py + ph - 8, pw, 4);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  text(ctx, TITLE, W / 2, 84, 52, "#ff9a7e", "#5a1020", 4);
  if (summary.score !== undefined) {
    text(ctx, summary.rank, W / 2, py + 150, 96, "#ffd85a", "#6a3e0c", 7);
    text(ctx, `배송 ${summary.delivered}개 · 최고 콤보 x${summary.maxStreak} · ${summary.score}점`, W / 2, py + 232, 36, "#fff3b8");
  } else {
    // a long title line (the link-preview image) shrinks to fit inside the panel
    ctx.font = `112px ${FONT}, sans-serif`;
    const size = Math.min(112, Math.floor((112 * (pw - 60)) / ctx.measureText(summary.rank).width));
    text(ctx, summary.rank, W / 2, py + 125 + size / 2, size, "#ffd85a", "#6a3e0c", Math.max(2, Math.round(size / 14)));
  }
  text(ctx, GAME_URL, W / 2, H - 22, 22, "#fff3b8");
  return canvas;
}

export function downloadCard(canvas, filename) {
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
}

export async function copyText(str) {
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.append(ta);
    ta.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}
