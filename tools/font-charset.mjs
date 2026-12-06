// Prints every character the game can display, for subsetting assets/fonts/Galmuri11.woff2.
// Reads the repo relative to this file, so it runs from any directory:
//   node tools/font-charset.mjs > chars.txt
//   pyftsubset Galmuri11-full.woff2 --text-file=chars.txt --flavor=woff2 --output-file=assets/fonts/Galmuri11.woff2
// The full font is in git history (`git show 5b5c425:assets/fonts/Galmuri11.woff2 > Galmuri11-full.woff2`) or
// upstream Galmuri. pyftsubset comes from `pip install fonttools brotli` in a throwaway venv, not the repo.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const files = ["index.html", "style.css"].map((f) => join(ROOT, f));
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith(".js")) files.push(p);
  }
};
walk(join(ROOT, "src"));

const chars = new Set();
for (const f of files) for (const ch of readFileSync(f, "utf8")) if (ch >= " ") chars.add(ch);
for (let c = 0x20; c <= 0x7e; c++) chars.add(String.fromCharCode(c));
for (const ch of "·…☕—🎅") chars.add(ch);
// player names (실명) are shown in the DOM: all 2,350 KS X 1001 Hangul syllables, the ones EUC-KR can encode
const euckr = new TextDecoder("euc-kr");
for (let hi = 0xb0; hi <= 0xc8; hi++) {
  for (let lo = 0xa1; lo <= 0xfe; lo++) {
    const ch = euckr.decode(Uint8Array.of(hi, lo));
    if (ch >= "가" && ch <= "힣") chars.add(ch);
  }
}
process.stdout.write([...chars].sort().join(""));
