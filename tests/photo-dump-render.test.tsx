// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const dumps: unknown[][] = [];
vi.mock('@/features/photo-dump/actions', () => ({
  dropDump: (pages: unknown[]) => {
    dumps.push(pages);
    return Promise.resolve({ ok: true });
  },
}));
let sent = 0;
vi.mock('@/features/input-sheet/media-field', () => ({
  sendPhoto: () => Promise.resolve({ path: `me/photo-${sent++}.webp`, entry: { w: 4, h: 3 } }),
  uploadFailure: () => 'failed',
}));
const discarded: string[][] = [];
vi.mock('@/features/input-sheet/upload-actions', () => ({
  discardMediaUploads: (paths: string[]) => {
    discarded.push(paths);
    return Promise.resolve({ ok: true });
  },
}));
vi.mock('@/lib/compress-image', () => ({
  compressImage: (file: File) =>
    Promise.resolve({ full: { blob: file, size: { w: 4, h: 3 } }, display: null, thumb: null }),
}));

import { startDump } from '@/features/photo-dump/batch';
import { DumpSheet } from '@/features/photo-dump/dump-sheet';
import type { DumpHandoff } from '@/features/photo-dump/handoff';
import type { MyCategory } from '@/lib/queries/profile';

/** A JPEG carrying only a DateTimeOriginal (see photo-dump.test.ts). */
function jpeg(name: string, stamp: string): File {
  const u16 = (n: number): number[] => [n & 255, n >> 8];
  const u32 = (n: number): number[] => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
  const tiff = [0x49, 0x49, ...u16(42), ...u32(8)];
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0));
  tiff.push(...[...`${stamp}\0`].map((c) => c.charCodeAt(0)));
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = exif.length + 2;
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...exif, 0xff, 0xd9]);
  return new File([bytes], name, { type: 'image/jpeg' });
}

const categories = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Day', icon: '☀️' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Food', icon: '🍜' },
] as MyCategory[];

beforeAll(() => {
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = () => {};
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollTo = function () {};
});
afterEach(() => {
  cleanup();
  dumps.length = 0;
  discarded.length = 0;
});

function open(): { handoffs: DumpHandoff[]; onClose: ReturnType<typeof vi.fn> } {
  const batch = startDump([
    jpeg('a.jpg', '2026:12:10 18:00:00'),
    jpeg('b.jpg', '2026:12:08 09:00:00'),
    jpeg('c.jpg', '2026:12:10 07:30:00'),
  ])!;
  const handoffs: DumpHandoff[] = [];
  const onClose = vi.fn();
  render(
    <DumpSheet
      batch={batch}
      categories={categories}
      today="2026-12-18"
      timeZone="Asia/Seoul"
      onClose={onClose}
      onCommit={(h) => handoffs.push(h)}
    />,
  );
  return { handoffs, onClose };
}

describe('photo dump sheet', () => {
  it('uploads every day as its own page without a review', async () => {
    const { handoffs } = open();
    await screen.findByText(/3 photos · 2 pages/);
    expect(screen.getByText('Dec 8 (TUE)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Upload all 2' }));
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0].pages.map((p) => p.page.range?.end)).toEqual(['2026-12-08', '2026-12-10']);
    const result = await handoffs[0].commit();
    expect(result.ok).toBe(true);
    const [pages] = dumps as Array<Array<{ date: string; media: string[]; categoryId: null }>>;
    expect(pages.map((p) => [p.date, p.media.length, p.categoryId])).toEqual([
      ['2026-12-08', 1, null],
      ['2026-12-10', 2, null],
    ]);
  });

  it('reviews a page: its date, a category, a title, a photo taken off', async () => {
    const { handoffs } = open();
    await screen.findByText(/3 photos · 2 pages/);
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    const second = document.querySelector('[data-dump-day="2026-12-10"]')!;
    fireEvent.change(second.querySelector('input[type="date"]')!, {
      target: { value: '2026-12-11' },
    });
    fireEvent.click(second.querySelector(`[data-dump-category="${categories[1].id}"]`)!);
    fireEvent.change(second.querySelector('[data-dump-title]')!, { target: { value: 'Dinner' } });
    fireEvent.click(second.querySelectorAll('[data-dump-remove]')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Upload all 2' }));
    await handoffs[0].commit();
    const [pages] = dumps as Array<
      Array<{ date: string; title: string; media: string[]; categoryId: string }>
    >;
    expect(pages[1]).toMatchObject({
      date: '2026-12-11',
      title: 'Dinner',
      categoryId: categories[1].id,
    });
    expect(pages[1].media).toHaveLength(1);
  });

  it('asks before discarding, and closes on Discard', async () => {
    const { onClose } = open();
    await screen.findByText(/3 photos · 2 pages/);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => screen.getByText('Discard this dump?'));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalled();
  });
});
