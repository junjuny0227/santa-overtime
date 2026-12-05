# 산타의 야근

크리스마스 이브, 산타를 도와 굴뚝에 선물을 배송하고 내 산타 등급을 확인하는 PC용 브라우저 게임이에요.

## 플레이 방법

- 이동: `↑` `↓` 또는 `W` `S`
- 선물 투하: `Space`
- 일시정지: `P` 또는 `Esc`
- 음소거: `M` (또는 화면 오른쪽 아래 스피커 아이콘). 설정은 기억돼요.
- 시작: `Space` 또는 `Enter` (또는 "출근하기" 버튼)
- 게임 방법: 타이틀에서 `H` (또는 "게임 방법" 버튼). 처음 "출근하기"를 누르면 한 번 자동으로 보여줘요.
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

## 랭킹 (Supabase)

전체 랭킹은 Supabase에 저장해요. 로그인은 없고, 브라우저가 만든 무작위 토큰으로 닉네임을 지켜요.

1. Supabase 프로젝트의 SQL Editor에서 `supabase/leaderboard.sql`을 통째로 실행해요. 다시 실행해도 안전해요.
2. 프로젝트 URL과 anon(공개) 키를 `src/ranking/config.js`의 `RANKING`에 넣어요. `url`이 비어 있으면 랭킹 UI가 숨겨져요.

테이블은 RLS를 켜고 정책을 두지 않아 anon이 직접 읽거나 쓸 수 없어요. `submit_score`와 `top_scores` 두 함수(RPC)로만 접근해요.

## 사운드

효과음과 배경음악은 음원 파일 없이 Web Audio로 코드에서 합성해요. 배경음악은 저작권이 끝난 캐롤 멜로디(O Tannenbaum, Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Joy to the World)를 8비트 칩튠으로 직접 편곡했어요.

## 크레딧 / 라이선스

- [pixelfx](https://github.com/patch-gg/pixelfx) (MIT): 이펙트 라이브러리를 `vendor/pixelfx`에 포함했어요. 자세한 출처는 `vendor/pixelfx/NOTICE.md`에 있고, Hugo Duprez / Sprite Fusion의 작업물이 쓰였어요.
- [Galmuri](https://github.com/quiple/galmuri) (SIL OFL 1.1): 게임 폰트 Galmuri11.
