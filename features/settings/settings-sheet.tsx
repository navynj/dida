'use client';

import type { ReactNode } from 'react';

import { DidaMark } from '@/components/ui/dida-mark';
import { UnderlineTabs } from '@/components/ui/underline-tabs';
import { PageModal } from '@/features/page/page-modal';
import { clearMediaUrls } from '@/lib/media-url-cache';

import { useSettings } from './use-settings';

export type SettingsTab = { key: string; label: string; render: () => ReactNode };

/**
 * Settings (0059), a bottom sheet over the place it is opened from, as a
 * page's detail is (its size, its drag, back to close): Home's tabs, Home
 * and Theme; a group's, Group, Theme and Advanced. Its heading and tabs stay
 * pinned; a tab draws at once from what the place already holds. A small
 * "Log out" sits at the heading's right end, the same on Home and a group.
 */
export function SettingsSheet({ title, tabs }: { title: string; tabs: SettingsTab[] }) {
  const { tab, select, close } = useSettings();
  if (!tab) return null;
  const current = tabs.find((t) => t.key === tab) ?? tabs[0];
  return (
    <PageModal closeTo={null} onLeave={close} fit>
      <div
        data-page-side
        data-settings-sheet={current.key}
        // Its heading and tabs pinned over what scrolls beneath.
        className="sticky top-0 z-10 flex flex-col gap-3 bg-white pt-2 pb-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-main-900 text-2xl font-semibold">{title}</h2>
          {/* A plain form post: the route signs out and sends me to sign in.
              The photo URLs this browser kept go first (lib/media-url-cache). */}
          <form action="/auth/sign-out" method="post" onSubmit={clearMediaUrls}>
            <button
              type="submit"
              data-sign-out
              className="px-1 py-1 text-xs font-medium text-gray-500"
            >
              Log out
            </button>
          </form>
        </div>
        <UnderlineTabs
          tabs={tabs}
          current={current.key}
          onSelect={select}
          label="Settings"
          data="settings-tab"
        />
      </div>
      <div role="tabpanel" data-settings-panel={current.key} className="flex flex-col pb-10">
        {current.render()}
        {/* Whose app this is, quietly, at the foot (H78): the light mark and the name. */}
        <p data-settings-app className="mt-12 flex items-center gap-2 text-xs text-gray-500">
          <DidaMark height={16} />
          Dida
        </p>
      </div>
    </PageModal>
  );
}
