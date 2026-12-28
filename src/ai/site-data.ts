import type { Database } from 'bun:sqlite'
import { analyzeTimeline } from './analyze-timeline'
import { buildDatabase } from './db'
import { relationshipRows } from './relationships/analysis'

type Portrait = { slug: string; name: string; file: string; group: 'main' | 'supporting'; role: string }
type Group = { id: string; label: string; description: string }
type Edge = { source: string; target: string; label: string }
type Season = { number: number; label: string; hours: string; intro: string }

// Keep these queries separate from the database import. They define what the static site uses.
export function siteData(db: Database) {
  const portraits = db.query<Portrait, []>(`
    SELECT slug, name, avatar AS file, cast_group AS "group", role FROM characters ORDER BY position
  `).all()

  const edges = db.query<Edge, [string]>(
    'SELECT source, target, label FROM graph_edges WHERE group_id = ? ORDER BY position',
  )
  const groups = db.query<Group, []>(
    'SELECT id, label, description FROM graph_groups ORDER BY position',
  ).all().map(group => ({
    ...group,
    relationships: edges.all(group.id).map(edge => ({ ...edge, id: edge.source + '__' + edge.target })),
  }))

  const highlights = db.query<{ title: string; detail: string }, [number]>(
    'SELECT title, detail FROM season_highlights WHERE season = ? ORDER BY position',
  )
  const seasons = db.query<Season, []>(
    'SELECT season AS number, label, hours, intro FROM seasons ORDER BY season',
  ).all().map(season => ({
    ...season, key: `s${season.number}` as const, events: highlights.all(season.number),
  }))
  const timelines = Object.fromEntries(seasons.map(s => [s.key, analyzeTimeline(db, s.number)]))
  const relationships = relationshipRows(db)
  return { portraits, groups, seasons, timelines, relationships }
}

if (import.meta.main) {
  const db = buildDatabase()
  try {
    // Astro runs in Node. Only pass the query results across the process boundary.
    process.stdout.write(JSON.stringify(siteData(db)))
  } finally {
    db.close()
  }
}
