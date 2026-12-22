-- 산타의 야근: 로그인 없는 닉네임 랭킹 (public.nick_scores, nick_submit, nick_top). 학교 데이터는 지우지 않으며 다시 실행해도 된다.
-- 적용 순서: supabase/school.sql (이미 적용됨) 다음에 이 파일. 학교 테이블은 남긴다 (public.players, public.sessions와
-- 그 함수들은 그대로 두고, 아래 끝에서 anon의 학교 RPC 실행 권한만 거둔다). 이후 school.sql을 다시 실행하면 anon에게
-- 학교 RPC 권한이 다시 생기므로, 그 뒤에는 이 파일을 한 번 더 실행할 것.
-- anon never touches the table directly: RLS is on with no policies, and the only way in is the two SECURITY DEFINER
-- functions below. The browser keeps a random token per nickname; the server keeps only its sha256 hex.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.nick_scores (
  nickname    text primary key,
  token_hash  text not null,                      -- sha256 hex of the browser's random token
  score       int not null,                       -- this nickname's best
  achieved_at timestamptz not null default now(), -- when that best was set (ties: earlier is higher)
  last_submit timestamptz
);

-- the best run's combo and gift count, as the browser reported them (null for rows from before these columns)
alter table public.nick_scores add column if not exists max_streak int;
alter table public.nick_scores add column if not exists delivered int;

create unique index if not exists nick_scores_nickname_lower_idx on public.nick_scores (lower(nickname));
create index if not exists nick_scores_board_idx on public.nick_scores (score desc, achieved_at asc);
create index if not exists nick_scores_token_idx on public.nick_scores (token_hash);

alter table public.nick_scores enable row level security;
revoke all on table public.nick_scores from anon, authenticated;

-- The old three-argument nick_submit is dropped first: the new one has defaults, so the two would be ambiguous. Old
-- browser code that sends only the three arguments still reaches the new function, with the combo and gifts left null.
drop function if exists public.nick_submit(text, text, int);
create or replace function public.nick_submit(p_nickname text, p_token text, p_score int, p_max_streak int default null, p_delivered int default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Items: the nose makes any house lit and the magnet reaches more chimneys, so the bound is every house on all
  -- three stages' courses on seed 1225, all lit, all from high up and all perfect (x1.2), no combo
  -- break (see src/game/bound.js): 203850, plus the energy drink's +1 combo step on the most houses each drink can
  -- span: 211680. Nothing honest goes past that; 215000 leaves a little slack.
  score_cap constant int := 215000;
  bad_words constant text[] := array[
    '시발', '씨발', '씨바', '병신', '븅신', '개새', '좆', '지랄', '존나', '니미', '느금', '엠창',
    'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'asshole'
  ];
  v_nick text := pg_catalog.btrim(p_nickname);
  v_hash text;
  v_row public.nick_scores%rowtype;
  v_own public.nick_scores%rowtype;
  v_own_found boolean;
  v_best int;
  v_at timestamptz;
  v_rank int;
begin
  if v_nick is null
     or pg_catalog.char_length(v_nick) not between 1 and 10
     or v_nick !~ '^[가-힣A-Za-z0-9 _-]+$'
     or pg_catalog.strpos(v_nick, '  ') > 0
     or exists (select 1 from pg_catalog.unnest(bad_words) w where pg_catalog.strpos(pg_catalog.lower(v_nick), w) > 0)
     or p_token is null
     or pg_catalog.char_length(p_token) not between 16 and 64
     or p_score is null
     or p_score not between 0 and score_cap
     or p_max_streak < 0
     or p_delivered < 0
  then
    return pg_catalog.json_build_object('status', 'invalid');
  end if;

  v_hash := pg_catalog.encode(extensions.digest(p_token, 'sha256'), 'hex');

  -- the name this browser already holds (one row per token): a new name renames that row and keeps its best
  select * into v_own from public.nick_scores s where s.token_hash = v_hash order by s.score desc, s.achieved_at asc limit 1 for update;
  v_own_found := found;

  select * into v_row from public.nick_scores s where pg_catalog.lower(s.nickname) = pg_catalog.lower(v_nick) for update;
  if found and v_row.token_hash <> v_hash then
    return pg_catalog.json_build_object('status', 'taken');
  end if;

  if exists (
    select 1 from public.nick_scores s
    where s.token_hash = v_hash and s.last_submit > pg_catalog.now() - interval '10 seconds'
  ) then
    return pg_catalog.json_build_object('status', 'too_fast');
  end if;

  if v_own_found then
    begin
      update public.nick_scores s
         set nickname = v_nick,
             score = greatest(s.score, p_score),
             achieved_at = case when p_score > s.score then pg_catalog.now() else s.achieved_at end,
             max_streak = case when p_score > s.score then p_max_streak else s.max_streak end,
             delivered = case when p_score > s.score then p_delivered else s.delivered end,
             last_submit = pg_catalog.now()
       where s.nickname = v_own.nickname
      returning s.score, s.achieved_at into v_best, v_at;
    exception when unique_violation then
      return pg_catalog.json_build_object('status', 'taken');
    end;
  else
    begin
      insert into public.nick_scores (nickname, token_hash, score, achieved_at, last_submit, max_streak, delivered)
      values (v_nick, v_hash, p_score, pg_catalog.now(), pg_catalog.now(), p_max_streak, p_delivered)
      returning score, achieved_at into v_best, v_at;
    exception when unique_violation then
      -- someone registered the same name (any case) a moment earlier
      return pg_catalog.json_build_object('status', 'taken');
    end;
  end if;

  select 1 + pg_catalog.count(*) into v_rank
    from public.nick_scores s
   where s.score > v_best or (s.score = v_best and s.achieved_at < v_at);

  return pg_catalog.json_build_object('status', 'ok', 'best', v_best, 'rank', v_rank);
end;
$$;

-- p_limit defaults to 20 so the old browser code (which sends no argument) still gets the TOP 20; the ranking screen asks for
-- up to 1000 rows. The old no-argument function is dropped first, or the two would be ambiguous.
drop function if exists public.nick_top();
create or replace function public.nick_top(p_limit int default 20)
returns table (nickname text, score int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.nickname, s.score
    from public.nick_scores s
   order by s.score desc, s.achieved_at asc
   limit least(greatest(coalesce(p_limit, 20), 1), 1000);
$$;

-- The browser's own standing: the best row this token owns and its rank over all rows, the same way nick_submit ranks.
-- Works outside the TOP 20 and after a reload, because the token itself is kept in localStorage.
create or replace function public.nick_me(p_token text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.nick_scores%rowtype;
  v_rank int;
begin
  if p_token is null or pg_catalog.char_length(p_token) not between 16 and 64 then
    return pg_catalog.json_build_object('status', 'invalid');
  end if;

  select * into v_row
    from public.nick_scores s
   where s.token_hash = pg_catalog.encode(extensions.digest(p_token, 'sha256'), 'hex')
   order by s.score desc, s.achieved_at asc
   limit 1;
  if not found then
    return pg_catalog.json_build_object('status', 'none');
  end if;

  select 1 + pg_catalog.count(*) into v_rank
    from public.nick_scores s
   where s.score > v_row.score or (s.score = v_row.score and s.achieved_at < v_row.achieved_at);

  return pg_catalog.json_build_object('status', 'ok', 'best', v_row.score, 'rank', v_rank);
end;
$$;

revoke execute on function public.nick_submit(text, text, int, int, int) from public, authenticated;
revoke execute on function public.nick_top(int) from public, authenticated;
revoke execute on function public.nick_me(text) from public, authenticated;
grant execute on function public.nick_submit(text, text, int, int, int) to anon;
grant execute on function public.nick_top(int) to anon;
grant execute on function public.nick_me(text) to anon;

-- The school RPCs stay on the server (and the datagsm-login Edge Function keeps login_player through service_role),
-- but the browser can no longer call them: they hand out real names and school progress behind a login that is gone.
revoke execute on function public.me(text) from public, anon, authenticated;
revoke execute on function public.submit_score(text, int) from public, anon, authenticated;
revoke execute on function public.top_scores(text) from public, anon, authenticated;
revoke execute on function public.save_progress(text, text[], int) from public, anon, authenticated;
revoke execute on function public.set_cosmetics(text, text, text) from public, anon, authenticated;
revoke execute on function public.set_keys(text, jsonb) from public, anon, authenticated;
revoke execute on function public.revoke_session(text) from public, anon, authenticated;
