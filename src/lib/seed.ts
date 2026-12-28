import { quoteIdentifier, splitStatements } from 'er-sql'

import type { Database } from './database'
import { CONNECT_ROWS, UNCHECKED_ROWS } from './reading'
import { literalOf } from './rows'
import { SAMPLE_ROWS } from './sample'
import { tablesOf } from './sql'

// The seed: the rows a reset puts back once the migrations have made the tables again, as
// `prisma db seed` does. Here it is a list of statements: an INSERT a table, and after them what
// ties together the rows of tables that point at each other.

/** A statement of the seed, what came of running it last, and whether a reset would still run it. */
export type Seeded = {
  readonly sql: string
  /** The rows it added when the seed last ran; null when it has not run since the seed was made. */
  readonly changes: number | null
  /** Why SQLite refused it when the seed last ran; null when it did not. */
  readonly error: string | null
  /** Why a reset would refuse it, the tables being what they are now; null when it would not. */
  readonly unfit: string | null
}

/** The seed the studio opens with: the sample's rows. */
export const sampleSeed = () =>
  splitStatements(SAMPLE_ROWS).map((statement) => `${statement.trim()};`)

/**
 * Runs a seed on tables that hold no rows, as a reset does. A statement at a time, so that one
 * the tables no longer take (they have changed since it was written) does not stop the rest.
 */
export function sow(database: Pick<Database, 'run'>, statements: readonly string[]) {
  return statements.map((sql): Seeded => {
    try {
      return { sql, changes: database.run(sql).changes, error: null, unfit: null }
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause)
      return { sql, changes: 0, error, unfit: error }
    }
  })
}

/**
 * A seed with each statement marked by whether a reset would still run it, for when the tables
 * have changed since it last ran. It is tried where a reset runs it: on a database made from
 * nothing by the migrations, which is one of its own here, closed again.
 */
export function fitted(
  database: Database,
  migrations: readonly string[],
  seed: readonly Seeded[],
): readonly Seeded[] {
  const trial = database.scratch()
  try {
    for (const sql of migrations) trial.run(sql)
    const tried = sow(
      trial,
      seed.map(({ sql }) => sql),
    )
    return seed.map((statement, index) => ({ ...statement, unfit: tried[index]?.error ?? null }))
  } catch {
    // Not to be met: each of the migrations has run before. The seed stays marked as it was.
    return seed
  } finally {
    trial.close()
  }
}

/** A foreign key of a table: the table it points at, and those of its columns that may hold nothing. */
type Link = { readonly to: string; readonly spare: readonly string[] }

/** The foreign keys of a table, `nullable` being its columns that take NULL. */
function linksOf(database: Database, table: string, nullable: ReadonlySet<string>): Link[] {
  const links = new Map<unknown, { readonly to: string; readonly spare: string[] }>()
  const keys = database.query('SELECT id, "table", "from" FROM pragma_foreign_key_list(?)', [table])
  for (const [id, to, from] of keys.rows) {
    const link = links.get(id) ?? { to: String(to).toLowerCase(), spare: [] }
    if (nullable.has(String(from))) link.spare.push(String(from))
    links.set(id, link)
  }
  return [...links.values()]
}

/**
 * The tables with each after the ones its rows point at, so that a row is there before a row
 * that points at it. Tables that point at each other in a ring have no such order. One of them
 * goes first then, with the columns to leave empty until the rest is in (`late`): SQLite does
 * not check a foreign key while a column of it holds nothing. Where no table of the ring has
 * such a column, `late` is null: its rows only go in with the checks off.
 */
function inOrder<Table extends { readonly name: string }>(
  tables: readonly Table[],
  linksOf: (table: Table) => readonly Link[],
) {
  const links = new Map(tables.map((table) => [table, linksOf(table)]))
  const placed: { readonly table: Table; readonly late: readonly string[] | null }[] = []
  const left = [...tables]
  while (left.length > 0) {
    const waiting = new Set(left.map(({ name }) => name.toLowerCase()))
    // That a table points at itself is no matter: its rows go in with one statement, and are
    // checked after it.
    const ahead = (table: Table) =>
      (links.get(table) ?? []).filter(
        ({ to }) => to !== table.name.toLowerCase() && waiting.has(to),
      )
    const free = left.findIndex((table) => ahead(table).length === 0)
    const loose =
      free === -1
        ? left.findIndex((table) => ahead(table).every(({ spare }) => spare.length > 0))
        : free
    const [table] = left.splice(Math.max(loose, 0), 1)
    if (table === undefined) break
    placed.push({
      table,
      late: loose === -1 ? null : [...new Set(ahead(table).flatMap(({ spare }) => spare))],
    })
  }
  return placed
}

/**
 * The rows the database holds, written as a seed that puts them back, and how many rows that
 * is: an INSERT a table, with every column of every row, each table after the ones its rows
 * point at. Where tables point at each other, the rows of one go in with the columns that point
 * at the others left empty, and an UPDATE a row fills those in once every row is there.
 */
export function seedOf(database: Database) {
  const quote = (name: string) => quoteIdentifier('sqlite', name)
  const placed = inOrder(tablesOf(database), ({ name, columns }) =>
    linksOf(
      database,
      name,
      new Set(columns.filter(({ nullable }) => nullable).map((column) => column.name)),
    ),
  )
  const inserts: string[] = []
  const updates: string[] = []
  let count = 0
  let unchecked = false
  for (const { table, late } of placed) {
    const names = table.columns.map(({ name }) => name)
    const { rows } = database.query(
      `SELECT ${names.map(quote).join(', ')} FROM ${quote(table.name)} ORDER BY rowid`,
    )
    if (rows.length === 0) continue
    const held = new Set(late ?? [])
    const values = rows.map(
      (row) =>
        `  (${row.map((value, at) => (held.has(names[at] ?? '') ? 'NULL' : literalOf(value))).join(', ')})`,
    )
    inserts.push(
      `INSERT INTO ${quote(table.name)} (${names.map(quote).join(', ')}) VALUES\n${values.join(',\n')};`,
    )
    count += rows.length
    unchecked ||= late === null
    if (held.size === 0) continue
    const key = database
      .query('SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk', [table.name])
      .rows.map(([name]) => String(name))
    rows.forEach((row, at) => {
      const value = (name: string) => row[names.indexOf(name)] ?? null
      const set = names
        .filter((name) => held.has(name) && value(name) !== null)
        .map((name) => `${quote(name)} = ${literalOf(value(name))}`)
      if (set.length === 0) return
      // A table without a key numbers its rows as they go in, from 1.
      const where =
        key.length === 0
          ? `rowid = ${at + 1}`
          : key.map((name) => `${quote(name)} = ${literalOf(value(name))}`).join(' AND ')
      updates.push(`UPDATE ${quote(table.name)} SET ${set.join(', ')} WHERE ${where};`)
    })
  }
  const tied = updates.map((sql, at) => (at === 0 ? `-- ${CONNECT_ROWS}\n${sql}` : sql))
  return {
    statements: unchecked
      ? [
          `-- ${UNCHECKED_ROWS}\nPRAGMA foreign_keys=OFF;`,
          ...inserts,
          ...tied,
          'PRAGMA foreign_keys=ON;',
        ]
      : [...inserts, ...tied],
    rows: count,
  }
}
