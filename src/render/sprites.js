// Sprite data: rows of characters, one palette per sprite (PALS). Drawn with Painter.sprite.
import { HOUSE_KINDS } from "../game/houses.js";
import { XMAS } from "./palette.js";
import { HATS, DEFAULT_LOOK } from "../game/cosmetics.js";

const [R0, R1, R2, R3, R4, R5] = XMAS.red;
const [, G1, G2, G3, G4, G5] = XMAS.green;
const [, Y1, Y2, Y3, Y4, Y5] = XMAS.gold;
const [, , S2, S3, S4, S5] = XMAS.snow;

// ---- the sleigh: Santa in red with his sack, a reindeer out front. 32 x 18; frames tilt the reindeer.
// The sleigh half (cols 0-18) stays put; the reindeer (cols 19-31) rides 2 px up or down and the reins follow.
// Rows 0-3 are left for the hat (HAT_ART); the hull is drawn in its own letters h/H/j (not the coat's r/R/d), so a
// sleigh color (SLEIGH_HULLS) repaints the hull and leaves Santa's coat red.
const SLEIGH_BODY = [
  "...................",
  "...................",
  "...................",
  "...................",
  "...gg..wssksS......",
  "..xXXx.cwwwwwwr....",
  ".xXXXXxrcwwwwwrrr..",
  "GxXXXXxrrrcwwrrrrk.",
  "jxxxxxxdrrrrwrrrd.G",
  "jGGGGGGGGGGGGGGGGGg",
  "jhHHHHHHHHHHHHHHHhG",
  "jhhhhghhhhhghhhhhG.",
  ".jjjjjjjjjjjjjjjG..",
  "...o.......o.....g.",
  ".gggggggggggggggg..",
  "...................",
];

// Hats over Santa's head: 11 x 5, drawn at HAT_AT in the 32 x 18 frame (body rows -1..3, cols 4-14). The top row
// stays clear left of col 8, where the held gift sits.
const HAT_AT = [4, 1];
export const HAT_ART = {
  santa: [
    "...........",
    "...........",
    "wW.drRRd...",
    "WwdrrRRRd..",
    ".w.wwwwwww.",
  ],
  antler: [
    "...........",
    "...B.B.B.B.",
    "...bbb.bbb.",
    "....b...b..",
    "...rRRRRRr.",
  ],
  soot: [
    "...........",
    "...........",
    "aA.zqQQz...",
    "AazqqQqQz..",
    ".a.aAaaaAa.",
  ],
  crown: [
    "...........",
    "....g.G.g..",
    "....GgvgG..",
    "....GGGGG..",
    "...wgggggw.",
  ],
};
const DEER_RUN = [
  "........e.e.e",
  ".........eee.",
  ".........bbb.",
  ".........bkBb",
  "........bbbbn",
  ".......bbb...",
  "......gbbb...",
  "....bBBBBBbb.",
  "...wbbbbbbbb.",
  "....nbbbbbbn.",
  "...nn....nn..",
  "..nn......nn.",
  ".k..........k",
  ".............",
];
const DEER_TUCK = [
  ...DEER_RUN.slice(0, 10),
  "....nn..nn...",
  ".....n...n...",
  ".....k...k...",
  ".............",
];
const MITTEN = [17, 7]; // in body rows
const COLLAR = [6, 6]; // in deer rows

function sleighFrame(deer, dy) {
  const H = 18, W = 32;
  const grid = Array.from({ length: H }, () => Array(W).fill("."));
  SLEIGH_BODY.forEach((row, r) => [...row].forEach((ch, c) => ch !== "." && (grid[r + 2][c] = ch)));
  deer.forEach((row, r) => [...row].forEach((ch, c) => ch !== "." && r + 2 + dy < H && (grid[r + 2 + dy][c + 19] = ch)));
  // reins: a straight line from the mitten to the collar
  const x0 = MITTEN[0] + 1, y0 = MITTEN[1] + 2, x1 = COLLAR[0] + 18, y1 = COLLAR[1] + 2 + dy;
  for (let x = x0; x <= x1; x++) {
    const y = Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    if (grid[y][x] === ".") grid[y][x] = "l";
  }
  return grid.map((r) => r.join(""));
}

const withHat = (frame, hat) =>
  frame.map((row, r) => {
    const art = HAT_ART[hat][r - HAT_AT[1]];
    if (!art) return row;
    return [...row].map((ch, c) => (art[c - HAT_AT[0]] ?? ".") !== "." ? art[c - HAT_AT[0]] : ch).join("");
  });
const BARE_FRAMES = [sleighFrame(DEER_RUN, 0), sleighFrame(DEER_TUCK, -2), sleighFrame(DEER_RUN, 2)];
/** The three frames (level, up, down) for each hat. */
export const SLEIGH_LOOKS = Object.fromEntries(HATS.map((hat) => [hat, BARE_FRAMES.map((f) => withHat(f, hat))]));
export const SLEIGH_FRAMES = SLEIGH_LOOKS[DEFAULT_LOOK.hat];
// hull colors per sleigh color: j edge, h body, H highlight
export const SLEIGH_HULLS = {
  red: { j: R2, h: R3, H: R4 },
  green: { j: G2, h: G3, H: G4 },
  blue: { j: "#2a4a9a", h: "#3e6ad0", H: "#7aa0f0" },
  gold: { j: Y1, h: Y2, H: Y5 },
};
export const SLEIGH_OFFSET = [0, -2]; // draw the frame here relative to the sleigh's (x, y)

// ---- houses: built from the HOUSE_KINDS boxes so the chimney sits exactly on the game's chimney rect.
const CHIMNEY_H = 10;
const STYLE = [
  { roof: 13, planks: true, floors: 1 },
  { roof: 15, planks: false, floors: 1 },
  { roof: 20, planks: true, floors: 2 },
];

function buildHouse(kind, lit) {
  const { w, h, cx } = HOUSE_KINDS[kind];
  const st = STYLE[kind];
  const H = h + CHIMNEY_H, top = CHIMNEY_H, eave = top + st.roof - 1;
  const g = Array.from({ length: H }, () => Array(w).fill("."));
  const set = (x, y, ch) => x >= 0 && y >= 0 && x < w && y < H && (g[y][x] = ch);
  const fill = (x, y, ww, hh, ch) => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) set(x + i, y + j, ch); };
  const hash = (a, b) => ((a * 73856093) ^ (b * 19349663) ^ (kind * 83492791)) >>> 0;

  // the roof: a gable, ridge narrow at the top, eaves overhanging the walls by 2 px; thick snow on top
  const half = w / 2;
  const inset = (y) => Math.max(0, Math.round((half - 3) * (1 - (y - top) / (eave - top))));
  const roofLeft = (y) => inset(y), roofRight = (y) => w - 1 - inset(y);
  // chimney first, so the roof's snow buries its foot
  for (let y = 0; y <= eave; y++) {
    if (y > top && roofLeft(y) <= cx && roofRight(y) >= cx + 7) break;
    for (let x = cx; x < cx + 8; x++) {
      // bricks 4 x 2 in running bond, lit on the left
      const i = x - cx, course = (y - 2) % 3, joint = (i + (Math.floor((y - 2) / 3) % 2 ? 2 : 0)) % 4 === 0;
      const brick = course === 2 || (joint && i > 0) || i === 7 ? "m" : i < 2 ? "C" : "c";
      set(x, y, y === 0 ? (x === cx || x === cx + 7 ? "w" : "W") : y === 1 ? (x === cx || x === cx + 7 ? "s" : "k") : brick);
    }
  }
  for (let y = top; y <= eave; y++) {
    const l = roofLeft(y), r = roofRight(y), d = y - top;
    for (let x = l; x <= r; x++) {
      if (y > top + 1 && x >= cx && x < cx + 8 && g[y][x] !== "." && y < top + 3) continue;
      let ch = "w";
      if (x === l || x === r) ch = "s";
      else if (d === 0 || (x - l) <= 1) ch = "W";
      else if (x > half + 2 && (x + d) % 5 === 0) ch = "s";
      if (y === eave) ch = x === l || x === r ? "k" : "S";
      set(x, y, ch);
    }
  }
  // ice drips under the eave
  for (let x = 3; x < w - 3; x += 3 + (hash(x, 1) % 3)) set(x, eave + 1, hash(x, 2) % 2 ? "s" : "w");

  // walls
  const wx0 = 2, wx1 = w - 3, wy0 = eave + 1, wy1 = H - 1;
  for (let y = wy0; y <= wy1; y++)
    for (let x = wx0; x <= wx1; x++) {
      if (g[y][x] !== ".") continue;
      let ch = "a";
      if (y === wy0) ch = "z";
      else if (x === wx0) ch = "A";
      else if (x === wx1) ch = "z";
      else if (st.planks && (y - wy0) % 4 === 0) ch = "z";
      set(x, y, ch);
    }

  // door with a wreath
  const doorW = 6, doorH = Math.min(11, wy1 - wy0 - 2), doorX = kind === 1 ? 6 : wx0 + 3, doorY = wy1 - doorH + 1;
  fill(doorX, doorY, doorW, doorH, "d");
  fill(doorX, doorY, 1, doorH, "D");
  fill(doorX + 1, doorY + 2, 4, 3, "g");
  fill(doorX + 2, doorY + 3, 2, 1, "d");
  set(doorX + 2, doorY + 4, "r");
  set(doorX + 4, doorY + Math.floor(doorH / 2) + 2, "Y");

  // windows: a cross frame round glass, lit warm or dark
  const windows = [];
  const win = (x, y) => {
    fill(x, y, 7, 7, "f");
    for (let j = 1; j < 6; j++)
      for (let i = 1; i < 6; i++) {
        if (i === 3 || j === 3) continue;
        set(x + i, y + j, lit ? (j < 3 ? "Y" : "y") : i + j < 5 ? "Q" : "q");
      }
    set(x, y + 7, "s");
    fill(x - 1, y + 6, 9, 1, "w");
    windows.push([x + 3.5, y + 3.5]);
  };
  const midY = Math.round((wy0 + wy1) / 2) - 3;
  if (kind === 0) win(wx1 - 13, midY);
  if (kind === 1) (win(doorX + 11, midY), win(wx1 - 11, midY));
  if (kind === 2) (win(wx0 + 3, wy0 + 4), win(wx1 - 9, wy0 + 4), win(wx1 - 9, doorY));

  // snow banked against the base
  for (let x = 0; x < w; x++) {
    const k = hash(x >> 1, 7) % 3;
    for (let j = 0; j <= k; j++) set(x, H - 1 - j, j === k ? "W" : "w");
  }
  return { rows: g.map((r) => r.join("")), windows, doorRight: doorX + doorW };
}

export const HOUSES = HOUSE_KINDS.map((_, kind) => {
  const lit = buildHouse(kind, true), dark = buildHouse(kind, false);
  return { lit: lit.rows, dark: dark.rows, windows: lit.windows, doorRight: lit.doorRight };
});
export const HOUSE_CHIMNEY_H = CHIMNEY_H;

// ---- small things
// the three gifts, 6 x 6, by kind (game/gifts.js): a brown teddy bear's head, a red and gold toy engine, a lump of coal
// with a pale glint so it still reads on the night sky
const INK = "#1a1020";
export const GIFT_ART = {
  bear: {
    art: ["bb..bb", "bBBBBb", "BkBBkB", "BBmmBB", "bBmkBb", ".bbbb."],
    pal: { b: Y1, B: Y2, m: Y4, k: INK },
  },
  train: {
    art: ["Y..RRR", "Y..RWR", "RRRRRR", "rrrrrr", "YYYYYY", ".k..k."],
    pal: { R: R4, r: R2, Y: Y4, W: S5, k: INK },
  },
  coal: {
    art: [".gGg..", "gGkkg.", "Gkkkkg", "gkkkkg", ".gkkg.", "..gg.."],
    pal: { k: "#2a2834", g: "#5e5c70", G: "#b8b6c8" },
  },
};

// an order bubble over a chimney: white, 8 x 9 with its tail, the ordered gift drawn inside at (1, 1)
export const BUBBLE = [".WWWWWW.", "WWWWWWWs", "WWWWWWWs", "WWWWWWWs", "WWWWWWWs", "WWWWWWWs", "WWWWWWWs", ".sssssss", "...Ws..."];
export const BUBBLE_PAL = { W: S5, s: S3 };

// a delivered house: a little present left on the snow by the door, red with a white ribbon and bow (no gold, no glow,
// so it never reads as the lit bonus)
export const PRESENT = [".W.W.", "RRWrr", "WWWWW", "RRWrr", "ddWdd"];

export const COCOA = [
  "..s..s..",
  ".s..s...",
  ".MMMMMM.",
  ".MoWooM.",
  ".mWmmmmh",
  ".mWmmmmh",
  ".dmmmmd.",
  "..dddd..",
];

// the four pickups, 8 x 8: a glowing red nose, a red and green scarf, a red magnet, a gold can
export const ITEM_SPRITES = {
  nose: ["..oooo..", ".orRRro.", "orRWRRro", "orRRRRro", "orRRRrro", "orrRRrro", ".orrrro.", "..oooo.."],
  scarf: ["RgRgRgRg", "RgRgRgRg", "RgRgRgRg", ".RRRR...", ".gggg...", ".RRRR...", ".gggg...", ".W.W.W.."],
  magnet: ["WW....WW", "WW....WW", "rR....Rr", "rR....Rr", "rR....Rr", "rRr..rRr", ".rRrrRr.", "..rRRr.."],
  drink: ["..wwww..", ".wWWWWw.", ".rRRRRr.", ".rWWRRr.", ".rWRRRr.", ".rRRRRr.", ".rRRRRr.", "..wwww.."],
};
// 3 x 3 marks of the same four for the effect bars, in the items' palettes
export const ITEM_ICONS = {
  nose: [".R.", "RWR", ".R."],
  scarf: ["RgR", "gRg", "RgR"],
  magnet: ["W.W", "R.R", "RRR"],
  drink: ["WWW", "RRR", "RRR"],
};
// the colors of an item's bar and pickup burst
export const ITEM_TINT = { nose: XMAS.red, scarf: XMAS.green, magnet: XMAS.snow, drink: XMAS.gold };

// ---- a crow flying left, 14 x 12, centered on its (x, y): wings up (a wide V), half up, swept down and back.
// Near-black would vanish on the night skies: the body is a step lighter, a pale moonlit rim runs along its back
// and the wings' leading edges, a light edge outlines its belly, with a bright eye and a gold beak.
export const CROW_FRAMES = [
  [
    "...r.......rr.",
    "...rk.....rkk.",
    "....rk...rkk..",
    ".....rk.rkk...",
    "..rr..rkkk....",
    ".rkkr.rkkk....",
    "yykekkkkkkkkrr",
    "..Ykkkkkkkkkkr",
    "...ukkkkkkkuu.",
    "....uuuuuuu...",
    "..............",
    "..............",
  ],
  [
    "..............",
    "..............",
    "........rrrr..",
    "......rrkkkkr.",
    "..rr.rkkkkkkk.",
    ".rkkrkkkkkkk..",
    "yykekkkkkkkkrr",
    "..Ykkkkkkkkkkr",
    "...ukkkkkkkuu.",
    "....uuuuuuu...",
    "..............",
    "..............",
  ],
  [
    "..............",
    "..............",
    "..............",
    "..............",
    "..rr..........",
    ".rkkrrrrrrrr..",
    "yykekkkkkkkkrr",
    "..Ykkkkkkkkkkr",
    "...ukkkkkkkuu.",
    ".....ukkkkku..",
    ".......ukkkku.",
    ".........uuu..",
  ],
];

export const TREE = [
  "......W......",
  ".....wWw.....",
  ".....gwG.....",
  "....wWwgG....",
  "...gWgggGG...",
  "..wWwwgGGsw..",
  "....gWwgG....",
  "...gWwggGG...",
  "..wWgggggGG..",
  ".wWwwgggGsww.",
  "...ggWwgGGG..",
  "..gWwggggGG..",
  ".gWgggggggGG.",
  "wWwwwgggGGsww",
  "....GtttG....",
  ".....tTt.....",
];

export const HEART = [".rr.rr.", "rRWrrrr", "rRrrrrr", ".rrrrr.", "..rrr..", "...r..."];

export const PALS = {
  sleigh: {
    r: R3, R: R4, d: R2, w: S4, W: S5, c: S3, s: "#f2c09a", S: "#d8906c", k: "#1a1020",
    g: Y3, G: Y4, o: Y1, x: G2, X: G3, b: "#8a5634", B: "#c08a58", n: "#4e2e1c", e: "#ecd6a0", l: "#5a3a26",
    // the red hull (SLEIGH_HULLS.red), then the soot hat's greys and the crown's jewel
    j: R2, h: R3, H: R4,
    z: "#141018", q: "#2e2a36", Q: "#4a4656", a: "#7a7484", A: "#a8a2b0", v: R4,
  },
  houses: [
    { a: "#6e4630", A: "#8e6040", z: "#432819" },
    { a: "#6a2a36", A: "#8a3a46", z: "#40161f" },
    { a: "#34546a", A: "#4c7088", z: "#203444" },
  ].map((walls) => ({
    ...walls, W: S5, w: S4, s: S3, S: S2, k: "#120e1e",
    c: R2, C: R3, m: R0,
    f: "#e2d2b0", q: "#0e1226", Q: "#26365a", y: Y4, Y: Y5,
    d: "#3a2216", D: "#5a3a24", g: G3, r: R4,
  })),
  present: { W: S5, R: R4, r: R3, d: R2 },
  cocoa: { s: S3, M: R4, m: R3, d: R1, o: "#6a3a22", W: S5, h: R2 },
  items: {
    nose: { o: R1, r: R3, R: R4, W: R5 },
    scarf: { R: R4, g: G5, W: S5 },
    magnet: { W: S5, r: R3, R: R4 },
    drink: { w: S3, W: S5, r: Y3, R: Y4 },
  },
  crow: { k: "#2a2640", u: "#8090c4", r: "#a8b8e0", e: "#fff3b8", y: Y4, Y: Y2 },
  tree: { W: S5, w: S4, s: S3, g: G3, G: G1, t: "#4a2c1c", T: "#2e1a10" },
  heart: { r: R3, R: R4, W: R5 },
  heartEmpty: { r: "#2a2440", R: "#3a3458", W: "#3a3458" },
};
