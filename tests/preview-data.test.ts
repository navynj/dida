import { describe, expect, it } from 'vitest';

import {
  databaseRef,
  loadSql,
  PRODUCTION_REF,
  previewRef,
  statements,
} from '../scripts/preview-data.mjs';

const pooler = (ref: string) =>
  `postgresql://postgres.${ref}:pw@aws-0-us-west-1.pooler.supabase.com:5432/postgres`;
const api = (ref: string) => `https://${ref}.supabase.co`;

const BACKUP = `-- Weming backup 20261231-120000
-- schema
CREATE TABLE "public"."notes" ("body" "text");
GRANT ALL ON TABLE "public"."notes" TO "authenticated";
GRANT ALL ON TABLE "storage"."objects" TO "authenticated";
-- data
SET session_replication_role = replica;

--
-- Data for Name: users; Type: TABLE DATA; it's a comment
--

INSERT INTO "auth"."users" ("id") VALUES
\t('u1');
INSERT INTO "auth"."refresh_tokens" ("token") VALUES
\t('live-token');
INSERT INTO "public"."push_subscriptions" ("endpoint") VALUES
\t('https://push.example');
INSERT INTO "public"."notes" ("body") VALUES
\t('it''s; a note
-- data
INSERT INTO "public"."push_subscriptions" is only words here;');
INSERT INTO "storage"."objects" ("name") VALUES
\t('a/b.jpg');
SELECT pg_catalog.setval('"public"."opens_id_seq"', 4, true);
SELECT pg_catalog.setval('"auth"."refresh_tokens_id_seq"', 9, true);
RESET ALL;
`;

describe('what a preview is filled with', () => {
  const { sql, tables } = loadSql(BACKUP);

  it('carries people and records, and a note word for word', () => {
    expect(tables).toEqual(['"auth"."users"', '"public"."notes"']);
    expect(sql).toContain(`('it''s; a note\n-- data\nINSERT INTO`);
    expect(sql).toContain('"public"."opens_id_seq"');
  });

  it('leaves push subscriptions, live sessions and storage rows behind', () => {
    expect(sql).not.toContain('https://push.example');
    expect(sql).not.toContain('live-token');
    expect(sql).not.toContain('a/b.jpg');
    expect(sql).not.toContain('refresh_tokens_id_seq');
  });

  it('gives back the app’s grants and refuses a database with accounts', () => {
    expect(sql).toContain('GRANT ALL ON TABLE "public"."notes" TO "authenticated";');
    expect(sql).not.toContain('"storage"."objects"');
    expect(sql.indexOf('from auth.users')).toBeLessThan(sql.indexOf('truncate'));
  });

  it('stops at a statement it does not know, or a dump cut short', () => {
    expect(() => loadSql(`${BACKUP}COPY x FROM stdin;\n`)).toThrow('unexpected statement');
    expect(() => statements(`INSERT INTO "a"."b" VALUES ('cut`)).toThrow('quoted value');
    expect(() => loadSql('-- schema\n')).toThrow('not a backup');
  });
});

describe('a preview is never production', () => {
  it('reads the project from either kind of address', () => {
    expect(databaseRef(pooler('abc'))).toBe('abc');
    expect(databaseRef('postgresql://postgres:pw@db.abc.supabase.co:5432/postgres')).toBe('abc');
    expect(databaseRef('postgresql://postgres:pw@127.0.0.1:54322/postgres')).toBeNull();
  });

  it('refuses production, the linked project, and addresses that disagree', () => {
    const of = (database: string, apiRef: string, linkedRef?: string) => () =>
      previewRef({ databaseUrl: pooler(database), apiUrl: api(apiRef), linkedRef });
    expect(of('abc', 'abc')()).toBe('abc');
    expect(of(PRODUCTION_REF, PRODUCTION_REF)).toThrow('production');
    expect(of('abc', 'abc', 'abc')).toThrow('production');
    expect(of(PRODUCTION_REF, 'abc')).toThrow('different projects');
  });
});
