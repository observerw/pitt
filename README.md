# The Pitt: The Shift Atlas

An Astro site for Seasons 1 and 2 of *The Pitt*: thirty hours inside one Pittsburgh emergency department.

## Content Collections

All season material lives in `src/content/` and is validated in `src/content.config.ts`:

- `shifts` — `src/content/shifts/{s1,s2}/01.md` … `15.md`, the full episode transcripts
- `events` — `src/content/events/{s1,s2}.md`, the source event tables
- `relationships` — `src/content/relationships/{s1,s2}.md`, the original character relationship summaries, with English guides in `{s1,s2}.en.md`

The season pages at `/seasons/s1/` and `/seasons/s2/` render the events and relationship collections alongside links to every shift transcript. Each shift detail page renders its Markdown entry from the `shifts` collection.

## Event timeline

At build time, `src/ai/analyze-timeline.ts` joins each event to the English notes in `src/ai/timeline/{s1,s2}.json` by its original title. Each `steps` key is an episode number. The analyzer checks these against the event table and matches names in the summaries, notes and selected transcript scenes to characters with portraits.

Optional `scenes` lists use episode numbers as keys. Count sections after the transcript frontmatter, starting with the setting at index 0. For scenes that interleave unrelated cases, `participants` overrides the inferred cast. After regenerating event tables, update the notes for renamed events and changed appearances before building.

## Commands

```bash
bun install
bun run dev      # start the Astro dev server
bun run build    # build the static site to dist/
bun run preview  # preview the production build
bun run check    # run astro check
bun run lint     # run oxlint
bun run ai:events # regenerate event tables from shift transcripts
```

The site is configured with `base: '/pitt/'` in `astro.config.mjs` for GitHub Pages. The deploy workflow builds `dist/` and publishes it from `.github/workflows/deploy-pages.yml`.
