import initSqlJs from 'sql.js'
import type { BindParams, Database as Sqlite, SqlValue, Statement } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'

export type Rows = { readonly columns: readonly string[]; readonly rows: readonly SqlValue[][] }

export type Database = Awaited<ReturnType<typeof openDatabase>>

// SQLite leaves foreign keys unchecked unless a connection asks for them, as Prisma's drivers do.
const FOREIGN_KEYS = 'PRAGMA foreign_keys = ON'

/** Steps a prepared statement to its end. It is freed here only when it fails: its owner frees it otherwise. */
function rowsOf(statement: Statement): Rows {
  try {
    const rows: SqlValue[][] = []
    while (statement.step()) rows.push(statement.get())
    return { columns: statement.getColumnNames(), rows }
  } catch (cause) {
    statement.free()
    throw cause
  }
}

/** How a database is asked: `current` is asked for it with every call, as it may have been replaced. */
function connectionTo(current: () => Sqlite) {
  /** One statement with its parameters bound: the rows it returns, and the rows a write changed. */
  function query(sql: string, params: BindParams = []) {
    const db = current()
    const statement = db.prepare(sql, params)
    const result = rowsOf(statement)
    statement.free()
    return { ...result, changes: db.getRowsModified() }
  }

  const totalChanges = () => Number(query('SELECT total_changes()').rows[0]?.[0])

  return {
    query,
    /** A script of statements: the rows of the last one that reads any, and the rows it changed. */
    run(script: string): Rows & { readonly changes: number } {
      const before = totalChanges()
      let last: Rows = { columns: [], rows: [] }
      for (const statement of current().iterateStatements(script)) {
        const result = rowsOf(statement)
        if (result.columns.length > 0) last = result
      }
      return { ...last, changes: totalChanges() - before }
    },
  }
}

/** SQLite compiled to WebAssembly (sql.js), holding one database in this tab's memory. */
export async function openDatabase() {
  const sqlite = await initSqlJs({ locateFile: () => wasmUrl })
  const open = (bytes?: Uint8Array) => {
    const opened = new sqlite.Database(bytes)
    opened.run(FOREIGN_KEYS)
    return opened
  }
  let db = open()

  return {
    ...connectionTo(() => db),
    /** A change that must not be left half done: if it throws, the database is as it was before. */
    atomic(change: () => void) {
      // Exporting reopens the database, which forgets the pragma.
      const before = db.export()
      db.run(FOREIGN_KEYS)
      try {
        change()
      } catch (cause) {
        db.close()
        db = open(before)
        throw cause
      }
    },
    /** Empties the database: one with no table and no row takes its place. */
    reset() {
      db.close()
      db = open()
    },
    /**
     * A second database, empty and apart from this one, to be closed when done with. Prisma's
     * engine replays migrations into one to see what they make (its shadow database).
     */
    scratch() {
      const other = open()
      return { ...connectionTo(() => other), close: () => other.close() }
    },
    /**
     * A second database that holds what this one holds now, apart from it, to be closed when done
     * with: what would come of a change is tried on one.
     */
    copy() {
      // Exporting reopens the database, which forgets the pragma.
      const bytes = db.export()
      db.run(FOREIGN_KEYS)
      const other = open(bytes)
      return { ...connectionTo(() => other), close: () => other.close() }
    },
  }
}
