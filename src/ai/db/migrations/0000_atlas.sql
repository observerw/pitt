CREATE TABLE seasons (
  season INTEGER PRIMARY KEY CHECK (season > 0),
  label TEXT NOT NULL,
  hours TEXT NOT NULL,
  intro TEXT NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE event_sources (
  season INTEGER PRIMARY KEY REFERENCES seasons,
  event_source TEXT NOT NULL,
  event_title TEXT NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE season_highlights (
  season INTEGER NOT NULL REFERENCES seasons,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  PRIMARY KEY (season, position)
) STRICT;
--> statement-breakpoint
CREATE TABLE characters (
  position INTEGER NOT NULL UNIQUE CHECK (position > 0),
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  script_name TEXT NOT NULL UNIQUE,
  cast_group TEXT NOT NULL CHECK (cast_group IN ('main', 'supporting')),
  role TEXT NOT NULL,
  avatar TEXT NOT NULL,
  wiki_url TEXT NOT NULL,
  image_url TEXT NOT NULL,
  wiki_image_name TEXT NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE character_categories (
  character TEXT NOT NULL REFERENCES characters,
  category TEXT NOT NULL,
  PRIMARY KEY (character, category)
) STRICT;
--> statement-breakpoint
CREATE TABLE episodes (
  season INTEGER NOT NULL REFERENCES seasons,
  episode INTEGER NOT NULL CHECK (episode > 0),
  title TEXT NOT NULL,
  shift_time TEXT NOT NULL,
  source TEXT NOT NULL UNIQUE,
  PRIMARY KEY (season, episode)
) STRICT;
--> statement-breakpoint
-- Scene 0 is the opening setting. Line numbers are one-based in the original Markdown.
CREATE TABLE scenes (
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  scene INTEGER NOT NULL CHECK (scene >= 0),
  source_line INTEGER NOT NULL,
  PRIMARY KEY (season, episode, scene),
  FOREIGN KEY (season, episode) REFERENCES episodes
) STRICT;
--> statement-breakpoint
CREATE TABLE transcript_lines (
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  scene INTEGER NOT NULL,
  source_line INTEGER NOT NULL,
  speaker TEXT REFERENCES characters,
  raw_text TEXT NOT NULL,
  PRIMARY KEY (season, episode, source_line),
  FOREIGN KEY (season, episode, scene) REFERENCES scenes
) STRICT;
--> statement-breakpoint
CREATE INDEX lines_by_speaker ON transcript_lines(speaker, season, episode, scene);
--> statement-breakpoint
CREATE INDEX lines_by_scene ON transcript_lines(season, episode, scene, source_line);
--> statement-breakpoint
CREATE TABLE events (
  season INTEGER NOT NULL REFERENCES seasons,
  event_no INTEGER NOT NULL CHECK (event_no > 0),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  title_en TEXT NOT NULL,
  source_line INTEGER NOT NULL,
  cast_source TEXT NOT NULL CHECK (cast_source IN ('reviewed', 'inferred')),
  PRIMARY KEY (season, event_no),
  UNIQUE (season, title)
) STRICT;
--> statement-breakpoint
CREATE TABLE event_episodes (
  season INTEGER NOT NULL,
  event_no INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  step_en TEXT NOT NULL,
  PRIMARY KEY (season, event_no, episode),
  FOREIGN KEY (season, event_no) REFERENCES events,
  FOREIGN KEY (season, episode) REFERENCES episodes
) STRICT;
--> statement-breakpoint
CREATE INDEX events_by_episode ON event_episodes(season, episode);
--> statement-breakpoint
CREATE TABLE event_scenes (
  season INTEGER NOT NULL,
  event_no INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  scene INTEGER NOT NULL,
  PRIMARY KEY (season, event_no, episode, scene),
  FOREIGN KEY (season, event_no, episode) REFERENCES event_episodes,
  FOREIGN KEY (season, episode, scene) REFERENCES scenes
) STRICT;
--> statement-breakpoint
-- A timeline participant belongs to the whole event, not necessarily every episode.
CREATE TABLE event_characters (
  season INTEGER NOT NULL,
  event_no INTEGER NOT NULL,
  character TEXT NOT NULL REFERENCES characters,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (season, event_no, character),
  UNIQUE (season, event_no, position),
  FOREIGN KEY (season, event_no) REFERENCES events
) STRICT;
--> statement-breakpoint
CREATE INDEX events_by_character ON event_characters(character, season, event_no);
--> statement-breakpoint
-- Preserve the website's directional graph independently of the narrative analysis.
CREATE TABLE graph_groups (
  position INTEGER NOT NULL UNIQUE CHECK (position > 0),
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE graph_edges (
  group_id TEXT NOT NULL REFERENCES graph_groups,
  position INTEGER NOT NULL CHECK (position > 0),
  source TEXT NOT NULL REFERENCES characters,
  target TEXT NOT NULL REFERENCES characters,
  label TEXT NOT NULL,
  PRIMARY KEY (group_id, source, target),
  UNIQUE (group_id, position),
  CHECK (source <> target)
) STRICT;
--> statement-breakpoint
CREATE TABLE guides (
  season INTEGER NOT NULL REFERENCES seasons,
  language TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL UNIQUE,
  PRIMARY KEY (season, language)
) STRICT;
--> statement-breakpoint
CREATE TABLE guide_sections (
  season INTEGER NOT NULL REFERENCES seasons,
  language TEXT NOT NULL,
  source_line INTEGER NOT NULL,
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (season, language, source_line),
  FOREIGN KEY (season, language) REFERENCES guides
) STRICT;
--> statement-breakpoint
CREATE TABLE episode_notes (
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  note TEXT NOT NULL,
  PRIMARY KEY (season, episode),
  FOREIGN KEY (season, episode) REFERENCES episodes
) STRICT;
--> statement-breakpoint
CREATE TABLE season_relationships (
  season INTEGER NOT NULL REFERENCES seasons,
  character_a TEXT NOT NULL REFERENCES characters,
  character_b TEXT NOT NULL REFERENCES characters,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY (season, character_a, character_b),
  CHECK (character_a < character_b)
) STRICT;
