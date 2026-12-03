// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({
  back: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/page/s1',
  useRouter: () => router,
}));

import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import { PageModal, useClosePage } from '@/features/page/page-modal';
import { SHEET_MAX_HEIGHT } from '@/features/page-sheet/sheet-frame';

/**
 * The page detail as a bottom sheet (review): the screen it opened over
 * stays; back, Escape, the dimmed screen and a delete close it; a direct
 * visit closes to its context. Focus is held inside and given back.
 */
function Inside() {
  const close = useClosePage();
  return (
    <div data-page-side>
      <button type="button">first</button>
      <input aria-label="note" />
      <button type="button" onClick={() => close?.()}>
        delete
      </button>
    </div>
  );
}

function sheet(closeTo: string | null) {
  return render(
    <InputSheetProvider>
      <button type="button" data-opener>
        opener
      </button>
      <PageModal closeTo={closeTo}>
        <Inside />
      </PageModal>
    </InputSheetProvider>,
  );
}

beforeEach(() => {
  Object.values(router).forEach((fn) => fn.mockReset());
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }),
  });
});
afterEach(() => {
  cleanup();
  // The exit copies a closed sheet leaves on the page while it animates out.
  document.body.querySelectorAll('[data-page-leaving]').forEach((ghost) => ghost.remove());
});

describe('the page sheet (review)', () => {
  it('opened in the app, closes back: by Escape, by the dimmed screen', async () => {
    const { container } = sheet(null);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1), { timeout: 3000 });
    cleanup();
    const again = sheet(null);
    fireEvent.click(again.container.querySelector('[data-sheet-scrim]')!);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(container).toBeTruthy();
  });

  it('visited directly, closes to its context instead of leaving the app', async () => {
    const { getByText } = sheet('/?top=s1');
    // A delete inside closes it, as any close does.
    fireEvent.click(getByText('delete'));
    await waitFor(
      () => expect(router.replace).toHaveBeenCalledWith('/?top=s1', { scroll: false }),
      {
        timeout: 3000,
      },
    );
    expect(router.back).not.toHaveBeenCalled();
  });

  it('leaves Escape to a field being written in', async () => {
    const { getByLabelText } = sheet(null);
    fireEvent.keyDown(getByLabelText('note'), { key: 'Escape' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(router.back).not.toHaveBeenCalled();
  });

  it('holds focus inside, and gives it back to what opened it', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const view = render(
      <InputSheetProvider>
        <PageModal closeTo={null}>
          <Inside />
        </PageModal>
      </InputSheetProvider>,
    );
    const dialog = view.container.querySelector('[data-page-sheet]')!;
    expect(dialog.contains(document.activeElement) || document.activeElement === dialog).toBe(true);
    // Tab past the last control comes round to the first.
    const buttons = dialog.querySelectorAll('button');
    (buttons[buttons.length - 1] as HTMLButtonElement).focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    act(() => {});
    expect(document.activeElement?.textContent).toBe('first');
    view.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('keeps the page behind from scrolling while open', () => {
    const view = sheet(null);
    expect(document.documentElement.style.overflow).toBe('hidden');
    view.unmount();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('fits its content on a phone under the 56px band; wide, a full-height panel from the right (H75); header pinned', () => {
    const { container } = sheet(null);
    const panel = container.querySelector('[data-page-sheet]')!;
    expect(panel.className).toContain(SHEET_MAX_HEIGHT);
    expect(SHEET_MAX_HEIGHT).toMatch(/56px/);
    // On a phone a fixed height would make short content a tall sheet.
    expect(panel.className.split(' ').some((c) => c.startsWith('h-['))).toBe(false);
    // Wide: the screen's full height at the right edge, about 600px across,
    // square-cornered, the calendar still in view (H75).
    expect(panel.className).toContain('lg:h-full');
    expect(panel.className).toContain('lg:w-[clamp(520px,46vw,640px)]');
    expect(panel.className).toContain('lg:rounded-none');
    expect(panel.className).not.toContain('lg:rounded-l-');
    expect(container.querySelector('[data-page-modal]')!.className).toContain('lg:items-end');
    expect(panel.className).toContain('rounded-t-[32px]');
    const body = container.querySelector('[data-sheet-body]')!;
    expect(body.className).toContain('overflow-y-auto');
    // The header scrolls away; only the page's own bar and tabs pin (H75).
    expect(body.className).not.toContain('sticky');
    expect(container.querySelector('[data-sheet-handle]')).not.toBeNull();
  });
});

describe('deleting from inside the sheet (review)', () => {
  function Deleting({ gone }: { gone: boolean }) {
    return (
      <InputSheetProvider>
        <PageModal closeTo={null}>{gone ? <p>This page is gone.</p> : <Inside />}</PageModal>
      </InputSheetProvider>
    );
  }

  it('keeps showing the page while it closes, though the route re-reads it as gone', async () => {
    const view = render(<Deleting gone={false} />);
    fireEvent.click(view.getByText('delete'));
    // The delete's re-read lands while the sheet is still on its way out.
    view.rerender(<Deleting gone />);
    expect(view.queryByText('This page is gone.')).toBeNull();
    expect(view.getByText('first')).toBeTruthy();
    await waitFor(() => expect(router.back).toHaveBeenCalled(), { timeout: 3000 });
  });
});
