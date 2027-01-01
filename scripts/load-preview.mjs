#!/usr/bin/env node
// Fills an empty preview database (a Supabase branch) from a production
// backup: accounts, the app's rows, its grants, then the photos. Production
// is only ever read, by the backup itself. Steps: _docs/DEPLOY.md, "The
// preview database".
//
//   node --env-file=.env.preview --no-warnings=MODULE_TYPELESS_PACKAGE_JSON \
//     scripts/load-preview.mjs <folder a plain backup was written to>
//
// Reads PREVIEW_DB_URL (Connect → Session pooler), PREVIEW_SUPABASE_URL and
// PREVIEW_SERVICE_ROLE_KEY. Refuses the production project, and any database
// that already has an account in it. Prints counts, never a row or a key.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { loadSql, previewRef } from './preview-data.mjs';

function stop(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

const folder = resolve(process.argv[2] ?? stop('usage: load-preview.mjs <backup folder>'));
const databaseUrl = process.env.PREVIEW_DB_URL;
const apiUrl = process.env.PREVIEW_SUPABASE_URL;
const serviceKey = process.env.PREVIEW_SERVICE_ROLE_KEY;
if (!databaseUrl || !apiUrl || !serviceKey) {
  stop('PREVIEW_DB_URL, PREVIEW_SUPABASE_URL and PREVIEW_SERVICE_ROLE_KEY must be set.');
}

const linkFile = 'supabase/.temp/project-ref';
const linkedRef = existsSync(linkFile) ? readFileSync(linkFile, 'utf8').trim() : undefined;
let ref;
try {
  ref = previewRef({ databaseUrl, apiUrl, linkedRef });
} catch (error) {
  stop(`${error.message}. Nothing was written.`);
}

const stamp = readdirSync(folder)
  .filter((name) => /^\d{8}-\d{6}\.sql$/.test(name))
  .sort()
  .at(-1)
  ?.replace(/\.sql$/, '');
if (!stamp) stop(`No plain backup (<stamp>.sql) in ${folder}.`);
const storage = join(folder, stamp, 'storage');
const manifest = JSON.parse(readFileSync(join(storage, 'manifest.json'), 'utf8'));
const { sql, tables } = loadSql(readFileSync(join(folder, `${stamp}.sql`), 'utf8'));

console.log(`Backup ${stamp}: ${tables.length} tables, ${manifest.objects} stored objects`);
console.log(`  into the preview project ${ref}`);
const ask = createInterface({ input: process.stdin, output: process.stdout });
const typed = (await ask.question(`Type the project ref (${ref}) to go ahead: `)).trim();
ask.close();
if (typed !== ref) stop('Not confirmed; nothing was written.');

// The URL travels in the environment, never in the arguments, where `ps` shows it.
const flags = '-X -q -v ON_ERROR_STOP=1 -v VERBOSITY=terse -o /dev/null';
const command = `psql "$PREVIEW_DB_URL" ${flags}`;
const hasPsql = spawnSync('psql', ['--version']).status === 0;
const loaded = hasPsql
  ? spawnSync('sh', ['-c', command], { input: sql, stdio: ['pipe', 'inherit', 'inherit'] })
  : spawnSync(
      'docker',
      ['run', '--rm', '-i', '-e', 'PREVIEW_DB_URL', 'postgres:17-alpine', 'sh', '-c', command],
      { input: sql, stdio: ['pipe', 'inherit', 'inherit'] },
    );
if (loaded.status !== 0) stop('The database refused the load; it was rolled back whole.');
console.log('✓ rows and grants loaded');

for (const [bucket, { objects }] of Object.entries(manifest.buckets)) {
  if (objects === 0) continue;
  const restored = spawnSync(
    process.execPath,
    ['--no-warnings=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/restore-storage.mjs', storage, bucket],
    {
      input: `${ref}\n`,
      stdio: ['pipe', 'inherit', 'inherit'],
      env: { ...process.env, SUPABASE_URL: apiUrl, SUPABASE_SERVICE_ROLE_KEY: serviceKey },
    },
  );
  if (restored.status !== 0)
    stop(`Some of ${bucket} did not upload; run restore-storage.mjs for it.`);
}
console.log(`✓ the preview is filled. Delete the plain backup now: rm -r "${folder}"`);
