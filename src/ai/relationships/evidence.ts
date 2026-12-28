import type { Database } from 'bun:sqlite'
import { resolvePair } from './analysis'
import type { Analysis } from './reviewed'

export function listCandidates(db: Database) {
  return db.query(`
    SELECT a.script_name AS person_a, b.script_name AS person_b,
           exchanges, shared_events, graph_edges, season_notes,
           r.id IS NOT NULL AS included
    FROM relationship_candidates c JOIN characters a ON c.character_a = a.slug
    JOIN characters b ON c.character_b = b.slug
    LEFT JOIN relationships r USING (character_a, character_b)
    ORDER BY season_notes DESC, exchanges DESC, shared_events DESC, person_a, person_b
  `).all()
}

export function pairEvidence(db: Database, pair: Analysis['pair']) {
  const [a, b] = resolvePair(db, pair)
  const signals = db.query(`
    SELECT * FROM relationship_candidates WHERE character_a = ? AND character_b = ?
  `).get(a, b)
  const seasons = db.query(`
    SELECT season, kind, status FROM season_relationships
    WHERE character_a = ? AND character_b = ? ORDER BY season
  `).all(a, b)
  const guides = db.query(`
    SELECT season, heading, body FROM guide_sections
    WHERE language = 'zh' AND (heading LIKE ? OR heading LIKE ?) ORDER BY season, source_line
  `).all(pair[0] + ' × ' + pair[1] + '%', pair[1] + ' × ' + pair[0] + '%')
  const events = db.query<{
    season: number; event_no: number; title: string; summary: string; source_line: number; steps: string
  }, [string, string]>(`
    SELECT e.season, e.event_no, e.title, e.summary, e.source_line,
           json_group_object(ee.episode, ee.step_en ORDER BY ee.episode) AS steps
    FROM shared_events p JOIN events e USING (season, event_no)
    JOIN event_episodes ee USING (season, event_no)
    WHERE p.character_a = ? AND p.character_b = ?
    GROUP BY e.season, e.event_no ORDER BY e.season, e.event_no
  `).all(a, b).map(row => ({ ...row, steps: JSON.parse(row.steps) as Record<string, string> }))
  // Select a dialogue-rich scene per hour. Keep the other speakers in context.
  const dialogue = db.query(`
    WITH ranked AS (
      SELECT season, episode, scene, count(*) AS turns, min(source_line) AS first_exchange,
             row_number() OVER (PARTITION BY season, episode ORDER BY count(*) DESC, scene) AS rank
      FROM exchanges WHERE character_a = ? AND character_b = ?
      GROUP BY season, episode, scene
    )
    SELECT season, episode, scene, turns, ep.source, min(t.source_line) AS source_line,
           substr(group_concat(t.raw_text, char(10) ORDER BY t.source_line), 1, 2200) AS excerpt
    FROM ranked JOIN transcript_lines t USING (season, episode, scene)
    JOIN episodes ep USING (season, episode)
    WHERE rank = 1 AND t.source_line >= first_exchange - 3
    GROUP BY season, episode, scene ORDER BY season, episode
  `).all(a, b)
  return { pair, signals, seasons, guides, events, dialogue }
}
