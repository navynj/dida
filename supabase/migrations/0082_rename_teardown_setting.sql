-- 0082: the teardown setting takes the plain name.
--
-- _teardown_group raises a transaction-local setting while it takes a group
-- apart, and three triggers stand aside while it is on. It was spelled
-- weming.pool_teardown; 0080 kept it because it is never stored. All four
-- functions are recreated here in one transaction, so the setting is
-- weming.group_teardown on both sides at once. Only that literal changes.

CREATE OR REPLACE FUNCTION public.detach_threads_on_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  tp uuid;
begin
  if old.owner_id is not null then
    for tp in
      select distinct thread_group_id from public.notes
       where page_id = old.id and thread_group_id is not null
    loop
      if coalesce(current_setting('weming.group_teardown', true), '') = 'on'
         or public._hand_over_thread(old.id, tp) is null then
        perform public._detach_thread(old.id, tp);
      end if;
    end loop;
  end if;
  return old;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.hold_own_group()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.own_group_id is distinct from old.own_group_id
     and coalesce(current_setting('weming.group_teardown', true), '') <> 'on'
     and coalesce(current_setting('weming.reshape', true), '') <> 'on' then
    raise exception 'a Just-mine page stays in its group' using errcode = '42501';
  end if;
  return new;
end;
$function$

;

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
  perform set_config('weming.group_teardown', 'on', true);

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
$function$

;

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
     or coalesce(current_setting('weming.group_teardown', true), '') = 'on'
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
$function$

;


