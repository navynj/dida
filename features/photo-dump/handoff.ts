'use client';

import { summarizePage, type PageSummary } from '@/features/page/summary';
import type { IsoDate } from '@/lib/time';
import type { MediaMeta } from '@/lib/note-media';
import type { ShareDraft } from '@/features/group/share-draft';

import { dropDump, dropGroupDump, type DumpPage, type DumpResult } from './actions';
import type { DumpUploader } from './uploader';

/** One page of the dump as the review leaves it. */
export type DayDraft = {
  key: string;
  date: IsoDate;
  photos: string[];
  title: string;
  body: string;
  categoryId: string | null;
  /** Where it is shared (H75): from Home, the groups turned on, each on a category. */
  share: ShareDraft;
};

/** The dump handed over: the pages as the ground seats them at once, and the commit behind them. */
export type DumpHandoff = {
  /** `categoryId`: the page's category (from a group, its group category). */
  pages: Array<{ page: PageSummary; note: string | null; categoryId: string | null }>;
  /** `skipped`: photos that would not go up, left out of pages that still landed. */
  commit: () => Promise<DumpResult & { skipped?: number }>;
};

/** A page that would hold something: a photo, a title or words. */
export function hasContent(day: DayDraft): boolean {
  return day.photos.length > 0 || day.title.trim().length > 0 || day.body.trim().length > 0;
}

/**
 * The dump as the ground should show it before the server has it (CLAUDE.md,
 * the principle), each page under the id the commit gives it; and the commit,
 * which waits for the photos still going up and sends every page in one
 * action. Photos that would not go up are left out; a page left with
 * nothing is left out too.
 */
export function dumpHandoff(
  days: DayDraft[],
  uploader: DumpUploader,
  {
    today,
    timeZone,
    groupId = null,
  }: {
    today: IsoDate;
    timeZone: string;
    /** From a group's ground: every page my record there, `categoryId` its group category. */
    groupId?: string | null;
  },
): DumpHandoff {
  const now = new Date();
  const drafts = days.filter(hasContent).map((day) => ({ ...day, id: crypto.randomUUID() }));
  const pages = drafts.map((day) => {
    const body = day.body.trim();
    const page = summarizePage(
      {
        id: day.id,
        owner_id: '',
        title: day.title.trim(),
        declared_start: day.date,
        declared_end: null,
        // A group record has no category of mine; its group category is the placement's.
        declared_category_id: groupId ? null : day.categoryId,
        icon: null,
        session_id: null,
        pinned_at: null,
        group_id: null,
        group_category_id: null,
        own_group_id: groupId,
        created_by: null,
        joint_invite_all: false,
        is_welcome: false,
        description: null,
        type: 'free',
        prompt: null,
        ends_at: null,
        created_at: now.toISOString(),
        written_on: today,
      },
      day.photos.length > 0 || body
        ? [
            {
              id: `${day.id}-first`,
              body: body || null,
              occurred_on: null,
              occurred_time: null,
              created_at: now.toISOString(),
            },
          ]
        : [],
      timeZone,
      now,
    );
    return { page, note: body || null, categoryId: day.categoryId };
  });

  const commit = async (): Promise<DumpResult & { skipped?: number }> => {
    await uploader.settled();
    let skipped = 0;
    const sent: DumpPage[] = drafts.flatMap((day) => {
      const media: string[] = [];
      const mediaMeta: MediaMeta = {};
      day.photos.forEach((key) => {
        const state = uploader.state(key);
        if (state.status !== 'up') {
          skipped += 1;
          return;
        }
        media.push(state.path);
        mediaMeta[state.path] = state.entry;
      });
      const title = day.title.trim();
      const body = day.body.trim();
      if (media.length === 0 && !title && !body) return [];
      return [
        {
          id: day.id,
          title,
          body,
          date: day.date,
          categoryId: day.categoryId,
          media,
          mediaMeta,
          share: day.share.picks.map(({ groupId, groupCategoryId }) => ({
            groupId,
            groupCategoryId,
          })),
        },
      ];
    });
    if (sent.length === 0) {
      uploader.discard();
      return { ok: false, message: 'None of those photos would upload. Try again.' };
    }
    const result = groupId
      ? await dropGroupDump(
          groupId,
          sent.map((page) => ({
            id: page.id,
            title: page.title,
            body: page.body,
            date: page.date,
            media: page.media,
            mediaMeta: page.mediaMeta,
            groupCategoryId: page.categoryId!,
          })),
        )
      : await dropDump(sent);
    // Refused past the pages (not shared), the photos are theirs now: kept.
    if (!result.ok && !result.landed) {
      uploader.discard();
      return result;
    }
    return skipped > 0 ? { ok: true, skipped } : result;
  };

  return { pages, commit };
}
