-- 0080: the stored words follow the plain names (release 1 of 2, with 0079).
--
-- 0079 renamed the schema and left the values alone. These are the values
-- that still spelled the old terms, now that the app's own words are group,
-- page, note and category too:
--
--   audience_target 'pool'          -> 'group'    (ALTER TYPE ... RENAME VALUE)
--   board_layouts.scope 'pool'      -> 'group'    (rows, check, partial indexes, policies)
--   board_layouts.view 'lane'       -> 'category' (rows, check)
--   delete_my_account's result keys  pool_photos -> group_photos,
--                                    empty_joint_splashes -> empty_joint_pages
--   analytics.user_events, analytics.group_events: kind 'splash' -> 'page',
--                                    'ripple' -> 'note'
--   every message a function raises: "You can't join this Pool." -> "...Group."
--                                    and the rest (the list is the body below)
--
-- The functions that spell those literals are recreated with the new ones:
-- set_board_layout, _hand_over_thread, delete_my_account. The compatibility
-- overloads 0079 kept for the app it replaces still write the old values and
-- fail until that app is gone; the gap is minutes, accepted in the session.
-- Storage bucket ids (ripple-media, pool-photos) move in a later release.
-- The setting weming.pool_teardown is internal, never stored, and kept.
--
-- Destructive DDL, approved by Yoonji in the session:
--   "스토리지 버킷이랑 enum 값도 바꾸자"
--   ("let's change the storage buckets and the enum values too"; given on
--   2026-12-03, after "I approve renaming pools→groups, splashes→pages,
--   ripples→notes, lanes→categories and dropping the compatibility views in
--   the contract release." The checks and partial indexes below are dropped
--   only to be recreated with the new values; no policy is removed.)

alter table public.board_layouts drop constraint board_layouts_scope;
alter table public.board_layouts drop constraint board_layouts_view;

-- The stamp refuses a scope change and would restamp who edited the layout:
-- this is a respelling, not an edit, so it stands aside for the two updates.
alter table public.board_layouts disable trigger stamp_board_layout;
update public.board_layouts set scope = 'group' where scope = 'pool';
update public.board_layouts set view = 'category' where view = 'lane';
alter table public.board_layouts enable trigger stamp_board_layout;

alter table public.board_layouts add constraint board_layouts_scope check (
  (scope = 'group' and group_id is not null and user_id is null)
  or (scope = 'home' and user_id is not null and group_id is null)
);
alter table public.board_layouts add constraint board_layouts_view
  check (view in ('calendar', 'category', 'members'));

create index board_layouts_group_scope on public.board_layouts (group_id) where scope = 'group';
create unique index board_layouts_group_scope_once
  on public.board_layouts (page_id, group_id, view) where scope = 'group';
drop index public.board_layouts_group;
drop index public.board_layouts_group_once;
alter index public.board_layouts_group_scope rename to board_layouts_group;
alter index public.board_layouts_group_scope_once rename to board_layouts_group_once;

alter policy "group layouts are read by current members" on public.board_layouts
  using (
    scope = 'group'
    and group_id in (select private.my_groups())
    and (page_id, group_id) in (select page_id, group_id from private.group_page_pairs())
  );
alter policy "group layouts are written by current members" on public.board_layouts
  with check (
    scope = 'group' and public.is_current_member(group_id)
    and public.page_in_group(page_id, group_id)
  );
alter policy "group layouts are changed by current members" on public.board_layouts
  using (
    scope = 'group' and public.is_current_member(group_id)
    and public.page_in_group(page_id, group_id)
  )
  with check (
    scope = 'group' and public.is_current_member(group_id)
    and public.page_in_group(page_id, group_id)
  );
alter policy "group layouts are reset by current members" on public.board_layouts
  using (
    scope = 'group' and public.is_current_member(group_id)
    and public.page_in_group(page_id, group_id)
  );

alter type public.audience_target rename value 'pool' to 'group';

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  heir uuid;
  handed jsonb := '[]'::jsonb;
  torn jsonb := '[]'::jsonb;
  photos jsonb := '[]'::jsonb;
  photo text;
  joints uuid[];
  counts jsonb;
  n integer;
begin
  if not exists (select 1 from public.profiles where id = uid) then
    return jsonb_build_object('deleted', false, 'counts', '{}'::jsonb,
                              'handed', handed, 'torn', torn, 'group_photos', photos);
  end if;

  -- The pools I own: handed on, or torn down while my words are still here
  -- to go back with everyone else's.
  for pid in select id from public.groups where owner_id = uid order by created_at for update loop
    heir := public._group_heir(pid, uid);
    if heir is not null then
      update public.groups set owner_id = heir where id = pid;
      handed := handed || jsonb_build_object('group_id', pid, 'owner_id', heir);
    else
      select photo_path into photo from public.groups where id = pid;
      if photo is not null then photos := photos || to_jsonb(photo); end if;
      perform public._teardown_group(pid);
      torn := torn || to_jsonb(pid);
    end if;
  end loop;

  -- What is mine, counted before it goes (the cascade from profiles).
  counts := jsonb_build_object(
    'pages', (select count(*) from public.pages where owner_id = uid),
    'notes', (select count(*) from public.notes where author_id = uid),
    'note_replies', (select count(*) from public.note_replies where author_id = uid),
    'note_reactions', (select count(*) from public.note_reactions where user_id = uid),
    'note_views', (select count(*) from public.note_views where viewer_id = uid),
    'my_categories', (select count(*) from public.my_categories where user_id = uid),
    'home_filing', (select count(*) from public.home_filing where user_id = uid),
    'board_layouts', (select count(*) from public.board_layouts where user_id = uid),
    'category_mappings', (select count(*) from public.category_mappings where user_id = uid),
    'joint_invitees', (select count(*) from public.joint_invitees where user_id = uid),
    'group_members', (select count(*) from public.group_members where user_id = uid),
    'group_removed_members', (select count(*) from public.group_removed_members where user_id = uid),
    'member_group_settings', (select count(*) from public.member_group_settings where user_id = uid),
    'member_notification_prefs', (select count(*) from public.member_notification_prefs where user_id = uid),
    'my_theme_settings', (select count(*) from public.my_theme_settings where user_id = uid),
    'notification_settings', (select count(*) from public.notification_settings where user_id = uid),
    'notifications', (select count(*) from public.notifications where recipient_id = uid or actor_id = uid),
    'push_subscriptions', (select count(*) from public.push_subscriptions where user_id = uid),
    'sessions', (select count(*) from public.sessions where owner_id = uid),
    'lists', (select count(*) from public.lists where owner_id = uid),
    'list_members', (select count(*) from public.list_members where member_id = uid),
    'links', (select count(*) from public.links where user_a = uid or user_b = uid)
  );

  -- The joint records I wrote on, to see which are left with nothing.
  select array_agg(distinct r.page_id) into joints
    from public.notes r
    join public.pages s on s.id = r.page_id
   where r.author_id = uid and s.owner_id is null;

  -- Kept as set null otherwise: the links I made go with me.
  delete from public.group_invites where created_by = uid;
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('group_invites', n);

  -- The rest is the cascade, after the hand-over trigger (0061) has run.
  delete from public.profiles where id = uid;
  counts := counts || jsonb_build_object('profiles', 1);

  -- A joint record left with no ripples at all goes; one holding a
  -- placeholder others answered stays.
  delete from public.pages s
   where s.id = any(coalesce(joints, '{}'))
     and s.owner_id is null
     and not exists (select 1 from public.notes r where r.page_id = s.id);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('empty_joint_pages', n);

  return jsonb_build_object('deleted', true, 'counts', counts,
                            'handed', handed, 'torn', torn, 'group_photos', photos);
end;
$function$

;

CREATE OR REPLACE FUNCTION public._hand_over_thread(p_page uuid, p_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.pages%rowtype;
  pl public.page_placements%rowtype;
  writers uuid[];
  opener uuid;
  jid uuid;
  part record;
begin
  select * into s from public.pages where id = p_page;
  select * into pl from public.page_placements where page_id = p_page and group_id = p_group;
  if s.id is null or s.owner_id is null or pl.page_id is null
     or not exists (select 1 from public.groups where id = p_group) then
    return null;
  end if;
  select array_agg(distinct author_id) into writers
    from public.notes
   where page_id = p_page and thread_group_id = p_group and author_id <> s.owner_id;
  if writers is null then
    return null;
  end if;
  -- Opened by whoever wrote there first: a joint record is credited to a
  -- member, and its owner, gone from it, is never one.
  select author_id into opener
    from public.notes
   where page_id = p_page and thread_group_id = p_group and author_id <> s.owner_id
   order by created_at, id
   limit 1;

  perform set_config('weming.reshape', 'on', true);

  insert into public.pages
    (owner_id, group_id, group_category_id, created_by, title, icon,
     declared_start, declared_end, joint_invite_all, created_at)
  values (
    null, p_group, pl.group_category_id, opener, s.title, s.icon,
    coalesce(s.declared_start, s.written_on), s.declared_end, pl.invite_all, s.created_at
  )
  returning id into jid;

  -- Its With there becomes the joint record's.
  insert into public.joint_invitees (page_id, user_id)
  select jid, i.user_id
    from public.joint_invitees i
   where i.page_id = p_page and i.group_id = p_group and i.user_id <> s.owner_id
  on conflict do nothing;
  delete from public.joint_invitees where page_id = p_page and group_id = p_group;

  -- The thread: their ripples become the joint record's, and their replies
  -- and reactions follow by ripple, already of this pool.
  update public.notes
     set page_id = jid, thread_group_id = null
   where page_id = p_page and thread_group_id = p_group;

  -- What members said in this pool on the owner's own ripples: kept on a
  -- placeholder in each such ripple's place, none for one nobody answered.
  -- The owner's own replies and reactions stay with their ripple.
  for part in
    select r.id
      from public.notes r
     where r.page_id = p_page
       and r.author_id = s.owner_id
       and r.parent_note_id is null
       and public._answered_by_others(r.id, p_group, s.owner_id)
  loop
    perform public._leave_placeholder(part.id, jid, p_group, s.owner_id);
  end loop;

  -- It looks the same in the pool, and on each writer's Home. A layout
  -- never changes splash (stamp_board_layout), so it is copied and the
  -- original goes.
  with moving as (
    delete from public.board_layouts b
     where b.page_id = p_page
       and (
         (b.scope = 'group' and b.group_id = p_group)
         or (b.scope = 'home' and b.user_id = any (writers)
             and not exists (select 1 from public.notes r
                              where r.page_id = p_page and r.author_id = b.user_id))
       )
    returning b.*
  )
  insert into public.board_layouts (page_id, scope, group_id, user_id, view, layout)
  select jid, scope, group_id, user_id, view, layout from moving;
  update public.home_filing f
     set page_id = jid
   where f.page_id = p_page and f.user_id = any (writers)
     and not exists (select 1 from public.notes r
                      where r.page_id = p_page and r.author_id = f.user_id);

  -- Not a new post: what the pool was told about stays, pointing at it.
  delete from public.notifications where page_id = jid;
  delete from public.notifications
   where page_id = p_page and group_id = p_group and recipient_id = s.owner_id;
  update public.notifications
     set page_id = jid
   where page_id = p_page and group_id = p_group;

  update public.page_placements
     set shared = false, handed_to = jid, handed_at = now(), updated_at = now()
   where page_id = p_page and group_id = p_group;

  perform set_config('weming.reshape', 'off', true);
  return jid;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.set_board_layout(p_page uuid, p_group uuid, p_patch jsonb, p_clear text[] DEFAULT '{}'::text[], p_view text DEFAULT 'calendar'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  -- auth.uid() itself: _require_uid is the definer functions' alone (0011).
  uid uuid := auth.uid();
  start jsonb := '{}'::jsonb;
  cur jsonb;
  nxt jsonb;
  media text[];
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_view is null or p_view not in ('calendar', 'category', 'members') then
    raise exception 'no such view' using errcode = '22023';
  end if;
  if p_group is null then
    select bl.layout into start
      from public.board_layouts bl
      join public.pages s on s.id = bl.page_id
     where bl.page_id = p_page
       and bl.scope = 'group'
       and bl.view = p_view
       and s.owner_id is null
       and bl.group_id = s.group_id;
    insert into public.board_layouts (page_id, scope, user_id, layout, view)
    values (p_page, 'home', uid, coalesce(start, '{}'::jsonb), p_view)
    on conflict (page_id, user_id, view) where scope = 'home' do nothing;
    select layout into cur from public.board_layouts
     where page_id = p_page and scope = 'home' and user_id = uid and view = p_view
       for update;
  else
    insert into public.board_layouts (page_id, scope, group_id, layout, view)
    values (p_page, 'group', p_group, '{}'::jsonb, p_view)
    on conflict (page_id, group_id, view) where scope = 'group' do nothing;
    select layout into cur from public.board_layouts
     where page_id = p_page and scope = 'group' and group_id = p_group and view = p_view
       for update;
  end if;

  if cur is null then
    raise exception 'that layout is not yours to set' using errcode = '42501';
  end if;

  select coalesce(array_agg(m), '{}'::text[]) into media
    from public.notes r, unnest(r.media) m
   where r.page_id = p_page;

  nxt := public._board_layout_prune(
    public._board_layout_clear(public._board_layout_merge(cur, p_patch), p_clear),
    media
  );

  if p_group is null then
    update public.board_layouts set layout = nxt
     where page_id = p_page and scope = 'home' and user_id = uid and view = p_view;
  else
    update public.board_layouts set layout = nxt
     where page_id = p_page and scope = 'group' and group_id = p_group and view = p_view;
  end if;
  return nxt;
end;
$function$

;


-- The kinds the dashboard reads, and every message raised in the old words:
-- only string literals change, each function otherwise exactly as 0079 left it.

create or replace view analytics.user_events as
 SELECT h.user_id,
    NULL::uuid AS group_id,
    'page'::text AS kind,
    h.created_at AS at,
    h.page_id,
    (EXISTS ( SELECT 1
           FROM notes r
          WHERE ((r.page_id = h.page_id) AND (r.author_id = h.user_id) AND (cardinality(r.media) > 0) AND (NOT r.is_welcome)))) AS has_media,
    (h.page_id)::text AS item_key
   FROM analytics.home_pages h
  WHERE (NOT h.is_welcome)
UNION ALL
 SELECT r.author_id AS user_id,
    NULL::uuid AS group_id,
    'note'::text AS kind,
    r.created_at AS at,
    r.page_id,
    (cardinality(r.media) > 0) AS has_media,
    (r.id)::text AS item_key
   FROM notes r
  WHERE ((r.author_id IS NOT NULL) AND (NOT r.is_welcome) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT x.author_id AS user_id,
    NULL::uuid AS group_id,
    'reply'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (x.id)::text AS item_key
   FROM (note_replies x
     JOIN notes r ON ((r.id = x.note_id)))
  WHERE ((x.thread_group_id IS NULL) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT x.user_id,
    NULL::uuid AS group_id,
    'reaction'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (((((x.note_id)::text || ':'::text) || (x.user_id)::text) || ':'::text) || (x.created_at)::text) AS item_key
   FROM (note_reactions x
     JOIN notes r ON ((r.id = x.note_id)))
  WHERE ((x.thread_group_id IS NULL) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT e.user_id,
    e.group_id,
    e.kind,
    e.at,
    e.page_id,
    e.has_media,
    e.item_key
   FROM analytics.group_events e;

create or replace view analytics.group_events as
 SELECT sp.group_id,
    COALESCE(s.created_by, s.owner_id) AS user_id,
    'page'::text AS kind,
    sp.at,
    s.id AS page_id,
    (EXISTS ( SELECT 1
           FROM notes r
          WHERE ((r.page_id = s.id) AND (r.author_id = COALESCE(s.created_by, s.owner_id)) AND (cardinality(r.media) > 0)))) AS has_media,
    (s.id)::text AS item_key
   FROM (analytics.page_groups sp
     JOIN pages s ON ((s.id = sp.page_id)))
  WHERE (COALESCE(s.created_by, s.owner_id) IS NOT NULL)
UNION ALL
 SELECT rp.group_id,
    r.author_id AS user_id,
    'note'::text AS kind,
    r.created_at AS at,
    r.page_id,
    (cardinality(r.media) > 0) AS has_media,
    (r.id)::text AS item_key
   FROM (analytics.note_groups rp
     JOIN notes r ON ((r.id = rp.note_id)))
  WHERE ((r.author_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (r.created_at >= rp.entered_at)))
UNION ALL
 SELECT COALESCE(x.thread_group_id, rp.group_id) AS group_id,
    x.author_id AS user_id,
    'reply'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (x.id)::text AS item_key
   FROM ((note_replies x
     JOIN notes r ON ((r.id = x.note_id)))
     LEFT JOIN analytics.note_groups rp ON (((rp.note_id = x.note_id) AND (x.thread_group_id IS NULL))))
  WHERE ((x.thread_group_id IS NOT NULL) OR ((rp.group_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (x.created_at >= rp.entered_at))))
UNION ALL
 SELECT COALESCE(x.thread_group_id, rp.group_id) AS group_id,
    x.user_id,
    'reaction'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (((((x.note_id)::text || ':'::text) || (x.user_id)::text) || ':'::text) || (x.created_at)::text) AS item_key
   FROM ((note_reactions x
     JOIN notes r ON ((r.id = x.note_id)))
     LEFT JOIN analytics.note_groups rp ON (((rp.note_id = x.note_id) AND (x.thread_group_id IS NULL))))
  WHERE ((x.thread_group_id IS NOT NULL) OR ((rp.group_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (x.created_at >= rp.entered_at))));

CREATE OR REPLACE FUNCTION public._detach_thread(sid uuid, pid uuid, made jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rec record;
  pl record;
  group_name text;
  writer uuid;
  cid uuid;
  nid uuid;
begin
  select title, icon, declared_start, declared_end into rec from public.pages where id = sid;
  select sp.group_category_id, l.name, l.icon into pl
    from public.page_placements sp
    join public.group_categories l on l.id = sp.group_category_id
   where sp.page_id = sid and sp.group_id = pid;
  select name into group_name from public.groups where id = pid;
  for writer in
    select distinct author_id from public.notes where page_id = sid and thread_group_id = pid
  loop
    cid := coalesce(
      (made ->> (writer || ':' || pl.group_category_id))::uuid,
      (select f.my_category_id from public.home_filing f
        where f.user_id = writer and f.page_id = sid),
      (select m.my_category_id from public.category_mappings m
        where m.user_id = writer and m.group_category_id = pl.group_category_id and m.is_home),
      (select c.id from public.my_categories c
        where c.user_id = writer and lower(c.name) = lower(pl.name)
        order by c.position limit 1)
    );
    if cid is null then
      insert into public.my_categories (user_id, name, icon, position)
      values (
        writer,
        pl.name,
        pl.icon,
        coalesce((select max(position) + 1 from public.my_categories where user_id = writer), 0)
      )
      returning id into cid;
    end if;
    insert into public.pages
      (owner_id, title, icon, declared_start, declared_end, declared_category_id, created_at)
    values (
      writer,
      rec.title,
      rec.icon,
      rec.declared_start,
      rec.declared_end,
      cid,
      (select min(created_at) from public.notes
        where page_id = sid and thread_group_id = pid and author_id = writer)
    )
    returning id into nid;
    update public.notes
       set page_id = nid, thread_group_id = null
     where page_id = sid and thread_group_id = pid and author_id = writer;
    insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
    values (nid, coalesce(group_name, 'A group'), pl.name, pl.icon);
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public._place_on(sid uuid, uid uuid, cid uuid, plid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  -- `cid` is no longer read: a record is placed per record (0033).
  select group_id into pid from public.group_categories where id = plid;
  if pid is null then
    raise exception 'no such group category' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  insert into public.page_placements (page_id, group_id, group_category_id, shared)
  values (sid, pid, plid, true)
  on conflict (page_id, group_id)
  do update set group_category_id = excluded.group_category_id, shared = true, updated_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public._require_member(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.group_members
     where group_id = pid and user_id = uid and left_at is null
  ) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  return uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public._require_owner(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(pid);
begin
  perform 1 from public.groups where id = pid and owner_id = uid for update;
  if not found then
    raise exception 'Only the Group''s owner can do that.' using errcode = '42501';
  end if;
  return uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public._response_thread(rid uuid, uid uuid, wanted uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.notes%rowtype;
  s public.pages%rowtype;
  pid uuid;
begin
  select * into r from public.notes where id = rid;
  if r.id is null or r.page_id is null then
    return null;
  end if;
  if r.thread_group_id is not null then
    return r.thread_group_id;
  end if;
  select * into s from public.pages where id = r.page_id;
  if s.owner_id is null then
    return s.group_id;
  end if;
  if wanted is not null then
    if not exists (
      select 1 from public.page_placements p
       where p.page_id = s.id and p.group_id = wanted and p.shared
    ) or not exists (
      select 1 from public.group_members m
       where m.group_id = wanted and m.user_id = uid and m.left_at is null
    ) then
      raise exception 'You can''t respond here from that Group.' using errcode = '42501';
    end if;
    return wanted;
  end if;
  if uid = s.owner_id then
    return null;
  end if;
  -- The first pool the writer joined where the record is shared; a current
  -- membership before a kept former one.
  select p.group_id into pid
    from public.page_placements p
    join public.group_members m on m.group_id = p.group_id and m.user_id = uid
   where p.page_id = s.id and p.shared
   order by (m.left_at is null) desc, m.joined_at, p.group_id
   limit 1;
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public._set_links(pid uuid, uid uuid, p_links jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  link jsonb;
  plid uuid;
  cid uuid;
  mid uuid;
  wants_default boolean;
begin
  if p_links is not null and jsonb_typeof(p_links) <> 'array' then
    raise exception 'links must be an array' using errcode = '22023';
  end if;

  -- Gone: every link not in the set ("Don't connect" is a null lane).
  delete from public.category_mappings m
   where m.group_id = pid and m.user_id = uid
     and not exists (
       select 1 from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) e
        where (e ->> 'group_category_id')::uuid = m.group_category_id
          and nullif(e ->> 'my_category_id', '')::uuid = m.my_category_id
     );

  -- Markers cleared, then set row by row: the partial unique indexes check
  -- each row as it is written.
  update public.category_mappings
     set is_default = false, share_by_default = null, is_home = false
   where group_id = pid and user_id = uid
     and (is_default or is_home);

  for link in select * from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) loop
    plid := (link ->> 'group_category_id')::uuid;
    cid := nullif(link ->> 'my_category_id', '')::uuid;
    if cid is null then
      continue;
    end if;
    if not exists (select 1 from public.group_categories where id = plid and group_id = pid) then
      raise exception 'group category % is not in this group', plid using errcode = '42501';
    end if;
    if not exists (select 1 from public.my_categories where id = cid and user_id = uid) then
      raise exception 'category % is not yours', cid using errcode = '42501';
    end if;

    insert into public.category_mappings (user_id, my_category_id, group_category_id, group_id)
    values (uid, cid, plid, pid)
    on conflict (my_category_id, group_category_id) do update set group_id = excluded.group_id
    returning id into mid;

    wants_default := coalesce((link ->> 'is_default')::boolean, false);
    update public.category_mappings
       set is_home = coalesce((link ->> 'is_home')::boolean, false),
           is_default = wants_default,
           share_by_default = case when wants_default
                                   then coalesce((link ->> 'share_by_default')::boolean, false)
                              end
     where id = mid;
  end loop;
  -- A (my lane, pool) left with no default gets its oldest link, at commit.
end;
$function$;

CREATE OR REPLACE FUNCTION public._teardown_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  the_group public.groups%rowtype;
  grp record;
  shell record;
  writer uuid;
  category_name text;
  n integer;
  cid uuid;
  made jsonb := '{}'::jsonb;
  sid uuid;
  rec_id uuid;
begin
  select * into the_group from public.groups where id = p_group for update;
  if the_group.id is null then
    raise exception 'no such group' using errcode = 'P0002';
  end if;
  perform set_config('weming.pool_teardown', 'on', true);

  -- One lane per author per pool lane that holds anything of theirs with no
  -- lane of theirs to go to: pool records, joint ripples whose pool lane has
  -- no home lane of theirs (0033), and members' ripples on someone's record
  -- shared here, likewise (0035).
  for grp in
    select x.author, l.id as group_category_id, l.name, l.icon
      from (
        select s.owner_id as author, sp.group_category_id
          from public.pages s
          join public.page_placements sp on sp.page_id = s.id and sp.group_id = p_group
         where s.own_group_id = p_group
           and not exists (select 1 from public.home_filing f
                            where f.user_id = s.owner_id and f.page_id = s.id)
        union
        select r.author_id, s.group_category_id
          from public.notes r
          join public.pages s on s.id = r.page_id
         where s.group_id = p_group and s.owner_id is null
           and r.author_id is not null
           and public._home_category_for(s.id, r.author_id) is null
           and not exists (select 1 from public.home_filing f
                            where f.user_id = r.author_id and f.page_id = s.id)
        union
        select r.author_id, sp.group_category_id
          from public.notes r
          join public.page_placements sp
            on sp.page_id = r.page_id and sp.group_id = r.thread_group_id
         where r.thread_group_id = p_group
           and not exists (select 1 from public.home_filing f
                            where f.user_id = r.author_id and f.page_id = r.page_id)
           and not exists (
             select 1 from public.category_mappings m
              where m.user_id = r.author_id and m.group_category_id = sp.group_category_id and m.is_home
           )
      ) x
      join public.group_categories l on l.id = x.group_category_id
  loop
    category_name := grp.name;
    if exists (select 1 from public.my_categories where user_id = grp.author and name = category_name) then
      category_name := grp.name || ' (' || the_group.name || ')';
      n := 2;
      while exists (select 1 from public.my_categories where user_id = grp.author and name = category_name) loop
        category_name := grp.name || ' (' || the_group.name || ' ' || n || ')';
        n := n + 1;
      end loop;
    end if;
    insert into public.my_categories (user_id, name, icon, position)
    values (
      grp.author,
      category_name,
      grp.icon,
      coalesce((select max(position) + 1 from public.my_categories where user_id = grp.author), 0)
    )
    returning id into cid;
    made := made || jsonb_build_object(grp.author || ':' || grp.group_category_id, cid);
  end loop;

  -- Pool records (once Just mine): into that lane.
  for grp in
    select s.id, s.owner_id as author, sp.group_category_id, l.name, l.icon
      from public.pages s
      join public.page_placements sp on sp.page_id = s.id and sp.group_id = p_group
      join public.group_categories l on l.id = sp.group_category_id
     where s.own_group_id = p_group
  loop
    cid := coalesce(
      (select f.my_category_id from public.home_filing f
        where f.user_id = grp.author and f.page_id = grp.id),
      (made ->> (grp.author || ':' || grp.group_category_id))::uuid
    );
    update public.pages set own_group_id = null, declared_category_id = cid where id = grp.id;
    insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
    values (grp.id, the_group.name, grp.name, grp.icon);
  end loop;

  -- Joint splashes: each author's ripples become one post of theirs, with
  -- the joint splash's title, icon and range.
  for shell in
    select s.*, l.name as category_name, l.icon as category_icon
      from public.pages s
      join public.group_categories l on l.id = s.group_category_id
     where s.group_id = p_group and s.owner_id is null
  loop
    for writer in
      select distinct author_id from public.notes
       where page_id = shell.id and author_id is not null
    loop
      cid := coalesce(
        (select f.my_category_id from public.home_filing f
          where f.user_id = writer and f.page_id = shell.id),
        public._home_category_for(shell.id, writer),
        (made ->> (writer || ':' || shell.group_category_id))::uuid
      );
      insert into public.pages
        (owner_id, title, icon, declared_start, declared_end, declared_category_id, created_at)
      values (
        writer,
        shell.title,
        shell.icon,
        shell.declared_start,
        shell.declared_end,
        cid,
        (select min(created_at) from public.notes where page_id = shell.id and author_id = writer)
      )
      returning id into sid;
      update public.notes set page_id = sid where page_id = shell.id and author_id = writer;
      insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
      values (sid, the_group.name, shell.category_name, shell.category_icon);
    end loop;
    delete from public.pages where id = shell.id;
  end loop;

  -- Members' ripples on records shared here (0035, Yoonji, in the session):
  -- back to each author as a post of one per (record, author), titled like
  -- the record, in the lane made above (or their home lane). The record
  -- loses this placement with the pool, as any shared record does.
  for rec_id in
    select distinct page_id from public.notes where thread_group_id = p_group
  loop
    perform public._detach_thread(rec_id, p_group, made);
  end loop;

  -- Shared splashes: untouched, but for where they came from.
  insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
  select sp.page_id,
         coalesce(sp.origin_group_name, the_group.name),
         coalesce(sp.origin_group_category_name, l.name),
         coalesce(sp.origin_group_category_icon, l.icon)
    from public.page_placements sp
    join public.group_categories l on l.id = sp.group_category_id
   where sp.group_id = p_group
     and sp.shared
     and not exists (select 1 from public.page_origins o where o.page_id = sp.page_id
                      and o.group_name = the_group.name and o.recorded_at = now());

  delete from public.groups where id = p_group;
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_joint_invitees(p_page uuid, p_users uuid[], p_everyone boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := public._joint_group(p_page);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  if exists (
    select 1 from unnest(coalesce(p_users, '{}'::uuid[])) u
     where not exists (
       select 1 from public.group_members
        where group_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Group can be together here.' using errcode = '42501';
  end if;
  insert into public.joint_invitees (page_id, user_id)
  select p_page, u from unnest(coalesce(p_users, '{}'::uuid[])) u
  on conflict do nothing;
  if coalesce(p_everyone, false) then
    update public.pages set joint_invite_all = true
     where id = p_page and not joint_invite_all;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_quoted_reply(p_note uuid, p_body text, p_id uuid, p_group uuid, p_quote text, p_quote_at integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
  words text;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this note.' using errcode = '42501';
  end if;
  -- The words must be the note's: a quote is never put in someone's mouth.
  select body into words from public.notes where id = p_note;
  if p_quote is null or words is null or strpos(words, p_quote) = 0 then
    raise exception 'Those words are not in the note any more.' using errcode = '22023';
  end if;
  insert into public.note_replies (id, note_id, author_id, body, thread_group_id, quote, quote_at)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_note,
    uid,
    btrim(coalesce(p_body, '')),
    p_group,
    p_quote,
    greatest(coalesce(p_quote_at, 0), 0)
  )
  returning id into rid;
  return rid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_reply(p_note uuid, p_body text, p_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this note.' using errcode = '42501';
  end if;
  insert into public.note_replies (id, note_id, author_id, body)
  values (coalesce(p_id, gen_random_uuid()), p_note, uid, btrim(coalesce(p_body, '')))
  returning id into rid;
  return rid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_reply(p_note uuid, p_body text, p_id uuid, p_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this note.' using errcode = '42501';
  end if;
  insert into public.note_replies (id, note_id, author_id, body, thread_group_id)
  values (coalesce(p_id, gen_random_uuid()), p_note, uid, btrim(coalesce(p_body, '')), p_group)
  returning id into rid;
  return rid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_inner_note()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  parent public.notes%rowtype;
begin
  if new.parent_note_id is null then
    return new;
  end if;

  select * into parent from public.notes where id = new.parent_note_id;

  if parent.id is null then
    raise exception 'parent note % does not exist', new.parent_note_id;
  end if;
  if parent.author_id <> new.author_id then
    raise exception 'an inner note must share its parent''s author';
  end if;
  -- One level only: an inner ripple is a thing that happened during a
  -- session, not the root of another tree.
  if parent.parent_note_id is not null then
    raise exception 'an inner note cannot carry inner notes';
  end if;
  if parent.started_at is null then
    raise exception 'a date-only Note has no span to sit inside';
  end if;
  if new.started_at is null
     or not (public.note_span(parent.started_at, parent.ended_at)
             @> public.note_span(new.started_at, new.ended_at)) then
    raise exception 'an inner note must lie within its parent''s span';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_own_group_placed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.own_group_id is not null and not exists (
    select 1 from public.page_placements p
     where p.page_id = new.id and p.group_id = new.own_group_id
       and (p.shared or p.handed_to is not null)
  ) then
    raise exception 'a Just-mine page must be placed in its group' using errcode = '23514';
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_parent_contains_children()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  stray public.notes%rowtype;
begin
  -- Only a parent can strand children; a child's own move is 0002's job.
  if new.parent_note_id is not null then
    return new;
  end if;

  select c.* into stray
    from public.notes c
   where c.parent_note_id = new.id
     and not (
       public.note_span(new.started_at, new.ended_at)
       @> public.note_span(c.started_at, c.ended_at)
     )
   limit 1;

  if stray.id is not null then
    raise exception 'inner note % falls outside the session span', stray.id
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_kind group_kind, p_categories jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  category jsonb;
  ord bigint;
  plid uuid;
  links jsonb := '[]'::jsonb;
begin
  if p_categories is null or jsonb_typeof(p_categories) <> 'array'
     or jsonb_array_length(p_categories) not between 1 and 12 then
    raise exception 'a group needs between 1 and 12 categories' using errcode = '22023';
  end if;

  insert into public.groups (name, kind, visibility, owner_id)
  values (btrim(p_name), p_kind, 'private', uid)
  returning id into pid;

  insert into public.group_members (group_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false));

  for category, ord in select * from jsonb_array_elements(p_categories) with ordinality loop
    insert into public.group_categories (group_id, name, icon, description, position)
    values (
      pid,
      btrim(category ->> 'name'),
      nullif(btrim(coalesce(category ->> 'icon', '')), ''),
      nullif(btrim(coalesce(category ->> 'description', '')), ''),
      ord - 1
    )
    returning id into plid;
    links := links || jsonb_build_array(jsonb_build_object(
      'group_category_id', plid,
      'my_category_id', category ->> 'my_category_id',
      'direction', category ->> 'direction'
    ));
  end loop;

  -- Links made here are advanced links like any other (0033); nothing
  -- earlier is placed.
  perform public._set_links(pid, uid, links);

  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_own_group_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text DEFAULT NULL::text, p_declared_start date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
  sid uuid;
begin
  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = p_group) then
    raise exception 'group category is not in this group' using errcode = '42501';
  end if;

  insert into public.pages (id, owner_id, own_group_id, title, icon, declared_start)
  values (
    coalesce(p_id, gen_random_uuid()),
    uid,
    p_group,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start
  )
  returning id into sid;

  insert into public.page_placements (page_id, group_id, group_category_id, shared)
  values (sid, p_group, p_group_category, true);
  return sid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_together_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
  sid uuid;
begin
  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = p_group) then
    raise exception 'group category is not in this group' using errcode = '42501';
  end if;

  insert into public.pages
    (id, owner_id, group_id, group_category_id, created_by, title, icon, declared_start, joint_invite_all)
  values (
    coalesce(p_id, gen_random_uuid()),
    null,
    p_group,
    p_group_category,
    uid,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start,
    coalesce(p_invite_all, false)
  )
  returning id into sid;
  insert into public.joint_invitees (page_id, user_id) values (sid, uid);
  return sid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  owned_by uuid;
begin
  select owner_id into owned_by from public.groups where id = p_group for update;
  if not found then
    raise exception 'no such group' using errcode = 'P0002';
  end if;
  if owned_by is null or owned_by <> uid then
    raise exception 'Only the Group''s owner can delete it.' using errcode = '42501';
  end if;
  perform public._require_member(p_group);
  if exists (
    select 1 from public.group_members
     where group_id = p_group and user_id <> uid and left_at is null
  ) then
    raise exception 'Remove everyone else or transfer ownership first.' using errcode = '42501';
  end if;
  perform public._teardown_group(p_group);
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_joint_page(p_page uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  others integer;
begin
  select group_id into pid
    from public.pages
   where id = p_page and owner_id is null
   for update;
  if pid is null then
    raise exception 'no such joint page' using errcode = 'P0002';
  end if;
  perform public._require_member(pid);

  select count(*) into others
    from public.notes
   where page_id = p_page and author_id is distinct from uid;
  if others > 0 then
    raise exception 'This page holds % note% by other members.', others,
      case when others = 1 then '' else 's' end
      using errcode = '42501';
  end if;

  delete from public.pages where id = p_page;
end;
$function$;

CREATE OR REPLACE FUNCTION public.edit_reply(p_reply uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rep public.note_replies%rowtype;
begin
  select * into rep from public.note_replies where id = p_reply for update;
  if rep.id is null or rep.author_id <> uid then
    raise exception 'That reply is not yours.' using errcode = '42501';
  end if;
  if rep.hidden_at is not null then
    raise exception 'That reply was hidden by the note''s author.' using errcode = '42501';
  end if;
  if not public.can_respond(rep.note_id) then
    raise exception 'You can''t reply to this note.' using errcode = '42501';
  end if;
  update public.note_replies
     set body = btrim(coalesce(p_body, '')), edited_at = now()
   where id = p_reply;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hide_reply(p_reply uuid, p_hidden boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  select note_id into rid from public.note_replies where id = p_reply for update;
  if rid is null or public.note_author(rid) is distinct from uid then
    raise exception 'Only the note''s author can hide a reply.' using errcode = '42501';
  end if;
  update public.note_replies
     set hidden_at = case when p_hidden then now() end,
         hidden_by = case when p_hidden then uid end
   where id = p_reply;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_joint_page()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.owner_id is null
     and coalesce(current_setting('weming.reshape', true), '') <> 'on'
     and (
       new.owner_id is not null
       or new.group_id is distinct from old.group_id
       -- Its opener's account gone (the foreign key sets null): the one change allowed.
       or (new.created_by is distinct from old.created_by and new.created_by is not null)
     ) then
    raise exception 'a joint page stays in its group' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_note_inheritance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s record;
  checked boolean;
begin
  if new.page_id is null then
    raise exception 'a note belongs to a page' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if new.occurred_time is not null
       or new.ended_at is not null
       or new.parent_note_id is not null then
      raise exception 'a note takes its category and date from its page' using errcode = '23514';
    end if;
    checked := new.occurred_on is not null;
  else
    if new.occurred_time is distinct from old.occurred_time
       or new.ended_at is distinct from old.ended_at
       or new.started_at is distinct from old.started_at
       or new.parent_note_id is distinct from old.parent_note_id then
      raise exception 'a note''s own category and date are kept as written' using errcode = '23514';
    end if;
    -- A day is checked when it is set or changed here, or carried to
    -- another splash; one left as it was stays as written.
    checked := new.occurred_on is not null
               and (new.occurred_on is distinct from old.occurred_on
                    or new.page_id is distinct from old.page_id);
    -- Cleared: allowed only where a day could be set, a range splash.
    if new.occurred_on is null and old.occurred_on is not null then
      select declared_end into s from public.pages where id = new.page_id;
      if s.declared_end is null then
        raise exception 'a note''s own category and date are kept as written' using errcode = '23514';
      end if;
    end if;
  end if;

  if checked then
    select coalesce(declared_start, written_on) as start, declared_end
      into s
      from public.pages where id = new.page_id;
    if s.declared_end is null then
      raise exception 'a note takes its page''s date: this page has no range'
        using errcode = '23514';
    end if;
    if new.occurred_on < s.start or new.occurred_on > s.declared_end then
      raise exception 'That day is outside this page''s range.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_note_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owner uuid;
begin
  if tg_op = 'UPDATE'
     and new.thread_group_id is distinct from old.thread_group_id
     and new.page_id is not distinct from old.page_id then
    raise exception 'a note stays in the group it was written in' using errcode = '23514';
  end if;
  if new.page_id is null then
    return new;
  end if;
  select owner_id into owner from public.pages where id = new.page_id;
  if new.thread_group_id is null then
    if owner is not null and owner <> new.author_id then
      raise exception 'a note on someone else''s record is written in one of its groups'
        using errcode = '23514';
    end if;
  elsif owner is null or owner = new.author_id then
    raise exception 'only someone else''s note on a record carries its group'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_own_group()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.own_group_id is distinct from old.own_group_id
     and coalesce(current_setting('weming.pool_teardown', true), '') <> 'on'
     and coalesce(current_setting('weming.reshape', true), '') <> 'on' then
    raise exception 'a Just-mine page stays in its group' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_own_group_placement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  own uuid;
  page_id uuid := coalesce(new.page_id, old.page_id);
begin
  select own_group_id into own from public.pages where id = page_id;
  -- Not a pool record, or the splash itself is being deleted (the cascade
  -- runs after its row is gone), or the pool is torn down, or a conversion
  -- is reshaping it: no rule here.
  if own is null
     or coalesce(current_setting('weming.pool_teardown', true), '') = 'on'
     or coalesce(current_setting('weming.reshape', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  -- Its placements in other pools come and go as a Home record's do (0056);
  -- the origin's stays, shared, in its pool.
  if tg_op = 'UPDATE' and old.group_id = own and (new.group_id <> old.group_id or not new.shared) then
    raise exception 'a group record is always shared to its group' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.group_id <> own and new.group_id = own then
    raise exception 'a group record has one placement in its group' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' and old.group_id = own then
    raise exception 'a group record is always shared to its group' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$function$;

CREATE OR REPLACE FUNCTION public.join_group(p_token text, p_links jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._invite_group(p_token);
begin
  if pid is null then
    raise exception 'This invite link is no longer valid.' using errcode = '42501';
  end if;

  if exists (select 1 from public.group_removed_members where group_id = pid and user_id = uid) then
    raise exception 'You can''t join this Group.' using errcode = '42501';
  end if;

  -- Already here: joining again changes nothing (links live in settings).
  if exists (
    select 1 from public.group_members
     where group_id = pid and user_id = uid and left_at is null
  ) then
    return pid;
  end if;

  -- A former member comes back on their old row: rejoining is a new join, so
  -- they take the last column, and their kept-or-removed choice resets.
  insert into public.group_members (group_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false))
  on conflict (group_id, user_id) do update
     set left_at = null,
         keep_on_leave = null,
         joined_at = now(),
         include_history = excluded.include_history;

  -- Joining asks nothing about lanes (2026-10-26) and places nothing:
  -- "include my earlier records" is retired with join-time matching (0033).
  perform public._set_links(pid, uid, p_links);

  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.move_group_page(p_page uuid, p_group_category uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, group_id, own_group_id into s
    from public.pages where id = p_page;
  if not found then
    raise exception 'that page is gone' using errcode = 'P0002';
  end if;

  if s.owner_id is null then
    pid := s.group_id;
  elsif s.own_group_id is not null then
    if s.owner_id <> uid then
      raise exception 'only its author moves a Just-mine page' using errcode = '42501';
    end if;
    pid := s.own_group_id;
  else
    raise exception 'only a group''s own page moves among its categories' using errcode = '42501';
  end if;
  perform public._require_member(pid);

  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = pid) then
    raise exception 'that category is not in this group' using errcode = '42501';
  end if;

  if s.owner_id is null then
    -- Its ripples follow by inheritance: nothing of theirs to re-file.
    update public.pages set group_category_id = p_group_category where id = p_page;
  else
    update public.page_placements
       set group_category_id = p_group_category, updated_at = now()
     where page_id = p_page and group_id = pid;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.move_to_home(p_page uuid, p_my_category uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.pages
     where id = p_page and owner_id = uid and own_group_id is not null
  ) then
    raise exception 'only your record written in a group moves to Home' using errcode = '42501';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that category is not yours' using errcode = '42501';
  end if;
  perform set_config('weming.reshape', 'on', true);
  update public.pages
     set own_group_id = null, declared_category_id = p_my_category
   where id = p_page;
  perform set_config('weming.reshape', 'off', true);
  delete from public.home_filing where user_id = uid and page_id = p_page;
end;
$function$;

CREATE OR REPLACE FUNCTION public.page_to_mine(p_page uuid, p_my_category uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, group_id, group_category_id, own_group_id into s
    from public.pages where id = p_page;
  if not found then
    raise exception 'that page is gone' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that category is not yours' using errcode = '42501';
  end if;

  if s.owner_id is not null and s.own_group_id is not null and s.owner_id = uid then
    -- My pool record (0056): it keeps every placement and its With there,
    -- so members' sides keep the placement they hang off (0035's refusal
    -- guarded the drop this no longer makes); it takes a lane of mine and
    -- stops being held to its pool.
    perform set_config('weming.reshape', 'on', true);
    update public.pages
       set own_group_id = null,
           declared_category_id = p_my_category,
           pinned_at = null
     where id = p_page;
    perform set_config('weming.reshape', 'off', true);
    return;
  end if;

  -- A joint record: 0035's, unchanged.
  if s.owner_id is null then
    pid := s.group_id;
    perform public._require_member(pid);
    perform public._require_only_mine(p_page, uid);
  else
    raise exception 'only a joint record or your group record becomes yours this way'
      using errcode = '42501';
  end if;

  perform set_config('weming.reshape', 'on', true);
  delete from public.page_placements where page_id = p_page;
  delete from public.joint_invitees where page_id = p_page and group_id is null;
  update public.pages
     set owner_id = uid,
         group_id = null,
         group_category_id = null,
         own_group_id = null,
         declared_category_id = p_my_category,
         pinned_at = null,
         joint_invite_all = false
   where id = p_page;
  if p_place_on is not null then
    perform public._place_on(p_page, uid, p_my_category, p_place_on);
  end if;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.page_to_together(p_page uuid, p_group_category uuid, p_invite_all boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, own_group_id into s from public.pages where id = p_page;
  if not found then
    raise exception 'that page is gone' using errcode = 'P0002';
  end if;
  if s.owner_id is distinct from uid then
    raise exception 'only its author makes a page joint' using errcode = '42501';
  end if;
  select group_id into pid from public.group_categories where id = p_group_category;
  if pid is null then
    raise exception 'no such group category' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  if s.own_group_id is not null and s.own_group_id <> pid then
    raise exception 'a group record stays in its group' using errcode = '42501';
  end if;
  perform public._require_only_mine(p_page, uid);

  perform set_config('weming.reshape', 'on', true);
  -- Every pool it was shared to lets go of it; a joint splash is the pool's own.
  delete from public.page_placements where page_id = p_page;
  delete from public.page_origins where page_id = p_page;
  update public.pages
     set owner_id = null,
         own_group_id = null,
         group_id = pid,
         group_category_id = p_group_category,
         created_by = uid,
         declared_category_id = null,
         session_id = null,
         pinned_at = null,
         joint_invite_all = coalesce(p_invite_all, false)
   where id = p_page;
  insert into public.joint_invitees (page_id, user_id) values (p_page, uid)
  on conflict do nothing;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_note_view(rid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_see_note(rid) then
    raise exception 'note not visible' using errcode = '42501';
  end if;

  -- Authors do not witness themselves, so opening one's own Ripple is a
  -- no-op rather than an error: it happens constantly (A6).
  if public.note_author(rid) = auth.uid() then
    return;
  end if;

  -- Re-opening refreshes viewed_at; the count is people, not openings.
  insert into public.note_views (note_id, viewer_id, viewed_at)
  values (rid, auth.uid(), now())
  on conflict (note_id, viewer_id) do update set viewed_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.remove_group_member(p_group uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner(p_group);
begin
  if p_user = uid then
    raise exception 'You can''t remove yourself.' using errcode = '22023';
  end if;
  if p_user is null or not exists (
    select 1 from public.group_members
     where group_id = p_group and user_id = p_user and left_at is null
  ) then
    raise exception 'They aren''t in this Group.' using errcode = '22023';
  end if;
  perform public._leave_member(p_group, p_user, false);
  insert into public.group_removed_members (group_id, user_id, removed_by)
  values (p_group, p_user, uid)
  on conflict (group_id, user_id) do update
     set removed_by = excluded.removed_by, removed_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_group_photo(p_group uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  if p_on then
    if not exists (
      select 1 from storage.objects where bucket_id = 'pool-photos' and name = p_group::text
    ) then
      raise exception 'no photo was uploaded for this group' using errcode = 'P0002';
    end if;
    update public.groups
       set photo_path = p_group::text, photo_version = coalesce(photo_version, 0) + 1
     where id = p_group;
  else
    update public.groups set photo_path = null, photo_version = null where id = p_group;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_joint_together(p_page uuid, p_users uuid[], p_everyone boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._joint_group(p_page);
  maker uuid;
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  select created_by into maker from public.pages where id = p_page;
  if maker is distinct from uid then
    raise exception 'Only its maker can change who it is with.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(picks) u
     where not exists (
       select 1 from public.group_members
        where group_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Group can be together here.' using errcode = '42501';
  end if;

  delete from public.joint_invitees
   where page_id = p_page
     and group_id is null
     and user_id <> maker
     and user_id <> all (picks);
  insert into public.joint_invitees (page_id, user_id)
  select p_page, u from unnest(picks) u
  on conflict do nothing;

  -- hold_joint_invite_all keeps Everyone on against any other write; the
  -- maker's set is the one path that may turn it off (0022's reshape flag).
  perform set_config('weming.reshape', 'on', true);
  update public.pages
     set joint_invite_all = coalesce(p_everyone, false)
   where id = p_page;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_page_category(p_page uuid, p_my_category uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.pages
     where id = p_page and owner_id = uid and own_group_id is null
  ) then
    raise exception 'only your own page changes category this way' using errcode = '42501';
  end if;
  if p_my_category is not null
     and not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that category is not yours' using errcode = '42501';
  end if;

  -- Sharing is per record (0033): every placement stays where it is.
  update public.pages set declared_category_id = p_my_category where id = p_page;
  if p_place_on is not null then
    perform public._place_on(p_page, uid, p_my_category, p_place_on);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_placement_together(p_page uuid, p_group uuid, p_users uuid[], p_everyone boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if not exists (select 1 from public.pages where id = p_page and owner_id = uid) then
    raise exception 'only its author sets who it is with' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.page_placements where page_id = p_page and group_id = p_group
  ) then
    raise exception 'it is not shared to that group' using errcode = '42501';
  end if;
  perform public._require_member(p_group);
  if exists (
    select 1 from unnest(picks) u
     where u = uid
        or not exists (
          select 1 from public.group_members
           where group_id = p_group and user_id = u and left_at is null
        )
  ) then
    raise exception 'Only members of this Group can be together here.' using errcode = '42501';
  end if;
  delete from public.joint_invitees
   where page_id = p_page and group_id = p_group and user_id <> all (picks);
  insert into public.joint_invitees (page_id, group_id, user_id)
  select p_page, p_group, u from unnest(picks) u
  on conflict do nothing;
  update public.page_placements
     set invite_all = coalesce(p_everyone, false)
   where page_id = p_page and group_id = p_group;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_response_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  writer uuid;
  owner uuid;
begin
  -- A reply's writer is author_id, a reaction's user_id; one function for both.
  writer := coalesce(to_jsonb(new) ->> 'author_id', to_jsonb(new) ->> 'user_id')::uuid;
  if tg_op = 'UPDATE' then
    if new.thread_closed is distinct from old.thread_closed
       or new.thread_group_id is distinct from old.thread_group_id then
      if not (
        coalesce(current_setting('weming.close_threads', true), '') = 'on'
        and new.thread_closed and not old.thread_closed and new.thread_group_id is null
      ) then
        raise exception 'a response stays in the group it was written in' using errcode = '23514';
      end if;
    end if;
    return new;
  end if;
  -- A part removed by a hand-over (0061) takes no new response: no one is
  -- there to answer, and nothing would notify anyone.
  if exists (select 1 from public.notes where id = new.note_id and author_id is null) then
    raise exception 'This part was removed.' using errcode = '42501';
  end if;
  -- Only a pool's deletion closes a thread.
  new.thread_closed := false;
  new.thread_group_id := public._response_thread(new.note_id, writer, new.thread_group_id);
  if new.thread_group_id is null then
    select s.owner_id into owner
      from public.notes r join public.pages s on s.id = r.page_id
     where r.id = new.note_id;
    if owner is distinct from writer then
      raise exception 'A response on someone else''s record is written in one of its Groups.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.stamp_board_layout()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and (
    new.page_id <> old.page_id
    or new.scope <> old.scope
    or new.group_id is distinct from old.group_id
    or new.user_id is distinct from old.user_id
  ) then
    raise exception 'a layout stays with its page and its owner' using errcode = '42501';
  end if;
  -- Its editor's account gone (on delete set null): nobody edited it.
  if tg_op = 'UPDATE' and new.updated_by is null and old.updated_by is not null
     and new.layout is not distinct from old.layout then
    return new;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.transfer_group_owner(p_group uuid, p_to uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner(p_group);
begin
  if p_to is null or p_to = uid or not exists (
    select 1 from public.group_members
     where group_id = p_group and user_id = p_to and left_at is null
  ) then
    raise exception 'Pick someone who is in this Group.' using errcode = '22023';
  end if;
  update public.groups set owner_id = p_to where id = p_group;
  -- In-app only: written as already pushed, so the dispatcher never claims it.
  insert into public.notifications (recipient_id, type, group_id, actor_id, pushed_at)
  values (p_to, 'owner', p_group, uid, now());
end;
$function$;

notify pgrst, 'reload schema';
