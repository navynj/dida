import {
  BoardLayout,
  drawnLayout,
  type BoardLayoutJson,
} from '@/features/month-board/board-layout';
import type { DuringClient } from '@/lib/queries/profile';

/** Which view a layout is for (0045): each keeps its own values. */
export type BoardView = 'calendar' | 'category' | 'members';

/** A row's layout, read through the shape the database holds it to; anything else is no layout. */
function parsed(raw: unknown): BoardLayoutJson | null {
  const result = BoardLayout.safeParse(raw);
  // Videos drawn as photos (part 5).
  return result.success ? drawnLayout(result.data) : null;
}

/**
 * A group's layouts, by page (0025): every one its current members set,
 * as RLS lets me read them.
 */
export async function getGroupLayouts(
  supabase: DuringClient,
  groupId: string,
  view: BoardView = 'calendar',
): Promise<Record<string, BoardLayoutJson>> {
  const { data, error } = await supabase
    .from('board_layouts')
    .select('page_id, layout')
    .eq('scope', 'group')
    .eq('group_id', groupId)
    .eq('view', view);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).flatMap((row) => {
      const layout = parsed(row.layout);
      return layout ? [[row.page_id, layout]] : [];
    }),
  );
}

/**
 * Home's layouts (0025): my own Home layouts, by page, and the group
 * layouts of the joint pages on my Home, by page — the group's, while
 * I have no Home layout of my own for it.
 */
export async function getHomeLayouts(
  supabase: DuringClient,
  me: string,
  joints: { pageId: string; groupId: string }[],
  view: BoardView = 'calendar',
): Promise<{ home: Record<string, BoardLayoutJson>; group: Record<string, BoardLayoutJson> }> {
  const [mine, grouped] = await Promise.all([
    supabase
      .from('board_layouts')
      .select('page_id, layout')
      .eq('scope', 'home')
      .eq('user_id', me)
      .eq('view', view),
    joints.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from('board_layouts')
          .select('page_id, group_id, layout')
          .eq('scope', 'group')
          .eq('view', view)
          .in(
            'page_id',
            joints.map((j) => j.pageId),
          ),
  ]);
  if (mine.error) throw mine.error;
  if (grouped.error) throw grouped.error;
  const groupOf = new Map(joints.map((j) => [j.pageId, j.groupId]));
  const home: Record<string, BoardLayoutJson> = {};
  for (const row of mine.data ?? []) {
    const layout = parsed(row.layout);
    if (layout) home[row.page_id] = layout;
  }
  const group: Record<string, BoardLayoutJson> = {};
  for (const row of (grouped.data ?? []) as {
    page_id: string;
    group_id: string | null;
    layout: unknown;
  }[]) {
    // Only the joint page's own group: the group it belongs to.
    if (row.group_id !== groupOf.get(row.page_id)) continue;
    const layout = parsed(row.layout);
    if (layout) group[row.page_id] = layout;
  }
  return { home, group };
}
