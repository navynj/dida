import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * React ships two builds, and `act` exists only in the development one. A
 * deploy sets NODE_ENV=production for the whole build, vitest respects an
 * NODE_ENV that is already set, and the suite then resolves
 * `react-dom-test-utils.production.js` — where every render fails with
 * "React.act is not a function".
 *
 * Set here rather than in the script so no way of invoking the suite can miss
 * it. Tests are a development-time activity whatever the surrounding build is
 * doing; a suite run against production React is testing a different program.
 */
// Assigned through Object.assign because Next types NODE_ENV as read-only,
// and these configs are inside the project's type check.
Object.assign(process.env, { NODE_ENV: 'test' });

/**
 * The files that talk to the local Postgres. They prove RLS, the triggers and
 * the RPCs actually hold. CI starts a stack for them in a job of their own
 * (ci.yml, database), and a release runs them in the pre-push hook as well.
 */
export const NEEDS_LOCAL_STACK = [
  'tests/storage-adapter-db.test.ts',
  'tests/rls.test.ts',
  'tests/edit-delete.test.ts',
  'tests/timeline-exclusivity.test.ts',
  'tests/break.test.ts',
  'tests/bootstrap-profile.test.ts',
  'tests/auth-redirect.test.ts',
  'tests/page-crud.test.ts',
  'tests/date-only-span.test.ts',
  'tests/sessions.test.ts',
  'tests/groups-rls.test.ts',
  'tests/written-on-db.test.ts',
  'tests/group-delete.test.ts',
  'tests/joint-note-category.test.ts',
  'tests/avatars-db.test.ts',
  'tests/page-edit-db.test.ts',
  'tests/conversions-db.test.ts',
  'tests/group-photo-db.test.ts',
  'tests/board-layouts-db.test.ts',
  'tests/note-responses-db.test.ts',
  'tests/dated-notes-db.test.ts',
  'tests/per-group-invitees-db.test.ts',
  'tests/left-group-notes-db.test.ts',
  'tests/joint-together-db.test.ts',
  'tests/notifications-db.test.ts',
  'tests/push-dispatch-db.test.ts',
  'tests/response-threads-db.test.ts',
  'tests/group-record-sharing-db.test.ts',
  'tests/hand-over-db.test.ts',
  'tests/home-filing-db.test.ts',
  'tests/shared-settings-db.test.ts',
  'tests/group-owner-db.test.ts',
  'tests/delete-account-db.test.ts',
  'tests/join-name-db.test.ts',
  'tests/share-image-db.test.ts',
  'tests/joint-photo-db.test.ts',
  'tests/media-discard-db.test.ts',
  'tests/media-sweep-db.test.ts',
  'tests/admin-analytics-db.test.ts',
  'tests/reply-quotes-db.test.ts',
  'tests/seen-marks-db.test.ts',
];

/**
 * A node test that mocks a module or rewrites process.env needs its own
 * module graph; without isolation the mock would leak into the next file.
 * Found by reading the files, so a new one cannot be missed.
 */
const MUTATES = /\bvi\.(mock|doMock|stubGlobal|stubEnv)\(|process\.env\.\w+\s*(\?\?)?=[^=]/;
const nodeUnit = readdirSync('tests')
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => `tests/${f}`)
  .filter((f) => !NEEDS_LOCAL_STACK.includes(f));
const SIDE_EFFECTS = nodeUnit.filter((f) => MUTATES.test(readFileSync(f, 'utf8')));

const shared = {
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
};

/**
 * Four projects by what a file needs (review: the gate took minutes, mostly
 * starting jsdom for files that never touch a DOM, one file at a time):
 *   unit      node, pure functions: one shared module graph, no isolation;
 *   unit-iso  node, files that mock modules or env: isolated;
 *   dom       jsdom, every .tsx (each a render): isolated, in parallel;
 *   db        node, the local stack: one file at a time, they share it.
 * `pnpm test` runs all four; CI and the commit hook run every one but db.
 */
export default defineConfig({
  ...shared,
  test: {
    setupFiles: ['tests/setup.ts'],
    projects: [
      {
        ...shared,
        test: {
          name: 'unit',
          environment: 'node',
          include: nodeUnit.filter((f) => !SIDE_EFFECTS.includes(f)),
          setupFiles: ['tests/setup.ts'],
          isolate: false,
        },
      },
      {
        ...shared,
        test: {
          name: 'unit-iso',
          environment: 'node',
          include: SIDE_EFFECTS,
          setupFiles: ['tests/setup.ts'],
        },
      },
      {
        ...shared,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/**/*.test.tsx'],
          setupFiles: ['tests/setup.ts'],
        },
      },
      {
        ...shared,
        test: {
          name: 'db',
          environment: 'node',
          include: NEEDS_LOCAL_STACK,
          setupFiles: ['tests/setup.ts'],
          // The suites share the local stack; keep them serial and patient.
          fileParallelism: false,
        },
      },
    ],
  },
});
