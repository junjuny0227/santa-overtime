# 교내 배포: 선물 주문·석탄·퍼펙트, 업적·꾸미기, DataGSM 로그인

## 의도

산타의 야근을 광주소프트웨어마이스터고(GSM) 학생·선생님에게만 배포한다. 외부 공개용이 아니다.

배포에 맞춰 두 가지를 더한다.
- **플레이의 판단 요소**: 지금은 아무 굴뚝에 떨어뜨리기만 한다. 앞으로는 집마다 원하는 선물이 다르고, 나쁜 아이 집에는 석탄을 넣어야 하며, 정중앙에 넣으면 보상이 있다.
- **오래 붙잡을 이유**: 업적과, 업적으로 해금하는 썰매·모자 꾸미기를 넣는다. 기록은 학교 계정(DataGSM OAuth)에 묶여 서버에 저장한다. 브라우저 데이터를 지우거나 다른 컴퓨터에서 해도 이어진다.

## 목표

- 집마다 주문(곰인형/기차/석탄)이 있고, Q로 들고 있는 선물을 바꿔 맞게 넣는다.
- 굴뚝 정중앙 투하는 PERFECT, 점수 ×1.2.
- 업적 10개. 그중 6개는 꾸미기 보상이 있다.
- 썰매 색 4종, 모자 4종. 대전 상대에게도 보인다.
- DataGSM 로그인(PKCE) 없이는 플레이할 수 없다.
- 랭킹과 대전에는 학번과 실명을 표시한다(`3415 홍길동`, 선생님은 `김철수 선생님`, 졸업생은 `졸업생 홍길동`). (2026-12-07 사용자 요청으로 `2학년 홍길동`에서 변경)

## 하지 않는 것 (non-goals)

- 모바일 조작. 휴대폰은 지금처럼 "키보드가 필요합니다" 안내만 한다(`src/ui/mobile.js`). 그래서 바꾸기 버튼도 만들지 않는다.
- 업적 달성을 서버가 검증하는 것. 보상이 겉모습뿐이라 클라이언트가 보낸 것을 믿는다. 점수는 지금처럼 상한으로만 검사한다.
- 새벽 타이머(아이디어 4번). 나중에 정한다.
- 닉네임. 없어진다.
- DataGSM 로그아웃(SSO 세션 종료). 문서상 외부 서비스의 브라우저에서 호출할 수 없다. 게임의 로그아웃은 이 브라우저의 게임 세션만 지운다.

## 실패로 치는 것 (anti-goals)

- 학교 밖 사람이 랭킹이나 업적에 기록을 남길 수 있는 것.
- client_secret이나 DataGSM 토큰이 브라우저 코드·저장소에 노출되는 것.
- 이메일이 게임 테이블에 저장되는 것.
- 같은 코스(seed 1225)에서 집의 위치나 불 켜짐이 바뀌어 기존 밸런스가 흔들리는 것. 주문은 별도의 난수 흐름으로 정한다.
- 자석 아이템이 퍼펙트를 자동으로 만들어 주는 것.

## 제약

- 빌드 단계 없는 vanilla ES modules, `node:test`. 새 런타임 의존성을 넣지 않는다(supabase-js도 쓰지 않는다).
- Supabase 프로젝트 `tkndlzjpxbaaeuoozacj`.
  - 데이터 삭제나 마이그레이션 적용은 그때마다 사용자 확인을 받는다.
  - Edge Function 배포와 비밀값 등록도 사용자 확인 후에 한다.
- 점수 상한은 세 곳(`bound.js` 계산, `supabase/*.sql`의 `score_cap`, `src/ranking/validate.js`의 `SCORE_CAP`)이 테스트로 묶여 있다. 계속 맞춰야 한다.
- 폰트는 Galmuri11 서브셋이다. 새 문구가 생기면 `tools/font-charset.mjs`로 다시 만든다. 도구는 scratch venv에만 설치한다.
- DataGSM:
  - 토큰 교환(`POST /v1/oauth/token`)은 외부 브라우저에서 CORS로 막혀 있다. 반드시 서버에서 해야 한다.
  - PKCE는 S256만 지원한다.
  - 계정당 요청 제한은 10분에 10회다.

## 접근 방식

**로그인 서버**: 다음 세 가지를 검토했다.
- Supabase Edge Function(선택). 이미 Supabase를 쓰고 있어서 관리할 서비스가 늘지 않는다.
- 별도 서버(Spring 등): 호스팅과 관리 부담이 생긴다.
- Cloudflare Workers: 서비스가 하나 더 늘어난다.

**세션**: 다음 세 가지를 검토했다.
- 게임 전용 세션 토큰(선택). 지금 구조인 "브라우저 토큰의 sha256을 서버에 저장"을 그대로 잇는다.
- DataGSM access token을 그대로 쓰는 방식: 1시간마다 만료되고, 갱신 토큰을 브라우저에 둬야 한다.
- Supabase Auth 사용자로 변환하는 방식: Auth 설정이 바뀌고 복잡하다.

**선물 고르기**: 다음 세 가지를 검토했다.
- 바꾸기 키 하나, Q로 순환(사용자 선택).
- 선물마다 따로 던지는 키.
- 자동 순서.

**틀린 선물**: 다음 세 가지를 검토했다.
- 실패 처리(사용자 선택).
- 감점 없이 재시도.
- 절반 점수.

**로그인 범위**: "선택 로그인"과 "플레이 전 필수(사용자 선택)" 중 필수로 정했다. 교내 전용이기 때문이다.

**랭킹 표시**: 닉네임 유지, 실명+학년(사용자 선택), 닉네임+학년 중 실명+학년으로 정했다.

## 1. 선물 주문·석탄·퍼펙트

### 주문
- `buildCourse`가 각 집에 `order` 필드를 붙인다. 값은 `"bear" | "train" | "coal"`이다.
  - 기존 rng를 건드리지 않도록 seed에서 파생한 **별도 rng**로 정한다. 집의 x, kind, lit은 지금과 같아야 한다(테스트로 고정).
  - coal 비율은 약 15%이고, 나머지는 bear와 train이 반반이다.
- 굴뚝 위에 주문 말풍선 아이콘을 그린다. 이미 배달한 집은 말풍선을 지운다.

### 들고 있는 선물
- `w.held`는 판 시작 시 `"bear"`이다. Q(`KeyQ` → 액션 `"swap"`)를 누를 때마다 bear → train → coal → bear 순서로 바뀐다.
- 썰매 옆에 들고 있는 선물 아이콘을 그린다. 떨어지는 선물도 종류별로 다르게 그린다.
- 투하한 선물은 `kind`를 기억한다.

### 판정
- **맞는 선물**: 지금의 `onDeliver` 그대로다. 불 켜진 집·높이·콤보·드링크 부스트가 모두 적용된다.
- **틀린 선물**:
  - 점수는 0이다.
  - `onMiss`를 적용한다(콤보 한 단계 하락). 드링크 중에는 지금의 miss와 똑같이 콤보를 유지한다.
  - 그 집은 배달 완료로 친다(다시 넣어도 `deliver-dup`).
  - 이벤트 `wrong`과 함께 "X" 연출을 낸다.
- 빨간 코는 모든 집을 불 켜진 것으로 치는 효과를 유지한다. 석탄 집도 포함이다.

### 퍼펙트
- 선물이 굴뚝에 들어간 순간 선물 중심과 굴뚝 중심의 가로 거리가 `PERFECT_PX = 2` 이하면 퍼펙트다.
- 점수 ×`PERFECT_BONUS = 1.2`이고, "PERFECT!" 연출을 낸다.
- 자석이 한 번이라도 vx를 바꾼 선물(`g.steered`)은 퍼펙트가 될 수 없다.
- 틀린 선물은 퍼펙트가 없다.

### 점수 상한
- `maxScoreBound`의 모든 배달 점수에 ×1.2를 곱한다. 예상값은 176400 × 1.2 ≈ 211680이다.
- `score_cap`을 그 값보다 조금 크게 잡는다. 예: 215000. 기존 테스트(cap ≥ bound, cap ≤ 1.1 × bound)를 만족해야 한다.

### 밸런스
- 구현 후 봇 플레이(`.superpowers/sdd`의 `playtest.mjs` 방식)를 Q 바꾸기에 맞게 고친다.
- 점수 분포를 다시 재서 등급 기준(현재 1만/2.5만/4만/7만)을 조정한다.
- 숫자는 사용자에게 보여주고 정한다.

### 게임 방법 화면
- 주문, Q 바꾸기, 석탄, 퍼펙트 설명을 추가한다.
- 타이틀 키 안내에 `Q 선물 바꾸기`를 넣는다.

## 2. DataGSM 로그인 (PKCE)

### 흐름
1. 타이틀에는 "DataGSM으로 로그인" 버튼만 있고, 로그인 전에는 게임을 시작할 수 없다.
2. 누르면 브라우저가 다음을 준비한다.
   - `state`(32바이트 무작위)와 `code_verifier`(43~128자)를 만들어 sessionStorage에 넣는다.
   - `code_challenge = base64url(sha256(verifier))`를 계산한다.
   - 다음 주소로 이동한다.
     `https://oauth.authorization.datagsm.kr/v1/oauth/authorize?client_id=…&redirect_uri=…&response_type=code&state=…&code_challenge=…&code_challenge_method=S256&scope=datagsm:account_read%20datagsm:student_read`
3. 돌아오면 페이지가 `?code=&state=`를 처리한다.
   - state가 다르거나 `error`가 있으면 로그인 실패 안내를 띄운다.
   - 그다음 `history.replaceState`로 주소창의 code를 지운다.
4. 브라우저가 Edge Function `datagsm-login`에 `{ code, code_verifier, redirect_uri }`를 POST한다.
5. Edge Function은 다음을 한다.
   1. DataGSM `/v1/oauth/token`에 PKCE 교환을 요청한다. `client_secret`도 함께 보낸다.
   2. `/userinfo`를 호출한다.
   3. 들어올 수 있는 사람인지 검사한다. 조건은 `status == ACTIVE`이고, `objectType`이 `STUDENT`(role이 `WITHDRAWN`이 아님) 또는 `TEACHER`인 경우다. 아니면 403을 돌려준다.
   4. `players`를 upsert한다. 키는 DataGSM `id`다.
   5. 게임 세션 토큰(32바이트 hex)을 새로 만들고, sha256만 `sessions`에 저장한다. 만료는 30일이다.
   6. `{ token, player }`를 돌려준다. DataGSM의 access/refresh 토큰은 버리고 저장하지 않는다.
6. 브라우저는 게임 세션 토큰을 localStorage(`santa-overtime:session`)에 둔다.
   - 이후 모든 RPC는 이 토큰을 넘긴다.
   - 만료되거나 무효가 되면 로그인 화면으로 돌아간다. DataGSM SSO가 살아 있으면 클릭 한 번으로 다시 들어온다.

### 그 밖의 처리
- **세션 확인**: 타이틀에서 `me()`로 세션을 확인한 뒤에야 시작할 수 있다. 판 도중에는 서버를 부르지 않는다.
- **제출 실패**: 결과 제출(`submit_score`, `save_progress`)이 세션 무효로 실패하면, 그 판의 결과를 localStorage에 보관한다. 다시 로그인한 뒤 자동으로 한 번 다시 제출한다.
- **개발용 우회**: `localhost`에서 `?dev`일 때만 로그인 화면을 건너뛰고 가짜 플레이어로 플레이한다. 서버 기록은 남지 않는다. 클라이언트 쪽 문만 여는 것이라 서버의 외부인 차단과 부딪히지 않는다.
- **대전 초대 링크**: `?room=코드`로 들어왔는데 로그인 전이라면, 방 코드를 sessionStorage에 보관한다. 로그인 후 그 방으로 이어간다.
- **로그아웃**: 타이틀에 둔다. `revoke_session` RPC를 호출하고 localStorage를 지운다.
- **설정값**: `client_id`와 `redirect_uri`는 공개값이라 `src/ranking/config.js` 옆에 둔다. `client_secret`은 Supabase Edge Function 비밀값(`DATAGSM_CLIENT_SECRET`)에만 둔다.
- **Edge Function의 CORS**: `https://junjuny0227.github.io`와 개발용 `http://localhost:8080`만 허용한다.
- **테스트**: Edge Function의 핵심 로직(교환 → userinfo → 자격 검사 → 표시 이름 만들기)은 fetch와 DB를 주입받는 순수 JS 모듈로 만들어 `node:test`로 검사한다. Deno 진입 파일은 얇은 연결만 한다.

### DataGSM 요청·응답 (docs.datagsm.kr/oauth 기준)
- **토큰 교환**: `POST https://oauth.authorization.datagsm.kr/v1/oauth/token`
  - 형식은 JSON(`application/json`)이다. 문서는 form이라고 하지만 실제 서버는 form 본문을 "grant_type은 필수입니다"로 거절한다(2026-12-06 확인).
  - 본문: `grant_type=authorization_code`, `code`, `client_id`, `redirect_uri`, `code_verifier`, `client_secret`(client_secret_post 방식).
  - 응답: `access_token`, `token_type`(Bearer), `expires_in`(3600), `refresh_token`, `scope`. `id_token`은 openid 범위가 없어 null이다.
  - 오류는 `{error, error_description}`이고, `invalid_grant`면 code가 만료됐거나 이미 쓴 것이다(5분, 1회용).
- **사용자 정보**: `GET https://oauth.resource.datagsm.kr/userinfo`, 헤더는 `Authorization: Bearer <access_token>`.
  - 상위 필드: `id`(Long, 안정 ID → `players.id bigint`), `email`(저장 안 함), `status`(`PENDING`/`ACTIVE`), `objectType`(`STUDENT`/`TEACHER`/null), `student`, `teacher`.
  - `student`: `name`, `grade`(1~3, null 가능), `classNum`, `number`, `studentNumber`, `role`(`GENERAL_STUDENT`/`STUDENT_COUNCIL`/`DORMITORY_MANAGER`/`GRADUATE`/`WITHDRAWN`).
  - `teacher`: `name`, `department`.
- 실제 계정으로 처음 로그인할 때 응답을 한 번 확인한다. 이 단계를 계획의 검증 단계로 둔다.

### 표시 이름 (서버가 만듦)
- 학생: `${grade}학년 ${name}`.
- `student.grade`가 null이면 `${name}`만 쓴다.
- 졸업생(role `GRADUATE`): `졸업생 ${name}`.
- 선생님: `선생님 ${name}`.

## 3. 서버 데이터 (`supabase/school.sql`, 새 파일)

| 테이블 | 열 |
|---|---|
| `players` | `id bigint pk`(DataGSM id), `display_name text`, `object_type text`, `grade int null`, `sleigh text default 'red'`, `hat text default 'santa'`, `achievements text[] default '{}'`, `coal_total int default 0`, `best int null`, `best_at timestamptz null`, `last_submit timestamptz null`, `created_at`, `updated_at` |
| `sessions` | `token_hash text pk`, `player_id bigint fk`, `expires_at timestamptz` |

- RLS를 켜고 정책은 두지 않는다. 지금처럼 SECURITY DEFINER 함수로만 접근한다.
- `players`와 `sessions`에 쓰는 것은 Edge Function(service role)과 아래 RPC뿐이다.

| RPC | 하는 일 |
|---|---|
| `me(p_session)` | 내 정보: 표시 이름, 꾸미기, 업적, coal_total, best |
| `submit_score(p_session, p_score)` | 0~score_cap 검사, 10초 간격 제한. 최고점을 갱신하고 `{status, best, rank}` 반환 |
| `top_scores(p_session)` | 세션이 살아 있을 때만 TOP 20 `{display_name, score}` (아니면 auth) |
| `save_progress(p_session, p_unlocked text[], p_coal int)` | 업적은 알려진 id만 받아 합집합으로 저장. coal_total += p_coal(한 판 최대치로 제한) |
| `set_cosmetics(p_session, p_sleigh, p_hat)` | 해금된 것인지 서버가 업적 목록으로 검사한 뒤 저장 |
| `revoke_session(p_session)` | 세션 삭제 |

- 기존 `public.scores` 테이블과 `submit_score(text,text,int)`는 새 버전 배포 시 삭제한다. 실제 삭제는 사용자 확인 후에 한다. 랭킹은 새로 시작한다.

## 4. 업적

| id | 이름 | 조건 | 보상 |
|---|---|---|---|
| first | 첫 배달 | 맞는 선물 1개 | – |
| perfect1 | 정중앙! | 퍼펙트 1회 | – |
| perfect10 | 퍼펙트 장인 | 한 판에 퍼펙트 10회 | 금색 썰매 |
| combo30 | 콤보 마스터 | 한 판 최고 콤보 30 | 파란 썰매 |
| coal20 | 공정한 산타 | 석탄을 맞게 누적 20개 | 숯검댕 모자 |
| nomiss | 노 미스 | 한 스테이지를 miss·틀린 선물 0으로 완주 | 초록 썰매 |
| nocrow | 까마귀 무시 | 3스테이지까지 완주하며 까마귀에 한 번도 안 맞음 | 순록 뿔 |
| items4 | 아이템 수집가 | 한 판에 아이템 4종 모두 사용 | – |
| clear | 야근 끝 | 3스테이지까지 완주 | – |
| boss | 산타 본부장 | 최고 등급 점수 달성 | 왕관 |

- 판정은 순수 함수 `checkAchievements(runStats, saved)`(새 `src/game/achievements.js`)로 한다.
  - `world`가 이벤트로 모은 한 판 통계를 받는다.
  - 새로 달성한 id 목록을 돌려준다.
- 달성 순간 화면 위에 2초짜리 알림 "🏆 퍼펙트 장인 달성!"을 띄운다. 폰트에 없는 🏆는 픽셀 아이콘으로 그린다.
- 결과 화면에 이번 판에 달성한 업적을 보여준다.
- 판이 끝나면(결과 화면) `save_progress`를 한 번 호출한다.
- `boss`의 기준은 숫자로 박지 않는다. `RANKS`의 마지막 등급 `min`을 참조한다. 밸런스 조정 뒤 기준이 바뀌어도, 이미 받은 업적은 유지한다.
- `p_coal` 상한은 seed 1225 코스 전체의 석탄 집 수다(코드로 계산하고, SQL 상수와 테스트로 묶는다). 대전도 같은 코스라 같은 상한을 쓴다.
- 누적 석탄 수는 서버의 `me()` 값을 기준으로 한다. 클라이언트는 이번 판 증가분만 보낸다.
- 대전 판도 업적이 쌓인다.

## 5. 꾸미기

- **썰매 색**: `red`(기본), `green`, `blue`, `gold`. 썰매 스프라이트의 팔레트만 바꾼다.
- **모자**: `santa`(기본), `antler`, `soot`, `crown`. 산타 머리 위치에 덧그린다.
- **화면**: 타이틀에서 `C`를 누르거나 버튼을 누르면 "꾸미기·업적" 패널이 열린다.
  - 썰매 4칸과 모자 4칸이 있다. 잠긴 것은 자물쇠와 해금 조건을 보여준다.
  - 업적 10개 목록이 있다. 진행 중인 누적 업적(석탄)은 `n/20`으로 표시한다.
  - 고르면 `set_cosmetics`로 바로 저장한다.
- **대전**:
  - `hello`/`welcome` 메시지에 `{ name, sleigh, hat }`을 담는다. 기존 `nick` 자리를 대신한다.
  - 고스트는 상대의 썰매 색과 모자로, 지금처럼 반투명하게 그린다.
  - 값이 알 수 없는 id이면 기본값으로 그린다.
  - 이름은 상대 브라우저가 보낸 값이라 위조할 수 있다(아래 위험 참고).
- 대전 방은 Supabase Realtime 브로드캐스트(anon 키)라, 서버가 방 참가자의 로그인을 확인하지 않는다. 방 코드를 아는 외부인이 끼어들 수 있지만 기록은 남지 않으므로 감수한다.

## 6. 화면 문구와 폰트

- 실명은 DOM(랭킹 표, 대전 패널)에만 나온다. 캔버스에는 그리지 않는다.
- 폰트 서브셋에 없는 이름 글자는 브라우저 기본 폰트로 대체되어 보인다.
- 이름도 픽셀 폰트로 보이도록 KS X 1001 한글 2,350자를 서브셋에 넣는 안이 있다. 파일 크기를 재 보고 결정한다. 200KB를 넘으면 넣지 않는다(빌더 판단).

## 위험과 감수하는 것

- **대전 이름 위조**: 대전의 상대 이름은 브라우저 간 메시지라 위조할 수 있다(예: 선생님 사칭). 교내 한정이고 기록에 남지 않으므로 이번에는 감수한다.
- **업적 조작**: 개발자 도구로 업적을 조작해 꾸미기를 해금할 수 있다. 겉모습뿐이라 감수한다.
- **외부인 플레이**: GitHub Pages는 공개라 외부인이 코드를 고쳐 플레이 화면을 볼 수는 있다. 서버 기록은 로그인 세션이 있어야 남는다.
- **DataGSM 요청 제한**: 계정당 10분에 10회다. 로그인 1회에 token 1회와 userinfo 1회를 쓰므로 정상 사용에는 문제가 없다.

## 사용자가 할 일

1. https://www.datagsm.kr/clients 에서 클라이언트를 등록한다.
   - 리디렉션 URI: `https://junjuny0227.github.io/santa-overtime/`, `http://localhost:8080/`
   - 범위: `datagsm:account_read`, `datagsm:student_read` (콘솔에 `openid`가 없어 id_token은 쓰지 않는다. `/userinfo`로 확인한다)
2. 등록 후 client_id와 client_secret을 전달한다. client_secret은 Supabase 비밀값으로만 등록한다.
3. 다음 작업을 각각 확인한다.
   - Edge Function 배포
   - 새 SQL 적용
   - 기존 `scores` 테이블 삭제

## 빌더에게 맡기는 것

- 스프라이트 디자인(선물 아이콘, 말풍선, 모자, 썰매 팔레트, 업적 알림)은 기존 픽셀 스타일과 팔레트(`src/render/palette.js`)를 따른다.
- 파일 구성. 새 모듈은 역할별로 작게 둔다(예: `src/auth/`, `src/game/achievements.js`, `src/game/cosmetics.js`).
- 효과음은 기존 `cues.js`를 재사용하거나 비슷하게 추가한다.
