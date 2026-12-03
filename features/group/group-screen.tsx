import { notFound, redirect } from 'next/navigation';

import { FreshOnArrival } from '@/features/home/fresh-on-arrival';
import { PlaceTheme } from '@/features/people/theme-provider';
import { getMyTheme, getGroupColors } from '@/lib/queries/theme';
import { resolveTheme, wornHere } from '@/lib/theme';
import { GroupGround } from '@/features/group/group-ground';
import { groupViewParam } from '@/features/group/group-views';
import { getMyProfile } from '@/lib/queries/profile';
import { getGroupView } from '@/lib/queries/groups';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/time';
import { groupScopeOf } from '@/features/group/compose-scope';
import { GroupEditScope } from '@/features/group/edit-scope';
import { signGroupPhotos } from '@/lib/avatars';
import { PhotoRetryToast } from '@/features/group/photo-retry';
import { NotifyCard } from '@/features/notifications/notify-card';

/**
 * A group's home (H23). RLS decides whether it exists for this viewer at all:
 * a group I am not in now — never joined, or left — is not found.
 * `?top=<id>` opens with that post on top, where its page sends it back to.
 */
export async function GroupScreen({
  id,
  top,
  view: opensOn,
  welcome = false,
}: {
  id: string;
  top?: string;
  /** `?view=`: the view to open on, from a group category page's tabs (review); else the Calendar. */
  view?: string;
  /** `?welcome`: just joined or opened, so the notifications card (review). */
  welcome?: boolean;
}) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');

  const found = await getGroupView(supabase, id, profile.id);
  // The group's photo for its header (0024).
  const view = found
    ? {
        ...found,
        group: {
          ...found.group,
          photo:
            (
              await signGroupPhotos(supabase, [
                { id: found.group.id, version: found.group.photoVersion ?? null },
              ])
            )[found.group.id] ?? null,
        },
      }
    : null;
  if (!view) notFound();
  // Its colour (0059): the group's and mine there, with mine, resolved once
  // here so the screen wears it from the first paint.
  const [colors, mine] = await Promise.all([
    getGroupColors(supabase, view.group.id, profile.id),
    getMyTheme(supabase),
  ]);
  const worn = resolveTheme(mine, colors);

  return (
    // The colour is worn on <html> alone (theme-provider): a colour held
    // here kept what the server drew, and light and pastel read it.
    <main className="water-ground flex h-dvh min-h-0 flex-col">
      {/* Loaded here directly: the group's colour and mode before the first paint. */}
      <script dangerouslySetInnerHTML={{ __html: wornHere(worn) }} />
      <PlaceTheme groupId={view.group.id} colors={colors} />
      {/* Editing from here edits with this group's categories (0022). */}
      <GroupEditScope scope={groupScopeOf(view)}>
        <GroupGround
          // Another group is another visit: it opens on the Calendar again.
          key={view.group.id}
          view={view}
          me={profile.id}
          today={todayIn(profile.timezone)}
          timeZone={profile.timezone}
          topParam={top ?? null}
          initialView={groupViewParam(opensOn)}
        />
      </GroupEditScope>
      {/* A new group's photo that did not upload, offered again (review). */}
      <PhotoRetryToast groupId={view.group.id} />
      {welcome ? <NotifyCard /> : null}
      {/* A server render runs once per request: the stamp is when this copy was read. */}
      {/* eslint-disable-next-line react-hooks/purity */}
      <FreshOnArrival renderedAt={Date.now()} />
    </main>
  );
}
