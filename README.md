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

http://localhost:8080 을 열어주세요.

## 테스트

```
npm test
```

폰트는 게임에 쓰이는 글자만 남긴 서브셋이에요. 문구를 바꾸면 원본 폰트(`git show 5b5c425:assets/fonts/Galmuri11.woff2 > Galmuri11-full.woff2`)로 다시 만들어 주세요. `pyftsubset`은 저장소 밖의 임시 venv에 `pip install fonttools brotli`로 설치해요.

```
node tools/font-charset.mjs > chars.txt
pyftsubset Galmuri11-full.woff2 --text-file=chars.txt --flavor=woff2 --output-file=assets/fonts/Galmuri11.woff2
```

## 랭킹과 저장 (Supabase · 브라우저)

로그인은 없어요. 개인전 결과 화면에서 닉네임을 적고 "랭킹 등록"을 누르면 기록이 올라가요. 닉네임은 이 브라우저가 만든 무작위 토큰(`santa-overtime:token`)으로 지키고, 다음 판에 미리 채워져요. 랭킹 TOP 20은 누구나 볼 수 있어요. 친구와 대결에서도 닉네임으로 나와요.

최고 기록, 업적, 석탄 수, 꾸미기, 키 설정은 이 브라우저(localStorage)에만 저장돼요. 브라우저 데이터를 지우면 사라져요.

1. Supabase 프로젝트의 SQL Editor에서 `supabase/nickname.sql`을 실행해요.
2. 프로젝트 URL과 publishable 키는 `src/ranking/config.js`의 `RANKING`에 있어요. `url`이 비어 있으면 랭킹과 대결 메뉴가 숨겨져요.

테이블은 RLS를 켜고 정책을 두지 않아 anon이 직접 읽거나 쓸 수 없어요. `nick_submit`과 `nick_top` 두 함수(RPC)로만 접근해요.

예전 학교 로그인용 서버 파일(`supabase/school.sql`, `supabase/functions/datagsm-login`)은 서버에 남아 있어서 저장소에도 남겨 뒀어요. 게임은 더 이상 쓰지 않아요.

## 사운드

효과음과 배경음악은 음원 파일 없이 Web Audio로 코드에서 합성해요. 배경음악은 저작권이 끝난 캐롤 멜로디(O Tannenbaum, Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Joy to the World)를 8비트 칩튠으로 직접 편곡했어요.

## 크레딧 / 라이선스

- [pixelfx](https://github.com/patch-gg/pixelfx) (MIT): 이펙트 라이브러리를 `vendor/pixelfx`에 포함했어요. 자세한 출처는 `vendor/pixelfx/NOTICE.md`에 있고, Hugo Duprez / Sprite Fusion의 작업물이 쓰였어요.
- [Galmuri](https://github.com/quiple/galmuri) (SIL OFL 1.1): 게임 폰트 Galmuri11.
