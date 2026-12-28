/// <reference types="bun" />
import { Database } from 'bun:sqlite'
import { readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { loadTimeline, splitScenes } from '../analyze-timeline'
import { analyzeRelationships } from '../relationships/analysis'
import { readReviewed } from '../relationships/reviewed'
import { migrateDatabase } from './migrate'

const root = resolve(import.meta.dir, '../../..')
const sql = (file: string) => readFileSync(join(import.meta.dir, file + '.sql'), 'utf8')

function markdown(source: string, season: number) {
  const raw = readFileSync(join(root, source), 'utf8').replaceAll('\r\n', '\n')
  const header = raw.match(/^---\n([\s\S]*?)\n---\n/)
  if (!header) throw new Error('Missing frontmatter in ' + source)
  const data = Bun.YAML.parse(header[1]) as Record<string, unknown>
  if (data.season !== season || typeof data.title !== 'string') {
    throw new Error('Invalid season or title in ' + source)
  }
  return {
    raw, source, title: data.title, data,
    body: raw.slice(header[0].length),
    bodyLine: header[0].split('\n').length,
  }
}

function loadShifts(db: Database, season: number, aliases: Map<string, string>) {
  const folder = 'src/content/shifts/s' + season
  const files = readdirSync(join(root, folder)).filter(file => file.endsWith('.md')).sort()
  const insertLine = db.prepare('INSERT INTO transcript_lines VALUES (?, ?, ?, ?, ?, ?)')
  for (const file of files) {
    const { source, body, data, title, bodyLine } = markdown(folder + '/' + file, season)
    const episode = Number(file.slice(0, -3))
    if (episode !== data.episode || typeof data.time !== 'string') {
      throw new Error('Invalid episode or shift time in ' + source)
    }
    db.query('INSERT INTO episodes VALUES (?, ?, ?, ?, ?)')
      .run(season, episode, title, data.time, source)
    const scenes = splitScenes(body)
    if (!scenes.length || body.split(/^---[ \t]*$/m)[0].trim()) {
      throw new Error('Expected transcript to start with a scene break in ' + source)
    }
    for (const [scene, { lines, offset }] of scenes.entries()) {
      db.query('INSERT INTO scenes VALUES (?, ?, ?, ?)').run(season, episode, scene, bodyLine + offset)
      for (const [i, line] of lines.entries()) {
        if (!line.trim()) continue
        // Keep non-roster dialogue and stage directions as context only.
        const name = line.match(/^\*\*([^:*\n]+):(?:\*\*|''')/)?.[1]
        insertLine.run(season, episode, scene, bodyLine + offset + i,
          name ? aliases.get(name) ?? null : null, line)
      }
    }
  }
}

function loadGuides(db: Database, season: number, aliases: Map<string, string>) {
  for (const language of ['zh', 'en']) {
    const source = 'src/content/relationships/s' + season + (language === 'zh' ? '.md' : '.en.md')
    const { title, body, bodyLine } = markdown(source, season)
    db.query('INSERT INTO guides VALUES (?, ?, ?, ?)').run(season, language, title, source)
    const lines = body.split('\n')
    let start = 0
    let heading = title
    for (let i = 0; i <= lines.length; i++) {
      const next = lines[i]?.match(/^#{2,6}\s+(.+)/)
      if (!next && i < lines.length) continue
      db.query('INSERT INTO guide_sections VALUES (?, ?, ?, ?, ?)')
        .run(season, language, bodyLine + Math.max(0, start - 1), heading, lines.slice(start, i).join('\n').trim())
      start = i + 1
      heading = next?.[1] ?? ''
    }
    if (language !== 'zh') continue
    for (const row of lines.filter(line => line.startsWith('|'))) {
      const [, label, kind, status] = row.split('|').map(cell => cell.trim())
      const episode = label.match(/^E(\d+)\s/)
      if (episode) {
        db.query('INSERT INTO episode_notes VALUES (?, ?, ?)').run(season, Number(episode[1]), kind)
        continue
      }
      // Never expand a group description into a clique of inferred pairwise ties.
      const names = label.split(' × ')
      if (names.length !== 2) continue
      const [a, b] = names.map(name => aliases.get(name)).sort()
      if (a && b) db.query('INSERT INTO season_relationships VALUES (?, ?, ?, ?, ?)')
        .run(season, a, b, kind, status)
    }
  }
}

function importSources(db: Database) {
  db.run(sql('inputs'))
  for (const file of ['characters', 'graph', 'seasons', 'relationships']) {
    db.run(sql('../data/' + file))
  }
  const roster = db.query<{ script_name: string; slug: string }, []>('SELECT script_name, slug FROM characters').all()
  const aliases = new Map(roster.map(p => [p.script_name, p.slug]))
  const seasons = db.query<{ season: number }, []>('SELECT season FROM seasons ORDER BY season').all()
  for (const { season } of seasons) {
    const events = markdown(`src/content/events/s${season}.md`, season)
    db.query('INSERT INTO event_sources VALUES (?, ?, ?)').run(season, events.source, events.title)
    loadShifts(db, season, aliases)
    db.run(sql(`../data/timeline-s${season}`))
    loadTimeline(db, season, events.raw, aliases)
    loadGuides(db, season, aliases)
  }
  analyzeRelationships(db, readReviewed(db))
}

/** The local snapshot and the Pages build use the same offline pipeline. */
export function buildDatabase() {
  const db = new Database(':memory:', { strict: true })
  try {
    migrateDatabase(db)
    db.transaction(() => importSources(db))()
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

/** Publish only after all input and analysis validation has succeeded. */
export function writeSnapshot(file: string, data: string | Uint8Array) {
  const temp = file + '.' + process.pid + '.tmp'
  try {
    writeFileSync(temp, data)
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}
