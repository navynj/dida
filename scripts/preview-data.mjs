// What of a production backup goes into the preview database, and how a
// target is recognised (load-preview.mjs). Kept apart so it can be tested.

/** The production project: never a target (_docs/DEPLOY.md, section 1). */
export const PRODUCTION_REF = 'yjwkjvzbbujoapeuyjul';

/**
 * Tables that never leave production. A preview holding friends' push
 * subscriptions could buzz their phones; every other row of the app's own
 * schemas is carried.
 */
const LEFT_BEHIND = new Set(['public.push_subscriptions']);

/**
 * Of auth, only who a person is. Their live sessions, refresh tokens and
 * one-time tokens stay in production.
 */
const AUTH_CARRIED = new Set(['auth.users', 'auth.identities']);

/** Whether a table's rows are carried. Storage rows come with the upload. */
export function isCarried(schema, table) {
  const name = `${schema}.${table}`;
  if (LEFT_BEHIND.has(name)) return false;
  return schema === 'public' || schema === 'analytics' || AUTH_CARRIED.has(name);
}

/** A backup's two halves (backup.sh writes the markers). */
export function splitBackup(sql) {
  const marker = /^-- data\n(?=(?:\s|--.*\n|\\restrict.*\n)*SET )/m.exec(sql);
  if (!marker) throw new Error('not a backup: no "-- data" section followed by SET');
  return { schema: sql.slice(0, marker.index), data: sql.slice(marker.index + marker[0].length) };
}

/**
 * The statements of a data dump, split on the semicolons outside quotes: a
 * note may hold a semicolon, a quote or a line that looks like SQL. Comments
 * and psql's backslash lines between statements are dropped. Strings escape a
 * quote by doubling it and nothing else (standard_conforming_strings is on).
 */
export function statements(sql) {
  const found = [];
  let start = -1;
  let at = 0;
  while (at < sql.length) {
    const char = sql[at];
    if (start < 0) {
      if (/\s/.test(char)) {
        at += 1;
        continue;
      }
      if (char === '\\' || sql.startsWith('--', at)) {
        const end = sql.indexOf('\n', at);
        at = end < 0 ? sql.length : end + 1;
        continue;
      }
      start = at;
    }
    if (char === "'" || char === '"') {
      const end = sql.indexOf(char, at + 1);
      if (end < 0) throw new Error('the dump ends inside a quoted value');
      at = end + 1;
    } else if (char === ';') {
      found.push(sql.slice(start, at + 1));
      start = -1;
      at += 1;
    } else at += 1;
  }
  if (start >= 0) throw new Error('the dump ends inside a statement');
  return found;
}

/** The rows to load, their tables, and the sequences that follow them. */
export function carriedRows(data) {
  const kept = [];
  const tables = [];
  for (const statement of statements(data)) {
    const insert = /^INSERT INTO "([^"]+)"\."([^"]+)"/.exec(statement);
    if (insert) {
      if (!isCarried(insert[1], insert[2])) continue;
      kept.push(statement);
      const name = `"${insert[1]}"."${insert[2]}"`;
      if (!tables.includes(name)) tables.push(name);
    } else if (/^SELECT pg_catalog\.setval\('"(public|analytics)"\./.test(statement)) {
      kept.push(statement);
    } else if (!/^(SET |RESET ALL;|SELECT pg_catalog\.(setval|set_config)\()/.test(statement)) {
      // A shape this does not know is a stop, never a row silently left out.
      throw new Error(`unexpected statement in the dump: ${statement.slice(0, 40)}`);
    }
  }
  return { kept, tables };
}

/**
 * Production's grants on the app's schemas. A Supabase branch is made without
 * the default privileges the migrations rely on, so its tables would answer
 * 42501 to everyone (Supabase docs, Branching, Troubleshooting).
 */
export function grants(schema) {
  return schema
    .split('\n')
    .filter(
      (line) =>
        /^(GRANT|REVOKE) .+ ON (TABLE|FUNCTION|SEQUENCE|SCHEMA) "(public|analytics|private)"/.test(
          line,
        ) && line.endsWith(';'),
    );
}

/** The one transaction that fills an empty preview database. */
export function loadSql(backup) {
  const { schema, data } = splitBackup(backup);
  const { kept, tables } = carriedRows(data);
  if (!tables.includes('"auth"."users"')) throw new Error('the backup holds no accounts');
  // Rows the migrations planted themselves would collide with production's.
  const planted = tables.filter((name) => !name.startsWith('"auth"'));
  const sql = [
    'begin;',
    'set local statement_timeout = 0;',
    // Extensions' own functions warn on every grant; an error still stops it.
    'set local client_min_messages = error;',
    // The last guard, in the same transaction: a database with a person in it
    // is production, or a preview already filled. Neither is written to.
    `do $guard$ begin
  if exists (select 1 from auth.users) then
    raise exception 'the target already has accounts: nothing was written';
  end if;
end $guard$;`,
    ...(planted.length > 0 ? [`truncate ${planted.join(', ')} cascade;`] : []),
    'set local session_replication_role = replica;',
    ...kept,
    'set local session_replication_role = origin;',
    ...grants(schema),
    'commit;',
    '',
  ].join('\n');
  return { sql, tables };
}

/** The project a database URL reaches, or null when it does not say. */
export function databaseRef(url) {
  const { hostname, username } = new URL(url);
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(hostname);
  if (direct) return direct[1];
  if (!hostname.endsWith('.pooler.supabase.com')) return null;
  return /^[^.]+\.([a-z0-9]+)$/.exec(decodeURIComponent(username))?.[1] ?? null;
}

/** The preview's project ref, once every address agrees it is not production. */
export function previewRef({ databaseUrl, apiUrl, linkedRef }) {
  const api = /^([a-z0-9]+)\.supabase\.co$/.exec(new URL(apiUrl).hostname)?.[1];
  const database = databaseRef(databaseUrl);
  if (!api || !database) throw new Error('the preview URLs do not name a Supabase project');
  if (api !== database) throw new Error('the two preview URLs name different projects');
  if (api === PRODUCTION_REF || api === linkedRef) {
    throw new Error('that is the production project');
  }
  return api;
}
