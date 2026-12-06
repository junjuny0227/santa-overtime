# 선물별 던지기 키 + 키 설정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Q 바꾸기 + Space 투하를 선물별 던지기 키(곰인형 J, 기차 K, 석탄 L)로 바꾸고, 모든 게임 키를 플레이어가 바꿔 학교 계정에 저장할 수 있게 한다.

**Architecture:** `src/keymap.js`가 동작→키 목록 맵(`keys`)과 그 규칙(정리, 할당, 표시)을 맡는다. `input.js`는 현재 맵으로 keydown을 동작으로 바꾼다. 맵은 progress(서버 `players.keys` / dev는 localStorage)에 저장되고, 타이틀의 "키 설정" 패널이 맵을 바꾼다.

**Tech Stack:** vanilla ES modules (빌드 없음), node:test (`npm test`), Supabase Postgres SECURITY DEFINER RPC.

**Spec:** `docs/superpowers/specs/2026-12-07-key-settings-design.md` (상위 맥락: `docs/superpowers/specs/2026-12-06-school-release-design.md`)

## Global Constraints

- 동작 id와 순서: `up, down, bear, train, coal, use, pause, mute`. 이름: 위, 아래, 곰인형 던지기, 기차 던지기, 석탄 던지기, 아이템, 일시정지, 음소거.
- 기본 키: up `ArrowUp, KeyW` · down `ArrowDown, KeyS` · bear `KeyJ` · train `KeyK` · coal `KeyL` · use `ShiftLeft, ShiftRight` · pause `Escape, KeyP` · mute `KeyM`.
- 한 동작에 키 최대 2개. 한 키는 한 동작에만.
- 설정할 수 없는 키: `Enter, NumpadEnter, Tab, KeyF, KeyH, KeyC, Backspace, Delete, ControlLeft, ControlRight, MetaLeft, MetaRight` (Backspace·Delete는 키 설정 중 "지우기"용).
- 점수·퍼펙트·자석·업적·석탄 규칙은 바꾸지 않는다. 대전은 영향 없음.
- 저장: 로그인 플레이어는 서버(`players.keys jsonb`, `set_keys`), `?dev`는 localStorage. 판 도중에는 서버를 부르지 않는다(키 설정은 타이틀에서만 열린다).
- 새 런타임 의존성 금지. 화면 문구 한국어. 새 글자가 생기면 폰트 서브셋 재생성(도구는 `$HOME/.cache/santa-overtime-tools`, 저장소에 설치 금지).
- 플레이어 텍스트는 textContent로만.
- SQL 적용·배포·push는 사용자 확인 후(Task 5).

## Review Focus

1. 키를 누른 채 그 키를 다른 동작으로 바꾸면(예: W를 누른 채 W를 곰인형으로) keyup 때 원래 동작(up)이 풀려야 한다 — 안 그러면 썰매가 계속 올라간다. → Task 1 테스트.
2. 서버/저장소에서 온 이상한 keys(null, 문자열, 모르는 동작, 중복 키, 3개 이상, 설정 불가 키) → 항상 플레이 가능한 맵, 예외 없음. → Task 1 테스트(`cleanKeys`), Task 3 테스트(서버 거절).
3. 키 설정 중 누른 키(M, H, C, Esc, Space)가 음소거·게임 방법·꾸미기·패널 닫기·출근 같은 다른 단축키로 새지 않아야 한다. Esc는 "취소"만. → Task 4 테스트.
4. 타이틀에서 Space/Enter로 출근할 때, 그 키가 던지기 키로 설정돼 있어도 첫 프레임에 선물이 떨어지면 안 된다. → Task 2 테스트(input 단위) + Task 4 브라우저 확인.
5. 로그아웃/다른 학생 로그인 뒤에 앞사람의 키 설정이 남으면 안 된다. → Task 4 테스트.

---

### Task 1: keymap 모듈과 input

**Files:**
- Create: `src/keymap.js`
- Modify: `src/input.js`, `src/main.js` (createInput 호출 한 줄)
- Test: `tests/keymap.test.js` (new), `tests/input.test.js`

**Interfaces:**
- Produces (`src/keymap.js`):
  - `ACTIONS: string[]`, `ACTION_NAMES: Record<action,string>`, `DEFAULT_KEYS: Record<action,string[]>`, `MAX_KEYS = 2`, `RESERVED: string[]`
  - `bindable(code: string) -> boolean` — `/^[A-Za-z0-9]{1,24}$/`이고 RESERVED가 아님.
  - `cleanKeys(raw: unknown) -> keys` — 항상 새 객체. raw가 객체가 아니면 기본값 복사. ACTIONS 순서로 동작마다: raw 값이 배열이면 bindable 문자열만, 앞선 동작에 이미 쓰인 키는 빼고, 최대 2개(빈 배열은 빈 채로). 배열이 아니거나 없으면 그 동작의 기본 키 중 아직 안 쓰인 것.
  - `assignKey(keys, action, slot: 0|1, code) -> keys` — 새 객체. code를 모든 동작에서 빼고 `keys[action]`의 slot 자리에 넣는다(slot이 길이 이상이면 뒤에 붙임, 최대 2개).
  - `clearKey(keys, action, slot) -> keys` — 새 객체, 그 자리 키 삭제.
  - `actionFor(keys, code) -> action | null`
  - `keyLabel(code) -> string` — `KeyJ→J`, `DigitN→N`, `ArrowUp/Down/Left/Right→↑ ↓ ← →`, `ShiftLeft→왼Shift`, `ShiftRight→오른Shift`, `Escape→Esc`, `Space→Space`, 그 밖은 code 그대로.
  - `keysText(keys, action) -> string` — 라벨을 `/`로 잇는다. 정확히 ShiftLeft+ShiftRight면 `Shift`. 비어 있으면 `없음`.
- Produces (`src/input.js`): `createInput(target, getKeys: () => keys)` — 기존 반환값(`isDown`, `consumePressed`, `reset`, `dispose`) 유지, 동작 id는 ACTIONS. `keyToAction`/`KEY_ACTIONS`는 없앤다. `isTextEntry`는 유지.

- [ ] **Step 1: 실패 테스트** — `tests/keymap.test.js`:
  - `DEFAULT_KEYS`가 Global Constraints와 같고, `cleanKeys(undefined)`·`cleanKeys("x")`·`cleanKeys(null)`이 기본값과 deepEqual(DEFAULT_KEYS와 참조는 다름).
  - `cleanKeys({ bear: ["KeyW"] })`: up이 앞서 KeyW를 가지므로 `.bear` = `[]`, `.up` = `["ArrowUp","KeyW"]`.
  - `cleanKeys({ bear: ["KeyA","KeyB","KeyD"], train: ["Enter","KeyF"], coal: [], zzz: ["KeyZ"], mute: "KeyM" })` → bear `["KeyA","KeyB"]`, train `[]`, coal `[]`, mute `["KeyM"]`(배열 아님 → 기본), 결과에 `zzz` 없음.
  - `assignKey(DEFAULT_KEYS, "bear", 0, "KeyW")` → bear `["KeyW"]`, up `["ArrowUp"]`, DEFAULT_KEYS 불변. `assignKey(DEFAULT_KEYS, "bear", 1, "Space").bear` = `["KeyJ","Space"]`. `clearKey(DEFAULT_KEYS, "up", 1).up` = `["ArrowUp"]`.
  - `bindable("Enter") === false`, `bindable("KeyF") === false`, `bindable("Escape") === true`, `bindable("Key J") === false`.
  - `keysText(DEFAULT_KEYS, "up") === "↑/W"`, `"use" → "Shift"`, `"pause" → "Esc/P"`, 빈 동작 → `"없음"`.
- [ ] **Step 2: `tests/input.test.js` 갱신** — 가짜 target으로 `createInput(t, () => keys)`:
  - `KeyJ` keydown → `consumePressed("bear") === true`; `Space` keydown(기본 맵) → 아무 동작 없음.
  - Review Focus 1, `"keyup releases the action recorded at keydown"`: `KeyW` down → `isDown("up")`; keys를 `assignKey(keys, "bear", 0, "KeyW")`로 바꾼 뒤 `KeyW` up → `isDown("up") === false`.
  - ctrl/meta, 텍스트 입력, repeat 규칙은 기존 테스트 유지.
- [ ] **Step 3: 실패 확인** — `node --test tests/keymap.test.js tests/input.test.js` → FAIL.
- [ ] **Step 4: 구현** — keydown 때 `actionFor(getKeys(), e.code)`로 동작을 정하고 `code→action`을 기억했다가 keyup은 그 기억으로 푼다. `reset()`은 기억도 지운다. main.js는 `createInput(window, () => DEFAULT_KEYS)`로 바꾸고, 기존 `drop`/`swap` 동작을 임시로 유지하지 않는다 — 이 Task에서 main의 actions는 `drop: input.consumePressed("bear") || input.consumePressed("train") || input.consumePressed("coal")`, `swap: false`로 두어 게임이 계속 돈다(Task 2가 제대로 바꾼다).
- [ ] **Step 5: 통과 확인** — `npm test` PASS.
- [ ] **Step 6: Commit** — `feat(input): action→keys map with defaults, cleaning and labels`

### Task 2: 선물별 던지기와 화면 문구

**Files:**
- Modify: `src/game/world.js`, `src/game/score.js`, `src/game/gifts.js`, `src/main.js` (actions 만드는 곳, 타이틀/게임 방법에 keys 넘기기), `src/render/renderer.js`, `src/audio/cues.js`, `src/ui/overlay.js`, `src/ui/howto.js`, `README.md`
- Test: `tests/world.test.js`, `tests/score.test.js`, `tests/gifts.test.js`, `tests/renderer.test.js`, `tests/audio-cues.test.js`, `tests/overlay.test.js`, `tests/howto.test.js`, `tests/input.test.js`

**Interfaces:**
- Consumes: Task 1 `keysText`, `DEFAULT_KEYS`, `assignKey`.
- Produces:
  - world/stepGame actions: `{ up: boolean, down: boolean, use: boolean, throw: "bear"|"train"|"coal"|null }`. `drop`·`swap` 없음.
  - drop 이벤트: `{ type: "drop", kind }`.
  - `score.held` 없음. `nextGift` 삭제. `swap` 이벤트·큐 삭제. renderer의 들고 있는 선물 그림 삭제.
  - `titleKeysText(keys) -> string` (overlay.js, `TITLE_KEYS` 대체):
    `${up} 위 · ${down} 아래 · ${bear} 곰인형 · ${train} 기차 · ${coal} 석탄 · ${use} 아이템 · ${pause} 일시정지 · ${mute} 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기` (각 `${…}`는 `keysText(keys, action)`)
  - `ui.setKeys(keys)` — 타이틀 조작 안내 줄을 다시 그린다(처음엔 DEFAULT_KEYS).
  - `howtoSections(keys = DEFAULT_KEYS)` — 조작 줄을 현재 키로.
  - main: `throw`는 `bear, train, coal` 순서로 셋 다 `consumePressed`하고 처음 눌린 것.
- [ ] **Step 1: 실패 테스트**
  - world: `actions.throw = "bear"` → `w.gifts.at(-1).kind === "bear"`, 이벤트에 `{type:"drop", kind:"bear"}`; `"train"`·`"coal"`도. 쿨다운 중 throw는 선물 없음(기존 쿨다운 테스트를 throw로).
  - score: `newScore()`에 `held` 없음. gifts: `nextGift` export 없음. audio-cues: `swap` 큐 없음.
  - renderer: 기존 "held gift above the sleigh" 테스트를 "no gift is drawn above the sleigh"로 바꾼다.
  - overlay: `titleKeysText(DEFAULT_KEYS) === "↑/W 위 · ↓/S 아래 · J 곰인형 · K 기차 · L 석탄 · Shift 아이템 · Esc/P 일시정지 · M 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기"`; `ui.setKeys(assignKey(DEFAULT_KEYS,"bear",0,"KeyA"))` 뒤 타이틀 keys 줄에 `A 곰인형` 포함.
  - howto: 조작 줄에 Q·Space 문구 없음, `J 곰인형` 포함. "말풍선의 선물을 Q로 골라 넣기" 줄은 `말풍선의 선물을 그 선물 키로 던지기 (곰인형 · 기차 · 석탄)`.
  - input (Review Focus 4) `"reset forgets a press made before a run starts"`: Space를 bear로 할당, Space keydown, `reset()`, `consumePressed("bear") === false`. 그리고 main의 `begin()`이 이미 `input.reset()`을 부르는지 확인(부르지 않으면 넣는다).
- [ ] **Step 2: 실패 확인** — 해당 파일들 `node --test …` FAIL.
- [ ] **Step 3: 구현** — `overlay.js`의 Space 주석("drop key")은 "Space는 게임 키로 설정될 수 있다"로 고친다(blockSpace 동작 유지). README "플레이 방법"의 Space/Q 줄을 새 키와 "키 설정에서 바꿀 수 있어요"로.
- [ ] **Step 4: 통과 확인** — `npm test` PASS.
- [ ] **Step 5: Commit** — `feat: throw each gift with its own key (J/K/L); drop Q swap and Space drop`

### Task 3: 서버 저장 (SQL, api, progress)

**Files:**
- Modify: `supabase/school.sql`, `src/ranking/api.js`, `src/game/progress.js`
- Test: `tests/school-sql.test.js`, `tests/ranking-api.test.js`, `tests/progress.test.js`

**Interfaces:**
- Consumes: Task 1 `cleanKeys`, `ACTIONS`.
- Produces:
  - SQL: `alter table public.players add column if not exists keys jsonb;`(null = 기본값). `me()` player에 `'keys', v_row.keys`. `set_keys(p_session text, p_keys jsonb) returns json` → `{status:'auth'|'invalid'|'ok'}`. invalid: object가 아님, `pg_catalog.length(p_keys::text) > 1024`, 모르는 동작 키, 값이 배열이 아님, 배열 길이 > 2, 원소가 `^[A-Za-z0-9]{1,24}$`인 문자열이 아님. 동작 목록 상수는 ACTIONS와 같다. 기존 패턴(security definer, `search_path=''`, `pg_catalog.` 접두, anon grant, public·authenticated revoke).
  - api: `setKeys(session, keys) -> {status: "ok"|"auth"|"invalid"|"error"}`.
  - progress(local·server): `keys` (항상 `cleanKeys(...)`), `setKeys(keys)` — `progress.keys = cleanKeys(keys)`; local은 저장소에 쓰고 undefined, server는 `api.setKeys(session, progress.keys)` promise.
- [ ] **Step 1: 실패 테스트**
  - school-sql: anon grant 7개(`set_keys(text, jsonb)` 추가), `me` 본문에 `'keys'`, `keys jsonb` 열, set_keys 동작 목록 상수를 정규식으로 읽어 `ACTIONS`와 같음.
  - api: `setKeys`가 `rpc/set_keys`에 `{ p_session, p_keys }`, ok/auth/invalid 통과, 그 밖 error.
  - progress: server `player.keys: null` → DEFAULT_KEYS와 같음; `{ bear: ["KeyA"] }` → bear `["KeyA"]`; `setKeys`가 api.setKeys를 cleanKeys된 값으로; local `setKeys` 뒤 같은 storage로 새로 만들면 그 keys; 저장값 `"junk"`면 기본.
- [ ] **Step 2: 실패 확인**.
- [ ] **Step 3: 구현**.
- [ ] **Step 4: 통과 확인** — `npm test` PASS.
- [ ] **Step 5: Commit** — `feat(server): save key settings per player (players.keys, set_keys)`

### Task 4: 키 설정 패널과 연결

**Files:**
- Create: `src/ui/keys-panel.js`
- Modify: `src/ui/overlay.js` (타이틀 "키 설정" 버튼, `handlers.onKeys`), `src/main.js`, `style.css`, `assets/fonts/Galmuri11.woff2` (재생성), `tools/font-charset.mjs` (새 파일의 문구가 목록에 잡히도록)
- Test: `tests/keys-panel.test.js` (new, `tests/fake-dom.js` 사용), `tests/overlay.test.js`

**Interfaces:**
- Consumes: Task 1 전부, Task 2 `ui.setKeys`·`howtoSections(keys)`, Task 3 `progress.keys`·`progress.setKeys`.
- Produces:
  - `createKeysPanel(ui, { getKeys: () => keys, onChange: (keys) => void, onClose: () => void }) -> { show(), hide(), isOpen(): boolean, isCapturing(): boolean, handleKey(e): boolean }`
    - 화면: 제목 `키 설정`; 동작마다 한 줄(이름 + 칸 2개, 칸 글자는 `keyLabel` 또는 빈 칸 `—`); 키가 없는 동작은 이름 옆 빨간 `없음`; 안내 `칸을 누르고 쓸 키를 누르세요 · Esc 취소 · Backspace 지우기`; 버튼 `기본값으로`, `닫기`.
    - 칸 클릭 → 그 칸 `키 입력…`, capturing. `handleKey(e)`: 패널이 닫혀 있으면 false. 열려 있으면 항상 true. capturing일 때 Escape → 취소, Backspace/Delete → `onChange(clearKey(...))`, `bindable` 거짓 → 안내 줄 `쓸 수 없는 키예요`(2초 뒤 원래 문구), 그 밖 → `onChange(assignKey(...))`. capturing 아닐 때 Escape 또는 버튼 밖 Enter → onClose.
  - `keysFor(progress) -> keys` (main.js 또는 keymap.js의 순수 helper): `progress?.keys ?? DEFAULT_KEYS`.
  - main: 타이틀 버튼 → 패널 열기. window keydown 처리 맨 앞(capture 단계 리스너)에서 `keysPanel.handleKey(e)`가 true면 `preventDefault` + `stopImmediatePropagation` 하고 끝 — input의 리스너보다 먼저 등록. 닫을 때 `input.reset()`. `onChange` → `progress.setKeys(keys)`(결과 무시, 화면 값 유지) → `ui.setKeys(keysFor(progress))` → 패널 다시 그림. input `getKeys` = `() => keysFor(progress)`. 로그인 화면으로 갈 때 `ui.setKeys(DEFAULT_KEYS)`, 로그인 직후 `ui.setKeys(keysFor(progress))`. how-to 열 때 `howtoSections(keysFor(progress))`.
- [ ] **Step 1: 실패 테스트** (`tests/keys-panel.test.js`):
  - 열면 8줄, 기본 라벨(`↑`,`W`,`J`,`K`,`L`,`왼Shift`,`오른Shift`,`Esc`,`P`,`M`).
  - 곰인형 첫 칸 클릭 → `키 입력…`; `KeyA` → onChange(bear `["KeyA"]`).
  - Review Focus 3: capturing 중 `KeyM` → onChange(mute에서 빠지고 bear에 M), `KeyH` → onChange 안 불림·`쓸 수 없는 키예요`, `Escape` → onChange·onClose 안 불림·패널 열림, `Space` → bear에 할당. 모두 `handleKey` true.
  - capturing 아닐 때 `Escape` → onClose. `Backspace`(capturing) → clearKey로 onChange. `기본값으로` → onChange(DEFAULT_KEYS와 deepEqual).
  - 빈 동작에 `없음`.
  - 닫힌 패널의 `handleKey` → false.
  - Review Focus 5: `keysFor(null)`·`keysFor(undefined)`는 DEFAULT_KEYS, `keysFor({ keys })`는 그 keys.
  - overlay: 타이틀에 `키 설정` 버튼, 누르면 `handlers.onKeys`.
- [ ] **Step 2: 실패 확인**.
- [ ] **Step 3: 구현** — 스타일은 wardrobe 패널을 따른다.
- [ ] **Step 4: 폰트** — `node tools/font-charset.mjs > $HOME/.cache/santa-overtime-tools/chars.txt`; `git show 5b5c425:assets/fonts/Galmuri11.woff2 > $HOME/.cache/santa-overtime-tools/full.woff2`; `$HOME/.cache/santa-overtime-tools/venv/bin/pyftsubset $HOME/.cache/santa-overtime-tools/full.woff2 --text-file=$HOME/.cache/santa-overtime-tools/chars.txt --flavor=woff2 --output-file=assets/fonts/Galmuri11.woff2`. 기존 KS X 1001 한글 포함 유지, 크기 기록.
- [ ] **Step 5: 통과 확인** — `npm test` PASS.
- [ ] **Step 6: 브라우저 확인** — `npm run serve`, `http://localhost:8080/?dev`: 키 설정 열기 → 곰인형을 Space로 → 타이틀 안내 줄 바뀜 → Space로 출근해도 첫 프레임에 선물 없음 → J/K/L로 던지기 → 새로고침 후 유지(dev=localStorage) → 키 설정 중 M/H/Esc가 새지 않음. 스크린샷 `$HOME/.cache/santa-overtime-tools/keys-*.png`. 서버 끄기.
- [ ] **Step 7: Commit** — `feat(ui): key settings panel on the title screen`

### Task 5: 배포 (사용자 확인)

- [ ] **Step 1** — 먼저 `execute_sql`로 `begin; <Task 3 변경분>; do $$ … raise exception 'SMOKE …' $$;` 리허설(set_keys ok/invalid/auth, me에 keys). 사용자 확인 후 `apply_migration`(name `key_settings`, Task 3 변경분만: 열 추가, `me` 재생성, `set_keys` 생성, grant/revoke). `get_advisors`(security).
- [ ] **Step 2** — localhost 실제 로그인으로 키를 바꾸고 새로고침·다른 브라우저에서 유지 확인(사용자와 함께).
- [ ] **Step 3** — main 병합·push는 school-release Task 10 Step 5와 함께 사용자 확인 후.
