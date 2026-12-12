import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

const cache = globalThis as typeof globalThis & {
  opsPool?: pg.Pool
  opsLocal?: Promise<PGlite>
}

async function localDatabase() {
  const db = new PGlite(
    process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test' ? undefined : '.pglite',
  )
  try {
    await db.exec('create table if not exists schema_migrations (name text primary key)')
    const done = new Set(
      (await db.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name),
    )
    for (const file of (await readdir('migrations')).sort()) {
      if (!file.endsWith('.sql') || done.has(file)) continue
      const migration = await readFile(`migrations/${file}`, 'utf8')
      await db.transaction(async (tx) => {
        await tx.exec(migration)
        await tx.query('insert into schema_migrations (name) values ($1)', [file])
      })
    }
    return db
  } catch (error) {
    await db.close().catch(() => undefined)
    throw error
  }
}

export type Query = <T = unknown>(sql: string, args: unknown[]) => Promise<T[]>

export async function transaction<T>(work: (query: Query) => Promise<T>) {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) {
    if (process.env.CURSOR_APP_ID || process.env.VERCEL) throw new Error('Postgres is required')
    cache.opsLocal ??= localDatabase().catch((error) => {
      cache.opsLocal = undefined
      throw error
    })
    return (await cache.opsLocal).transaction((tx) =>
      work(async <R>(sql: string, args: unknown[]) => (await tx.query<R>(sql, args)).rows),
    )
  }
  cache.opsPool ??= new pg.Pool({ connectionString: url, max: 5 })
  const client = await cache.opsPool.connect()
  try {
    await client.query('begin')
    const result = await work(async (sql, args) => (await client.query(sql, args)).rows)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}
