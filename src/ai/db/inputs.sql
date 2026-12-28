-- Import-only tables. The published database contains the resolved identifiers and
-- source lines. The SQL files keep stable titles and transcript excerpts for editing.
CREATE TEMP TABLE timeline_notes (
  season INTEGER NOT NULL,
  note_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  title_en TEXT NOT NULL CHECK (length(trim(title_en)) > 0),
  PRIMARY KEY (season, note_id),
  UNIQUE (season, title)
) STRICT;

CREATE TEMP TABLE timeline_steps (
  season INTEGER NOT NULL,
  note_id INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  step_en TEXT NOT NULL CHECK (length(trim(step_en)) > 0),
  PRIMARY KEY (season, note_id, episode),
  FOREIGN KEY (season, note_id) REFERENCES timeline_notes
) STRICT;

CREATE TEMP TABLE timeline_scenes (
  season INTEGER NOT NULL,
  note_id INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  scene INTEGER NOT NULL,
  PRIMARY KEY (season, note_id, episode, scene),
  FOREIGN KEY (season, note_id, episode) REFERENCES timeline_steps
) STRICT;

CREATE TEMP TABLE timeline_cast (
  season INTEGER NOT NULL,
  note_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  script_name TEXT NOT NULL,
  PRIMARY KEY (season, note_id, position),
  UNIQUE (season, note_id, script_name),
  FOREIGN KEY (season, note_id) REFERENCES timeline_notes
) STRICT;

CREATE TEMP TABLE reviewed_pairs (
  id INTEGER PRIMARY KEY,
  person_a TEXT NOT NULL,
  person_b TEXT NOT NULL,
  summary TEXT NOT NULL
) STRICT;

CREATE TEMP TABLE reviewed_changes (
  pair_id INTEGER NOT NULL REFERENCES reviewed_pairs,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 5),
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  event_title TEXT NOT NULL,
  change TEXT NOT NULL,
  cue TEXT CHECK (length(trim(cue)) > 0),
  PRIMARY KEY (pair_id, position)
) STRICT;
