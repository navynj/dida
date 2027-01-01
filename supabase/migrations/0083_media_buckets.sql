-- 0083: the storage buckets take the plain names (expand).
--
--   ripple-media -> note-media     a note's photos
--   pool-photos  -> group-photos   a group's one photo
--
-- The app deployed with this migration reads and writes only the new
-- buckets. Storage cannot move an object in SQL (a file lives under its
-- bucket's key), so scripts/move-buckets.mjs copies every object across
-- right after the deploy, checks each copy, and only then removes the
-- original; its header says how to run it. Until it has run, an older photo has no
-- copy in its new bucket yet: the few minutes accepted in the session.
--
-- The old buckets keep their policies (renaming one needs the storage
-- schema's owner, so the new rules take names of their own), and
-- set_group_photo accepts a photo in either bucket, so the app still in
-- production between this migration and the deploy keeps working. A later migration drops the emptied buckets, their policies and
-- the old bucket in set_group_photo.
--
-- Object names do not change, so notes.media and groups.photo_path, which
-- hold names relative to the bucket, need nothing.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'note-media', 'note-media', public, file_size_limit, allowed_mime_types
  from storage.buckets where id = 'ripple-media'
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'group-photos', 'group-photos', public, file_size_limit, allowed_mime_types
  from storage.buckets where id = 'pool-photos'
on conflict (id) do nothing;

-- A database built from nothing has no old bucket row to copy from.
insert into storage.buckets (id, name, public) values ('note-media', 'note-media', false)
on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('group-photos', 'group-photos', false)
on conflict (id) do nothing;

-- The same rules on the new buckets.
create policy "a note's photo is written by its owner" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'note-media' and (storage.foldername(name))[1] = (auth.uid())::text);
create policy "a note's photo is replaced by its owner" on storage.objects
  for update to authenticated
  using (bucket_id = 'note-media' and (storage.foldername(name))[1] = (auth.uid())::text);
create policy "a note's photo is deleted by its owner" on storage.objects
  for delete to authenticated
  using (bucket_id = 'note-media' and (storage.foldername(name))[1] = (auth.uid())::text);
create policy "a note's photo is listed by its owner" on storage.objects
  for select to authenticated
  using (bucket_id = 'note-media' and (storage.foldername(name))[1] = (auth.uid())::text);

create policy "a group's photo is written by the group's creator" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'group-photos' and public.is_group_creator(name));
create policy "a group's photo is replaced by the group's creator" on storage.objects
  for update to authenticated
  using (bucket_id = 'group-photos' and public.is_group_creator(name))
  with check (bucket_id = 'group-photos' and public.is_group_creator(name));
create policy "a group's photo is removed by the group's creator" on storage.objects
  for delete to authenticated
  using (bucket_id = 'group-photos' and public.is_group_creator(name));
create policy "a group's photo is seen by the group's creator" on storage.objects
  for select to authenticated
  using (bucket_id = 'group-photos' and public.is_group_creator(name));
create policy "a group's photo is written by a current member" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'group-photos' and public.is_group_member_object(name));
create policy "a group's photo is replaced by a current member" on storage.objects
  for update to authenticated
  using (bucket_id = 'group-photos' and public.is_group_member_object(name))
  with check (bucket_id = 'group-photos' and public.is_group_member_object(name));
create policy "a group's photo is removed by a current member" on storage.objects
  for delete to authenticated
  using (bucket_id = 'group-photos' and public.is_group_member_object(name));
create policy "a group's photo is seen by a current member" on storage.objects
  for select to authenticated
  using (bucket_id = 'group-photos' and public.is_group_member_object(name));

-- A photo uploaded by either app counts until the old bucket is gone.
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
      select 1 from storage.objects
       where bucket_id in ('group-photos', 'pool-photos') and name = p_group::text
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
