# 산타의 야근 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser game (PC, keyboard). Santa flies a sleigh across three stages, drops gifts into chimneys, and ends on a result card with a score and a rank that players share.

**Architecture:**
- A static site made of ES modules, with no build step and no runtime dependencies.
- Game logic (score, course, world, state machine) is pure modules tested with `node --test`.
- Rendering uses a vendored subset of pixelfx. The game draws into one 320×180 pixelfx frame each tick, composites it into a canvas, and scales that canvas up with `image-rendering: pixelated`.
- Korean text and buttons sit in an HTML overlay on top of the canvas.

**Tech Stack:**
- Vanilla JS (ES modules) and Canvas 2D
- pixelfx 0.3.1 (vendored, MIT)
- Galmuri11 web font (vendored, SIL OFL)
- Node 24 `node:test`
- Playwright MCP for visual checks
- GitHub Pages

**Spec:** `docs/superpowers/specs/2026-12-05-santa-overtime-design.md`

## Global Constraints

- Title `산타의 야근`; URL `https://junjuny0227.github.io/santa-overtime/`; both live only in `src/config.js`.
- Every UI string is in Korean. Only short numbers and English labels (`STAGE 2`, `x4`, the score) are drawn on the canvas, in the pixelfx `FONTS`. Every Korean string goes in the HTML overlay.
- PC first, keyboard only. On phones, show the "PC에서 열어주세요" notice screen instead of the game.
- Input goes through actions (`up`, `down`, `drop`, `pause`), never raw keys, so touch controls can be added later.
- Every asset path is relative, because the site is served from the `/santa-overtime/` subpath.
- No runtime npm dependencies and no network requests at runtime. Fonts and pixelfx are vendored.
- No `Math.random` in game logic. Use the pixelfx `Rng` with `COURSE_SEED = 1225`, so every player gets the same course.
- Keep the tone safe for LinkedIn. Do not use the pixelfx `moves/*`, `melee/*` or `status/bleeding` effects. No blood. Do not imitate any existing game's characters.
- Internal resolution is 320×180 with `GROUND_Y = 160`. The canvas scales up by the largest integer factor that fits the window, with a minimum of 1.
- Release by 2026-12-24.

## Review Focus

1. **Tab hidden or window loses focus mid-run:** when the player comes back, the game must not jump or kill them through a huge dt. Clamp each frame to 0.1 s in the loop, and auto-pause on `blur`/`visibilitychange`. The tests are in Task 2 and Task 6.
2. **Holding Space (key repeat):** the game must not fire more gifts than the 0.35 s cooldown allows. Ignore `e.repeat` presses, and enforce the cooldown in the world. The tests are in Task 2 and Task 5.
3. **localStorage blocked or throwing (Safari private mode, cookies disabled):** the game still runs, and the best score just isn't kept. The test is in Task 9.
4. **Result card drawn before the Korean font has loaded:** the card must never show fallback-font Korean. Await `document.fonts.load` before drawing. This is verified in Task 9 step 6.
5. **Small laptop window (1366×768) or resizing mid-game:** the canvas stays at an integer scale and is centered, and the overlay stays aligned. The test is in Task 1 (`fitScale`).

---

## File Structure

```
index.html                 canvas + overlay DOM, OG meta
style.css                  layout, pixelated scaling, Galmuri font-face
og.png                     1200×630 link preview (made in Task 10)
package.json               {"type":"module","scripts":{"test":"node --test tests/","serve":"python3 -m http.server 8080"}}
vendor/pixelfx/            core/ + fx/<used effects> + LICENSE + NOTICE.md
assets/fonts/              Galmuri11.woff2 + OFL.txt
src/config.js              TITLE, GAME_URL, VIEW_W/H, GROUND_Y, COURSE_SEED
src/main.js                boot: mobile check, canvas, loop, wiring
src/loop.js                fixed-timestep loop (pure)
src/input.js               key → action mapping
src/game/score.js          score/combo/hearts rules
src/game/rank.js           score → rank title
src/game/stages.js         stage data
src/game/houses.js         house kinds + chimney/body rects
src/game/collide.js        AABB
src/game/spawn.js          seeded course generation
src/game/world.js          one stage's simulation, emits events
src/game/state.js          game modes (title → … → result)
src/game/best.js           best score in storage
src/render/palette.js      Christmas color ramps
src/render/sprites.js      sleigh, houses, gifts, cocoa, icicle, trees as pixel rows
src/render/fx.js           effect manager: events → pixelfx instances
src/render/renderer.js     sky, parallax, entities, HUD, shake, composite
src/ui/overlay.js          Korean HTML overlay (title, banner, pause, result)
src/ui/card.js             result card canvas, PNG download, share text, clipboard
src/ui/mobile.js           phone detection + notice
tests/*.test.js
```

---

### Task 1: Scaffold, vendored pixelfx, snow on screen

**Files:**
- Create: `package.json`, `index.html`, `style.css`, `src/config.js`, `src/main.js`, `vendor/pixelfx/**`, `assets/fonts/**`, `.gitignore` (`node_modules/`, `.DS_Store`)
- Test: `tests/vendor.test.js`, `tests/scale.test.js`

**Interfaces:**
- Produces:
  - `config.js`: `TITLE = "산타의 야근"`, `GAME_URL = "https://junjuny0227.github.io/santa-overtime/"`, `VIEW_W = 320`, `VIEW_H = 180`, `GROUND_Y = 160`, `COURSE_SEED = 1225`
  - `main.js`: `export function fitScale(winW: number, winH: number): number`, the largest integer k ≥ 1 with `320k ≤ winW` and `180k ≤ winH`
  - `vendor/pixelfx/core/index.js` re-exports pixelfx core
  - `vendor/pixelfx/fx/<category>/<name>.js` with imports rewritten to `../../core/index.js`

- [ ] **Step 1:** Work on a branch: `git -C ~/Developer/junjuny0227/santa-overtime switch -c feat/game`.
- [ ] **Step 2:** Clone pixelfx into the scratchpad. Copy `src/core/*` to `vendor/pixelfx/core/`, `LICENSE` and `NOTICE.md` to `vendor/pixelfx/`, and these effects to `vendor/pixelfx/fx/`:
  - `weather/snow`, `weather/blizzard`, `weather/aurora`, `weather/shooting-stars`
  - `pickups/collect-burst`
  - `ice/snowflake-burst`, `ice/ice-shatter`
  - `transitions/star-iris`
  - `ui/countdown`, `ui/confetti`
  - `explosions/firework-burst`, `explosions/firework-rocket`

  Rewrite `../../core/index.js` imports only if the path changes; keeping the same `fx/<cat>/<name>.js` depth means no edits. Download Galmuri11 `woff2` and its OFL license from the official repo (github.com/quiple/galmuri releases) into `assets/fonts/`.
- [ ] **Step 3: Write the failing tests.**
  - `tests/vendor.test.js`: `createFx(snow, {x:160, y:170})`, then `update(1)`, then `draw(frame)` into `createFrame(320,180)`. Assert that `frame.color` or `frame.light` has a non-zero pixel. Repeat the check for every vendored effect, placing each one at its `meta.origin`.
  - `tests/scale.test.js`:
    - `fitScale(1920,1080) === 6`
    - `fitScale(1366,768) === 4`
    - `fitScale(1280,720) === 4`
    - `fitScale(300,100) === 1`
- [ ] **Step 4:** Run `npm test`. Expected: FAIL (modules missing).
- [ ] **Step 5:** Implement `config.js` and `fitScale`. Then write `index.html`:
  - `<canvas id="game" width="320" height="180">`
  - `<div id="overlay">`
  - `<div id="mobile-notice" hidden>`
  - `<script type="module" src="./src/main.js">`
  - `<title>` = TITLE

  Write `style.css`: dark background, canvas centered, `image-rendering: pixelated`, an `@font-face` for Galmuri11 at `./assets/fonts/Galmuri11.woff2`, and an overlay absolutely positioned to the canvas rect.

  Then have `main.js` run a `requestAnimationFrame` loop: `clearFrame`, then snow `update`/`draw`, then `composite(frame, img.data, sky)`, where sky is `backdrop("sky",320,180)`, then `putImageData`. Set the CSS size to `320*fitScale` × `180*fitScale`, and recompute it on `resize`.
- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7: Visual check.** Run `npm run serve`, open `http://localhost:8080/` in Playwright, and screenshot at 1366×768. Expected: crisp, unblurred falling snow over a night sky, at 4× and centered.
- [ ] **Step 8:** Commit: `feat: scaffold with vendored pixelfx and snow backdrop` (include the spec and plan docs).

### Task 2: Fixed-step loop and input actions

**Files:**
- Create: `src/loop.js`, `src/input.js`
- Test: `tests/loop.test.js`, `tests/input.test.js`

**Interfaces:**
- Produces:
  - `createLoop({ step(dt), render(), dt = 1/120, maxFrame = 0.1 }) → { tick(nowSeconds) }`. The first tick only records the time. Each later tick adds `min(now - last, maxFrame)` to an accumulator and calls `step(dt)` while the accumulator holds at least `dt`, then calls `render()` once.
  - `keyToAction(code) → "up" | "down" | "drop" | "pause" | null`. The mapping:
    - `ArrowUp`, `KeyW` → `up`
    - `ArrowDown`, `KeyS` → `down`
    - `Space` → `drop`
    - `Escape`, `KeyP` → `pause`
  - `createInput(target) → { isDown(a), consumePressed(a), dispose() }`. A `keydown` event with `repeat:true` does not register a press. `preventDefault` is called for mapped keys.

- [ ] **Step 1: Write the failing tests.**
  - loop:
    - `tick(0)`, then `tick(0.05)`. Assert the step count is 6 at `dt` 1/120.
    - `tick(10)` after `tick(0)`. Assert the step count is 12 (clamped to 0.1 s).
    - Assert `render` was called once per tick after the first.
  - input: use `new EventTarget()` and dispatch `Object.assign(new Event("keydown"), {code:"Space", repeat:false, preventDefault(){}})`.
    - After one press, `consumePressed("drop")` is true, then false on a second call.
    - A repeat event does not set a press.
    - `isDown("up")` is true between `ArrowUp` keydown and keyup.
    - `keyToAction("KeyQ") === null`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement both modules.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: fixed-step loop and action input`.

### Task 3: Score, combo, hearts, ranks

**Files:**
- Create: `src/game/score.js`, `src/game/rank.js`
- Test: `tests/score.test.js`, `tests/rank.test.js`

**Interfaces:**
- Produces:
  - `score.js` constants: `BASE_POINTS = 100`, `LIT_BONUS = 1.5`, `MAX_MULT = 5`, `MAX_HEARTS = 3`
  - `newScore() → { score:0, streak:0, maxStreak:0, delivered:0, hearts:3 }`
  - `multiplier(streak) = min(5, 1 + floor(streak/3))`
  - `onDeliver(s, {lit}) → points`, where `points = round(BASE_POINTS * (lit ? LIT_BONUS : 1) * multiplier(s.streak))`. After computing the points: `streak++`, `maxStreak = max(...)`, `delivered++`, `score += points`.
  - `onMiss(s)` sets the streak to 0.
  - `onHit(s) → hearts` decrements hearts, never below 0, and resets the streak to 0.
  - `onCocoa(s)` adds 1 heart, up to 3.
  - `rank.js`: `RANKS = [{min:0,title:"인턴 요정"},{min:2000,title:"신입 엘프"},{min:6000,title:"정규직 루돌프"},{min:12000,title:"팀장 눈사람"},{min:20000,title:"산타 본부장"}]`
  - `rankFor(score) → title`. The thresholds are tuned in Task 11.

- [ ] **Step 1: Write the failing tests.**
  - Four plain deliveries give points `[100,100,100,200]`.
  - A lit delivery at streak 0 gives 150.
  - At streak 12, the multiplier caps at 5.
  - A miss resets the streak; `maxStreak` is kept.
  - A hit from 1 heart gives 0, and a hit at 0 stays at 0.
  - Cocoa at 3 hearts stays at 3.
  - `rankFor`: 0 → "인턴 요정", 1999 → "인턴 요정", 2000 → "신입 엘프", 20000 → "산타 본부장".
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement both modules.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: scoring, combo and ranks`.

### Task 4: Stages, houses and seeded course

**Files:**
- Create: `src/game/stages.js`, `src/game/houses.js`, `src/game/collide.js`, `src/game/spawn.js`
- Test: `tests/spawn.test.js`, `tests/houses.test.js`

**Interfaces:**
- Produces:
  - `STAGES`:

    | id | name | duration | scroll | bg | icicleEvery | gustEvery | cocoaEvery |
    |---|---|---|---|---|---|---|---|
    | 1 | `"저녁 마을"` | 90 | 40 | `"snow"` | `null` | `null` | `null` |
    | 2 | `"눈보라 숲"` | 90 | 55 | `"blizzard"` | 4 | 9 | 25 |
    | 3 | `"오로라 북극"` | 90 | 70 | `"aurora"` | 2.5 | 6 | 25 |

  - `FINALE_DURATION = 10`
  - `HOUSE_KINDS`: `[{w:40,h:34,cx:26},{w:48,h:40,cx:32},{w:36,h:46,cx:22}]`, where `cx` is the chimney's x offset. Each chimney is 8×10 and rises above the roof.
  - `chimneyRect(house, screenX) → {x,y,w,h}`: the top opening is 8×4 at y = `GROUND_Y - h - 10`.
  - `bodyRect(house, screenX) → {x,y,w,h}`
  - `overlaps(a, b) → boolean` (AABB, with touching edges counting as no overlap)
  - `buildCourse(stage, seed) → { houses:[{x, kind, lit}], icicles:[{t, x}], gusts:[{t, dir, dur:1.5}], cocoas:[{t, y}] }`
    - house `x` is a world x. The first house is at ≥ 320, with gaps from 70 to 120 px. Houses run up to `scroll*duration + 320`.
    - 30% of houses are lit (`rng < 0.3`).
    - icicles and gusts are timed by mean interval ± 40%. Icicle `x` is from 120 to 300, and gust `dir` is ±1.
    - cocoa `y` is from 30 to 100.
    - The Rng is the pixelfx `Rng` seeded with `seed*10 + stage.id`.

- [ ] **Step 1: Write the failing tests.**
  - The same seed gives a deep-equal course.
  - A different seed gives a different course.
  - Stage 1 has no icicles, gusts or cocoas.
  - Every house gap is in [70,120].
  - The last house x is ≤ `scroll*duration + 320`.
  - The lit ratio over the stage 3 course is in [0.15,0.45].
  - Stage 3 has more icicles than stage 2.
  - `chimneyRect({kind:0}, 100)` deep-equals `{x:126, y:116, w:8, h:4}`.
  - `overlaps` holds for a corner overlap and fails for touching edges.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the modules.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: stage data and seeded course`.

### Task 5: World simulation

**Files:**
- Create: `src/game/world.js`
- Test: `tests/world.test.js`

**Interfaces:**
- Consumes: `score.js`, `houses.js`, `collide.js`, `STAGES`
- Produces:
  - `SLEIGH = { x:56, minY:16, maxY:112, speed:90, hit:{dx:4, dy:3, w:24, h:10} }`
  - `GIFT_COOLDOWN = 0.35`, `GIFT_G = 220`, `ICICLE_G = 180`, `GUST_PUSH = 45`, `INVULN = 1.5`
  - `createWorld(stage, course, score) → w`, where `w` is `{ t, stage, sleigh:{y:60}, gifts:[], icicles:[], cocoas:[], gust:null, invuln:0, cooldown:0, done:false }`
  - `screenX(w, worldX) = worldX - stage.scroll * w.t`
  - `stepWorld(w, dt, actions:{up, down, drop}) → events[]`
  - Event types:
    - `{type:"deliver", x, y, lit, points}`
    - `{type:"miss", x, y}`
    - `{type:"hit", x, y}`
    - `{type:"icicle-land", x, y}`
    - `{type:"cocoa", x, y}`
    - `{type:"gust", dir}`
  - Rules:
    - Gifts fall straight down in screen space (vx 0). A gift is spawned at `(SLEIGH.x+12, y+12)`.
    - A gift that enters a chimney top scores a deliver and is removed.
    - A gift that hits a house body or the ground counts as a miss.
    - Icicles spawn at `y = -14` when `t ≥ icicle.t`.
    - Cocoas spawn at screen x 330 and move left at the scroll speed.
    - `done = t ≥ stage.duration`.

- [ ] **Step 1: Write the failing tests.** Use a hand-built course, not `buildCourse`.
  - Holding `up` for 5 s clamps the sleigh at `minY`.
  - Two `drop`s 0.1 s apart produce 1 gift. Drops 0.4 s apart produce 2.
  - A house is placed so its chimney sits under the sleigh when the gift lands. Dropping and stepping produces one `deliver` with `points:100`, and `score.delivered === 1`.
  - A drop over empty ground produces `miss`, and the streak goes to 0.
  - An icicle on the sleigh produces `hit` and hearts go to 2. Overlapping again within 1.5 s produces no second hit.
  - Picking up cocoa at 2 hearts brings hearts back to 3.
  - During a gust with `dir:1`, the sleigh y increases with no input.
  - `done` is true after `duration`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `world.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: stage world simulation`.

### Task 6: Game modes

**Files:**
- Create: `src/game/state.js`
- Test: `tests/state.test.js`

**Interfaces:**
- Consumes: `createWorld`, `stepWorld`, `buildCourse`, `STAGES`, `FINALE_DURATION`, `newScore`
- Produces:
  - `COUNTDOWN = 3.1`, `TRANSITION = 2.2`
  - `createGame(seed) → g`, where `g` is `{ mode:"title", stageIndex:0, score, world:null, timer:0, paused:false, cleared:false }`
  - `startGame(g)` starts a run with a fresh score, stage index 0 and mode `"countdown"`.
  - `setPaused(g, on)`
  - `stepGame(g, dt, actions) → events[]`. It returns the world events plus `{type:"mode", mode, stageIndex}` on every mode change, and `{type:"gameover"}`.
  - The flow:
    - countdown → play
    - play: when `world.done`, go to `"transition"`, or to `"finale"` after the last stage
    - transition → countdown for the next stage
    - finale → `"result"` with `cleared:true`
    - hearts reach 0 in play → `"result"` with `cleared:false`
  - Paused or in `title`/`result`: no state change, and `[]` is returned.

- [ ] **Step 1: Write the failing tests.**
  - After `startGame`, stepping in 1/120 s steps with no input for `3*(3.1+90) + 2*2.2 + 10` s plus 0.1 ends in mode `"result"` with `cleared:true`. Assert the sequence of mode events too.
  - Forcing hearts to 1 and injecting a hit ends in `"result"` with `cleared:false` and a `gameover` event.
  - While paused, 10 s of steps leaves `timer` and `mode` unchanged.
  - Stepping in `"title"` returns `[]`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `state.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: game mode flow`.

### Task 7: Rendering, sprites and effects

**Files:**
- Create: `src/render/palette.js`, `src/render/sprites.js`, `src/render/fx.js`, `src/render/renderer.js`
- Modify: `src/main.js` (wire game + input + loop + renderer)
- Test: `tests/fx.test.js`

**Interfaces:**
- Consumes: the game object from Task 6, its events, and the vendored effects
- Produces:
  - `palette.js`: `XMAS = { red, green, gold, snow }`. Each entry is a 5–7 step hex ramp, from dark to bright.
  - `sprites.js`:
    - `SLEIGH_FRAMES` (3 rows-arrays: level, up, down; about 32×16, with Santa in red and a reindeer silhouette in front)
    - `HOUSES[kind]` (matching the `HOUSE_KINDS` sizes, with lit and unlit window variants)
    - `GIFTS` (3 colors, 6×6)
    - `COCOA` (8×8)
    - `ICICLE` (6×14)
    - `TREE`
    - `PALS` maps each sprite name to its palette
  - `createFxManager() → { handle(events, game), update(dt), draw(frame, layer), setBackground(name), count() }`. Event → effect mapping:
    - `deliver` → `collect-burst` (gold) at the chimney; when `lit`, also `snowflake-burst`
    - `hit` → `ice-shatter` at the sleigh, plus a shake request
    - `icicle-land` → `snowflake-burst`
    - `cocoa` → `collect-burst` (red)
    - `mode countdown` → `countdown` at (160,90)
    - `mode transition` → `star-iris` (full screen)
    - `mode finale` → `confetti`, then `firework-rocket`/`firework-burst` every 0.8 s at Rng positions
    - `setBackground`: `"snow"`/`"blizzard"`/`"aurora"` loops at `meta.origin`; stage 3 also adds `shooting-stars`
  - `createRenderer(canvas) → { draw(game, fxm, alpha), shake(seconds) }`. Draw order:
    1. Sky gradient per stage
    2. Background loop
    3. Far trees and hills with parallax at 0.3× and 0.6× scroll
    4. `fxm.draw(frame,"back")`
    5. Houses (with window glow via `p.glow`), gifts, icicles, cocoas
    6. The sleigh (blinking while invulnerable)
    7. `fxm.draw(frame,"front")`
    8. HUD: hearts at top-left, the score in `big` font at top-right, `x{mult}` while the multiplier is above 1, and a stage progress bar
  - Shake: ±2 px for 0.2 s.
  - Effects larger than the screen allows are passed smaller-size options where `meta.options` offers them, or left out.

- [ ] **Step 1: Write the failing test.**
  - `handle([{type:"deliver",x:100,y:100,lit:false,points:100}])` makes `count()` equal 1.
  - After `update(5)`, `count()` is 0.
  - `setBackground("snow")` does not count toward `count()`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the four modules, then wire `main.js`:
  - `loop.step` gathers `{up: isDown, down: isDown, drop: consumePressed}` and calls `stepGame`.
  - Events go to `fxm.handle`.
  - `pause` toggles `setPaused`.
  - Add a temporary key: Enter calls `startGame` until Task 8.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Visual check.** Use Playwright at 1366×768. Press Enter, then take screenshots:
  - countdown
  - stage 1 mid-play after dropping gifts
  - stage 2 with blizzard and an icicle
  - stage 3 with aurora

  Judge each with the pixelfx eye:
  - Is the sleigh readable at 1×?
  - Are effects clear of mush?
  - Does the HUD stay legible?

  Fix the worst issue and shoot again, at least 2 rounds.
- [ ] **Step 6:** Commit: `feat: renderer, sprites and effects`.

### Task 8: Korean overlay UI

**Files:**
- Create: `src/ui/overlay.js`
- Modify: `index.html`, `style.css`, `src/main.js` (replace the Enter key with the title screen)

**Interfaces:**
- Consumes: mode events and `g.score`
- Produces: `createOverlay(root, handlers:{onStart, onRetry, onSaveCard, onCopy}) → { showTitle(best), showStageBanner(stage), showPause(on), showResult(summary), hideAll() }`. `summary` is `{cleared, score, delivered, maxStreak, rank, best, isNewBest}`.
- Exact copy:
  - Title screen:
    - `산타의 야근` (h1)
    - `크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!`
    - button `출근하기`
    - `↑↓ / W S 이동 · Space 선물 투하 · P 일시정지`
    - `최고 기록 {best}점` (only when there is a best score)
  - Stage banner (1.5 s, during the countdown): `STAGE {id} · {name}`
  - Pause: `잠깐 커피 타임 ☕` / `P 또는 Esc로 복귀`
  - Result heading:
    - when cleared: `오늘 밤 배송 완료!`
    - otherwise: `과로로 조기 퇴근...`
  - Result body:
    - `배송 {delivered}개 · 최고 콤보 x{maxStreak} · {score}점`
    - the rank title in large type
    - `신기록!` when `isNewBest`
  - Result buttons: `카드 저장`, `공유 문구 복사`, `다시 출근하기`
  - Result note: `링크드인에는 저장한 카드를 글에 직접 첨부해 주세요.`
- Also: Space and Enter start the game from the title screen. The window `blur` and `visibilitychange` events trigger `setPaused(g,true)` during play.

- [ ] **Step 1:** Implement `overlay.js` and the DOM/CSS (Galmuri11, sized relative to the canvas scale).
- [ ] **Step 2: Visual check.** Use Playwright: title → play → pause (P) → resume → force a game over (temporary devtools `g.score.hearts=0`) → result. Take a screenshot of each.
  - Expected: crisp Korean, aligned over the canvas at 1366×768 and at 1920×1080.
  - Also: switching tabs mid-play shows the pause screen.
- [ ] **Step 3:** Commit: `feat: Korean overlay UI`.

### Task 9: Result card, share text, best score

**Files:**
- Create: `src/ui/card.js`, `src/game/best.js`
- Modify: `src/main.js`
- Test: `tests/card.test.js`, `tests/best.test.js`

**Interfaces:**
- Consumes: `TITLE`, `GAME_URL`, `summary`
- Produces:
  - `shareText(summary) → string`. It returns exactly this text (two lines):
    ```
    🎅 산타의 야근 — 선물 {delivered}개 배송 완료! 최고 콤보 x{maxStreak}, {score}점으로 '{rank}' 달성. 이겨볼 사람?
    {GAME_URL}
    ```
  - `renderCard(summary) → Promise<HTMLCanvasElement>`
    - The card is 1200×630.
    - It first awaits `document.fonts.load("48px Galmuri11")`.
    - The background is a 300×157 pixelfx frame (snow + houses + the sleigh), scaled ×4 with `imageSmoothingEnabled = false`.
    - Text drawn in Galmuri11: the title, the rank (largest), the score line, and the URL.
  - `downloadCard(canvas, "santa-overtime.png")`
  - `copyText(str) → Promise<boolean>`. It tries `navigator.clipboard.writeText` first, then falls back to a hidden textarea with `execCommand("copy")`.
  - `best.js`:
    - `loadBest(storage) → number`. It returns 0 if storage throws or is null.
    - `saveBest(storage, score) → {best, isNewBest}`
    - The storage key is `"santa-overtime:best"`.

- [ ] **Step 1: Write the failing tests.**
  - `shareText({delivered:37,maxStreak:9,score:8450,rank:"정규직 루돌프"})` equals the exact string, with GAME_URL.
  - Storage tests:
    - `saveBest` with a Map-backed fake storage: 500, then 300 → `{best:500, isNewBest:false}`; then 900 → `isNewBest:true`.
    - Storage whose `getItem`/`setItem` throw: `loadBest` gives 0 and `saveBest` does not throw.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the modules and wire the result buttons in `main.js`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Visual check.** In Playwright, finish a run and click `카드 저장`. Open the downloaded PNG. Expected: 1200×630, crisp pixels, all Korean text in Galmuri11.
- [ ] **Step 6: Font race check.** Reload, then trigger `renderCard` immediately from devtools before any interaction. Expected: the PNG still uses Galmuri11.
- [ ] **Step 7:** Commit: `feat: result card, share text and best score`.

### Task 10: Phone notice, link preview, README

**Files:**
- Create: `src/ui/mobile.js`, `og.png`, `README.md`
- Modify: `index.html`, `src/main.js`
- Test: `tests/mobile.test.js`

**Interfaces:**
- Produces: `isPhone({coarse, fine, width}) → boolean`. It is true when `coarse && !fine`, or when `width < 700`. `main.js` passes in `matchMedia("(pointer: coarse)").matches`, `matchMedia("(pointer: fine)").matches` and `innerWidth`.
- Notice copy:
  - `산타의 야근은 PC 키보드로 플레이하는 게임이에요.`
  - `PC에서 열어주세요!`
  - button `링크 복사` (calls `copyText(GAME_URL)`)
- OG meta in `index.html`:
  - `og:title` = TITLE
  - `og:description` = `크리스마스 이브, 산타의 야근을 도와주세요. 굴뚝에 선물을 배송하고 내 산타 등급을 확인하세요!`
  - `og:image` = `https://junjuny0227.github.io/santa-overtime/og.png`
  - `og:url` = GAME_URL
  - `twitter:card` = `summary_large_image`

- [ ] **Step 1: Write the failing test.**
  - `isPhone({coarse:true,fine:false,width:390}) === true`
  - `isPhone({coarse:false,fine:true,width:1366}) === false`
  - A touch laptop (`coarse:true`, `fine:true`, width 1366) gives false.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the module and the notice. Make `og.png` by calling `renderCard` with a title-variant summary (`{rank:"올해 당신의 산타 등급은?"}`, with no score line). Use Playwright to save it to `og.png`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Visual check.** Use Playwright with iPhone emulation. Expected: only the notice shows, with no canvas.
- [ ] **Step 6:** Write the README: how to play, `npm test`, `npm run serve`, and pixelfx/Galmuri credits.
- [ ] **Step 7:** Commit: `feat: phone notice, link preview and readme`.

### Task 11: Full playtest, tuning, release

**Files:**
- Modify: `src/game/stages.js`, `src/game/rank.js`, `src/game/world.js` (numbers only), test expectations if their pinned numbers change

Note: the `RANKS` and stage table values above are provisional; the tuned values live in `src/game/rank.js` and `src/game/stages.js`.

- [ ] **Step 1: Playtest.** Play several full runs in Playwright, using scripted inputs: one that drops at every chimney, and one with random inputs. Record the scores.
- [ ] **Step 2: Tune.** Adjust the `RANKS` thresholds:
  - A careful player should reach "정규직 루돌프".
  - "산타 본부장" needs a near-perfect combo run.
  - Make sure a run lasts about 5 minutes.

  Update any affected tests.
- [ ] **Step 3:** Run `npm test`. Expected: all PASS.
- [ ] **Step 4: Performance check.** Use a Playwright performance trace during stage 3 and the finale. Expected: no frame over 16 ms on average.
- [ ] **Step 5:** Commit: `chore: tune difficulty and ranks`.
- [ ] **Step 6: Release.** **Ask the user before this step**, because it publishes the game publicly:
  - Merge `feat/game` into `main` and push.
  - Enable Pages from `main` / root (`gh api -X POST repos/junjuny0227/santa-overtime/pages -f "source[branch]=main" -f "source[path]=/"`).
  - Open the live URL and check that the game loads from the subpath.
  - Check the OG preview with LinkedIn Post Inspector.
