# 산타의 야근

크리스마스 이브, 산타를 도와 굴뚝에 선물을 배송하고 내 산타 등급을 확인하는 PC용 브라우저 게임이에요.

## 플레이 방법

- 이동: `↑` `↓`
- 선물 던지기: 곰인형 `A`, 기차 `S`, 석탄 `D`. 굴뚝 위 말풍선이 주문한 선물(곰인형 · 기차 · 석탄)을 그 선물 키로 던져요. 석탄은 나쁜 아이 집에 넣고, 틀린 선물은 실패예요.
- 키는 키 설정에서 바꿀 수 있어요.
- PERFECT: 굴뚝 정중앙에 넣으면 점수 x1.2 (자석으로 끌린 선물은 빼요)
- 일시정지: `P` 또는 `Esc`
- 음소거: `M` (또는 화면 오른쪽 아래 스피커 아이콘). 설정은 기억돼요.
- 시작: `Space` 또는 `Enter` (또는 "출근하기" 버튼)
- 게임 방법: 타이틀에서 `H` (또는 "게임 방법" 버튼). 처음 "출근하기"를 누르면 한 번 자동으로 보여줘요.
- 꾸미기: 타이틀에서 `C` (또는 "꾸미기·업적" 버튼). 업적으로 얻은 썰매 색과 모자를 골라요.
- 다시 출근: 결과 화면에서 `Enter` (또는 "다시 출근하기" 버튼)

PC 키보드 전용이에요. 모바일에서는 안내 화면이 나와요.

## 로컬 실행

```
npm run serve
```

http://localhost:8080 을 열어주세요. 로그인 없이 보려면 http://localhost:8080/?dev 를 여세요.

## 테스트

```
npm test
```

폰트는 게임에 쓰이는 글자만 남긴 서브셋이에요. 문구를 바꾸면 원본 폰트(`git show 5b5c425:assets/fonts/Galmuri11.woff2 > Galmuri11-full.woff2`)로 다시 만들어 주세요. `pyftsubset`은 저장소 밖의 임시 venv에 `pip install fonttools brotli`로 설치해요.

```
node tools/font-charset.mjs > chars.txt
pyftsubset Galmuri11-full.woff2 --text-file=chars.txt --flavor=woff2 --output-file=assets/fonts/Galmuri11.woff2
```

## 로그인과 랭킹 (DataGSM · Supabase)

광주소프트웨어마이스터고 학생·선생님만 플레이할 수 있어요. 처음 화면에서 "DataGSM으로 로그인"(OAuth PKCE)을 거쳐야 시작할 수 있고, 랭킹과 대전에는 학번과 실명(`3415 홍길동`, 선생님은 `김철수 선생님`)이 나와요. 점수, 업적, 석탄 수, 꾸미기는 학교 계정에 저장돼요.

1. Supabase 프로젝트의 SQL Editor에서 `supabase/school.sql`을 실행해요.
2. Edge Function `supabase/functions/datagsm-login`을 배포하고, `DATAGSM_CLIENT_SECRET`을 함수 비밀값으로 등록해요. 브라우저는 publishable 키만 갖고 있어요.
3. 프로젝트 URL과 publishable 키, DataGSM `client_id`는 `src/ranking/config.js`에 있어요.

테이블은 RLS를 켜고 정책을 두지 않아 anon이 직접 읽거나 쓸 수 없어요. 게임 세션 토큰을 확인하는 함수(RPC)로만 접근해요.

개발할 때는 http://localhost:8080/?dev 로 열면 로그인 없이 가짜 플레이어("개발자")로 플레이해요. 이때는 서버에 아무것도 보내지 않고, 업적과 꾸미기는 이 브라우저에만 저장돼요.

## 배포 전제 조건

배포하기 전에 아래를 모두 갖춰야 로그인이 돼요.

- DataGSM 클라이언트에 redirect URI 두 개를 등록해요: `https://junjuny0227.github.io/santa-overtime/`, `http://localhost:8080/`
- Supabase Edge Functions 비밀값 `DATAGSM_CLIENT_SECRET`을 대시보드에서 등록해요. 저장소에는 절대 넣지 않아요.
- 함수는 JWT 검증 없이 배포해요(`supabase/config.toml`의 `verify_jwt = false`). 브라우저가 보내는 publishable 키는 JWT가 아니라서, 기본값으로 배포하면 모든 로그인이 401로 막혀요.
  ```
  supabase functions deploy datagsm-login --no-verify-jwt
  ```
- 함수가 `SUPABASE_SERVICE_ROLE_KEY`(와 `SUPABASE_URL`)를 읽을 수 있어야 해요. Supabase가 기본으로 넣어 주는 값이니 지우거나 덮어쓰지 마세요.
- `supabase/school.sql`은 처음 적용할 때 기존 닉네임 랭킹 `public.scores`를 지워요. 먼저 `public.scores`를 백업하고, SQL Editor에서 `begin;` … `rollback;`으로 감싸 한 번 돌려 본 뒤에 적용해요.

## 사운드

효과음과 배경음악은 음원 파일 없이 Web Audio로 코드에서 합성해요. 배경음악은 저작권이 끝난 캐롤 멜로디(O Tannenbaum, Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Joy to the World)를 8비트 칩튠으로 직접 편곡했어요.

## 크레딧 / 라이선스

- [pixelfx](https://github.com/patch-gg/pixelfx) (MIT): 이펙트 라이브러리를 `vendor/pixelfx`에 포함했어요. 자세한 출처는 `vendor/pixelfx/NOTICE.md`에 있고, Hugo Duprez / Sprite Fusion의 작업물이 쓰였어요.
- [Galmuri](https://github.com/quiple/galmuri) (SIL OFL 1.1): 게임 폰트 Galmuri11.
