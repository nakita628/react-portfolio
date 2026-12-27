import initSqlJs from 'sql.js'
import type { BindParams, SqlValue, Statement } from 'sql.js'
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

/** SQLite compiled to WebAssembly (sql.js), holding one database in this tab's memory. */
export async function openDatabase() {
  const sqlite = await initSqlJs({ locateFile: () => wasmUrl })
  let db = new sqlite.Database()
  db.run(FOREIGN_KEYS)

  /** One statement with its parameters bound: the rows it returns, and the rows a write changed. */
  function query(sql: string, params: BindParams = []) {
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
      for (const statement of db.iterateStatements(script)) {
        const result = rowsOf(statement)
        if (result.columns.length > 0) last = result
      }
      return { ...last, changes: totalChanges() - before }
    },
    /** A change that must not be left half done: if it throws, the database is as it was before. */
    atomic(change: () => void) {
      // Exporting reopens the database, which forgets the pragma.
      const before = db.export()
      db.run(FOREIGN_KEYS)
      try {
        change()
      } catch (cause) {
        db.close()
        db = new sqlite.Database(before)
        db.run(FOREIGN_KEYS)
        throw cause
      }
    },
  }
}
