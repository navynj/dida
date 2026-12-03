// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/group/new',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, back: () => {} }),
}));
vi.mock('@/features/group/actions', () => ({}));
vi.mock('@/features/categories/actions', () => ({}));

import { CreateFlow } from '@/features/group/create-flow';
import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import { JoinFlow } from '@/features/group/join-flow';

/**
 * Every word on screen is English (H23). The mockups carry Korean copy as
 * layout reference only; none of it may reach the UI. Two nets: every
 * source file that can render, and the group screens as rendered.
 */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

afterEach(cleanup);

describe('no Korean in the UI (H23)', () => {
  it('appears in no source that renders', () => {
    const offenders = ['app', 'features', 'components', 'lib']
      .flatMap(sources)
      .filter((path) => HANGUL.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('appears on no rendered group screen', () => {
    const create = render(<CreateFlow />);
    expect(create.container.textContent).not.toMatch(HANGUL);
    // The kind is no longer asked (2026-10-23).
    expect(create.container.textContent).not.toMatch(/What kind of Group/);
    expect(create.container.querySelector('[data-group-kind]')).toBeNull();
    cleanup();
    const join = render(
      <InputSheetProvider>
        <JoinFlow
          token="t"
          groupName="Our Group"
          members={[
            { name: 'Yoonji Lee', photo: 'https://x/y.jpg' },
            { name: 'Mina', photo: null },
          ]}
          myName="Yoonji"
        />
      </InputSheetProvider>,
    );
    expect(join.container.textContent).not.toMatch(HANGUL);
  });
});
