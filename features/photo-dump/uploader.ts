'use client';

import { compressImage } from '@/lib/compress-image';
import type { MediaMetaEntry } from '@/lib/note-media';
import { reportFailure } from '@/lib/report-failure';
import { discardMediaUploads } from '@/features/input-sheet/upload-actions';
import { sendPhoto, uploadFailure } from '@/features/input-sheet/media-field';

/** Photos made ready and sent at once: two keep the phone busy without starving it. */
const AT_ONCE = 2;

export type PhotoState =
  | { status: 'waiting' }
  | { status: 'sending' }
  | { status: 'up'; path: string; entry: MediaMetaEntry }
  | { status: 'failed'; reason: string };

/**
 * The dump's photos going up (H88), from the moment they are picked: the
 * review and *Upload all* both find them on the way, so neither waits for
 * the whole batch to start. Plain state outside React, because a committed
 * dump keeps uploading after its sheet has closed; a dump closed without
 * committing removes what it sent.
 */
export class DumpUploader {
  private readonly states = new Map<string, PhotoState>();
  private readonly listeners = new Set<() => void>();
  private readonly queue: Array<[string, File]>;
  private readonly done: Promise<void>;
  /** Taken off in the review: removed once up, never handed over. */
  private readonly dropped = new Set<string>();
  private closed = false;
  /** Each photo's preview, from its smallest copy once made ready: never the original. */
  private readonly previews = new Map<string, string>();
  /** Bumped on every change, for React to read the store by. */
  version = 0;

  constructor(files: Array<[string, File]>) {
    this.queue = [...files];
    files.forEach(([key]) => this.states.set(key, { status: 'waiting' }));
    this.done = Promise.all(
      Array.from({ length: Math.min(AT_ONCE, files.length) }, () => this.work()),
    ).then(() => undefined);
  }

  state(key: string): PhotoState {
    return this.states.get(key) ?? { status: 'failed', reason: 'it was not picked.' };
  }

  /** The photo's small preview, once made ready; none before. */
  preview(key: string): string | null {
    return this.previews.get(key) ?? null;
  }

  /** The previews let go, once the sheet is gone. */
  release(): void {
    this.previews.forEach((url) => URL.revokeObjectURL(url));
    this.previews.clear();
  }

  /** How many of these are up. */
  upCount(keys: string[]): number {
    return keys.filter((k) => this.state(k).status === 'up').length;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Every photo up or refused. */
  settled(): Promise<void> {
    return this.done;
  }

  /** A photo taken off the dump: removed now if it is up, else once it is. */
  drop(key: string): void {
    this.dropped.add(key);
    const state = this.state(key);
    if (state.status === 'up') void discardMediaUploads([state.path]);
  }

  /** The dump closed without committing: everything it sent goes. */
  discard(): void {
    this.closed = true;
    this.queue.length = 0;
    const paths = [...this.states.values()].flatMap((s) => (s.status === 'up' ? [s.path] : []));
    if (paths.length > 0) void discardMediaUploads(paths);
  }

  private set(key: string, state: PhotoState): void {
    this.states.set(key, state);
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  private async work(): Promise<void> {
    for (let next = this.queue.shift(); next; next = this.queue.shift()) {
      const [key, file] = next;
      if (this.dropped.has(key)) continue;
      this.set(key, { status: 'sending' });
      try {
        const ready = await compressImage(file);
        if ('refused' in ready) {
          reportFailure('upload', ready.refused);
          this.set(key, { status: 'failed', reason: ready.refused });
          continue;
        }
        // Shown as soon as it is ready, before it is sent: the thumbnail, not
        // the 12MP original, so fifty photos never decode at full size.
        const small = ready.thumb ?? ready.display ?? ready.full;
        this.previews.set(key, URL.createObjectURL(small.blob));
        this.version += 1;
        this.listeners.forEach((listener) => listener());
        const sent = await sendPhoto(ready);
        if ('error' in sent) {
          reportFailure('upload', sent.error);
          this.set(key, { status: 'failed', reason: uploadFailure(sent.error) });
          continue;
        }
        // Closed or taken off while it was going up: it goes again at once.
        if (this.closed || this.dropped.has(key)) {
          void discardMediaUploads([sent.path]);
          this.set(key, { status: 'failed', reason: 'it was taken off.' });
          continue;
        }
        this.set(key, { status: 'up', path: sent.path, entry: sent.entry });
      } catch (thrown) {
        reportFailure('upload', thrown);
        this.set(key, {
          status: 'failed',
          reason: thrown instanceof Error ? uploadFailure(thrown) : 'it would not upload.',
        });
      }
    }
  }
}
