'use client';

import { usePeople } from '@/features/people/people-provider';

import type { GroupScope } from './compose-scope';
import { Switch } from './switch';
import {
  landingHint,
  resolvePick,
  toggleEveryone,
  toggleFace,
  type GroupPick,
  type Together,
} from './group-pick';
import { WithFace } from './with-face';

export type { GroupPick } from './group-pick';

/**
 * Composing from a group (review, 0033): this group's category chips, the one
 * filled element; under them, **Together** — a "With" line with Everyone
 * and its switch at the right (the primary colour when on), then the other
 * members' faces, the only round items — and one
 * line saying what Drop makes: "Yours · in <Group>", "Together with
 * everyone", or "Together with Mina, Jae". There is no audience here: what
 * is written in a group is in that group.
 */
export function GroupCategoryPicker({
  scope,
  pick,
  onPick,
  together,
  onTogether,
  fixed = [],
  fixedEveryone = false,
  togetherLocked = null,
  withTogether = true,
  categories = true,
}: {
  scope: GroupScope;
  pick: GroupPick;
  onPick: (pick: GroupPick) => void;
  /** Everyone and the faces picked, me never among them. */
  together: Together;
  onTogether: (together: Together) => void;
  /** Editing a joint record: already together, shown picked and kept (nobody is taken off). */
  fixed?: string[];
  fixedEveryone?: boolean;
  /** Why Together cannot change, shown in the hint's place. */
  togetherLocked?: string | null;
  /**
   * Editing my own record: no With at all — it never converts my record
   * (Yoonji, in the session; H45 retires conversion).
   */
  withTogether?: boolean;
  /** The category chips; off where the composer's category row already shows them (H80). */
  categories?: boolean;
}) {
  const { me } = usePeople();
  const others = scope.members.filter((m) => m.id !== me);
  const otherIds = others.map((m) => m.id);
  const everyone = fixedEveryone || together.everyone;
  const picked = everyone ? otherIds : [...new Set([...fixed, ...together.picked])];
  const names = others.filter((m) => picked.includes(m.id)).map((m) => m.name);
  const change = (next: Together): void => {
    onTogether(next);
    if (pick) onPick(resolvePick(pick.groupCategoryId, [...fixed, ...next.picked], next.everyone));
  };

  return (
    <div data-group-category-picker className="flex flex-col gap-3">
      {categories ? (
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {scope.categories.map((category) => {
            const selected = pick?.groupCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={selected}
                data-pick-group-category={category.id}
                onClick={() => onPick(selected ? null : resolvePick(category.id, picked, everyone))}
                className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${
                  // Selection is ink (H20f); the chips are the one fill here.
                  selected ? 'bg-ink text-white' : 'text-ink border border-gray-200'
                }`}
              >
                {category.icon ? `${category.icon} ` : ''}
                {category.name}
              </button>
            );
          })}
        </div>
      ) : null}
      {/* Even alone in a group, Everyone is a choice (Yoonji, in the session). */}
      {withTogether ? (
        <div data-together className="flex flex-col gap-2">
          <span className="flex items-center justify-between gap-3 text-xs text-gray-500">
            With
            <label data-together-everyone className="flex items-center gap-2">
              <span className={everyone ? 'text-main-900 font-semibold' : ''}>@everyone</span>
              <Switch
                on={everyone}
                label="@everyone"
                size="sm"
                disabled={fixedEveryone || togetherLocked !== null}
                onChange={() => change(toggleEveryone(together, otherIds))}
              />
            </label>
          </span>
          {others.length > 0 ? (
            <div className="no-scrollbar flex gap-3 overflow-x-auto">
              {others.map((member) => {
                const on = picked.includes(member.id);
                const kept = fixedEveryone || fixed.includes(member.id);
                return (
                  <WithFace
                    key={member.id}
                    id={member.id}
                    name={member.name}
                    initials={member.initials}
                    on={on}
                    disabled={kept || togetherLocked !== null}
                    onToggle={() => change(toggleFace(together, member.id, otherIds))}
                    data="together"
                  />
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
      <span data-landing-hint className="min-w-0 truncate text-xs text-gray-500">
        {togetherLocked ?? (pick ? landingHint(scope.groupName, names, everyone) : null)}
      </span>
    </div>
  );
}
