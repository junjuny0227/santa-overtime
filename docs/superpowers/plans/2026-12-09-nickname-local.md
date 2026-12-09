# 로그인 없이 닉네임 랭킹 + 브라우저 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DataGSM 로그인을 빼고, 진행 상황은 브라우저(localStorage)에, 랭킹은 결과 화면의 닉네임으로 서버에 올린다.

**Architecture:** 755ea4e(로그인 전 마지막 main)의 닉네임 흐름(`src/ranking/identity.js`, 결과 화면 닉네임 입력, 공개 TOP 20, 대결 닉네임)을 되살린다. 진행 상황은 모두 `createLocalProgress(localStorage)`. 서버는 새 테이블 `public.nick_scores`와 RPC `nick_submit`, `nick_top`.

**Tech Stack:** vanilla ES modules, node:test, Supabase(PostgREST RPC).

**Spec:** docs/superpowers/specs/2026-12-09-nickname-local-design.md

## Global Constraints
- 참고 원본: `git show 755ea4e:<path>` (예: `src/ranking/identity.js`, `src/ranking/api.js`, `src/ui/overlay.js`, `src/main.js`, `src/ui/versus.js`, `supabase/leaderboard.sql`, 그 테스트들). 되살리되 이후 기능은 지우지 않는다.
- 유지: 주문·석탄·PERFECT, 업적, 꾸미기(wardrobe), 키 설정(keys-panel), 일시정지 메뉴(다시 시작·메인 화면으로), 결과 화면 메인 화면으로, 전체화면, 대결.
- 닉네임 규칙: 한글·영문·숫자·공백·`_`·`-` 1–10자, 연속 공백 없음, 금칙어(755ea4e leaderboard.sql 목록). 문구: taken `이미 사용 중인 닉네임이에요`, invalid `닉네임은 한글·영문·숫자 1–10자`.
- 점수 상한 215000(`SCORE_CAP`), 같은 토큰 10초 간격(too_fast).
- localStorage 키: `santa-overtime:nickname`, `santa-overtime:token`(32 hex), 진행은 기존 `santa-overtime:progress`, 최고 기록은 기존 `BEST_KEY`.
- 플레이어 텍스트(닉네임)는 textContent로만.
- 새 의존성 없음. 서버 파일 `supabase/school.sql`, `supabase/functions/datagsm-login/*`, `tests/login-fn.test.js`, `tests/school-sql.test.js`, `tests/datagsm-client-id.test.js`는 남긴다(서버에 남아 있음).

## Review Focus
1. 처음 방문(아무 저장 없음)·localStorage 막힘(시크릿/차단)에서도 타이틀이 뜨고 플레이·랭킹 등록이 된다(메모리 fallback).
2. 예전 로그인 버전이 남긴 localStorage 키(`santa-overtime:session`, `pending-result`, `pending-room`)가 있어도 시작이 깨지지 않는다.
3. 결과 화면 닉네임 입력칸에서 친 글자(A/S/D, Esc, M, Enter 등)가 게임·단축키로 새지 않는다(isTextEntry). Enter는 랭킹 등록.
4. 랭킹 등록 중 다시 출근/메인 화면으로를 눌러도 늦게 온 응답이 새 화면을 건드리지 않는다.
5. 대결은 닉네임이 유효해야 입장, 결과 화면에는 닉네임 입력이 없다.

---

### Task 1: 서버 SQL + 랭킹 API + identity

**Files:**
- Create: `supabase/nickname.sql`, `src/ranking/identity.js`(755ea4e에서), `tests/nickname-sql.test.js`, `tests/ranking-identity.test.js`(755ea4e에서)
- Modify: `src/ranking/api.js`, `src/ranking/validate.js`(필요하면 `cleanNickname`, `nicknameOk` 되살림), `tests/ranking-api.test.js`, `tests/ranking-validate.test.js`

**Interfaces:**
- Produces: `createIdentity(storage, getRandomValues?) -> { nickname(), setNickname(n), token() }`; `createRankingApi({url, anonKey, fetch, timeoutMs}) -> { submit(nickname, token, score) -> {status:"ok",rank,best}|{status:"taken"|"invalid"|"too_fast"|"error"}, top() -> {status:"ok", rows:[{nickname,score}]}|{status:"error"} }`; `cleanNickname(raw)`, `nicknameOk(n)`, `SCORE_CAP`, `rankingEnabled(config)`.
- 새 함수를 더한다. 로그인 관련 api 함수(login, me, setCosmetics, saveProgress, setKeys, revoke 등)는 main이 아직 쓰므로 Task 2에서 지운다.

- [ ] **Step 1: 테스트** — ranking-api: `submit`이 `POST {url}/rest/v1/rpc/nick_submit` body `{p_nickname,p_token,p_score}`, `top`이 `rpc/nick_top` body `{}`; 응답 매핑·timeout·error는 755ea4e 테스트 방식. nickname-sql: 파일에 `create table if not exists public.nick_scores`, RLS on, `revoke all on table public.nick_scores from anon, authenticated`, 두 함수 `security definer` + `set search_path = ''`, `score_cap constant int := 215000`, 10초 too_fast, anon에만 execute; 학교 RPC 7개(`me(text)`, `submit_score(text, int)`, `top_scores(text)`, `save_progress(text, text[], int)`, `set_cosmetics(text, text, text)`, `set_keys(text, jsonb)`, `revoke_session(text)`)의 `revoke execute ... from anon` 줄. identity: 755ea4e 테스트.
- [ ] **Step 2: 실패 확인** — `npm test`
- [ ] **Step 3: 구현** — `supabase/nickname.sql` = 755ea4e leaderboard.sql 기반, 테이블/함수 이름 `nick_scores`/`nick_submit`/`nick_top`, 상한 215000, `last_submit` 10초 → `too_fast`, `nick_top()`은 TOP 20 `(nickname, score)` `order by score desc, achieved_at asc`. 끝에 학교 RPC anon revoke. 헤더 주석: 적용 순서와 "학교 테이블은 남긴다".
- [ ] **Step 4: 통과 확인** — `npm test`
- [ ] **Step 5: Commit** — `feat(ranking): nickname leaderboard (nick_scores, nick_submit, nick_top) and identity`

### Task 2: 로그인 제거 + 로컬 진행 + 결과 화면 닉네임

**Files:**
- Delete: `src/auth/boot.js`, `src/auth/pkce.js`, `src/auth/session.js`, `tests/boot.test.js`, `tests/auth-pkce.test.js`, `tests/auth-session.test.js`
- Modify: `src/main.js`, `src/ui/overlay.js`, `src/game/progress.js`(`createServerProgress` 삭제), `src/ranking/api.js`(로그인 함수 삭제), `src/ui/versus.js`(닉네임 입력 되살림, 755ea4e 참고), `src/ranking/config.js`(로그인 관련 상수 삭제), `style.css`(닉네임 입력), `README.md`(로그인 문구 → 닉네임), 관련 테스트(overlay, progress, versus-ui, ranking-api, howto 등)

**Interfaces:**
- Consumes: Task 1 전부.
- overlay: 로그인 화면·로그아웃·`showLogin`·다시 로그인 버튼 삭제. `showTitle(best)`. `showResult(summary, nickname = "", versus = false, achievements = [])` — 개인전이면 닉네임 입력(`maxLength 10`, placeholder `닉네임`, aria-label `닉네임`) + `랭킹 등록` 버튼 + 상태 줄; 대결이면 숨김. 입력칸 Enter = 등록. `setRankEntry(state, locked)` / `setBoard(top, nickname, mine)` 755ea4e 방식(`boardRows`의 내 행 표시는 닉네임 대소문자 무시).
- main: `progress = createLocalProgress(storage)` 항상, `best`는 `saveBest(storage, …)`(지금 dev 경로). `?dev`는 로그인 건너뛰기용이었으므로 없애되, 랭킹을 보내지 않는 로컬 테스트가 필요하면 남긴다(보고서에 판단 기록). 결과 화면 자동 전송(`sendRun`)·대기 결과·세션 만료 경로 삭제. 랭킹 등록은 버튼으로만(755ea4e `submitRanking`). 랭킹 보드는 공개(`rankingApi.top()`).
- 대결 이름 = 닉네임(755ea4e `vsNick` 방식), 꾸미기(sleigh, hat)는 `progress.look`.

- [ ] **Step 1: 테스트** — overlay: 로그인 화면 없음, 타이틀에 로그아웃 없음; 개인전 결과에 닉네임 입력+랭킹 등록, 대결 결과엔 없음; `showResult(summary, "산타")`가 입력칸을 채움; taken/invalid 문구. progress: local만. main 연결은 브라우저 확인.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — 위 인터페이스대로. 폰트에 없는 글자가 생기면 Task 2 안에서 폰트 재생성(`node tools/font-charset.mjs`, 도구는 `$HOME/.cache/santa-overtime-tools`, 저장소에 설치 금지).
- [ ] **Step 4: 통과 확인** — `npm test` 전부 통과, `grep -rn "auth/\|datagsm\|DataGSM" src` 에 로그인 잔재 없음.
- [ ] **Step 5: 브라우저 확인** — `npm run serve`, `http://localhost:8080/`: 타이틀 바로 뜸 → 한 판 → 결과 화면 닉네임 입력(A/S/D·M·Esc가 새지 않음) → (서버 적용 전이라 랭킹 등록은 실패 문구가 정상) → 메인 화면으로 → 꾸미기/키 설정이 새로고침 후 유지. 예전 `santa-overtime:session` 키를 넣고 새로고침해도 정상(Review Focus 2). 콘솔 오류 0. 서버 끄기. 스크린샷은 `$HOME/.cache/santa-overtime-tools/`.
- [ ] **Step 6: Commit** — `feat: no login — progress in the browser, nickname ranking on the result screen`

### Task 3: 배포 (사용자 확인)
- [ ] **Step 1** — `execute_sql`로 `begin; <nickname.sql>; do $$ … raise exception 'SMOKE …' $$;` 리허설(nick_submit ok/taken/invalid/too_fast, nick_top, 학교 RPC anon 실행 불가). 사용자 확인 후 `apply_migration`(name `nickname_ranking`). `get_advisors`(security).
- [ ] **Step 2** — 사용자 확인 후 main 병합·push, Pages 빌드 확인, 실제 사이트에서 랭킹 등록 확인.
