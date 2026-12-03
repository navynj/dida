import { SheetHost } from '@/features/input-sheet/sheet-host';
import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import { ShellDataProvider } from '@/features/home/shell-data';
import { AppOpenLog } from '@/features/app-opens/app-open-log';
import { TimezoneSync } from '@/features/auth/timezone-sync';
import { SentryUser } from '@/features/auth/sentry-user';
import { PageSlot } from '@/features/auth/page-slot';
import { initialsOf } from '@/features/home/grid';
import { PeopleProvider } from '@/features/people/people-provider';
import { GroupActivityProvider } from '@/features/group/activity';
import { NotificationsProvider } from '@/features/notifications/notifications-provider';
import { PageOpeningHost, PageOpeningProvider } from '@/features/page/page-opening';
import { getPeople } from '@/lib/queries/people';
import { getMyCategories, getMyProfile } from '@/lib/queries/profile';
import {
  getMyGroupNames,
  getGroupActivityItems,
  getSeenMarks,
  unseenActivity,
} from '@/lib/queries/groups';
import { getUnreadCount } from '@/lib/queries/notifications';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/time';
import { signGroupPhotos } from '@/lib/avatars';

/**
 * The shell: the page and the composer, a bottom sheet from the compose
 * disc at every width (review: the wide screen's standing composer
 * retired; its right half is the board's). Each page lays out its own
 * column, because Home's ground is full-bleed and the white pages are not.
 * The composer needs the categories only: sessions are date-based, so it has no
 * session field.
 */
export default async function ShellLayout({ children, modal }: LayoutProps<'/'>) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);

  // A page without a profile redirects to sign-in on its own, so the shell
  // just renders around it. Everything needing only the profile is read in
  // one wave, and what needs the groups in the next (review: round trips).
  const [categories, groups, people, unread] = profile
    ? await Promise.all([
        getMyCategories(supabase),
        getMyGroupNames(supabase, profile.id),
        // Every face the shell draws, signed once here (0018).
        getPeople(supabase),
        // The bell's dot (H32); a failed count is no dot, never a broken shell.
        getUnreadCount(supabase).catch(() => 0),
      ])
    : [[], [], {}, 0];
  const context = profile
    ? {
        categories,
        timeZone: profile.timezone,
        today: todayIn(profile.timezone),
        groups,
        initials: initialsOf(profile.display_name),
      }
    : null;
  const [activityItems, seen, groupPhotos] = context
    ? await Promise.all([
        // What others did in each group, for the Group tab's dot (review).
        getGroupActivityItems(
          supabase,
          profile!.id,
          groups.map((p) => p.id),
        ),
        // What I have seen on any device (H86); none is every dot, never a broken shell.
        getSeenMarks(supabase).catch(() => null),
        // Each group's photo for the strip (0024), signed once here.
        signGroupPhotos(
          supabase,
          groups.map((p) => ({ id: p.id, version: p.photoVersion })),
        ),
      ])
    : [[], null, {} as Record<string, string | null>];
  const stripGroups = groups.map((p) => ({
    id: p.id,
    name: p.name,
    photo: groupPhotos[p.id] ?? null,
  }));
  // Only what may still be new travels to the browser (H86).
  const activity = seen ? unseenActivity(activityItems, seen) : activityItems;
  return (
    <PeopleProvider me={profile?.id ?? null} people={people}>
      <GroupActivityProvider items={activity} seen={seen} groups={stripGroups}>
        <PageOpeningProvider>
          <NotificationsProvider initialUnread={unread}>
            <InputSheetProvider>
              <ShellDataProvider value={{ categories, compose: context }}>
                <div className="flex min-h-dvh flex-col">
                  {/* Watched: a page that draws nothing is reported and recovered. */}
                  <PageSlot>{children}</PageSlot>
                </div>
                {/* A page opened from inside the app: a sheet over the screen (review). */}
                {modal}
                {/* A record opened from a notification, before its page lands. */}
                <PageOpeningHost />
                {context ? <SheetHost context={context} /> : null}
                {profile ? <TimezoneSync profileZone={profile.timezone} /> : null}
                {profile ? <AppOpenLog /> : null}
                <SentryUser id={profile?.id ?? null} />
              </ShellDataProvider>
            </InputSheetProvider>
          </NotificationsProvider>
        </PageOpeningProvider>
      </GroupActivityProvider>
    </PeopleProvider>
  );
}
