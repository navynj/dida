# Dida

**A digital diary you decorate.** Built for a few close friends, live at [dida.page](https://dida.page/).

![Dida's Home: a month calendar decorated with photos, stickers and labels, next to an open diary page](_docs/screenshots/readme-home.jpg)

Most diary apps line your days up in a neat list. Dida treats a month like a page in a paper scrapbook: photos, stickers and labels can overlap, tilt and spill across days. Clipped and stacked pieces are part of the look.

## What you can do

- **Decorate a month.** Move, resize, rotate and layer photos and labels right on the calendar. A PNG with a transparent background works like a sticker.
- **Write pages.** A page has a title, notes, photos, a date or date range, and a category.
- **Look back three ways.** Switch Home between Calendar, Category and List.
- **Share with small groups.** Choose which groups see each page, then reply and react there.
- **Add many photos at once.** Photo dump turns a set of photos into one page per day.
- **Export a view.** Save your calendar as an image.

## How it was made

I set the product direction, designed the interface, and tested it with friends who use it. The idea changed a lot along the way: it began as a pool, with friends swimming in their own lanes, and became the diary you see here. Some documents in this repo still use the earlier names, During and Weming.

Most of the code was first written with [Claude Code](https://www.anthropic.com/claude-code), working from my specs and decisions, in an earlier repository. The live app still runs from there.

This repository is where I go through that code myself. `main` started empty, and the code arrives one part at a time:

- **Front-end code** comes in through [pull requests I review](../../pulls?q=is%3Apr). My comments and fixes stay in each one, and it is then squashed into a single commit.
- **Server code, migrations and project setup** come in as they were. Those pull requests say that they were not reviewed line by line.

The app will not run from this repository until every part is in.

- [Decision log](_docs/DECISIONS.md): what was decided, why, and what was rejected
- [Product spec](_docs/SPEC.md): how the product should behave
- [Glossary](_docs/GLOSSARY.md): the words used on screen and in code

## Tech stack

| Area       | Tools                                                  |
| ---------- | ------------------------------------------------------ |
| App        | Next.js 16 (App Router), React 19, TypeScript          |
| UI         | Tailwind CSS 4, Motion                                 |
| Data       | Supabase (Postgres, Auth, Storage)                     |
| Validation | Zod                                                    |
| Testing    | Vitest, Testing Library, Playwright                    |
| Operation  | Vercel, GitHub Actions, Sentry, web push notifications |

Access rules live in the database as Postgres row-level security policies, and tests check them.

## Project structure

```
app/                     routes and layouts
features/<name>/         components, hooks and queries for each feature
components/ui/           shared UI pieces
lib/                     Supabase clients, queries and utilities
supabase/migrations/     database schema, one migration per change
tests/, e2e/             Vitest and Playwright tests
```

## Run it locally

These steps work once every part is merged.

You need Node 20+, [pnpm](https://pnpm.io), the [Supabase CLI](https://supabase.com/docs/guides/local-development), and a running container runtime such as Docker Desktop or [OrbStack](https://orbstack.dev).

```bash
pnpm install
cp .env.example .env.local
pnpm db:start
```

`pnpm db:start` prints an `anon key` and a `service_role key`. Add them to `.env.local` as `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`, then start the app:

```bash
pnpm dev
```

Open **http://127.0.0.1:3000**, not `localhost:3000`. Sign-in and page scripts only work on the first address.

Sign-in uses Google. Create an OAuth client in the [Google Cloud console](https://console.cloud.google.com/apis/credentials) with `http://127.0.0.1:54321/auth/v1/callback` as an authorized redirect URI. Add its ID and secret to `.env.local` as `SUPABASE_AUTH_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_GOOGLE_SECRET`, then restart with `supabase stop && pnpm db:start`.

If sign-in returns you to the sign-in page, check that the return URL exactly matches an entry in `additional_redirect_urls` in `supabase/config.toml`.

### Commands

| Command                | What it does                                                 |
| ---------------------- | ------------------------------------------------------------ |
| `pnpm dev`             | Start the dev server                                         |
| `pnpm build`           | Create a production build                                    |
| `pnpm lint`            | Run ESLint and the project's own checks                      |
| `pnpm test`            | Run Vitest (database tests need the local Supabase stack)    |
| `pnpm test:e2e`        | Run Playwright tests                                         |
| `pnpm db:start`        | Start the local Supabase stack with `.env.local` loaded      |
| `pnpm db:reset`        | Rebuild the **local** database from migrations and seed data |
| `pnpm db:types`        | Regenerate `lib/database.types.ts` from the local schema     |
| `pnpm seed:me <email>` | Add demo records to your own local account                   |

To change the schema, add a migration with `supabase migration new <name>`. Never edit one that has already been applied.
