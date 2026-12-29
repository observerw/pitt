import type { Database } from 'bun:sqlite'
import type { Analysis } from './reviewed'

export function resolvePair(db: Database, names: string[]) {
  const byName = db.query<{ slug: string }, [string]>('SELECT slug FROM characters WHERE script_name = ?')
  const [a, b] = names.map(name => byName.get(name)?.slug).sort()
  if (names.length !== 2 || !a || !b || a === b) {
    throw new Error('Expected two different roster names, got ' + names.join(' / '))
  }
  return [a, b] as const
}

// Resolve by original title, never a number that could silently point to a new event
// after ai:events runs. A cue is an excerpt, not a brittle hard-coded line number.
export function analyzeRelationships(db: Database, analyses: Analysis[]) {
  const eventAt = db.query<{ event_no: number; participants: number }, [string, string, number, number, string]>(`
    SELECT e.event_no, (
      SELECT count(*) FROM event_characters p
      WHERE p.season = e.season AND p.event_no = e.event_no AND p.character IN (?, ?)
    ) AS participants
    FROM events e JOIN event_episodes USING (season, event_no)
    WHERE e.season = ? AND episode = ? AND e.title = ?
  `)
  const locate = db.query<{ source_line: number; together: number }, [string, string, number, number, string, string, string]>(`
    SELECT t.source_line, EXISTS (
      SELECT 1 FROM transcript_lines u WHERE u.season = t.season AND u.episode = t.episode
        AND u.scene = t.scene AND u.speaker IN (?, ?) AND u.speaker <> t.speaker
    ) AS together
    FROM transcript_lines t
    WHERE season = ? AND episode = ? AND speaker IN (?, ?) AND instr(lower(raw_text), lower(?)) > 0
  `)
  db.transaction(() => {
    db.run('DELETE FROM relationships')
    for (const { id, pair, summary, changes } of analyses) {
      const [a, b] = resolvePair(db, pair)
      const label = pair.join(' × ')
      if (!changes.length || changes.length > 5) {
        throw new Error(label + ' needs 1–5 developments')
      }
      const { lastInsertRowid } = db.query(
        'INSERT INTO relationships (id, character_a, character_b, summary) VALUES (?, ?, ?, ?)',
      ).run(id ?? null, a, b, summary)
      // Stable sort preserves the editorial order of changes within an episode.
      const ordered = [...changes].sort((x, y) => x[0] - y[0] || x[1] - y[1])
      for (const [i, [season, episode, title, text, cue]] of ordered.entries()) {
        const context = `${label} S${season}E${episode} «${title}»`
        const event = eventAt.get(a, b, season, episode, title)
        if (!event) throw new Error('Missing event or appearance: ' + context)
        const matches = cue ? locate.all(a, b, season, episode, a, b, cue) : []
        if (cue && matches.length !== 1) throw new Error(`Expected one transcript match for "${cue}": ${context}`)
        // The timeline sometimes omits secondary participants. Require a verified
        // scene with both speakers for any such addition to the analysis.
        if (!event.participants || (event.participants === 1 && !matches[0]?.together)) {
          throw new Error('Missing pair evidence: ' + context)
        }
        db.query('INSERT INTO relationship_developments VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(lastInsertRowid, i + 1, season, event.event_no, episode, matches[0]?.source_line ?? null, text)
      }
    }
  })()
}

type ReportRow = {
  id: number
  character_a: string
  character_b: string
  person_a: string
  person_b: string
  summary: string
  season: number
  episode: number
  event_no: number
  event_source: string
  source_line: number
  title: string
  source: string
  transcript_line: number | null
  change: string
}

export function relationshipRows(db: Database) {
  return db.query<ReportRow, []>(`
    SELECT r.id, r.character_a, r.character_b, a.script_name AS person_a, b.script_name AS person_b,
           r.summary, d.season, d.episode, d.event_no,
           s.event_source, e.source_line, e.title, ep.source, d.transcript_line, d.change
    FROM relationships r JOIN relationship_developments d ON d.relationship_id = r.id
    JOIN characters a ON a.slug = r.character_a JOIN characters b ON b.slug = r.character_b
    JOIN events e USING (season, event_no) JOIN event_sources s USING (season)
    JOIN episodes ep USING (season, episode)
    ORDER BY r.id, d.position
  `).all()
}

export function renderRelationships(db: Database) {
  const rows = relationshipRows(db)
  const report = [
    '# The Pitt · Relationships and Development',
    '',
    'Spoilers for both seasons. Only relationships with concrete on-screen interaction or clear influence are included. Each pair is one row with up to five turning points.',
    '',
    'Season and episode codes look like S1E05; with a link you can read the original line. The number after # is the event index for that season — click to see the source event.',
    '',
    '| People | Summary | Development |',
    '| --- | --- | --- |',
  ]
  const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ')
  const source = (file: string, line: number) => file.replace(/^src\//, '../') + '#L' + line
  const pairs = new Map<number, string>()
  for (const row of rows) {
    const lead = pairs.get(row.id)
    const prefix = lead ? lead + '<br>' : `| **${row.person_a} × ${row.person_b}** | ${cell(row.summary)} | `
    const code = `S${row.season}E${String(row.episode).padStart(2, '0')}`
    const episode = row.transcript_line ? `[${code}](${source(row.source, row.transcript_line)})` : code
    const title = cell(row.title).replaceAll('"', '&quot;')
    const event = `[#${row.event_no}](${source(row.event_source, row.source_line)} "${title}")`
    pairs.set(row.id, prefix + `${episode}·${event} ${cell(row.change)}`)
  }
  for (const line of pairs.values()) report.push(line + ' |')
  return report.join('\n') + '\n'
}
