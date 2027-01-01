# Glossary: on-screen words (H78, 2026-11-13)

The app is **Dida** (full name **Dida Diary**). These are the words people read.
Code keeps the old vocabulary: identifiers, tables, columns, routes, URLs, env
vars, storage keys and file names still say pool, lane, splash and ripple
(CLAUDE.md, Code conventions). Only rendered text changed.

| old term (code) | on screen, singular / plural | notes |
|---|---|---|
| pool | **group** / **groups** (H87; was *diary*) | "Group diary" in full, only on the create flow, the join flow and the strip's new-group button. Lower case mid-sentence ("That group is gone."), capitalised at the start of a label ("Group settings"). A group's own name is never changed: "in Pancake" stays. *Diary* alone is retired; it stays only in the app's name and its tagline. |
| lane | **category** / **categories** | The Home view tab "Lane" is "Category". |
| splash | **page** / **pages** | Includes "post" where it named a splash ("Deletes the page and its…"). The verb stays ("Ana posted in Pancake"). |
| ripple | **note** / **notes** | |
| home | Home | unchanged |
| Weming, During, During Today | **Dida** on screen; **Dida Diary** where the full name is needed | manifest `name`, HTML title, link previews and the share-image watermark use Dida Diary; manifest `short_name` is Dida. |
| (tagline) | **A digital diary you decorate.** | where the app is first introduced: sign-in, invite page, metadata description |

Unchanged on purpose: reply, reaction, Only me, Calendar, Members, List, the
Drop button, "Add yours too", "Only me · Share", "Share to".

Compound phrases:

| old | new |
|---|---|
| Drop a splash / Drop your splash / Drop new splash | Add new page |
| Add to this splash | Add to this page |
| In this splash | In this page |
| Your side of this splash | Your side of this page |
| N pools (the Audience chip) | N groups ("1 group" is the group's own name) |
| Open a new Pool (create flow, switcher, empty group list) | New group diary |
| Join Pool | Join this group diary |

`tests/old-terms.test.ts` fails when a rendered string names a retired term
(since H87 also *diary* alone, outside *group diary*, *Dida Diary* and the tagline);
its allowlist names each exception and why.
