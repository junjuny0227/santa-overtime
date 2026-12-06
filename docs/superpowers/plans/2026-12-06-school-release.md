# 교내 배포 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 선물 주문·석탄·퍼펙트 규칙, 업적·꾸미기, DataGSM 로그인(PKCE)과 서버 저장을 넣어 GSM 교내 배포판을 만든다.

**Architecture:** 게임 규칙은 기존 순수 모듈(`spawn.js`, `world.js`, `score.js`)을 확장한다. 업적과 꾸미기는 새 순수 모듈(`achievements.js`, `cosmetics.js`)과 `Progress` 저장소 인터페이스 뒤에 둔다. 저장소는 처음에는 로컬 구현으로 시작하고, 마지막에 서버 구현으로 바꾼다. 로그인은 브라우저 PKCE(`src/auth/`)와 Supabase Edge Function `datagsm-login`이 맡는다. Edge Function의 핵심은 의존성을 주입받는 순수 JS(`login.js`)로 만들어 `node:test`로 검사한다. 서버 데이터는 새 SQL `supabase/school.sql`의 SECURITY DEFINER RPC로만 접근한다.

**Tech Stack:** vanilla ES modules (빌드 없음), node:test, Supabase(Postgres RPC, Realtime, Edge Functions/Deno), DataGSM OAuth.

**Spec:** `docs/superpowers/specs/2026-12-06-school-release-design.md`

## Global Constraints

- 새 런타임 의존성은 넣지 않는다. supabase-js도 쓰지 않고 fetch만 쓴다.
- 코스 seed 1225(`COURSE_SEED`)에서 집의 `x`, `kind`, `lit`이 바뀌면 안 된다. 주문은 별도 Rng로 정한다.
- 점수 상한 세 곳(`maxScoreBound`, SQL `score_cap`, `SCORE_CAP`)은 테스트로 묶여 있다. cap ≥ bound이고 cap ≤ 1.1 × bound여야 한다.
- DataGSM 값:
  - authorize: `https://oauth.authorization.datagsm.kr/v1/oauth/authorize`
  - token: `https://oauth.authorization.datagsm.kr/v1/oauth/token` (form-urlencoded)
  - userinfo: `https://oauth.resource.datagsm.kr/userinfo`
  - scope: `datagsm:account_read datagsm:student_read`
  - `code_challenge_method=S256`
  - client_id: `60a51fb7-2be8-4e88-8b75-33413ebe98b5`
- redirect_uri: 운영은 `https://junjuny0227.github.io/santa-overtime/`, 개발은 `http://localhost:8080/`. 코드에서는 페이지의 `location.origin + location.pathname`을 쓴다.
- client_secret은 Edge Function 환경변수 `DATAGSM_CLIENT_SECRET`에만 둔다. 저장소와 브라우저에는 절대 넣지 않는다.
- 이메일은 어떤 게임 테이블에도 저장하지 않는다.
- 다음은 사용자 확인 없이 하지 않는다: Supabase 마이그레이션 적용, 데이터 삭제, Edge Function 배포, push, 배포.
- 화면 문구는 한국어다. 새 문구가 생기면 폰트 서브셋을 다시 만든다(`tools/font-charset.mjs`).
  - pyftsubset은 scratch venv `/private/tmp/claude-501/s/770659389306/scratchpad/venv`에만 설치한다.
  - 전체 폰트는 `git show 5b5c425:assets/fonts/Galmuri11.woff2`에 있다.
- 커밋은 태스크마다 하고, 작업은 브랜치 `school-release`에서 한다(main 금지).

## Review Focus

1. 자석 + 퍼펙트: 자석이 vx를 한 번이라도 바꾼 선물은 퍼펙트가 될 수 없다. 자석이 켜져 있어도 표적이 없어 vx가 그대로였던 선물은 퍼펙트가 될 수 있다. → Task 2 테스트
2. 드링크 중 틀린 선물: 점수 0, 콤보 유지, 집은 닫힌다(다시 넣으면 dup). → Task 1 테스트
3. 로그인 콜백 재방문: `?code=`가 남은 주소로 새로고침하거나 뒤로 가기를 하면 verifier가 이미 지워져 있다. 이때 에러 대신 로그인 버튼으로 돌아간다. → Task 7(`readCallback`이 `already_handled` 반환)
4. 세션 만료 중 결과 제출: 서버가 `status: "auth"`를 주면 결과를 보관하고, 다시 로그인한 뒤 한 번만 다시 제출한다. 두 번 제출하면 안 된다. → Task 9 테스트
5. 상대가 보낸 이상한 꾸미기 값: 모르는 id나 긴 문자열이 오면 기본값으로 그리고, 이름은 40자로 자른다. → Task 6 테스트

---

## File Structure

| 파일 | 역할 |
|---|---|
| `src/game/gifts.js` (새) | `GIFT_KINDS = ["bear","train","coal"]`, `nextGift`, `buildOrders` |
| `src/game/spawn.js` | 집에 `order` 부여 |
| `src/game/score.js` | `held`, `PERFECT_PX`, `PERFECT_BONUS`, `onDeliver(..., perfect)` |
| `src/game/world.js` | Q 바꾸기, 맞음/틀림 판정, 퍼펙트, `g.kind`, `g.steered` |
| `src/game/bound.js` | ×PERFECT_BONUS |
| `src/input.js` | `KeyQ: "swap"` |
| `src/game/achievements.js` (새) | 업적 정의, 한 판 통계, 달성 판정, `COAL_MAX_PER_RUN` |
| `src/game/cosmetics.js` (새) | 썰매 색과 모자 목록, 해금, 값 정리 |
| `src/game/progress.js` (새) | `Progress` 인터페이스, 로컬 구현과 서버 구현 |
| `src/render/*`, `src/audio/cues.js` | 주문 말풍선, 들고 있는 선물, 종류별 선물, 퍼펙트·틀림 연출, 모자와 썰매 색, 고스트 꾸미기 |
| `src/ui/overlay.js`, `src/ui/howto.js`, `src/ui/wardrobe.js` (새) | 문구, 업적 알림, 결과의 업적, 꾸미기·업적 패널, 로그인 화면 |
| `src/auth/pkce.js`, `src/auth/session.js`, `src/auth/boot.js` (새) | PKCE, 세션과 대기값 보관, 부팅 분기 |
| `src/ranking/api.js`, `src/ranking/config.js`, `src/ranking/validate.js` | 새 RPC, DataGSM 설정, cap |
| `src/versus/room.js`, `src/ui/versus.js` | hello/welcome의 `{name, sleigh, hat}`, 닉네임 입력 제거 |
| `src/main.js` | 연결 |
| `supabase/school.sql` (새, `leaderboard.sql` 대체) | 테이블과 RPC |
| `supabase/functions/datagsm-login/login.js` (새) | 교환 → userinfo → 자격 → 표시 이름 → 등록 (의존성 주입) |
| `supabase/functions/datagsm-login/index.ts` (새) | Deno 진입점, CORS |

---

### Task 1: 선물 주문, Q 바꾸기, 맞음/틀림 판정

**Files:**
- Create: `src/game/gifts.js`, `tests/gifts.test.js`
- Modify: `src/game/spawn.js`, `src/game/score.js`, `src/game/world.js`, `src/input.js`, `src/main.js` (actions에 swap 추가)
- Test: `tests/spawn.test.js`, `tests/world.test.js`, `tests/input.test.js`, `tests/score.test.js`

**Interfaces:**
- Produces:
  - `GIFT_KINDS`, `COAL_SHARE = 0.15`
  - `nextGift(kind) -> kind`: bear → train → coal → bear
  - `buildOrders(stage, seed, n) -> kind[]`
  - house 객체: `{x, kind, lit, order}`
  - `score.held`: newScore에서 `"bear"`
  - 액션 `"swap"`
  - 이벤트 `{type:"swap", kind}`, `{type:"wrong", x, y, want, got}`
  - `deliver` 이벤트에 `order` 필드 추가
  - 선물 객체에 `kind` 추가

- [ ] **Step 1: 실패하는 테스트**
  - `gifts.test.js` "orders: own Rng, about 15% coal, the rest bear/train"
    - seed 1225, 모든 STAGES의 `buildCourse(...).houses`를 대상으로 한다.
    - 모든 order가 GIFT_KINDS 안에 있다.
    - coal 비율이 0.08~0.22다.
    - bear와 train이 각각 30% 이상이다.
  - `spawn.test.js` "orders do not move a house"
    - 이 태스크 시작 전 코드로 seed 1225 각 스테이지의 `houses.map(h => [h.x.toFixed(3), h.kind, h.lit])`를 JSON으로 만든다.
    - 그 길이와 해시(또는 전체 문자열)를 상수로 박는다.
  - `world.test.js`:
    - "Q cycles the held gift bear→train→coal→bear and a drop carries it"
    - "the right gift scores as before; the order rides the deliver event"
    - "a wrong gift scores 0, costs one combo step, and closes the house"
      - streak 7에서 틀린 선물을 넣는다.
      - wrong 이벤트가 나오고 점수는 그대로다.
      - streak은 `onMiss` 결과와 같다.
      - 그 집은 delivered가 된다.
      - 다시 넣으면 `deliver-dup`이다.
    - "during the drink a wrong gift keeps the combo"
    - "a run starts holding a bear"
  - `input.test.js`: `keyToAction("KeyQ") === "swap"`
  - 기존 테스트 중 직접 집을 만드는 헬퍼는 `order`를 받게 하고, 기본값은 `"bear"`로 한다.
- [ ] **Step 2: 실패 확인** — `npm test`, 새 테스트가 FAIL이다.
- [ ] **Step 3: 구현**
  - `buildOrders`는 `new Rng((seed * 10 + stage.id) * 104729 + 7)`을 쓴다. 각 집마다 `rng.next() < COAL_SHARE`면 coal, 아니면 `rng.next() < 0.5 ? "bear" : "train"`이다.
  - spawn은 기존 rng 호출을 마친 뒤 order를 붙인다.
  - world:
    - 투하할 때 `kind: score.held`를 기록한다.
    - `actions.swap`이면 `nextGift`로 바꾼다.
    - 굴뚝 판정에서 `g.kind !== house.order`면: delivered에 넣고, 드링크 중이 아니면 onMiss, wrong 이벤트를 낸다.
  - main.js: `swap: input.consumePressed("swap")`
- [ ] **Step 4: 통과 확인** — `npm test` 전체 PASS
- [ ] **Step 5: 커밋** — `feat(gifts): house orders, Q swaps the held gift, a wrong gift is a miss`

### Task 2: 퍼펙트 투하와 점수 상한

**Files:**
- Modify: `src/game/score.js`, `src/game/world.js`, `src/game/bound.js`, `supabase/leaderboard.sql`, `src/ranking/validate.js`, `src/game/rank.js` (주석만)
- Test: `tests/score.test.js`, `tests/world.test.js`, `tests/bound.test.js`, `tests/versus-room.test.js` (180000 기대값)

**Interfaces:**
- Produces:
  - `PERFECT_PX = 2`, `PERFECT_BONUS = 1.2`
  - `onDeliver(s, { lit, height, boost, perfect = false })`
  - `deliver` 이벤트의 `perfect: boolean`
  - `g.steered`

- [ ] **Step 1: 실패하는 테스트**
  - score: "a perfect drop multiplies the points by 1.2" — `onDeliver(newScore(), {lit:true, height:2, perfect:true})`가 270이다.
  - world:
    - "a gift centered within 2 px of the chimney is perfect; 3 px off is not" — 가로 중심 차이 2px는 true, 3px는 false
    - "a magnet-steered gift is never perfect, an unsteered one under the magnet can be"
    - "a wrong gift is never perfect" — wrong 이벤트에는 `perfect`가 없고 점수 변화도 없다.
  - bound: "the bound counts perfect drops" — `maxScoreBound(1225)`가 176400 × 1.2와 ±1% 안에서 같다. 기존 cap 테스트 두 개는 새 cap으로 통과해야 한다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - 자석 분기에서 표적이 있어 vx를 대입했다면 `g.steered = true`로 둔다.
  - 맞는 선물일 때 `Math.abs((g.x + GIFT_SIZE/2) - (chimney.x + chimney.w/2)) <= PERFECT_PX && !g.steered`이면 퍼펙트다.
  - bound는 perfect:true로 계산하고, `step`에 PERFECT_BONUS를 곱한다.
  - cap 결정:
    - `node -e`로 bound를 계산한다.
    - cap은 [bound, 1.1 × bound] 안에서 5000 단위로 올린 값이다. 예상 215000.
    - 반영할 곳: `leaderboard.sql`의 score_cap과 주석, SCORE_CAP, rank.js 주석, versus-room 테스트
- [ ] **Step 4: 통과 확인** — `npm test`
- [ ] **Step 5: 커밋** — `feat(gifts): perfect drops (x1.2, not when magnet-steered); cap follows the bound`

### Task 3: 화면과 소리 — 말풍선, 들고 있는 선물, 종류별 선물, 퍼펙트·틀림, 문구, 폰트

**Files:**
- Modify: `src/render/sprites.js`, `src/render/renderer.js`, `src/render/fx.js`, `src/audio/cues.js`, `src/ui/overlay.js` (TITLE_KEYS), `src/ui/howto.js`, `assets/fonts/Galmuri11.woff2`
- Test: `tests/renderer.test.js`, `tests/fx.test.js`, `tests/audio-cues.test.js`, `tests/howto.test.js`, `tests/overlay.test.js`

**Interfaces:**
- Consumes: house `order`, `score.held`, 선물의 `kind`, 이벤트 `swap`/`wrong`/`deliver.perfect`
- Produces: `GIFT_ART = { bear, train, coal }` (각각 `{art, pal}`, 6×6). 기존 `GIFTS` 3색 순환과 `state.giftColor`는 제거한다.

- [ ] **Step 1: 실패하는 테스트**
  - renderer (기존 nose 테스트처럼 createView로 그리고 픽셀을 비교한다):
    - "an undelivered house on screen shows its order over the chimney; a delivered one does not"
    - "the held gift is drawn by the sleigh and changes with Q"
    - "a falling gift is drawn by its kind"
  - fx:
    - "a perfect delivery pops a PERFECT! label"
    - "a wrong gift shows an X"
  - cues: "swap clicks, wrong buzzes, perfect chimes" — 이벤트마다 sfx가 하나 나온다. 기존 이름을 재사용해도 된다.
  - howto:
    - controls에 `"Q 선물 바꾸기"`가 있다.
    - 규칙에 "주문", "석탄", "PERFECT"가 들어간 줄이 있다.
  - overlay: `TITLE_KEYS.includes("Q 선물 바꾸기")`
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - 그림:
    - 아이콘: 곰인형(갈색), 기차(빨강·금), 석탄(검정·회색). 팔레트는 XMAS 램프를 쓴다.
    - 말풍선: 흰 테두리 8×9, 꼬리 포함. 굴뚝 바로 위에 두고 안에 아이콘을 그린다.
    - 들고 있는 선물: 썰매 뒤쪽 위(대략 `SLEIGH.x+2`, `sleigh.y-6`)에 그린다.
    - PERFECT!: 기존 bonus-label 방식, 금색.
    - 틀림: 굴뚝 위에 빨간 X를 0.6초 동안 띄운다.
  - 소리: swap은 ui 블립, wrong은 miss 계열, perfect는 높은 음.
  - 문구:
    - `TITLE_KEYS`:
      ```
      "↑↓ / W S 이동 · Space 선물 투하 · Q 선물 바꾸기 · Shift 아이템 · P/Esc 일시정지 · M 음소거 · F 전체화면 · H 게임 방법"
      ```
    - howto에 추가:
      - `"굴뚝 위 말풍선의 선물을 Q로 골라 넣기 (곰인형 · 기차 · 석탄)"`
      - `"석탄은 나쁜 아이 집에! 틀린 선물은 실패"`
      - `"굴뚝 정중앙에 넣으면 PERFECT! 점수 x1.2 (자석으로 끌린 선물 제외)"`
  - 폰트 재생성: `node tools/font-charset.mjs` → scratch에 chars.txt, 전체 폰트를 `git show`로 scratch에 꺼낸 뒤, scratch venv의 `pyftsubset ... --text-file=chars.txt --flavor=woff2 --output-file=assets/fonts/Galmuri11.woff2`
- [ ] **Step 4: 통과 확인**
  - `npm test`
  - `npm run serve` 후 Playwright로 플레이 화면을 스크린샷 찍는다(`?debug`의 `__skip` 활용). 말풍선, 들고 있는 선물, PERFECT가 보이는지 확인한다.
- [ ] **Step 5: 커밋** — `feat(gifts): order bubbles, held gift, gift art by kind, PERFECT and wrong cues, how-to`

### Task 4: 밸런스 측정 (사용자 결정 지점)

**Files:**
- `.superpowers/sdd/2026-12-06-items/playtest.mjs`를 복사해 이 계획의 SDD 작업 폴더에 둔다(git 무시 영역).
- 등급이 정해진 뒤에만 `src/game/rank.js`와 `tests/rank.test.js`를 고친다.

- [ ] **Step 1: 봇 수정** — 다음 집의 order에 맞춰 미리 Q를 누르게 한다. 봇 종류는 careful, good, 그리고 오선택률 20%인 sloppy다.
- [ ] **Step 2: 측정** — 봇별로 10판씩 돌려 최소·중앙값·최대, 3스테이지 완주 수를 ledger에 기록한다.
- [ ] **Step 3: 사용자에게 보고** — 현재 기준(1만/2.5만/4만/7만)과 분포를 비교하고 새 기준을 제안한 뒤 사용자 결정을 받는다.
  - 결정을 기다리는 동안 Task 5부터 진행한다.
  - 정해지면 `RANKS`와 `rank.test.js`를 바꾸고 rank.js 주석에 측정값을 남긴다.
- [ ] **Step 4: 커밋** — `balance: rank thresholds for orders and perfect drops`

### Task 5: 업적 판정과 로컬 저장소

**Files:**
- Create: `src/game/achievements.js`, `src/game/progress.js`, `tests/achievements.test.js`, `tests/progress.test.js`

**Interfaces:**
- Produces (achievements.js):
  - `ACHIEVEMENTS`: `[{ id, name, desc, reward: null | {slot: "sleigh"|"hat", id} }]`. 스펙 §4 표의 순서와 값을 따른다.
    - first
    - perfect1
    - perfect10 → sleigh gold
    - combo30 → sleigh blue
    - coal20 → hat soot
    - nomiss → sleigh green
    - nocrow → hat antler
    - items4
    - clear
    - boss → hat crown
  - `COAL_GOAL = 20`
  - `COAL_MAX_PER_RUN`: seed 1225 세 스테이지의 coal 주문 집 수 합계. 모듈을 불러올 때 buildCourse로 계산한다.
  - `newRunStats()`: `{ delivered, perfect, maxStreak, coal, stageMisses, cleanStages, crowHits, itemsUsed: Set, cleared, score }`
  - `trackEvents(stats, events, game)`: `deliver`, `wrong`, `miss`, `crow-hit`, `item-use`, 그리고 mode 이벤트(`transition`/`finale`/`result`)를 반영한다.
  - `unlockedNow(stats, saved: { achievements: Set, coalTotal }) -> id[]`
    - coal20: `saved.coalTotal + stats.coal >= COAL_GOAL`
    - boss: `stats.score >= RANKS.at(-1).min`
    - 이미 저장된 것은 내지 않는다.
- Produces (progress.js):
  - `Progress = { achievements: Set<string>, coalTotal: number, look: {sleigh, hat}, unlock(ids), addCoal(n), setLook(look), flush(): Promise<void> }`
  - `createLocalProgress(storage)`: 키 `santa-overtime:progress`(JSON)에 저장한다. storage가 없거나 throw하면 메모리에만 둔다. `flush`는 아무것도 하지 않는다.

- [ ] **Step 1: 실패하는 테스트**
  - achievements (조건마다 하나):
    - "first: one right delivery"
    - "perfect10 needs 10 perfects in one run"
    - "combo30 from maxStreak 30"
    - "coal20 counts the saved total plus this run"
    - "nomiss: a stage ended with no miss or wrong gift"
    - "nocrow only with a clear and zero crow hits"
    - "items4 needs all four kinds used"
    - "clear needs game.cleared"
    - "boss follows RANKS' top min"
    - "an achievement already saved is never returned again"
    - "COAL_MAX_PER_RUN equals the coal orders on seed 1225"
  - progress:
    - "unlock/addCoal/setLook persist across createLocalProgress calls on the same storage"
    - "a throwing storage keeps everything in memory"
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — 순수 모듈이고 DOM을 쓰지 않는다.
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `feat(achievements): ten achievements judged from run events; local progress store`

### Task 6: 꾸미기 — 데이터, 그림, 패널, 업적 알림, 대전 전송

**Files:**
- Create: `src/game/cosmetics.js`, `src/ui/wardrobe.js`, `tests/cosmetics.test.js`, `tests/wardrobe.test.js`
- Modify: `src/render/sprites.js`, `src/render/renderer.js`, `src/ui/overlay.js`, `src/versus/room.js`, `src/ui/versus.js`, `src/main.js`, `style.css`
- Test: `tests/renderer.test.js`, `tests/versus-room.test.js`, `tests/versus-ghost-render.test.js`, `tests/versus-ui.test.js`, `tests/overlay.test.js`

**Interfaces:**
- Consumes: `ACHIEVEMENTS`, `Progress`
- Produces (cosmetics.js):
  - `SLEIGHS = ["red","green","blue","gold"]`
  - `HATS = ["santa","antler","soot","crown"]`
  - `DEFAULT_LOOK = {sleigh: "red", hat: "santa"}`
  - `unlocked(achievements: Set) -> {sleighs: Set, hats: Set}` — 기본값은 늘 포함된다.
  - `cleanLook(raw) -> {sleigh, hat}` — 모르는 값이나 문자열이 아니면 기본값.
  - `lockReason(slot, id) -> string` — 해금하는 업적 이름.
- 렌더러:
  - 내 썰매는 `game.look`으로 그린다(없으면 DEFAULT_LOOK).
  - ghost는 `{ y, color, look }`다.
  - 썰매 몸체(SLEIGH_BODY 9~12행의 r/R/d)를 새 문자 `h`/`H`/`j`로 바꾼다. 그래야 색 팔레트를 바꿀 때 산타 옷은 그대로다.
  - 모자는 SLEIGH_BODY 1~3행의 산타 모자 자리를 `HAT_ART[hat]`로 덮어 그린다.
- 오버레이:
  - `ui.toast(text)`: 2초 알림
  - `ui.showResult(summary, nickname, versus, achievements: string[] = [])`: 4번째 인자로 이번 판 달성한 업적 이름 목록을 받는다. nickname 인자는 Task 9에서 빼서 `showResult(summary, versus, achievements)`가 된다.
  - 타이틀의 "꾸미기·업적" 버튼과 C 키가 `onWardrobe`를 부른다.
  - `TITLE_KEYS`에 `"C 꾸미기"`를 넣는다.
- 대전:
  - `me = { id, name, sleigh, hat }`
  - hello와 welcome의 payload는 `{ name, sleigh, hat }`
  - `peerCard(p) -> { name, look }`: name은 문자열이면 trim하고 40자까지 자르며, 비면 "친구". look은 `cleanLook`으로 정리한다.
  - `room.peer = { id, name, look }`
  - 다음을 제거한다: `peerNick`, nick 필드, 대전 입장 화면의 닉네임 입력

- [ ] **Step 1: 실패하는 테스트**
  - cosmetics:
    - "defaults are always unlocked; each reward follows its achievement"
    - "cleanLook falls back on unknown or non-string values"
  - renderer:
    - "the sleigh color changes the hull, not Santa's coat"
    - "each hat draws differently"
  - ghost render: "the ghost wears the peer's look"
  - room:
    - "hello and welcome carry name and look"
    - "a peer card with a 200-char name or an unknown hat is cleaned (40 chars, default hat)"
    - 기존 nick 테스트들은 name으로 바꾼다.
  - versus-ui: "the entry has no nickname field; create and join work without one"
  - wardrobe (기존 versus-ui 테스트의 가짜 DOM을 쓴다):
    - "locked items are not selectable and show their achievement"
    - "picking an unlocked one calls onPick(slot, id)"
    - "achievements list shows coal progress n/20"
  - overlay:
    - "C opens the wardrobe from the title"
    - "toast shows and hides after 2 s"
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
  - 썰매 팔레트:
    - green: XMAS.green
    - blue: `#2a4a9a`, `#3e6ad0`, `#7aa0f0` 계열
    - gold: XMAS.gold
  - 모자: 순록 뿔, 숯검댕, 왕관을 픽셀로 그린다.
  - main.js:
    - 이벤트마다 `trackEvents`와 `unlockedNow`를 부른다. 새 업적이 있으면 `progress.unlock`을 하고 `ui.toast(\`업적 달성! ${name}\`)`를 띄운다. 🏆는 폰트에 없어 쓰지 않는다.
    - 결과 시점에 `progress.addCoal(stats.coal)`을 한 번 부르고, 이번 판 목록을 showResult에 넘긴다.
    - `game.look = progress.look`
    - 대전의 name은 Task 9 전까지 임시로 `"산타"`를 쓴다.
  - 폰트를 다시 만든다.
- [ ] **Step 4: 통과 확인** — `npm test`를 돌린다. 그다음 Playwright로 패널, 알림, 두 탭 대전의 고스트를 확인한다.
- [ ] **Step 5: 커밋** — `feat(cosmetics): sleigh colors and hats unlocked by achievements, wardrobe, toasts; versus sends name and look`

### Task 7: 브라우저 PKCE와 세션 보관

**Files:**
- Create: `src/auth/pkce.js`, `src/auth/session.js`, `tests/auth-pkce.test.js`, `tests/auth-session.test.js`
- Modify: `src/ranking/config.js`

**Interfaces:**
- Produces (config.js):
  - `DATAGSM = { clientId: "60a51fb7-2be8-4e88-8b75-33413ebe98b5", authorizeUrl: "https://oauth.authorization.datagsm.kr/v1/oauth/authorize", scope: "datagsm:account_read datagsm:student_read" }`
  - `LOGIN_FN = \`${RANKING.url}/functions/v1/datagsm-login\``
- Produces (pkce.js):
  - `makeVerifier(getRandomValues) -> string`: 32바이트를 base64url로 만든 43자
  - `challengeFor(verifier, subtle) -> Promise<string>`
  - `makeState(getRandomValues) -> string`
  - `authorizeUrl({ clientId, redirectUri, state, challenge, scope }) -> string`
  - `beginLogin({ storage, crypto, redirectUri }) -> Promise<string>`: state와 verifier를 sessionStorage에 넣고 이동할 URL을 돌려준다.
  - `readCallback(search, storage)`:
    - 성공: `{ ok: true, code, verifier }`
    - 실패: `{ ok: false, error }`. error는 `not_callback` | `already_handled` | `invalid_state` | `access_denied` | `missing_code`
    - 읽고 나면 저장값을 지운다.
- Produces (session.js):
  - `createSessionStore(local, sessionStore) -> { token(), set(token), clear(), pendingRoom: {get, set, clear}, pendingResult: {get, set, clear} }`
  - 키:
    - `santa-overtime:session` (local)
    - `santa-overtime:pending-room` (session)
    - `santa-overtime:pending-result` (local, `{score, unlocked, coal}`)
  - 저장소가 throw하면 메모리에만 둔다.

- [ ] **Step 1: 실패하는 테스트**
  - "makeVerifier is 43 base64url chars"
  - "challengeFor matches RFC 7636 appendix B": verifier `dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk` → challenge `E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM`
  - "authorizeUrl has every parameter, scope space-encoded, method S256"
  - "readCallback: ok path clears storage"
  - "readCallback: state mismatch → invalid_state"
  - "readCallback: error=access_denied → access_denied"
  - "readCallback: second read → already_handled"
  - "readCallback: no params → not_callback"
  - "session store survives a throwing storage in memory"
  - "pending result round-trips and clears"
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `feat(auth): DataGSM PKCE helpers and game session store`

### Task 8: 서버 — school.sql과 Edge Function `datagsm-login`

**Files:**
- Create:
  - `supabase/school.sql`
  - `supabase/functions/datagsm-login/login.js`
  - `supabase/functions/datagsm-login/index.ts`
  - `tests/login-fn.test.js`
  - `tests/school-sql.test.js`
- Delete: `supabase/leaderboard.sql` (school.sql이 대신한다)
- Modify: `tests/bound.test.js` (SQL 경로)

**Interfaces:**
- school.sql
  - 테이블은 스펙 §3 그대로다.
  - 맨 앞에 기존 `public.scores`, `submit_score(text,text,int)`, `top_scores()`를 drop하는 블록을 두고, "적용 전 사용자 확인" 주석을 단다.
  - RPC:
    - `login_player(p_id bigint, p_display text, p_object_type text, p_grade int, p_token_hash text) returns void`
      - service_role에게만 GRANT한다.
      - players를 upsert하고, sessions에 `(hash, id, now()+30 days)`를 insert한다.
    - `me(p_session text) returns json`
      - 성공: `{status:"ok", player:{display_name, object_type, grade, sleigh, hat, achievements, coal_total, best}}`
      - 실패: `{status:"auth"}`
    - `submit_score(p_session text, p_score int) returns json`
      - `{status: "ok"|"invalid"|"too_fast"|"auth", best, rank}`
      - `last_submit`으로 10초 간격을 강제한다.
    - `top_scores() returns table(display_name text, score int)`: best가 있는 상위 20명
    - `save_progress(p_session text, p_unlocked text[], p_coal int) returns json`
      - 알려진 10개 id만 합집합으로 넣는다.
      - p_coal은 `0..coal_max_per_run`으로 자른다.
      - 반환: `{status, achievements, coal_total}`
    - `set_cosmetics(p_session text, p_sleigh text, p_hat text) returns json`
      - SQL 상수인 보상 매핑으로 해금 여부를 검사한다. 기본값은 늘 허용한다.
      - 반환: `{status: "ok"|"locked"|"auth"}`
    - `revoke_session(p_session text) returns void`
  - 세션 확인: `encode(digest(p_session,'sha256'),'hex')`와 같고 `expires_at > now()`
  - anon에게는 플레이어용 RPC 6개(me, submit_score, top_scores, save_progress, set_cosmetics, revoke_session)만 GRANT한다.
  - 상수 `score_cap`(Task 2 값)과 `coal_max_per_run`(= COAL_MAX_PER_RUN)을 둔다.
- login.js:
  - `export async function login({ body, env, fetch, randomBytes, sha256Hex }) -> { status, json }`
    - env: `{ CLIENT_ID, CLIENT_SECRET, SUPABASE_URL, SERVICE_ROLE_KEY, ALLOWED_REDIRECTS }`
    - 처리 순서와 실패 응답:
      1. body `{code, code_verifier, redirect_uri}`와 redirect 허용 목록을 검사한다. 실패하면 400.
      2. token을 form으로 교환한다(client_secret_post). 실패하면 401 `{error:"exchange"}`.
      3. userinfo를 Bearer로 부른다. 실패하면 502.
      4. `eligible`이 아니면 403 `{error:"not_allowed"}`.
      5. 토큰은 `randomBytes(32)`의 hex다.
      6. `${SUPABASE_URL}/rest/v1/rpc/login_player`에 service role(`apikey`와 `Authorization` 헤더)로 POST한다.
      7. 성공하면 200 `{token, player:{display_name}}`.
  - `export function eligible(info)`: `status === "ACTIVE"`이고, 다음 중 하나다.
    - `objectType === "STUDENT"`이고 `student?.role !== "WITHDRAWN"`
    - `objectType === "TEACHER"`
  - `export function displayName(info)`: 스펙 §2. 이름이 없으면 `"이름 없음"`.
- index.ts:
  - `Deno.serve`로 OPTIONS와 POST를 처리한다.
  - CORS 허용 origin: `https://junjuny0227.github.io`, `http://localhost:8080`
  - env는 `Deno.env`의 `DATAGSM_CLIENT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`를 쓴다.
  - randomBytes와 sha256Hex는 Web Crypto로 구현한다.

- [ ] **Step 1: 실패하는 테스트**
  - login-fn (가짜 fetch가 URL별로 응답한다):
    - "happy path: form exchange with code_verifier and client_secret, bearer userinfo, login_player with sha256(token) and no email, raw token returned"
    - "a redirect_uri off the list is 400 and nothing is fetched"
    - "invalid_grant → 401 exchange"
    - "PENDING teacher, WITHDRAWN student, null objectType → 403"
    - "displayName: 2학년 홍길동 / 홍길동 (grade null) / 졸업생 홍길동 / 선생님 김철수"
  - school-sql (SQL 상수를 정규식으로 읽는다):
    - "score_cap equals SCORE_CAP and covers the bound"
    - "coal_max_per_run equals COAL_MAX_PER_RUN"
    - "the SQL reward map matches ACHIEVEMENTS' rewards"
    - "anon gets exactly the six player RPCs and not login_player"
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — 기존 leaderboard.sql 스타일을 따른다(`security definer`, `set search_path = ''`, `pg_catalog.` 접두, RLS on, 정책 없음).
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `feat(server): school.sql (players, sessions, RPCs) and the datagsm-login edge function`

### Task 9: 연결 — 로그인 화면, 세션, 서버 저장, 실명 랭킹

**Files:**
- Create: `src/auth/boot.js`, `tests/boot.test.js`
- Modify: `src/main.js`, `src/ranking/api.js`, `src/game/progress.js`, `src/ui/overlay.js`, `src/ui/versus.js`, `style.css`
- Delete: `src/ranking/identity.js`, `tests/ranking-identity.test.js`. `validate.js`의 닉네임 함수와 그 테스트도, 더 이상 쓰는 곳이 없으면 지운다.
- Test: `tests/ranking-api.test.js`, `tests/progress.test.js`, `tests/overlay.test.js`, `tests/boot.test.js`

**Interfaces:**
- Consumes: Task 5~8
- Produces:
  - `createRankingApi({ url, anonKey, fetch })`
    - 메서드: `me(session)`, `submit(session, score)`, `top()`(rows `{display_name, score}`), `saveProgress(session, unlocked, coal)`, `setCosmetics(session, sleigh, hat)`, `revoke(session)`, `login(code, verifier, redirectUri)`(LOGIN_FN에 JSON POST)
    - 실패하면 모두 `{status: "error"}`를 돌려주고 throw하지 않는다.
  - `createServerProgress({ api, session, player }) -> Progress`
    - 초기값은 me의 player다.
    - unlock과 addCoal은 메모리에만 반영한다.
    - `flush()`는 이번 판에서 새로 생긴 것을 `saveProgress` 한 번으로 보낸다. 새로 생긴 게 없으면 보내지 않는다.
    - setLook은 setCosmetics를 바로 부른다.
  - `bootStep({ hasSession, callback, dev, host }) -> "dev" | "exchange" | "check" | "login"`
    - dev는 `host`가 `localhost` 또는 `127.0.0.1`이고 `?dev`일 때만이다.
    - callback.ok면 exchange
    - 세션이 있으면 check
    - 그 외에는 login
  - `submitPending(api, store, session) -> Promise<"sent" | "kept" | "none">`
  - 오버레이:
    - `ui.showLogin({ busy, error })`
      - 버튼 문구: "DataGSM으로 로그인"
      - not_allowed 오류: "GSM 학생·선생님 계정만 들어올 수 있어요"
      - 그 외 오류: "로그인에 실패했어요. 다시 시도해 주세요"
    - `ui.showTitle(best, { name })`: 이름과 "로그아웃" 버튼

- [ ] **Step 1: 실패하는 테스트**
  - api:
    - "each RPC posts its p_ params"
    - "auth status passes through"
    - "login posts JSON to the function URL"
    - "network failure → {status:'error'}"
  - progress:
    - "server progress starts from me(), flush sends the run's new ids and coal once"
    - "flush with nothing new sends nothing"
  - boot:
    - "dev only on localhost with ?dev"
    - "a callback is exchanged first"
    - "already_handled with no session → login"
    - "submitPending: auth keeps it, ok clears it, a second call sends nothing"
  - overlay:
    - "login screen shows the button and the not_allowed message"
    - "the title shows the player's name and a logout button"
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현 (main.js)**
  - 부팅:
    - exchange: `readCallback` → `history.replaceState`로 code와 state 제거 → `api.login` → `session.set`
    - check: `api.me`. auth면 세션을 지우고 login.
    - dev: 가짜 플레이어 `{display_name: "개발자"}`와 로컬 progress
  - me가 성공하면 progress를 만들고, `game.look`을 정한 뒤 타이틀로 간다. pendingRoom이 있으면 대전을 열고, pendingResult가 있으면 `submitPending`을 부른다.
  - `?room=`으로 들어왔는데 로그인 전이면 pendingRoom에 넣고 login으로 간다.
  - 결과 화면:
    - 자동으로 `submit`과 `progress.flush()`를 부른다.
    - 닉네임 입력과 등록 버튼은 없앤다.
    - "랭킹 n위 · 최고 x점"을 보여준다.
    - auth면 pendingResult에 보관하고 로그인을 안내한다.
  - 랭킹 표는 display_name으로 보여주고, 내 행은 내 display_name으로 표시한다.
  - 대전 `me.name`은 display_name이다.
  - 로그아웃: `api.revoke` → `session.clear` → login 화면
  - 판 도중에는 서버를 부르지 않는다.
  - 폰트:
    - KS X 1001 한글 2,350자(EUC-KR로 디코딩되는 가-힣 음절)를 더한 서브셋 크기를 잰다.
    - 200KB 이하면 넣고, 넘으면 넣지 않는다. 결과는 ledger에 적는다.
- [ ] **Step 4: 통과 확인** — `npm test`를 돌린다. 그다음 `npm run serve` 후 `http://localhost:8080/?dev`에서 플레이 → 결과 → 꾸미기 흐름을 Playwright로 확인한다.
- [ ] **Step 5: 커밋** — `feat: DataGSM login gate, server progress and real-name leaderboard`

### Task 10: 배포 (단계마다 사용자 확인)

- [ ] **Step 1: SQL 적용** — 사용자 확인 후 MCP `apply_migration`(name `school_release`, 내용은 school.sql)으로 적용한다. 기존 scores 삭제가 포함된다는 점을 먼저 알린다. 적용 후 `get_advisors`(security)로 확인한다.
- [ ] **Step 2: 비밀값 등록 요청** — 사용자에게 Supabase 대시보드 → Edge Functions → Secrets에 `DATAGSM_CLIENT_SECRET`을 등록해 달라고 한다. 값은 채팅으로 받지 않는다.
- [ ] **Step 3: Edge Function 배포** — 사용자 확인 후 MCP `deploy_edge_function`(name `datagsm-login`, 파일 index.ts와 login.js, `verify_jwt: false`)으로 배포한다.
- [ ] **Step 4: 실제 로그인 확인** — 사용자가 `http://localhost:8080/`에서 실제 계정으로 로그인한다. 함수 로그로 응답 형식이 스펙과 맞는지 확인하고, 이메일이 로그에 찍히지 않는지도 확인한다.
- [ ] **Step 5: 병합과 배포** — 사용자 확인 후 main에 병합하고 push한다. GitHub Pages에 반영됐는지(`src/auth/pkce.js` 서빙 여부) 확인한 뒤, 실제 주소에서 로그인, 플레이, 랭킹을 사용자와 함께 확인한다.
