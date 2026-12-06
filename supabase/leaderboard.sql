-- 산타의 야근: global leaderboard (no login). Apply once in the Supabase SQL editor; safe to re-run.
-- anon never touches the table directly: RLS is on with no policies, and the only way in is the two
-- SECURITY DEFINER functions below.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.scores (
  nickname    text primary key,
  token_hash  text not null,                     -- sha256 hex of the browser's random token
  score       int not null,                      -- this nickname's best
  achieved_at timestamptz not null default now(), -- when that best was set (ties: earlier is higher)
  last_submit timestamptz
);

create unique index if not exists scores_nickname_lower_idx on public.scores (lower(nickname));
create index if not exists scores_board_idx on public.scores (score desc, achieved_at asc);
create index if not exists scores_token_idx on public.scores (token_hash);

alter table public.scores enable row level security;
revoke all on table public.scores from anon, authenticated;

create or replace function public.submit_score(p_nickname text, p_token text, p_score int)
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
  v_row public.scores%rowtype;
  v_exists boolean;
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
  then
    return pg_catalog.json_build_object('status', 'invalid');
  end if;

  v_hash := pg_catalog.encode(extensions.digest(p_token, 'sha256'), 'hex');

  select * into v_row from public.scores s where pg_catalog.lower(s.nickname) = pg_catalog.lower(v_nick) for update;
  v_exists := found;
  if v_exists and v_row.token_hash <> v_hash then
    return pg_catalog.json_build_object('status', 'taken');
  end if;

  if exists (
    select 1 from public.scores s
    where s.token_hash = v_hash and s.last_submit > pg_catalog.now() - interval '10 seconds'
  ) then
    return pg_catalog.json_build_object('status', 'too_fast');
  end if;

  if v_exists then
    update public.scores s
       set score = greatest(s.score, p_score),
           achieved_at = case when p_score > s.score then pg_catalog.now() else s.achieved_at end,
           last_submit = pg_catalog.now()
     where s.nickname = v_row.nickname
    returning s.score, s.achieved_at into v_best, v_at;
  else
    begin
      insert into public.scores (nickname, token_hash, score, achieved_at, last_submit)
      values (v_nick, v_hash, p_score, pg_catalog.now(), pg_catalog.now())
      returning score, achieved_at into v_best, v_at;
    exception when unique_violation then
      -- someone registered the same name (any case) a moment earlier
      return pg_catalog.json_build_object('status', 'taken');
    end;
  end if;

  select 1 + pg_catalog.count(*) into v_rank
    from public.scores s
   where s.score > v_best or (s.score = v_best and s.achieved_at < v_at);

  return pg_catalog.json_build_object('status', 'ok', 'best', v_best, 'rank', v_rank);
end;
$$;

create or replace function public.top_scores()
returns table (nickname text, score int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.nickname, s.score
    from public.scores s
   order by s.score desc, s.achieved_at asc
   limit 20;
$$;

revoke execute on function public.submit_score(text, text, int) from public, authenticated;
revoke execute on function public.top_scores() from public, authenticated;
grant execute on function public.submit_score(text, text, int) to anon;
grant execute on function public.top_scores() to anon;
