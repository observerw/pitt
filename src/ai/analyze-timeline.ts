import type { Database } from 'bun:sqlite'

export type Story = {
  id: number
  title: string
  cast: string[]
  nodes: { episode: number; text: string }[]
}

// The first section after the first divider is the setting, scene 0.
export function splitScenes(body: string) {
  const sections: { offset: number; lines: string[] }[] = []
  for (const [i, line] of body.split(/\r?\n/).entries()) {
    if (/^---[ \t]*$/.test(line)) sections.push({ offset: i + 1, lines: [] })
    else sections.at(-1)?.lines.push(line)
  }
  return sections
}

export function loadTimeline(db: Database, season: number, markdown: string, aliases: Map<string, string>) {
  const notes = db.query<{ note_id: number; title: string; title_en: string }, [number]>(
    'SELECT note_id, title, title_en FROM timeline_notes WHERE season = ?',
  ).all(season)
  const byTitle = new Map(notes.map(note => [note.title, note]))
  const steps = db.query<Story['nodes'][number], [number, number]>(`
    SELECT episode, step_en AS text FROM timeline_steps WHERE season = ? AND note_id = ? ORDER BY episode
  `)
  const sceneRefs = db.query<{ scene: number }, [number, number, number]>(`
    SELECT scene FROM timeline_scenes WHERE season = ? AND note_id = ? AND episode = ? ORDER BY scene
  `)
  const lines = db.query<{ raw_text: string }, [number, number, number]>(`
    SELECT raw_text FROM transcript_lines WHERE season = ? AND episode = ? AND scene = ? ORDER BY source_line
  `)
  const participants = db.query<{ script_name: string }, [number, number]>(`
    SELECT script_name FROM timeline_cast WHERE season = ? AND note_id = ? ORDER BY position
  `)
  const names = new RegExp('\\b(' + [...aliases.keys()].map(RegExp.escape).join('|') + ')\\b', 'g')
  const file = `timeline-s${season}.sql`
  if (!notes.length) throw new Error('Missing notes in ' + file)

  for (const [i, row] of markdown.split('\n').entries()) {
    if (!/^\|\s*\d+\s*\|/.test(row)) continue
    const cells = row.split('|').map(cell => cell.trim())
    if (cells.length !== 6 || cells[5]) throw new Error(`Invalid event row: S${season} line ${i + 1}`)
    const [, number, title, summary, appearances] = cells
    const id = Number(number)
    const episodes = (appearances.match(/\d+/g) ?? []).map(Number)
    const note = byTitle.get(title)
    const nodes = note && steps.all(season, note.note_id)
    if (!note || !nodes || !summary || !episodes.length || nodes.map(n => n.episode).join() !== episodes.join()) {
      throw new Error(`Update ${file} for event ${number} (${title})`)
    }
    byTitle.delete(title)
    const reviewed = participants.all(season, note.note_id)
    db.query('INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(season, id, title, summary, note.title_en, i + 1, reviewed.length ? 'reviewed' : 'inferred')

    // Mixed scenes can interleave unrelated conversations. Explicit lists override inference.
    const cast = new Set<string>()
    const collect = (text: string) => {
      if (reviewed.length) return
      for (const [name] of text.matchAll(names)) cast.add(aliases.get(name)!)
    }
    for (const { script_name } of reviewed) {
      const slug = aliases.get(script_name)
      if (!slug) throw new Error(`Unknown participant ${script_name} for ${title}`)
      cast.add(slug)
    }
    collect(title + ' ' + summary)
    for (const { episode, text } of nodes) {
      db.query('INSERT INTO event_episodes VALUES (?, ?, ?, ?)').run(season, id, episode, text)
      for (const { scene } of sceneRefs.all(season, note.note_id, episode)) {
        db.query('INSERT INTO event_scenes VALUES (?, ?, ?, ?)').run(season, id, episode, scene)
        for (const { raw_text } of lines.all(season, episode, scene)) {
          const speaker = raw_text.match(/^\*\*([^:*\n]+):\*\*/)?.[1]
          if (speaker) collect(speaker)
        }
      }
      collect(text)
    }
    for (const [index, slug] of [...cast].entries()) {
      db.query('INSERT INTO event_characters VALUES (?, ?, ?, ?)').run(season, id, slug, index + 1)
    }
  }
  if (byTitle.size) throw new Error(`Unmatched titles in ${file}: ${[...byTitle.keys()].join(', ')}`)
}

// Only the fields the interactive timeline needs should reach a visitor's browser.
export function analyzeTimeline(db: Database, season: number): Story[] {
  const cast = db.query<{ character: string }, [number, number]>(
    'SELECT character FROM event_characters WHERE season = ? AND event_no = ? ORDER BY position',
  )
  const nodes = db.query<Story['nodes'][number], [number, number]>(
    'SELECT episode, step_en AS text FROM event_episodes WHERE season = ? AND event_no = ? ORDER BY episode',
  )
  return db.query<{ id: number; title: string }, [number]>(
    'SELECT event_no AS id, title_en AS title FROM events WHERE season = ? ORDER BY event_no',
  ).all(season).map(({ id, title }) => ({
    id, title, cast: cast.all(season, id).map(p => p.character), nodes: nodes.all(season, id),
  }))
}
