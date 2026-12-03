import type { Database } from '@/lib/database.types';

type NoteMode = Database['public']['Enums']['note_mode'];

/**
 * The seed every new profile starts with (E1: presets declare a culture, not
 * just a taxonomy). Five categories in the record-type register (H20i): what a
 * fragment is about, never what activity it measures — which is why there is
 * no Focus. Music folded into Media, which covers what is listened to as well
 * as watched, read and played (review, 2026-10-23). Day is the residual category an
 * uncategorised drop falls into; SPEC 4 keeps it out of group mappings by
 * default for the same reason.
 *
 * Preset constant and seed only: existing accounts are untouched, and a category
 * with records refuses deletion (H19), so an old category retires by hand in-app.
 */
export const PRESET_CATEGORIES: ReadonlyArray<{
  name: string;
  icon: string;
  default_mode: NoteMode;
}> = [
  { name: 'Place', icon: '📍', default_mode: 'drop' },
  { name: 'Mood', icon: '🌤️', default_mode: 'drop' },
  { name: 'Media', icon: '🎬', default_mode: 'drop' },
  { name: 'Food', icon: '🍽️', default_mode: 'drop' },
  { name: 'Day', icon: '🖋', default_mode: 'drop' },
];

/** The category an uncategorised fragment falls into (H20i, D9). */
export const RESIDUAL_CATEGORY = 'Day';
