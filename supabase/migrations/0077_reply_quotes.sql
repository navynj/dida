-- 0077: a reply may quote the passage it answers (H83, 2026-12-01).
--
-- Yoonji, in the session: select words in a note and reply to them. The
-- reply is an ordinary reply under its block; it carries the words it
-- answers, shown above it as "from …", and the words are marked in the
-- note. One level of quoting, as SPEC 1 allows ("quoting one level max").
--
-- Expand only: two nullable columns, a write function and a read function,
-- all new. Nothing dropped or replaced, so the app in production (which
-- calls add_reply and ripple_replies_in) reads and writes as before; its
-- replies simply quote nothing.
--
-- The quote is the note's own words at the time of the reply, never an
-- offset alone: a note edited later keeps the reply, and the mark finds
-- the words again where they still are. `quote_at` is where they were
-- (UTF-16 units, the browser's), a hint for which occurrence when the
-- words appear more than once.

alter table public.ripple_replies
  add column quote text,
  add column quote_at integer,
  add constraint ripple_replies_quote check (
    quote is null
    or (char_length(quote) between 1 and 280 and char_length(btrim(quote)) >= 1)
  ),
  add constraint ripple_replies_quote_at check (
    quote_at is null or (quote is not null and quote_at >= 0)
  );

comment on column public.ripple_replies.quote is
  'The words of the ripple''s note this reply answers (H83, 0077); null for a reply to the whole note.';
comment on column public.ripple_replies.quote_at is
  'Where the quote stood in the note when written, in UTF-16 units: which occurrence, when it repeats (0077).';

-- ---------------------------------------------------------------------------
-- writing: add_reply's rules, with the passage
-- ---------------------------------------------------------------------------

create function public.add_quoted_reply(
  p_ripple uuid,
  p_body text,
  p_id uuid,
  p_pool uuid,
  p_quote text,
  p_quote_at integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public._require_uid();
  rid uuid;
  words text;
begin
  if not public.can_respond(p_ripple) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  -- The words must be the note's: a quote is never put in someone's mouth.
  select note into words from public.ripples where id = p_ripple;
  if p_quote is null or words is null or strpos(words, p_quote) = 0 then
    raise exception 'Those words are not in the note any more.' using errcode = '22023';
  end if;
  insert into public.ripple_replies (id, ripple_id, author_id, body, thread_pool_id, quote, quote_at)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_ripple,
    uid,
    btrim(coalesce(p_body, '')),
    p_pool,
    p_quote,
    greatest(coalesce(p_quote_at, 0), 0)
  )
  returning id into rid;
  return rid;
end;
$$;

-- ---------------------------------------------------------------------------
-- reading: the quotes of the replies ripple_replies_in already returns
-- ---------------------------------------------------------------------------

-- Exactly the replies the reader may read, and of a hidden one only what
-- its text shows: a reply hidden from me marks nothing in the note.
create function public.ripple_reply_quotes_in(p_ripples uuid[])
returns table (id uuid, quote text, quote_at integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.quote, r.quote_at
    from public.ripple_replies_in(p_ripples) i
    join public.ripple_replies r on r.id = i.id
   where r.quote is not null
     and i.body is not null;
$$;

revoke execute on function public.add_quoted_reply(uuid, text, uuid, uuid, text, integer) from public, anon;
revoke execute on function public.ripple_reply_quotes_in(uuid[]) from public, anon;
grant execute on function public.add_quoted_reply(uuid, text, uuid, uuid, text, integer) to authenticated;
grant execute on function public.ripple_reply_quotes_in(uuid[]) to authenticated;
