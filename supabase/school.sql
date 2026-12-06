-- 산타의 야근 (교내 배포): 처음 적용하면 기존 닉네임 랭킹(public.scores)이 지워지고 되살릴 수 없다. 백업하고 사용자 확인을 받은 뒤 적용할 것.
-- Players and sessions behind DataGSM login, applied in the Supabase SQL editor. After that first run, a re-run deletes
-- no data: it only recreates the functions (players and sessions are kept).
-- anon never touches the tables directly: RLS is on with no policies, and the only way in is the SECURITY DEFINER
-- functions below. login_player is for the datagsm-login Edge Function (service_role) only; the browser calls the seven
-- player RPCs with its game session token, which the server keeps only as a sha256 hex.

-- ============================================================================================================
-- 사용자 확인 후 적용: 기존 닉네임 랭킹(public.scores)과 그 함수들을 지운다. 기록은 되살릴 수 없다.
-- (옛 top_scores()는 세션 없이 이름을 내주므로 꼭 지운다. top_scores(text)는 다시 실행할 때 새로 만들려고 지운다.)
drop function if exists public.submit_score(text, text, int);
drop function if exists public.top_scores();
drop function if exists public.top_scores(text);
drop table if exists public.scores;
-- ============================================================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.players (
  id           bigint primary key,                 -- DataGSM account id
  display_name text not null,                      -- `3415 홍길동`, `김철수 선생님` (built by the Edge Function)
  object_type  text not null,                      -- STUDENT | TEACHER
  grade        int,
  sleigh       text not null default 'red',
  hat          text not null default 'santa',
  achievements text[] not null default '{}',
  coal_total   int not null default 0,
  best         int,                                -- null until the first submitted score
  best_at      timestamptz,                        -- when that best was set (ties: earlier is higher)
  last_submit  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Added after the first release: the player's key settings (null = the game's defaults).
alter table public.players add column if not exists keys jsonb;

create index if not exists players_board_idx on public.players (best desc, best_at asc) where best is not null;

create table if not exists public.sessions (
  token_hash text primary key,                     -- sha256 hex of the browser's game session token
  player_id  bigint not null references public.players (id) on delete cascade,
  expires_at timestamptz not null
);

create index if not exists sessions_player_idx on public.sessions (player_id);

alter table public.players enable row level security;
alter table public.sessions enable row level security;
revoke all on table public.players from anon, authenticated;
revoke all on table public.sessions from anon, authenticated;

-- The player behind a live session token, or null. Internal: only the functions below call it.
create or replace function public.session_player(p_session text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select s.player_id
    from public.sessions s
   where s.token_hash = pg_catalog.encode(extensions.digest(p_session, 'sha256'), 'hex')
     and s.expires_at > pg_catalog.now();
$$;

-- Called by the datagsm-login Edge Function after DataGSM said who this is. No email ever reaches it.
create or replace function public.login_player(p_id bigint, p_display text, p_object_type text, p_grade int, p_token_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_id is null or p_display is null or p_object_type is null or p_object_type not in ('STUDENT', 'TEACHER')
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
  then
    raise exception 'login_player: bad arguments';
  end if;

  insert into public.players (id, display_name, object_type, grade)
  values (p_id, p_display, p_object_type, p_grade)
  on conflict (id) do update
     set display_name = excluded.display_name,
         object_type = excluded.object_type,
         grade = excluded.grade,
         updated_at = pg_catalog.now();

  delete from public.sessions s where s.player_id = p_id and s.expires_at <= pg_catalog.now();

  insert into public.sessions (token_hash, player_id, expires_at)
  values (p_token_hash, p_id, pg_catalog.now() + interval '30 days');
end;
$$;

create or replace function public.me(p_session text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row public.players%rowtype;
begin
  select * into v_row from public.players p where p.id = public.session_player(p_session);
  if not found then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  return pg_catalog.json_build_object('status', 'ok', 'player', pg_catalog.json_build_object(
    'display_name', v_row.display_name,
    'object_type', v_row.object_type,
    'grade', v_row.grade,
    'sleigh', v_row.sleigh,
    'hat', v_row.hat,
    'achievements', v_row.achievements,
    'coal_total', v_row.coal_total,
    'best', v_row.best,
    'keys', v_row.keys
  ));
end;
$$;

create or replace function public.submit_score(p_session text, p_score int)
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
  v_id bigint := public.session_player(p_session);
  v_last timestamptz;
  v_best int;
  v_at timestamptz;
  v_rank int;
begin
  if v_id is null then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  if p_score is null or p_score not between 0 and score_cap then
    return pg_catalog.json_build_object('status', 'invalid');
  end if;

  select p.last_submit into v_last from public.players p where p.id = v_id for update;
  if not found then
    return pg_catalog.json_build_object('status', 'auth');
  end if;
  if v_last > pg_catalog.now() - interval '10 seconds' then
    return pg_catalog.json_build_object('status', 'too_fast');
  end if;

  update public.players p
     set best = case when p.best is null or p_score > p.best then p_score else p.best end,
         best_at = case when p.best is null or p_score > p.best then pg_catalog.now() else p.best_at end,
         last_submit = pg_catalog.now(),
         updated_at = pg_catalog.now()
   where p.id = v_id
  returning p.best, p.best_at into v_best, v_at;

  select 1 + pg_catalog.count(*) into v_rank
    from public.players p
   where p.best > v_best or (p.best = v_best and p.best_at < v_at);

  return pg_catalog.json_build_object('status', 'ok', 'best', v_best, 'rank', v_rank);
end;
$$;

-- The board shows real names, so only a player with a live session may read it (the publishable key is public).
create or replace function public.top_scores(p_session text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.session_player(p_session) is null then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  return pg_catalog.json_build_object('status', 'ok', 'rows', coalesce((
    select pg_catalog.json_agg(pg_catalog.json_build_object('display_name', t.display_name, 'score', t.best)
                               order by t.best desc, t.best_at asc)
      from (select p.display_name, p.best, p.best_at
              from public.players p
             where p.best is not null
             order by p.best desc, p.best_at asc
             limit 20) t
  ), '[]'::json));
end;
$$;

-- Achievements are trusted from the client (cosmetic rewards only); unknown ids are ignored and the coal added per
-- call is clamped to the most coal houses one run can have.
create or replace function public.save_progress(p_session text, p_unlocked text[], p_coal int)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Coal houses on the shared course (seed 1225, all stages): COAL_MAX_PER_RUN in src/game/achievements.js.
  coal_max_per_run constant int := 24;
  known_achievements constant text[] := array[
    'first', 'perfect1', 'perfect10', 'combo30', 'coal20', 'nomiss', 'nocrow', 'items4', 'clear', 'boss'
  ];
  v_id bigint := public.session_player(p_session);
  v_add text[];
  v_achievements text[];
  v_coal int;
begin
  if v_id is null then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  select coalesce(pg_catalog.array_agg(u), '{}') into v_add
    from pg_catalog.unnest(coalesce(p_unlocked, '{}')) u
   where u = any (known_achievements);

  update public.players p
     set achievements = (
           select coalesce(pg_catalog.array_agg(distinct a order by a), '{}')
             from pg_catalog.unnest(p.achievements || v_add) a
         ),
         coal_total = p.coal_total + least(greatest(coalesce(p_coal, 0), 0), coal_max_per_run),
         updated_at = pg_catalog.now()
   where p.id = v_id
  returning p.achievements, p.coal_total into v_achievements, v_coal;
  if not found then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  return pg_catalog.json_build_object('status', 'ok', 'achievements', v_achievements, 'coal_total', v_coal);
end;
$$;

-- Saves the look if the player's achievements unlock it; the defaults (red sleigh, santa hat) always are.
create or replace function public.set_cosmetics(p_session text, p_sleigh text, p_hat text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- achievement:slot:item, mirroring the rewards in src/game/achievements.js
  rewards constant text[] := array[
    'perfect10:sleigh:gold', 'combo30:sleigh:blue', 'nomiss:sleigh:green',
    'coal20:hat:soot', 'nocrow:hat:antler', 'boss:hat:crown'
  ];
  v_id bigint := public.session_player(p_session);
  v_achievements text[];
  v_ok boolean;
begin
  if v_id is null then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  select p.achievements into v_achievements from public.players p where p.id = v_id for update;
  if not found then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  v_ok := (p_sleigh = 'red' or exists (
            select 1 from pg_catalog.unnest(v_achievements) a where (a || ':sleigh:' || p_sleigh) = any (rewards)))
      and (p_hat = 'santa' or exists (
            select 1 from pg_catalog.unnest(v_achievements) a where (a || ':hat:' || p_hat) = any (rewards)));
  if v_ok is not true then
    return pg_catalog.json_build_object('status', 'locked');
  end if;

  update public.players p
     set sleigh = p_sleigh, hat = p_hat, updated_at = pg_catalog.now()
   where p.id = v_id;

  return pg_catalog.json_build_object('status', 'ok');
end;
$$;

-- Saves the key settings. Only the shape is checked (known actions, at most two key codes each, code-like strings);
-- the game cleans what it loads (src/keymap.js cleanKeys), so a bad map can't lock a player out.
create or replace function public.set_keys(p_session text, p_keys jsonb)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- ACTIONS in src/keymap.js
  known_actions constant text[] := array['up', 'down', 'bear', 'train', 'coal', 'use', 'pause', 'mute'];
  v_id bigint := public.session_player(p_session);
  v_action text;
  v_codes jsonb;
begin
  if v_id is null then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  if p_keys is null or pg_catalog.jsonb_typeof(p_keys) <> 'object' or pg_catalog.length(p_keys::text) > 1024 then
    return pg_catalog.json_build_object('status', 'invalid');
  end if;

  for v_action, v_codes in select e.key, e.value from pg_catalog.jsonb_each(p_keys) e loop
    if not (v_action = any (known_actions)) or pg_catalog.jsonb_typeof(v_codes) <> 'array' then
      return pg_catalog.json_build_object('status', 'invalid');
    end if;
    if pg_catalog.jsonb_array_length(v_codes) > 2
       or exists (select 1 from pg_catalog.jsonb_array_elements(v_codes) c(code)
                   where pg_catalog.jsonb_typeof(c.code) <> 'string')
    then
      return pg_catalog.json_build_object('status', 'invalid');
    end if;
    if exists (select 1 from pg_catalog.jsonb_array_elements_text(v_codes) t(code)
                where t.code !~ '^[A-Za-z0-9]{1,24}$')
    then
      return pg_catalog.json_build_object('status', 'invalid');
    end if;
  end loop;

  update public.players p
     set keys = p_keys, updated_at = pg_catalog.now()
   where p.id = v_id;
  if not found then
    return pg_catalog.json_build_object('status', 'auth');
  end if;

  return pg_catalog.json_build_object('status', 'ok');
end;
$$;

create or replace function public.revoke_session(p_session text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sessions s
   where s.token_hash = pg_catalog.encode(extensions.digest(p_session, 'sha256'), 'hex');
$$;

revoke execute on function public.session_player(text) from public, anon, authenticated;
revoke execute on function public.login_player(bigint, text, text, int, text) from public, anon, authenticated;
grant execute on function public.login_player(bigint, text, text, int, text) to service_role;

revoke execute on function public.me(text) from public, authenticated;
revoke execute on function public.submit_score(text, int) from public, authenticated;
revoke execute on function public.top_scores(text) from public, authenticated;
revoke execute on function public.save_progress(text, text[], int) from public, authenticated;
revoke execute on function public.set_cosmetics(text, text, text) from public, authenticated;
revoke execute on function public.set_keys(text, jsonb) from public, authenticated;
revoke execute on function public.revoke_session(text) from public, authenticated;
grant execute on function public.me(text) to anon;
grant execute on function public.submit_score(text, int) to anon;
grant execute on function public.top_scores(text) to anon;
grant execute on function public.save_progress(text, text[], int) to anon;
grant execute on function public.set_cosmetics(text, text, text) to anon;
grant execute on function public.set_keys(text, jsonb) to anon;
grant execute on function public.revoke_session(text) to anon;
