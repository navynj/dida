-- 0078: what I have seen is mine, on every device (H86, 2026-12-01).
--
-- Yoonji, in the session: notifications and their dots disagree. Seen on
-- the PC, still new on the phone; read on Home or in the bell, still a dot
-- on the diary. Until now when I last opened a splash (the response dots,
-- H25) and when I last visited a pool (the diary dot, H23) lived only in
-- each browser's storage, and opening a record never read its
-- notifications. Now both are marks on the server, read back by every
-- device, and opening a record reads the notifications about it.
--
-- Expand only: two new tables and one new function. Nothing dropped or
-- replaced; the app in production never calls them and is unaffected.

create table public.splash_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  splash_id uuid not null references public.splashes (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, splash_id)
);

create table public.pool_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  pool_id uuid not null references public.pools (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, pool_id)
);

create index splash_seen_splash_idx on public.splash_seen (splash_id);
create index pool_seen_pool_idx on public.pool_seen (pool_id);

comment on table public.splash_seen is
  'When I last saw each splash (H86, 0078): its page opened, its card read on top, or its notification listed. Mine alone; written only through mark_seen.';
comment on table public.pool_seen is
  'When I last visited each pool (H86, 0078), for the diary dot. Mine alone; written only through mark_seen.';

alter table public.splash_seen enable row level security;
alter table public.pool_seen enable row level security;

create policy "splash seen marks are their owner's"
  on public.splash_seen for select to authenticated
  using (user_id = (select auth.uid()));

create policy "pool seen marks are their owner's"
  on public.pool_seen for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.splash_seen from anon;
revoke all on table public.pool_seen from anon;
revoke insert, update, delete on table public.splash_seen from authenticated;
revoke insert, update, delete on table public.pool_seen from authenticated;

-- Seen as of now: these splashes and pools, never moved back in time. A
-- splash seen reads my unread notifications about it, unless it was only
-- listed in the bell (p_read false), where reading stays the tap's and Mark
-- all read's. Returns my unread
-- count after, for the bell. An id that is not a splash, or a pool I am not
-- a current member of, is skipped. A mark is read by its owner alone and
-- holds only an id and a time, so it tells no one anything.
create function public.mark_seen(
  p_splashes uuid[] default '{}',
  p_pools uuid[] default '{}',
  p_read boolean default true
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_uid();
  left_unread integer;
begin
  insert into public.splash_seen (user_id, splash_id, seen_at)
  select uid, s.id, now()
    from unnest(coalesce(p_splashes, '{}')) as ids(id)
    join public.splashes s on s.id = ids.id
  on conflict (user_id, splash_id) do update set seen_at = greatest(public.splash_seen.seen_at, excluded.seen_at);

  insert into public.pool_seen (user_id, pool_id, seen_at)
  select uid, m.pool_id, now()
    from unnest(coalesce(p_pools, '{}')) as ids(id)
    join public.pool_members m on m.pool_id = ids.id and m.user_id = uid and m.left_at is null
  on conflict (user_id, pool_id) do update set seen_at = greatest(public.pool_seen.seen_at, excluded.seen_at);

  if coalesce(p_read, true) then
    update public.notifications
       set read_at = now()
     where recipient_id = uid
       and read_at is null
       and splash_id = any (coalesce(p_splashes, '{}'));
  end if;

  select count(*)::integer into left_unread
    from public.notifications
   where recipient_id = uid and read_at is null;
  return left_unread;
end;
$$;

revoke execute on function public.mark_seen(uuid[], uuid[], boolean) from public, anon;
grant execute on function public.mark_seen(uuid[], uuid[], boolean) to authenticated;
