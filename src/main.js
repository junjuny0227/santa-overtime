import { TITLE, VIEW_W, VIEW_H } from "./config.js";
import { fitScale } from "./scale.js";
import { createFx, createFrame, clearFrame, composite, backdrop } from "../vendor/pixelfx/core/index.js";
import * as snow from "../vendor/pixelfx/fx/weather/snow.js";

document.title = TITLE;

const canvas = document.getElementById("game");
const overlay = document.getElementById("overlay");
const ctx = canvas.getContext("2d");

function resize() {
  const k = fitScale(window.innerWidth, window.innerHeight);
  const w = VIEW_W * k, h = VIEW_H * k;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  overlay.style.width = `${w}px`;
  overlay.style.height = `${h}px`;
}
window.addEventListener("resize", resize);
resize();

const frame = createFrame(VIEW_W, VIEW_H);
const img = ctx.createImageData(VIEW_W, VIEW_H);
const sky = backdrop("sky", VIEW_W, VIEW_H);
const snowFx = createFx(snow, { x: snow.meta.origin[0], y: snow.meta.origin[1] });

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clearFrame(frame);
  snowFx.update(dt);
  snowFx.draw(frame);
  composite(frame, img.data, sky);
  ctx.putImageData(img, 0, 0);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
