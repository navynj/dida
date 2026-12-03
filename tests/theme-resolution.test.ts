import { describe, expect, it } from 'vitest';

import { DEFAULT_THEME, resolveTheme } from '@/lib/theme';

/**
 * The five sources (0059), every combination of each present or absent: my
 * colour here, my apply-everywhere colour, the group's, my Home colour, the
 * app's (always there). In a group the first present wins in that order.
 */
describe('which colour a place wears (0059)', () => {
  const flags = [false, true];
  for (const mineHere of flags)
    for (const everywhere of flags)
      for (const groupSet of flags)
        for (const homeSet of flags)
          for (const inGroup of flags) {
            const name = `here ${mineHere}, everywhere ${everywhere}, group ${groupSet}, home ${homeSet}, in a group ${inGroup}`;
            it(name, () => {
              const mine = {
                home: homeSet ? ('green' as const) : undefined,
                mode: 'light' as const,
                everywhere,
              };
              const place = inGroup
                ? {
                    mine: mineHere ? ('pink' as const) : null,
                    group: groupSet ? ('mint' as const) : null,
                  }
                : null;
              const expected = inGroup
                ? mineHere
                  ? 'pink'
                  : everywhere && homeSet
                    ? 'green'
                    : groupSet
                      ? 'mint'
                      : homeSet
                        ? 'green'
                        : DEFAULT_THEME.color
                : homeSet
                  ? 'green'
                  : DEFAULT_THEME.color;
              expect(resolveTheme(mine, place)).toEqual({ color: expected, mode: 'light' });
            });
          }

  it('wears the mode chosen with the colour that wins, else my Home mode (0062)', () => {
    const mine = { home: 'green' as const, mode: 'dark' as const, everywhere: false };
    const place = {
      mine: 'pink' as const,
      group: 'mint' as const,
      mineMode: 'light' as const,
      groupMode: 'pastel' as const,
    };
    expect(resolveTheme(mine, place)).toEqual({ color: 'pink', mode: 'light' });
    expect(resolveTheme(mine, { ...place, mineMode: null })).toEqual({
      color: 'pink',
      mode: 'dark',
    });
    expect(resolveTheme(mine, { ...place, mine: null })).toEqual({ color: 'mint', mode: 'pastel' });
    // My colour here off: its mode is not worn with the group's colour.
    expect(resolveTheme(mine, { ...place, mine: null, groupMode: null })).toEqual({
      color: 'mint',
      mode: 'dark',
    });
    // Everywhere: my Home colour with my Home mode, over the group's.
    expect(resolveTheme({ ...mine, everywhere: true }, { ...place, mine: null })).toEqual({
      color: 'green',
      mode: 'dark',
    });
    // No group colour: a stray group mode is never worn.
    expect(resolveTheme(mine, { mine: null, group: null, groupMode: 'pastel' })).toEqual({
      color: 'green',
      mode: 'dark',
    });
    // On Home, the group's modes are nowhere.
    expect(resolveTheme(mine, null)).toEqual({ color: 'green', mode: 'dark' });
  });

  it('says the app’s colour and mode with nothing set', () => {
    expect(resolveTheme(null, null)).toEqual(DEFAULT_THEME);
  });
});
