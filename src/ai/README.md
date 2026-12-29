# Story analysis database

The [relationship table](./relationships.md) merges both seasons by pair. The episode code links to the transcript line and the event number links to that season's event table. Spoilers for both seasons.

## Run

From the repository root, run `bun install`, then whichever command you need.

```sh
bun run build                                    # build the static GitHub Pages site
bun run ai:db                                    # rebuild only the SQLite snapshot, with the reviewed relationships
bun run ai:relationships                         # rebuild the database and export the Markdown
bun run ai:relationships --candidates            # candidate pairs, signal counts and inclusion status
bun run ai:relationships --evidence Robby Langdon # one pair's events, per-episode progress, season notes and dialogue excerpts
bun test                                         # check citation resolution, rollback and timeline layout
```

Everything runs locally. `ai:db` and `ai:relationships` write `src/ai/pitt.sqlite`. A rebuild migrates the schema in memory, imports the sources in a transaction and validates every reference; only a clean run replaces the local snapshot. The snapshot is not committed, so edits made directly to it are lost at the next rebuild.

## Sources

| File | Content |
| --- | --- |
| [Roster](./data/characters.sql) | Characters, script names, roles, image sources, categories and display order. Avatars live in `src/assets/characters/` |
| [Character graph](./data/graph.sql) | Groups and directed edges for the site's relationship graph |
| [Season briefs](./data/seasons.sql) | Season labels, hours, intros and highlights |
| [Season 1](./data/timeline-s1.sql), [Season 2](./data/timeline-s2.sql) | Event titles, per-episode progress, extra scenes and chosen participants |
| [Relationship analysis](./data/relationships.sql) | Reviewed pairs, summaries, turning points, source event titles and transcript cues |
| [Markdown](../content/) | Episode transcripts, season event tables and season guides |

The timeline files join the four [import tables](./db/inputs.sql) on `(season, note_id)`; `note_id` only identifies a note inside the SQL file. The importer matches events by season and title, checks every listed episode, then writes the current event number. `timeline_cast` can name a full cast for interleaved scenes, overriding the inference. Double single quotes inside a SQL string.

## Migrations

The [Drizzle entry point](./db/migrate.ts) uses the Bun SQLite driver. To change the schema, add a sequentially numbered SQL file in [migrations](./db/migrations/) and an entry in the [Drizzle journal](./db/migrations/meta/_journal.json) with the next `idx` and millisecond `when`. The file name without `.sql` is the `tag`. Separate statements in one migration with a line containing only `--> statement-breakpoint`. Already-applied migrations stay as they are.

`bun run db:migrate [path]` applies only pending schema changes, targeting the local snapshot by default. Drizzle records version and hash in `__drizzle_migrations`. Content changes go straight into the SQL or Markdown above, then `bun run ai:relationships`; no migration is needed for those. A snapshot older than the migration setup can be rebuilt with `bun run ai:db`.

## Static site

`bun run dev` and `bun run build` both call Bun through the [Astro integration](./astro.mjs), using the same build as the analysis commands. A build needs no existing snapshot and never reads a hand-edited one. [Site queries](./site-data.ts) hand each component only the fields it needs through Vite virtual modules, so no intermediate data file is written.

GitHub Pages publishes `dist/` only. The relationship page lives at `/pitt/relationships/` with every sentence and evidence link written into the HTML. The people filter only toggles the visibility of rows that are already rendered, so the full table works without JavaScript. Episode codes jump to the speaker in the transcript; event numbers jump to that event's node for the episode. To add another fixed analysis, add a result set to the site query, register the module in the [type declaration](./virtual.d.ts) and render it from Astro.

## Data model

[Base tables](./db/migrations/0000_atlas.sql), [relationship tables and views](./db/migrations/0001_relationships.sql) and [the English-only migration](./db/migrations/0002_english_only.sql) use SQLite STRICT tables. Characters are identified by their roster slug. Season, episode and source line numbers start at 1; scene numbers start at 0.

| What you are querying | Tables or views | How they join |
| --- | --- | --- |
| Seasons and episodes | `seasons`, `season_highlights`, `episodes` | Season briefs, site summaries, episode titles, shift times and source files |
| Characters | `characters`, `character_categories` | Only the 21 characters with portraits, keeping script name, role, group and image source |
| Transcripts | `scenes`, `transcript_lines` | Context by season, episode and scene. Dialogue outside the roster and stage directions keep the raw text with an empty `speaker` |
| Events | `event_sources`, `events`, `event_episodes` | Event key is season plus the number within that season. Cross-episode events attach to the episodes they appear in, and gaps are allowed |
| Event evidence | `event_scenes`, `event_characters` | Scenes annotated for the timeline and event-level participants. `events.cast_source` separates chosen casts from inferred ones. A participant need not appear in every episode of the event |
| Source guides | `guides`, `guide_sections`, `episode_notes`, `season_relationships` | One guide per season, split into sections, plus the per-episode notes and the season-end pairs that can be named explicitly. Group rows are never expanded into guessed pairwise ties |
| Site character graph | `graph_groups`, `graph_edges` | Keeps each directed edge's group, direction and label |
| Candidate signals | `exchanges`, `shared_events`, `relationship_candidates` | Counts speaker changes within a scene, shared events, graph edges and guide mentions separately. Adjacent speakers only locate dialogue |
| Relationship analysis | `relationships`, `relationship_developments`, `relationship_report` | One row per pair, deduplicated by sorted slug. Every turning point points at one episode of one event and from there to the transcript. The view gives the merged summary |

### Sample queries

Run this from the repository root to look up Langdon's relationships. Later analyses can open the snapshot directly, or use [buildDatabase](./db/index.ts) to import the sources into memory and run their own queries.

```sh
bun -e 'import { Database } from "bun:sqlite"
const db = new Database("src/ai/pitt.sqlite", { readonly: true })
console.table(db.query("SELECT * FROM relationship_report WHERE ? IN (person_a, person_b)").all("Langdon"))
db.close()'
```

To look up turning points by event, filter on both season and event number.

```sql
SELECT d.episode, a.script_name, b.script_name, d.change, ep.source, d.transcript_line
FROM relationship_developments d
JOIN relationships r ON r.id = d.relationship_id
JOIN characters a ON a.slug = r.character_a
JOIN characters b ON b.slug = r.character_b
JOIN episodes ep USING (season, episode)
WHERE d.season = 1 AND d.event_no = 48
ORDER BY d.episode, d.transcript_line;
```

## Updating the relationship analysis

Include only interactions that affect trust, affection, a position, professional standing or an important decision. Matching job titles, sharing a resuscitation or frequent contact is never enough on its own. Indirect influence — a late mentor, for instance — needs a concrete event and the reaction of the people involved.

1. Use `--candidates` to find signals, then `--evidence` with script names to read one pair. For each episode it takes the scene with the most adjacent speaker changes, up to 2,200 characters. Read the transcript for full context.
2. For a model draft, run `bun run ai:relationships --draft Robby Langdon`. Only this mode sends the pair's evidence to the project's OpenCode model, `[REDACTED]/deepseek-v4.1-flash`, which needs that provider configured locally. It returns JSON for review, returns `null` when the evidence is thin, and never overwrites the report.
3. After reviewing, edit [relationships.sql](./data/relationships.sql). Add a unique id, the two script names and a summary to `reviewed_pairs`. In `reviewed_changes`, fill in the id, position, season, episode, exact event title, the change and a locatable English transcript phrase. Keep 1 to 5 turning points per pair, and write a summary that fits on one line. Every published turning point currently has a transcript match.
4. Rerun `bun run ai:relationships` and `bun test`. Events resolve by season and title, so a reordering updates numbers and links. A cue must match exactly one line spoken by either person in that episode. When the timeline lists only one of them, that scene must also contain both speakers. A rename, a missing episode or a mismatched cue fails the validation.
