import type { Database } from 'bun:sqlite'

export type Change = [season: number, episode: number, eventTitle: string, text: string, cue?: string]
export type Analysis = {
  id?: number
  pair: [string, string]
  summary: string
  changes: Change[]
}

export function readReviewed(db: Database): Analysis[] {
  const pairs = db.query<{ id: number; person_a: string; person_b: string; summary: string }, []>(
    'SELECT * FROM reviewed_pairs ORDER BY id',
  )
  const changes = db.query<{
    season: number; episode: number; event_title: string; change: string; cue: string | null
  }, [number]>('SELECT * FROM reviewed_changes WHERE pair_id = ? ORDER BY position')
  return pairs.all().map(row => ({
    id: row.id,
    pair: [row.person_a, row.person_b],
    summary: row.summary,
    changes: changes.all(row.id).map(({ season, episode, event_title, change, cue }) =>
      cue ? [season, episode, event_title, change, cue] : [season, episode, event_title, change],
    ),
  }))
}
