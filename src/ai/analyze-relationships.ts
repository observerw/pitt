import { join } from 'node:path'
import { buildDatabase, writeSnapshot } from './db'
import { databasePath } from './db/migrate'
import { analyzeRelationships, renderRelationships, resolvePair } from './relationships/analysis'
import { listCandidates, pairEvidence } from './relationships/evidence'
import type { Analysis } from './relationships/reviewed'

const usage = 'bun run ai:relationships [--candidates | --evidence NAME NAME | --draft NAME NAME]'
const reportPath = join(import.meta.dir, 'relationships.md')

async function main([mode, ...args]: string[]) {
  const db = buildDatabase()
  try {
    if (mode === '--evidence' || mode === '--draft') {
      resolvePair(db, args)
      const evidence = pairEvidence(db, args as Analysis['pair'])
      if (mode === '--evidence') {
        console.log(JSON.stringify(evidence, null, 2))
        return
      }
      const { draftRelationship } = await import('./relationships/draft')
      const draft = await draftRelationship(evidence)
      if (draft) analyzeRelationships(db, [draft])
      console.log(JSON.stringify(draft, null, 2))
      return
    }
    if (args.length || (mode && mode !== '--candidates' && mode !== '--db-only')) throw new Error(usage)
    if (mode === '--candidates') {
      console.log(JSON.stringify(listCandidates(db), null, 2))
      return
    }
    const report = renderRelationships(db)
    writeSnapshot(databasePath, db.serialize())
    if (mode !== '--db-only') writeSnapshot(reportPath, report)
    const counts = db.query(`
      SELECT (SELECT count(*) FROM characters) AS characters,
             (SELECT count(*) FROM episodes) AS episodes,
             (SELECT count(*) FROM events) AS events,
             (SELECT count(*) FROM relationships) AS relationships,
             (SELECT count(*) FROM relationship_developments) AS developments
    `).get()
    console.log(databasePath, counts)
    if (mode !== '--db-only') console.log(reportPath)
  } finally {
    db.close()
  }
}

if (import.meta.main) await main(process.argv.slice(2))
