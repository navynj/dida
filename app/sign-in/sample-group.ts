import { WELCOME_PAGE } from '@/features/auth/welcome-page';
import type { SampleCategory, SamplePage } from '@/features/auth/group-block';

/**
 * The sign-in screen's group: four categories and a few pages on them, drawn by
 * the grid Home uses. Static, never fetched: a picture of where records
 * gather, not anyone's records. Days are fixed, so the server and the
 * browser draw the same rows.
 */
export const SAMPLE_CATEGORIES: SampleCategory[] = [
  { id: 'day', name: 'Day', icon: '☀️' },
  { id: 'food', name: 'Food', icon: '🍽️' },
  { id: 'place', name: 'Place', icon: '📍' },
  { id: 'music', name: 'Music', icon: '🎧' },
];

/**
 * Newest first. Short titles: a category on a phone here is about 64px wide.
 * The three label styles each show: two grouped (filled), one outlined by
 * hand (Walk, H78z), the rest one's own (no fill); one carries the shell
 * photo every new account's first page has (H58). The board has no
 * frame (H78w), so nothing may run past it: a label hangs from its category's
 * line one category wide, so the last category's is its words alone (Mix, inline),
 * never a fill, which would run half a category past the edge.
 */
export const SAMPLE_PAGES: SamplePage[] = [
  { id: 'sample-1', title: 'Sunrise', category: 'day', day: '2026-10-12', inline: true },
  { id: 'sample-2', title: 'Steak', category: 'food', day: '2026-10-12', together: true },
  {
    id: 'sample-3',
    title: 'Shell',
    category: 'place',
    day: '2026-10-11',
    photo: WELCOME_PAGE.photo,
  },
  { id: 'sample-4', title: 'Mix', category: 'music', day: '2026-10-11', inline: true },
  { id: 'sample-5', title: 'Walk', category: 'day', day: '2026-10-10', outline: true },
  {
    id: 'sample-6',
    title: 'Brunch',
    category: 'food',
    day: '2026-10-10',
    together: true,
    // Tucked behind Walk, as a person can move and layer a piece (H78z).
    piece: { x: -0.4, y: -0.6, layer: -1 },
  },
];
