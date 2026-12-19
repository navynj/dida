'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Images, Pencil, Plus } from 'lucide-react';

import { Monogram } from '@/components/ui/monogram';
import { useAxisLock } from '@/components/ui/use-axis-lock';
import { initialsOf } from '@/features/home/grid';
import { Avatar } from '@/features/people/avatar';
import { usePeople } from '@/features/people/people-provider';
import { UnseenDot, useStripGroups } from '@/features/group/activity';

import { PendingPlace } from './ground-skeleton';
import { placesToWarm, recentPlaces, rememberPlace } from './recent-places';
import { groupPath } from '@/lib/routes';
import { DUMP_ACCEPT } from '@/features/photo-dump/plan';

type Router = ReturnType<typeof useRouter>;
type PrefetchKind = NonNullable<Parameters<Router['prefetch']>[1]>['kind'];
/** `PrefetchKind.FULL`: a dynamic page with its data, not just down to its loading boundary. Next exports the enum only as a type. */
const FULL = 'full' as PrefetchKind;

/**
 * A place is prefetched in full at most once in this long. Next calls a
 * prefetch's onInvalidate whenever its entry is replaced — by another
 * prefetch of the same place, or any action's revalidation — and answering
 * each call at once with a new prefetch looped: opening Home with six groups
 * sent over a thousand renders in twelve seconds (2026-10-28).
 */
const WARM_MS = 30_000;
const warmedAt = new Map<string, number>();

/** A full prefetch of `href`, unless one went out within WARM_MS; then the time left. */
function prefetchFull(router: Router, href: string, onInvalidate?: () => void): number {
  const left = (warmedAt.get(href) ?? -Infinity) + WARM_MS - Date.now();
  if (left > 0) return left;
  warmedAt.set(href, Date.now());
  router.prefetch(href, { kind: FULL, onInvalidate });
  return 0;
}

/**
 * The ground's foot (review): the places I go, as a strip — my face first
 * (Home), then a monogram per group I am in, the one I opened last first, then
 * a small `+` to open a new group — and compose at the right as the white disc
 * with the blue plus, outside the strip. I am a circle and a group a rounded
 * square, so a group never reads as a person (review). The place I am in wears
 * a white border; the others sit back, faded — the image only, so a group's
 * dot for something new since my last visit stays at full strength. Tapping a place goes there. The one
 * I am in is only a marker (H78g): no tap, no tab stop — the header's tabs
 * are the one way between views. On a category's page it is a plain link back
 * to its place. The strip scrolls sideways, one axis per gesture.
 *
 * Two slots, CSS showing one per breakpoint so nothing moves after load: on
 * a phone a row at the foot of the board; on a wide screen a vertical rail at
 * the ground's right edge, the same places in the same order, then compose.
 */
export function GroundFoot({
  slot = 'phone',
  here,
  groupId = null,
  onCompose,
  onDump,
  currentLinks = false,
}: {
  slot?: 'phone' | 'wide';
  /** Where I am: Home, or a group — `groupId` names which (none on the group index). */
  here: 'home' | 'group';
  groupId?: string | null;
  onCompose: () => void;
  /**
   * The photo dump (H88): photos picked from the gallery, one page per day
   * they were taken. Home only; absent, no button.
   */
  onDump?: (files: FileList) => void;
  /** Below a place (a category's page): the place I am in is a link back to it, not a marker. */
  currentLinks?: boolean;
}) {
  const wide = slot === 'wide';
  const strip = useRef<HTMLElement>(null);
  useAxisLock(strip);
  const { me, people } = usePeople();
  const groups = useStripGroups();
  const myName = me ? (people[me]?.name ?? '') : '';
  const atHome = here === 'home';
  // In full, only the two places I went to last (not every place: the
  // storm): a switch to either draws from the router's cache, and
  // FreshOnArrival reads it again behind. Kept warm when an action
  // invalidates them, at most once in WARM_MS each. Every other place loads
  // on its tap, behind the skeleton (PendingPlace): a prefetch at the press
  // raced the tap's own navigation, and a fast switch left a place whose
  // page rendered nothing until a reload (2026-10-29, e2e/fast-switch).
  // One slot is enough; the other is the same places.
  const router = useRouter();
  const place = atHome ? '/' : groupId ? groupPath(groupId) : null;
  const hrefs = ['/', ...groups.map((group) => groupPath(group.id))].join(' ');
  useEffect(() => {
    if (wide) return;
    if (place) rememberPlace(place);
    let live = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const warm = (href: string): void => {
      if (!live) return;
      const left = prefetchFull(router, href, () => warm(href));
      if (left > 0) timers.add(setTimeout(() => warm(href), left));
    };
    placesToWarm(place, hrefs.split(' '), recentPlaces()).forEach(warm);
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
  }, [place, hrefs, router, wide]);

  return (
    <div
      data-home-foot={slot}
      className={
        wide
          ? 'hidden min-h-0 shrink-0 flex-col items-center justify-center gap-6 self-stretch py-6 pr-6 lg:flex'
          : 'flex shrink-0 items-center gap-3 pt-2 pr-6 pl-4 lg:hidden'
      }
      style={
        wide ? undefined : { paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }
      }
    >
      <nav
        ref={strip}
        aria-label="Places"
        data-place-strip
        className={`no-scrollbar flex items-center gap-3 ${
          wide ? 'min-h-0 flex-col overflow-y-auto p-1.5' : 'min-w-0 flex-1 overflow-x-auto p-1.5'
        }`}
      >
        <Place
          current={atHome}
          label="Home"
          href="/"
          linked={currentLinks}
          pending={<PendingPlace here="home" />}
          shape="circle"
          data={{ 'data-home-tab': '', 'data-strip-home': '' }}
        >
          <Avatar
            id={me}
            initials={initialsOf(myName)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-xs font-medium text-white"
          />
        </Place>
        {groups.map((group) => {
          const current = here === 'group' && group.id === groupId;
          return (
            <Place
              key={group.id}
              current={current}
              label={group.name}
              href={groupPath(group.id)}
              linked={currentLinks}
              dot={group.fresh && !current}
              pending={<PendingPlace here="group" groupId={group.id} />}
              shape="square"
              data={{
                'data-strip-group': group.id,
                ...(current ? { 'data-group-tab': '' } : {}),
              }}
            >
              <Monogram name={group.name} size="nav" photo={group.photo} />
            </Place>
          );
        })}
        <Link
          href="/group/new"
          aria-label="New group diary"
          data-strip-new
          // A group to be: the groups' rounded square, dashed (review).
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/40 text-white/80"
        >
          <Plus aria-hidden size={18} />
        </Link>
      </nav>
      {onDump ? <DumpButton onDump={onDump} /> : null}
      <button
        type="button"
        aria-label="Add new page"
        data-compose
        onClick={onCompose}
        className="text-main-900 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white"
      >
        <Pencil aria-hidden size={22} />
      </button>
    </div>
  );
}

/**
 * The photo dump's way in (H88): the gallery, several photos at once. Beside
 * compose and quieter than it, white at a quarter like a place on the strip.
 */
function DumpButton({ onDump }: { onDump: (files: FileList) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label="Photo dump"
        data-dump
        onClick={() => input.current?.click()}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/25 text-white"
      >
        <Images aria-hidden size={20} />
      </button>
      <input
        ref={input}
        type="file"
        // HEIC named outright: with only image/* an iPhone converts every
        // photo to JPEG before handing any over, and fifty of them keep the
        // gallery open for a long while. Decoded here instead (lib/heic).
        accept={DUMP_ACCEPT}
        multiple
        hidden
        data-dump-input
        onChange={(event) => {
          if (event.target.files?.length) onDump(event.target.files);
          event.target.value = '';
        }}
      />
    </>
  );
}

/** One place on the strip: a link there, or — where I am — a marker (H78g). */
function Place({
  current,
  label,
  href,
  linked = false,
  dot = false,
  pending,
  shape,
  data,
  children,
}: {
  current: boolean;
  label: string;
  href: string;
  /** Where I am, but below the place itself: still a link back to it. */
  linked?: boolean;
  dot?: boolean;
  /** Drawn inside the link, so it can read whether a tap on it is waiting. */
  pending?: ReactNode;
  /** A person is a circle, a group a rounded square (review). */
  shape: 'circle' | 'square';
  data: Record<string, string>;
  children: ReactNode;
}) {
  // On the strip the place I am in wears a white border (review: white on
  // the water, not ink); the rest are faded, the image only.
  const round = shape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const className = `relative flex shrink-0 ${round} ${current ? 'ring-[3px] ring-white' : ''}`;
  const body = (
    <>
      <span data-place-image className={`flex ${current ? '' : 'opacity-50'}`}>
        {children}
      </span>
      {dot ? <UnseenDot label="New here" /> : null}
    </>
  );
  if (current && !linked) {
    // Where I am, and nothing to do: not a button, not a tab stop, no hover
    // or press state. Its name read as the place, never as an action.
    return (
      <span aria-current="page" data-strip-current="" className={className} {...data}>
        {body}
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    // Never on sight (the storm), and never at the press: see GroundFoot.
    <Link
      href={href}
      prefetch={false}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      className={className}
      {...data}
    >
      {body}
      {pending}
    </Link>
  );
}
