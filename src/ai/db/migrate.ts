import { Database } from 'bun:sqlite'
import { join } from 'node:path'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { migrate } from 'drizzle-orm/bun-sqlite/migrator'

export const databasePath = join(import.meta.dir, '../pitt.sqlite')

export function migrateDatabase(db: Database) {
  // Foreign key enforcement is per connection and cannot be changed in a migration transaction.
  db.run('PRAGMA foreign_keys = ON')
  migrate(drizzle(db), { migrationsFolder: join(import.meta.dir, 'migrations') })
}

if (import.meta.main) {
  const db = new Database(process.argv[2] ?? databasePath, { create: true })
  try {
    migrateDatabase(db)
    console.table(db.query('SELECT created_at, hash FROM __drizzle_migrations ORDER BY created_at').all())
  } finally {
    db.close()
  }
}
