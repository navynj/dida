#!/usr/bin/env node
// Moves the photos out of the buckets 0083 left behind: ripple-media into
// note-media, pool-photos into group-photos. Run it right after the deploy
// that carries 0083, after a backup (`pnpm backup` keeps both old buckets):
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
//     node --no-warnings=MODULE_TYPELESS_PACKAGE_JSON scripts/move-buckets.mjs [--apply]
//
// Without --apply it only counts. With it, every object a row still names
// (a note's photo and its copies, a group's photo) is copied into the new
// bucket under the same name, read back and compared byte for byte; only
// when every copy in a bucket checks out are the originals removed. An
// object no row names is not carried: a photo deleted on the new app before
// the move must not come back. It stays in the old bucket, which a later
// migration drops. Safe to run again: a copy already there and equal is kept.
//
// Prints counts and bytes, never a path or a user id.
import { createHash } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import { namedPaths, photoOf } from '../lib/media-sweep.ts';
import { createStorage, listAll } from '../lib/storage/backend.ts';

const MOVES = [
  { from: 'ripple-media', to: 'note-media', cacheControl: 365 * 24 * 60 * 60 },
  { from: 'pool-photos', to: 'group-photos', cacheControl: 86400 },
];
const apply = process.argv.includes('--apply');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    '✖ SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (values are never printed).',
  );
  process.exit(2);
}

const storage = createStorage({ supabaseUrl: url, serviceRoleKey: key });
const db = createClient(url, key, { auth: { persistSession: false } });
const named = await namedPaths(db);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

console.log(`Bucket move on ${new URL(url).hostname.split('.')[0]}${apply ? '' : ' (dry run)'}`);
let failedAny = false;
for (const { from, to, cacheControl } of MOVES) {
  const stored = await listAll(storage, from);
  const carried = stored.filter((o) => named[to].has(photoOf(o.path)));
  const left = stored.length - carried.length;
  const bytes = carried.reduce((sum, o) => sum + o.size, 0);
  if (!apply) {
    console.log(`  ${from} → ${to}: ${carried.length} to move (${bytes} B), ${left} no row names`);
    continue;
  }
  let copied = 0;
  let kept = 0;
  let failed = 0;
  for (const object of carried) {
    try {
      const bytesIn = await storage.get(from, object.path);
      const there = await storage.stat(to, object.path);
      if (there) {
        if (sha(await storage.get(to, object.path)) === sha(bytesIn)) {
          kept += 1;
          continue;
        }
      }
      await storage.put(to, object.path, bytesIn, {
        contentType: object.contentType ?? 'application/octet-stream',
        cacheControl,
        upsert: true,
      });
      if (sha(await storage.get(to, object.path)) !== sha(bytesIn)) throw new Error('mismatch');
      copied += 1;
    } catch {
      failed += 1;
    }
  }
  console.log(
    `  ${from} → ${to}: ${copied} copied, ${kept} already there, ${failed} failed, ${left} no row names`,
  );
  if (failed > 0) {
    failedAny = true;
    console.error(`  ✖ ${from}: nothing removed, because a copy failed. Run it again.`);
    continue;
  }
  await storage.remove(
    from,
    carried.map((o) => o.path),
  );
  console.log(`  ✓ ${from}: ${carried.length} original(s) removed`);
}
process.exit(failedAny ? 1 : 0);
