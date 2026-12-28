import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { afterAll, test } from 'bun:test'
import { buildDatabase } from '../db'
import { analyzeRelationships, relationshipRows, resolvePair } from './analysis'
import { parseDraft } from './draft'
import { readReviewed } from './reviewed'

const db = buildDatabase()
const [first] = readReviewed(db)
afterAll(() => db.close())

test('an unlisted speaker or a scene break interrupts the exchange', () => {
  const [a, b] = resolvePair(db, first.pair)
  db.run('SAVEPOINT sample')
  try {
    db.run(`INSERT INTO episodes VALUES (1, 999, '', '', 'sample')`)
    db.run('INSERT INTO scenes VALUES (1, 999, 0, 1), (1, 999, 1, 5)')
    const line = db.prepare("INSERT INTO transcript_lines VALUES (1, 999, ?, ?, ?, '')")
    line.run(0, 1, a)
    line.run(0, 2, null)
    line.run(0, 3, b)
    line.run(0, 4, a)
    line.run(1, 5, b)
    assert.deepEqual(db.query('SELECT source_line FROM exchanges WHERE episode = 999').values(), [[4]])
  } finally {
    db.run('ROLLBACK TO sample')
    db.run('RELEASE sample')
  }
})

test('resolved events and transcript cues point back to their Markdown sources', () => {
  const sources = new Map<string, string[]>()
  function line(path: string, number: number) {
    if (!sources.has(path)) sources.set(path, readFileSync(path, 'utf8').split(/\r?\n/))
    return sources.get(path)![number - 1]
  }
  const rows = relationshipRows(db)
  for (const { id, changes } of readReviewed(db)) {
    for (const [season, episode, title, , cue] of changes) {
      const row = rows.find(r => r.id === id && r.season === season && r.episode === episode && r.title === title)
      assert.ok(row, title)
      const [, eventNumber, eventTitle] = line(row.event_source, row.source_line).split('|')
      assert.equal(Number(eventNumber), row.event_no)
      assert.equal(eventTitle.trim(), title)
      if (!cue) continue
      assert.ok(row.transcript_line)
      const text = line(row.source, row.transcript_line)
      assert.ok(text.toLowerCase().includes(cue.toLowerCase()))
      assert.ok([row.person_a, row.person_b].some(name => text.startsWith('**' + name + ':')))
    }
  }
})

test('a broken citation or reversed duplicate rolls back the whole import', () => {
  const [a, b] = first.pair
  const [season, episode, title, text] = first.changes[0]
  const before = relationshipRows(db)
  assert.throws(() => analyzeRelationships(db, [
    { ...first, changes: [[season, episode, title, text, 'missing transcript cue']] },
  ]), /Expected one transcript match/)
  assert.deepEqual(relationshipRows(db), before)
  assert.throws(() => analyzeRelationships(db, [first, { ...first, id: undefined, pair: [b, a] }]), /UNIQUE/)
  assert.deepEqual(relationshipRows(db), before)
})

test('a draft may decline a pair but cannot publish an unsupported summary', () => {
  assert.equal(parseDraft(first.pair, 'null'), null)
  assert.throws(() => parseDraft(first.pair, '{"summary":"unverified","changes":[]}'))
})
