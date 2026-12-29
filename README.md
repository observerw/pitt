# The Pitt: The Shift Atlas

An Astro site for Seasons 1 and 2 of *The Pitt*: thirty hours inside one Pittsburgh emergency department.

## Content Collections

Astro validates the Markdown sources in `src/content/` using `src/content.config.ts`.

- `shifts` — `src/content/shifts/{s1,s2}/01.md` … `15.md`, the full episode transcripts
- `events` — `src/content/events/{s1,s2}.md`, the event tables behind the season timelines
- `relationships` — `src/content/relationships/{s1,s2}.md`, the character relationship guides

The season pages at `/seasons/s1/` and `/seasons/s2/` render the events and relationship collections alongside links to every shift transcript. Each shift detail page renders its Markdown entry from the `shifts` collection. The relationship table at `/relationships/` is built from the reviewed analysis in `src/ai/data/relationships.sql`; the guides explain how those pairs were read.

## Static data

Edit the [SQL data files](src/ai/data/) for the roster, graph, season briefs, timeline annotations and reviewed relationship changes. Keep the original transcripts, event tables and season guides in Markdown. Drizzle applies the [schema migrations](src/ai/db/migrations/) to an in-memory Bun SQLite database during both development and production builds.

[Site queries](src/ai/site-data.ts) supply Astro with only the fields needed for rendering. The character graph and timeline use precomputed data for their interactive controls. GitHub Pages serves the static output without a database, a query API or a WebAssembly runtime.

## Event timeline

Each season’s `timeline-sN.sql` joins annotations to the original Markdown by event title. The four input tables share a season and a local `note_id`. The importer checks the exact episode list. Scene 0 is the opening setting. Explicit rows in `timeline_cast` override the names inferred from summaries, dialogue and notes. After regenerating an event table, update any renamed titles and changed episode lists before rebuilding.

## Relationship analysis

The [cross-season relationship table](src/ai/relationships.md) and the page at `/pitt/relationships/` use the same reviewed evidence. Each development links to the transcript and the event. The [Bun SQLite guide](src/ai/README.md) covers the data model, migrations, evidence queries and optional OpenCode drafts.

## Commands

```bash
bun install
bun run dev      # start the Astro dev server
bun run build    # build the static site to dist/
bun run preview  # preview the production build
bun run check    # run astro check
bun run lint     # run oxlint
bun run ai:events # regenerate event tables from shift transcripts
bun run db:migrate # apply pending schema migrations to the local database
bun run ai:db     # rebuild the local SQLite snapshot from SQL and Markdown
bun run ai:relationships # rebuild the snapshot and relationship table
bun test          # check timeline layout, citation resolution and rollback
```

The site is configured with `base: '/pitt/'` in `astro.config.mjs` for GitHub Pages. The deploy workflow builds `dist/` and publishes it from `.github/workflows/deploy-pages.yml`.
