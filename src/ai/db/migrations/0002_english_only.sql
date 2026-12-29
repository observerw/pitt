-- One edition per season. The Chinese columns, the language split and the
-- character-count limits tuned for Chinese text are gone.
-- Every table touched here is rebuilt from src/ai/data and src/content on each
-- import, so its rows are cleared first to keep the drops legal with the
-- foreign keys enforced.
DELETE FROM relationship_developments;
--> statement-breakpoint
DELETE FROM event_scenes;
--> statement-breakpoint
DELETE FROM event_characters;
--> statement-breakpoint
DELETE FROM event_episodes;
--> statement-breakpoint
DROP VIEW relationship_report;
--> statement-breakpoint
DROP TABLE relationship_developments;
--> statement-breakpoint
DROP TABLE relationships;
--> statement-breakpoint
CREATE TABLE events_new (
  season INTEGER NOT NULL REFERENCES seasons,
  event_no INTEGER NOT NULL CHECK (event_no > 0),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_line INTEGER NOT NULL,
  cast_source TEXT NOT NULL CHECK (cast_source IN ('reviewed', 'inferred')),
  PRIMARY KEY (season, event_no),
  UNIQUE (season, title)
) STRICT;
--> statement-breakpoint
INSERT INTO events_new (season, event_no, title, summary, source_line, cast_source)
SELECT season, event_no, title_en, summary, source_line, cast_source FROM events;
--> statement-breakpoint
DROP TABLE events;
--> statement-breakpoint
ALTER TABLE events_new RENAME TO events;
--> statement-breakpoint
CREATE TABLE event_episodes_new (
  season INTEGER NOT NULL,
  event_no INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  step TEXT NOT NULL,
  PRIMARY KEY (season, event_no, episode),
  FOREIGN KEY (season, event_no) REFERENCES events,
  FOREIGN KEY (season, episode) REFERENCES episodes
) STRICT;
--> statement-breakpoint
DROP TABLE event_episodes;
--> statement-breakpoint
ALTER TABLE event_episodes_new RENAME TO event_episodes;
--> statement-breakpoint
CREATE INDEX events_by_episode ON event_episodes(season, episode);
--> statement-breakpoint
CREATE TABLE guides_new (
  season INTEGER NOT NULL REFERENCES seasons,
  title TEXT NOT NULL,
  source TEXT NOT NULL UNIQUE,
  PRIMARY KEY (season)
) STRICT;
--> statement-breakpoint
INSERT INTO guides_new (season, title, source)
SELECT season, title, source FROM guides WHERE language = 'zh';
--> statement-breakpoint
DROP TABLE guide_sections;
--> statement-breakpoint
DROP TABLE guides;
--> statement-breakpoint
ALTER TABLE guides_new RENAME TO guides;
--> statement-breakpoint
CREATE TABLE guide_sections_new (
  season INTEGER NOT NULL REFERENCES seasons,
  source_line INTEGER NOT NULL,
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (season, source_line),
  FOREIGN KEY (season) REFERENCES guides
) STRICT;
--> statement-breakpoint
ALTER TABLE guide_sections_new RENAME TO guide_sections;
--> statement-breakpoint
CREATE TABLE relationships (
  id INTEGER PRIMARY KEY,
  character_a TEXT NOT NULL REFERENCES characters,
  character_b TEXT NOT NULL REFERENCES characters,
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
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
  change TEXT NOT NULL CHECK (length(trim(change)) > 0),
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
