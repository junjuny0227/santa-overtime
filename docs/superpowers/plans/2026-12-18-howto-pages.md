# 게임 방법 쪽 넘기기 + 실제 게임 장면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게임 방법을 6쪽으로 나눠 ←/→로 넘기고, 1–5쪽 위에 실제 게임 코드로 움직이는 장면을 보여 준다.

**Architecture:** `src/ui/howto-scenes.js`가 장면 각본(시드·준비·시간별 입력·길이)을 가지고, 실제 `createGame`/`stepGame`으로 상태를 진행하며 실제 렌더러(`drawScene` 계열)로 게임 방법 패널 안의 작은 캔버스에 그린다. `howto.js`의 `howtoPages(keys)`가 쪽 문장을 만들고, overlay가 쪽 넘기기 UI를 그린다.

**Tech Stack:** vanilla ES modules, canvas 2D, node:test.

**Spec:** docs/superpowers/specs/2026-12-18-howto-pages-design.md

## Global Constraints
- 쪽: `goal` 목표, `controls` 조작, `score` 점수, `items` 아이템, `danger` 위험, `stages` 스테이지·칭호 — 이 순서, 6쪽. 1–5쪽은 장면 있음, 6쪽은 없음.
- 문장은 지금 `howtoSections(keys)`의 줄을 그대로 쓰거나 3–5줄로 줄인다(게임 상수·현재 키에서 만든 값 유지). 6쪽은 스테이지 줄 + 칭호 줄.
- 넘기기: 버튼 `◀ 이전`, `다음 ▶`, 표시 `N / 6`. ← / → 키. Esc 닫기. 마지막 쪽은 `다음 ▶` 자리가 닫기 버튼(`닫기`, 처음 방문이면 `출근하기`), Enter = 그 버튼. 첫 쪽에서 `◀ 이전` 비활성. 열 때마다 1쪽부터.
- 게임 방법이 열린 동안 ←/→는 쪽 넘기기만 한다(게임은 시작 전/멈춤 상태).
- 장면: 실제 게임 코드로 진행·그리기, 고정 시드, 정해진 입력 순서, 끝나면 처음부터 반복. 소리 없음. 게임 방법이 닫히거나 다른 쪽으로 가면 그 장면 재생을 멈춘다(rAF 하나만).
- 장면 캔버스는 게임과 같은 320×180, 픽셀 그대로 확대(`image-rendering: pixelated`), 패널 안에 맞춤. 패널은 화면(16:9) 안에 넘치지 않는다.
- 새 의존성 없음. 폰트에 없는 글자가 생기면 폰트 재생성(도구는 `$HOME/.cache/santa-overtime-tools`, 저장소에 설치 금지).

## Review Focus
1. 장면 각본이 실제로 보여 주려는 일을 해낸다: goal은 주문과 맞는 배송, controls는 세 선물 던지기, score는 PERFECT, items는 아이템 사용, danger는 까마귀 등장 — 테스트로 고정(Task 1).
2. 게임 방법을 빠르게 열고 닫기·쪽을 빠르게 넘기기를 반복해도 rAF가 쌓이지 않는다(Task 1 플레이어 테스트, Task 2 브라우저 확인).
3. 처음 방문 경로(출근하기 → 게임 방법 → 마지막 쪽 출근하기)가 판을 시작하고, 그 키가 첫 프레임에 던지기가 되지 않는다(Task 2).
4. 장면 재생이 본 게임 상태(`game`, `fxm`, 오디오)를 건드리지 않는다 — 별도 game·fx·렌더 상태(Task 1 테스트).
5. 키 설정을 바꾸면 2쪽 조작 문장이 새 키를 보여 준다(Task 2 테스트).

---

### Task 1: 장면 엔진 (howto-scenes)

**Files:**
- Create: `src/ui/howto-scenes.js`, `tests/howto-scenes.test.js`
- Modify(필요하면): `src/render/renderer.js` — 다른 캔버스에 같은 그리기를 쓸 수 있게 하는 최소 변경만

**Interfaces:**
- Produces: `SCENE_IDS = ["goal","controls","score","items","danger"]`; `runScene(id) -> { events }` 헤드리스로 각본 끝까지 진행해 이벤트 목록을 돌려줌(테스트용); `createScenePlayer(canvas, { raf, caf, now }?) -> { play(id), stop() }` — `play`는 그 장면을 처음부터 반복 재생(재생 중이면 바꿔 끼움), `stop`은 멈춤. rAF/시간은 주입 가능.

- [ ] **Step 1: 테스트** — 각 장면을 `runScene`으로: goal → 주문과 같은 kind의 배송 ≥1; controls → bear·train·coal 세 종류 던지기; score → perfect ≥1; items → 아이템 사용 ≥1; danger → 까마귀 등장 ≥1. 같은 장면 두 번 → 같은 이벤트(결정적). 플레이어(가짜 raf): `play("goal")` 후 `play("score")` → 대기 중 rAF 1개; `stop()` 후 0. 본 게임 모듈 상태/오디오를 건드리지 않음.
- [ ] **Step 2: 실패 확인** — `npm test`
- [ ] **Step 3: 구현** — 각본은 `{ seed, setup(game), script: [[t, actions]], duration }`. `setup`에서 상태를 직접 맞춰 둘 수 있다(아이템 보유, 스테이지, 위치). 실제 게임과 같은 고정 dt. 그리기는 기존 렌더러 재사용.
- [ ] **Step 4: 통과 확인** — `npm test`
- [ ] **Step 5: Commit** — `feat(howto): live demo scenes driven by the real game`

### Task 2: 쪽 넘기기 UI + 연결

**Files:**
- Modify: `src/ui/howto.js`(`howtoPages(keys)`), `src/ui/overlay.js`(게임 방법 패널을 쪽 UI로, `HOWTO_COLUMNS` 제거), `src/main.js`(장면 플레이어 연결, ←/→, 닫기 시 stop), `style.css`, `tests/howto.test.js`, `tests/overlay.test.js`

**Interfaces:**
- Consumes: Task 1 `createScenePlayer`, `SCENE_IDS`.
- Produces: `howtoPages(keys) -> [{ id, title, scene: string|null, items: string[] }]` (6개). overlay는 쪽이 바뀔 때 `onHowtoPage(scene)` 콜백(scene null이면 장면 없음), 닫힐 때 main이 `stop()`.

- [ ] **Step 1: 테스트** — howtoPages: 6쪽, 순서·제목, 1–5쪽 scene, 6쪽 scene null, 조작 쪽이 현재 키를 따름, 상수 값 유지(기존 howto 테스트를 쪽 기준으로 옮김). overlay: `1 / 6`, 다음/이전, 첫 쪽 이전 비활성, 마지막 쪽 닫기/출근하기, ←/→, 다시 열면 1쪽, 쪽마다 `onHowtoPage` 호출.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm test`
- [ ] **Step 5: 브라우저 확인** — `npm run serve`, `http://localhost:8080/?debug`: 게임 방법 → 1–5쪽 장면이 움직임, 6쪽 표 → ←/→, 버튼 → 닫기 → 다시 열면 1쪽 → 처음 방문 경로(howto-seen 지우고 출근하기)에서 마지막 쪽 출근하기로 판 시작. 1048×712, 1280×800에서 넘침 없음. 콘솔 오류 0. 스크린샷은 `$HOME/.cache/santa-overtime-tools/`(저장소 밖, `.playwright-mcp/` 생기면 지움). 서버 끄기.
- [ ] **Step 6: Commit** — `feat(howto): paged how-to with live game scenes`

### Task 3: 배포 (사용자 확인 후)
- [ ] main 병합·push, Pages 빌드 확인, 실제 사이트에서 게임 방법 확인.
