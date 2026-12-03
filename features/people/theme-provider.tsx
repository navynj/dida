'use client';

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  DEFAULT_THEME,
  resolveTheme,
  themeHex,
  type MyTheme,
  type GroupColors,
  type Theme,
  type ThemeColor,
  type ThemeMode,
} from '@/lib/theme';

import { saveTheme, setMyGroupTheme, setGroupTheme } from './actions';

/** The group I am in now, and its two colours (0059); null on Home. */
type Place = { groupId: string; colors: GroupColors } | null;

type ThemeApi = {
  /** What this place wears: resolved from mine and the group's (lib/theme.ts). */
  theme: Theme;
  /** The colour's hex, for what is computed rather than styled (the stack's depth tint). */
  hex: string;
  /** My own settings: Home colour, mode, everywhere. */
  mine: MyTheme;
  place: Place;
  /** Each applies at once, saves behind it, and takes it back with a reason when refused. */
  chooseHome: (color: ThemeColor, everywhere: boolean) => Promise<string | null>;
  chooseMode: (mode: ThemeMode) => Promise<string | null>;
  /** A colour and its mode, one choice (0062); a cleared colour takes its mode with it. */
  chooseGroupColor: (color: ThemeColor | null, mode: ThemeMode | null) => Promise<string | null>;
  chooseMyGroupColor: (color: ThemeColor | null, mode: ThemeMode | null) => Promise<string | null>;
  /** A group's screen, arriving and leaving: its colours worn while there. */
  enter: (groupId: string, colors: GroupColors) => void;
  leave: (groupId: string) => void;
};

const MINE: MyTheme = { home: DEFAULT_THEME.color, mode: DEFAULT_THEME.mode, everywhere: false };
const nothing = async (): Promise<string | null> => null;

const ThemeContext = createContext<ThemeApi>({
  theme: DEFAULT_THEME,
  hex: themeHex(DEFAULT_THEME.color),
  mine: MINE,
  place: null,
  chooseHome: nothing,
  chooseMode: nothing,
  chooseGroupColor: nothing,
  chooseMyGroupColor: nothing,
  enter: () => {},
  leave: () => {},
});

/**
 * Where the theme is worn: on <html> alone, so pages, sheets and portals all
 * read it, and nothing below can hold an older colour (a group's screen once
 * kept the colour it was drawn with, and light and pastel read it there).
 */
function wear(theme: Theme): void {
  document.documentElement.dataset.theme = theme.color;
  document.documentElement.dataset.mode = theme.mode;
}

/**
 * My theme (0032, H26; 0059): read on the server and worn on <html> from the
 * first paint as Home's; in a group, that group's resolution (my colour
 * there, my everywhere colour, the group's, my Home colour) while I am in
 * it. A change shows the moment it is chosen (CLAUDE.md, the principle).
 */
export function ThemeProvider({ initial, children }: { initial: MyTheme; children: ReactNode }) {
  const [mine, setMine] = useState(initial);
  const [place, setPlace] = useState<Place>(null);
  const theme = resolveTheme(mine, place?.colors ?? null);
  // Before the paint: arriving in a group never shows Home's colour first.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => wear(theme), [theme.color, theme.mode]);

  const saveMine = useCallback(
    async (next: MyTheme): Promise<string | null> => {
      const before = mine;
      setMine(next);
      const saved = await saveTheme(next);
      if (saved.ok) return null;
      setMine(before);
      return saved.message;
    },
    [mine],
  );
  const savePlace = useCallback(
    async (
      key: 'group' | 'mine',
      color: ThemeColor | null,
      mode: ThemeMode | null,
      action: (
        groupId: string,
        color: ThemeColor | null,
        mode: ThemeMode | null,
      ) => Promise<{ ok: boolean; message?: string }>,
    ): Promise<string | null> => {
      if (!place) return null;
      const before = place;
      const kept = color ? mode : null;
      setPlace({
        ...place,
        colors: { ...place.colors, [key]: color, [`${key}Mode`]: kept },
      });
      const saved = await action(place.groupId, color, kept);
      if (saved.ok) return null;
      setPlace(before);
      return saved.message ?? 'That colour could not be saved.';
    },
    [place],
  );

  const api = useMemo<ThemeApi>(
    () => ({
      theme,
      hex: themeHex(theme.color, theme.mode),
      mine,
      place,
      chooseHome: (home, everywhere) => saveMine({ ...mine, home, everywhere }),
      chooseMode: (mode) => saveMine({ ...mine, mode }),
      chooseGroupColor: (color, mode) => savePlace('group', color, mode, setGroupTheme),
      chooseMyGroupColor: (color, mode) => savePlace('mine', color, mode, setMyGroupTheme),
      enter: (groupId, colors) => setPlace({ groupId, colors }),
      leave: (groupId) => setPlace((now) => (now?.groupId === groupId ? null : now)),
    }),
    [theme, mine, place, saveMine, savePlace],
  );
  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeApi {
  return useContext(ThemeContext);
}

/**
 * In a group (0059): wears its colours while its screen is shown, and hands
 * the theme back to Home's on leaving. Entered before the paint, so a
 * visit from inside the app never shows Home's colour first; a page loaded
 * here is worn by the server's own line on <html> (`wornHere`).
 */
export function PlaceTheme({ groupId, colors }: { groupId: string; colors: GroupColors }) {
  const { enter, leave } = useTheme();
  useLayoutEffect(() => {
    enter(groupId, colors);
    return () => leave(groupId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, colors.group, colors.mine, colors.groupMode, colors.mineMode]);
  return null;
}
