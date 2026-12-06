// Draws the favicon: a 16 x 16 pixel present in the game's red and gold, written as favicon.png (32 x 32) and
// apple-touch-icon.png (180 x 180, on the night sky). Run from anywhere: node tools/favicon.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const ART = [
  "................",
  "..kkk......kkk..",
  ".kYYyk....kyYYk.",
  ".kYk.kykkyk.kYk.",
  "..kyykYYYykyyk..",
  "kkkkkkkYykkkkkkk",
  "kRRRRRRYyrrrrrrk",
  "kddddddYyddddddk",
  ".kkkkkkYykkkkkk.",
  ".kRrrrrYyrrrrdk.",
  ".kRrrrrYyrrrrdk.",
  ".kYYYYYYyyyyyyk.",
  ".kRrrrrYyrrrrdk.",
  ".kRrrrrYyrrrrdk.",
  ".kddddoYyoddddk.",
  "..kkkkkkkkkkkk..",
];
// src/render/palette.js XMAS: red 4/3/2, gold 4/3/2, and the outline ink
const PAL = { k: "#1a1020", R: "#f05a48", r: "#d0302e", d: "#9a1a26", Y: "#ffd85a", y: "#e8a828", o: "#b07018" };
const SKY = "#141a3a";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// size x size RGBA: the art scaled by k, centered, over bg (null: transparent)
function draw(size, k, bg) {
  const px = new Uint8Array(size * size * 4), off = (size - 16 * k) >> 1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const ax = Math.floor((x - off) / k), ay = Math.floor((y - off) / k);
      const ch = ax >= 0 && ay >= 0 && ax < 16 && ay < 16 ? ART[ay][ax] : ".";
      const c = PAL[ch] ?? bg;
      if (c) px.set([...rgb(c), 255], (y * size + x) * 4);
    }
  return px;
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return ~c >>> 0;
}
function png(size, px) {
  const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, out.length - 4)), out.length - 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8; // 8 bits per channel
  head[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) Buffer.from(px.subarray(y * size * 4, (y + 1) * size * 4)).copy(raw, y * (size * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

writeFileSync(join(ROOT, "favicon.png"), png(32, draw(32, 2, null)));
writeFileSync(join(ROOT, "apple-touch-icon.png"), png(180, draw(180, 10, SKY)));
