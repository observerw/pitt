-- An exchange is a consecutive change of known speaker within one scene.
-- Compute the window before filtering, so an unlisted speaker interrupts the exchange.
CREATE VIEW exchanges AS
WITH turns AS (
  SELECT season, episode, scene, source_line, speaker,
         lag(speaker) OVER (PARTITION BY season, episode, scene ORDER BY source_line) AS previous
  FROM transcript_lines
)
SELECT season, episode, scene, source_line,
       min(speaker, previous) AS character_a, max(speaker, previous) AS character_b
FROM turns WHERE speaker <> previous;
--> statement-breakpoint
CREATE VIEW shared_events AS
SELECT a.season, a.event_no, a.character AS character_a, b.character AS character_b
FROM event_characters a JOIN event_characters b USING (season, event_no)
WHERE a.character < b.character;
--> statement-breakpoint
-- Signals for review only. Even frequent contact need not change a relationship.
CREATE VIEW relationship_candidates AS
WITH signals AS (
  SELECT character_a, character_b, 'turn' AS kind FROM exchanges
  UNION ALL SELECT character_a, character_b, 'event' FROM shared_events
  UNION ALL SELECT min(source, target), max(source, target), 'graph' FROM graph_edges
  UNION ALL SELECT character_a, character_b, 'guide' FROM season_relationships
)
SELECT character_a, character_b, sum(kind = 'turn') AS exchanges,
       sum(kind = 'event') AS shared_events, sum(kind = 'graph') AS graph_edges,
       sum(kind = 'guide') AS season_notes
FROM signals GROUP BY character_a, character_b;
--> statement-breakpoint
CREATE TABLE relationships (
  id INTEGER PRIMARY KEY,
  character_a TEXT NOT NULL REFERENCES characters,
  character_b TEXT NOT NULL REFERENCES characters,
  summary TEXT NOT NULL CHECK (length(trim(summary)) BETWEEN 1 AND 55),
  UNIQUE (character_a, character_b),
  CHECK (character_a < character_b)
) STRICT;
--> statement-breakpoint
CREATE TABLE relationship_developments (
  relationship_id INTEGER NOT NULL REFERENCES relationships ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 5),
  season INTEGER NOT NULL,
  event_no INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  transcript_line INTEGER,
  change TEXT NOT NULL CHECK (length(trim(change)) BETWEEN 1 AND 90),
  PRIMARY KEY (relationship_id, position),
  UNIQUE (relationship_id, season, event_no, episode),
  FOREIGN KEY (season, event_no, episode) REFERENCES event_episodes,
  FOREIGN KEY (season, episode, transcript_line) REFERENCES transcript_lines(season, episode, source_line)
) STRICT;
--> statement-breakpoint
CREATE INDEX relationships_by_event ON relationship_developments(season, event_no, episode);
--> statement-breakpoint
CREATE VIEW relationship_report AS
SELECT r.id, a.script_name AS person_a, b.script_name AS person_b, r.summary,
       group_concat(printf('S%dE%02d #%d ', d.season, d.episode, d.event_no) || d.change,
                    ' ' ORDER BY d.position) AS development
FROM relationships r
JOIN characters a ON a.slug = r.character_a
JOIN characters b ON b.slug = r.character_b
JOIN relationship_developments d ON d.relationship_id = r.id
GROUP BY r.id;
