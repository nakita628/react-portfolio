import type { DataRow } from 'er-data-react'
import { explainStatement, planOf } from 'er-sql'
import type { QueryPlan, StatementAnalysis } from 'er-sql'

import type { Database, Rows } from './database'
import { recordsOf } from './rows'

/** What SQLite answered a statement with: its rows and how many it changed, or why it did not run. */
export type Outcome =
  | {
      readonly columns: readonly string[]
      readonly rows: readonly DataRow[]
      readonly changes: number
      readonly ms: number
    }
  | { readonly error: string }

/** How SQLite would run a statement: nothing of either until it is asked. */
export type Plan = { readonly plan: QueryPlan | null; readonly error: string | null }

/**
 * The tables as SQLite has them, which is what a statement runs against: the schema's once it is
 * applied, and the join tables Prisma keeps for its implicit many-to-many relations.
 */
export function tablesOf(database: Database) {
  const tables = database.query(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  )
  return tables.rows.map(([table]) => ({
    name: String(table),
    columns: database
      .query('SELECT name, type, "notnull" FROM pragma_table_info(?)', [table ?? null])
      .rows.map(([name, type, notNull]) => ({
        name: String(name),
        dataType: String(type),
        nullable: notNull === 0,
      })),
  }))
}

/** The tables a statement touches and the columns it reads of each, as the diagram lights them up. */
export function touchedOf(statement: StatementAnalysis | null) {
  if (statement === null || statement.tables.length === 0) return null
  const touched = new Map<string, Set<string>>()
  for (const table of statement.tables) {
    const columns = touched.get(table.name.toLowerCase()) ?? new Set()
    for (const column of table.columnsUsed) columns.add(column.toLowerCase())
    touched.set(table.name.toLowerCase(), columns)
  }
  return touched
}

/** Runs a statement and times it. */
export function outcomeOf(run: () => Rows & { readonly changes: number }): Outcome {
  const started = performance.now()
  try {
    const result = run()
    const ms = Math.round(performance.now() - started)
    return { columns: result.columns, rows: recordsOf(result), changes: result.changes, ms }
  } catch (cause) {
    return { error: String(cause) }
  }
}

/** Asks SQLite how it would run a statement, without running it. */
export function planFor(database: Database, sql: string): Plan {
  try {
    const rows = recordsOf(database.query(explainStatement('sqlite', sql)))
    return { plan: planOf('sqlite', rows), error: null }
  } catch (cause) {
    return { plan: null, error: String(cause) }
  }
}
