import { redirect } from 'next/navigation';

import { initialsOf } from '@/features/home/grid';
import { audienceFor } from '@/features/group/audience-for';
import { originTag } from '@/features/group/origin-tag';
import { FreshOnArrival } from '@/features/home/fresh-on-arrival';
import { PageGone } from '@/features/page/page-gone';
import { PageView } from '@/features/page/page-view';
import { declaredRange, orderBlocks } from '@/features/page/block-day';
import { summarizePage } from '@/features/page/summary';
import { signNoteMedia } from '@/lib/media';
import { getMyCategories, getMyProfile } from '@/lib/queries/profile';
import {
  getMyFilings,
  getMyPlacements,
  getMyGroupNames,
  getPlacementPicks,
  getGroupView,
} from '@/lib/queries/groups';
import { WITH_PAGE, type NoteWithPage } from '@/lib/queries/notes';
import { getNoteResponses } from '@/lib/queries/responses';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/time';
import { groupScopeOf } from '@/features/group/compose-scope';
import { GroupEditScope } from '@/features/group/edit-scope';

/**
 * A page in a group (H23, review): the same page as Home's — the same
 * detail, the same in-place writing, the same split on a wide screen — read
 * with the group as context: its origin tag, every note's author, the way
 * back to the group. My own page is mine to edit; a joint page's title
 * and icon are any member's, its notes their authors'; someone else's
 * page is read only. RLS decides whether it exists for me at all.
 */
export async function GroupPage({
  id,
  sid,
  writing = false,
}: {
  id: string;
  sid: string;
  /** Open with the next block's editor up: adding my side to a joint page. */
  writing?: boolean;
}) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');

  const [view, categories, groups, placements, filings, notes] = await Promise.all([
    getGroupView(supabase, id, profile.id),
    getMyCategories(supabase),
    getMyGroupNames(supabase, profile.id),
    getMyPlacements(supabase, profile.id),
    getMyFilings(supabase),
    // Every note on it I may read, with my own categories where they are mine.
    supabase
      .from('notes')
      .select(WITH_PAGE)
      .eq('page_id', sid)
      .is('parent_note_id', null)
      .returns<NoteWithPage[]>(),
  ]);
  const board = view?.pages.find((s) => s.id === sid);
  // Gone, or a group I am not in: said in the sheet, never a 404 (review).
  if (!view || !board) return <PageGone />;
  if (notes.error) throw notes.error;

  const joint = board.owner_id === null;
  const author = board.owner_id ?? board.created_by;
  const zone = view.members.find((m) => m.userId === author)?.timeZone ?? profile.timezone;
  // The one order (H42g): by day inside a range, else as written; a frozen date places nothing.
  const blocks = orderBlocks(notes.data, board ? declaredRange(board) : null);
  const summary = summarizePage(board, blocks, zone, new Date());

  const [photoLists, { data: lockRows }, responses] = await Promise.all([
    Promise.all(
      blocks.map(async (r) => {
        if (r.media.length === 0) return [];
        const signed = await signNoteMedia(r.id, 'display');
        return r.media.map((path) => signed[path] ?? null);
      }),
    ),
    supabase
      .from('note_audience')
      .select('note_id')
      .eq('target_type', 'lock')
      .in(
        'note_id',
        blocks.length ? blocks.map((r) => r.id) : ['00000000-0000-0000-0000-000000000000'],
      ),
    // This group's thread only (0053), with the owner's from no group.
    getNoteResponses(
      supabase,
      blocks.map((r) => r.id),
      id,
    ),
  ]);
  const photos = Object.fromEntries(blocks.map((r, at) => [r.id, photoLists[at]]));

  const placement = view.placements.find((p) => p.pageId === sid);
  const categoryId = board.group_category_id ?? placement?.groupCategoryId ?? null;
  const category = view.categories.find((l) => l.id === categoryId) ?? null;
  const initials = Object.fromEntries(view.members.map((m) => [m.userId, m.initials]));
  // Someone's record I am invited on in this group (0035): my side goes here.
  const invited =
    !joint &&
    board.owner_id !== profile.id &&
    (view.placementTogether?.[sid] ?? []).includes(profile.id);

  return (
    <GroupEditScope scope={groupScopeOf(view)}>
      {/* A server render runs once per request: the stamp is when this copy was read. */}
      {/* eslint-disable-next-line react-hooks/purity */}
      <FreshOnArrival renderedAt={Date.now()} />
      <PageView
        writing={writing}
        sideGroup={invited ? id : null}
        // Every member reads it here, so its blocks take reactions and replies (H25).
        responses={responses}
        respondable
        page={summary}
        blocks={blocks}
        photos={photos}
        lockedIds={(lockRows ?? []).map((row) => row.note_id)}
        categories={categories}
        timeZone={profile.timezone}
        today={todayIn(profile.timezone)}
        initials={initialsOf(profile.display_name)}
        groupTags={category ? [originTag(view.group.name, category.icon, category.name)] : []}
        audience={audienceFor({
          board,
          summary,
          me: profile.id,
          categories,
          filed: filings[sid] ?? null,
          groups,
          placements,
          picks: board.owner_id === profile.id ? await getPlacementPicks(supabase, sid) : {},
        })}
        group={{
          groupId: id,
          me: profile.id,
          scope: joint ? 'joint' : board.owner_id === profile.id ? 'mine' : 'theirs',
          initialsOf: initials,
          categoryChip: category ? { icon: category.icon, name: category.name } : null,
          canDeleteJoint: joint && blocks.every((r) => r.author_id === profile.id),
          zoneOf: Object.fromEntries(view.members.map((m) => [m.userId, m.timeZone])),
        }}
      />
    </GroupEditScope>
  );
}
