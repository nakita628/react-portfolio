import type { CellValue, DataRow } from 'er-data-react'
import { quoteIdentifier } from 'er-sql'
import type { SqlValue } from 'sql.js'

import type { Database, Rows } from './database'
import { generatedId } from './ids'
import { columnsOf } from './schema'
import type { Field, Model } from './schema'

const quote = (name: string) => quoteIdentifier('sqlite', name)
const tableOf = (model: Model) => quote(model.dbName ?? model.name)
const columnOf = (field: Field) => quote(field.dbName ?? field.name)

const hexOf = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

function bytesOf(hex: string) {
  if (!/^(?:[\da-f]{2})*$/iu.test(hex)) throw new Error(`Bytes are typed in as hex: ${hex} is not.`)
  return Uint8Array.from(hex.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16))
}

/** A statement as SQLite is handed it: its text, and the values for where it holds a `?`. */
export type Bound = { readonly sql: string; readonly values: readonly SqlValue[] }

/** A value as a statement typed by hand writes it: text in quotes, bytes as `X'…'`, no value as NULL. */
export function literalOf(value: SqlValue) {
  if (value === null) return 'NULL'
  if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`
  if (value instanceof Uint8Array) return `X'${hexOf(value)}'`
  // SQLite keeps what is not a number as NULL, and writes the infinite as a number too large to hold.
  if (Number.isNaN(value)) return 'NULL'
  return Number.isFinite(value) ? String(value) : value > 0 ? '9e999' : '-9e999'
}

/**
 * A statement as it would be typed by hand, which is how the studio shows what it ran: each `?`
 * gives way to its value. A `?` within a name is part of the name.
 */
export function typed({ sql, values }: Bound) {
  const left = [...values]
  const filled = sql.replaceAll(/"(?:[^"]|"")*"|\?/gu, (found) =>
    found === '?' ? literalOf(left.shift() ?? null) : found,
  )
  return `${filled};`
}

/** A value as SQLite hands it over, as a cell: bytes as hex, a Boolean column's 0 / 1 as false / true. */
function cellOf(value: SqlValue, field?: Field): CellValue {
  if (value instanceof Uint8Array) return hexOf(value)
  return field?.type === 'Boolean' && typeof value === 'number' ? value !== 0 : value
}

/** The rows a statement returned as er-data-react's tables take them: each keyed by column. */
export function recordsOf({ columns, rows }: Rows): DataRow[] {
  return rows.map((row) =>
    Object.fromEntries(columns.map((column, index) => [column, cellOf(row[index] ?? null)])),
  )
}

/** The columns a row names, and their cells as SQLite stores them: no booleans, bytes back from hex. */
function named(model: Model, row: DataRow) {
  const fields = columnsOf(model).filter((field) => Object.hasOwn(row, field.name))
  const values = fields.map((field): SqlValue => {
    const value = row[field.name] ?? null
    if (typeof value === 'boolean') return Number(value)
    return field.type === 'Bytes' && typeof value === 'string' ? bytesOf(value) : value
  })
  return { fields, values }
}

/**
 * What a write sets: the columns the row names, then what Prisma Client would add were it here.
 * That is an id for a new row whose `@default(cuid())` or the like the database knows nothing of,
 * and the time in every `@updatedAt` column, written as `@default(now())` writes it.
 */
function written(model: Model, row: DataRow, isNew: boolean) {
  const { fields, values } = named(model, row)
  const columns = fields.map(columnOf)
  const expressions = fields.map(() => '?')
  for (const field of columnsOf(model)) {
    if (Object.hasOwn(row, field.name)) continue
    const id = isNew && field.default !== null ? generatedId(field.default) : null
    if (id === null && !field.isUpdatedAt) continue
    columns.push(columnOf(field))
    expressions.push(id === null ? 'CURRENT_TIMESTAMP' : '?')
    if (id !== null) values.push(id)
  }
  return { columns, expressions, values }
}

/** `"id" IS ?` for every column of a row's key, which a NULL in it matches as well. */
function matching(model: Model, key: DataRow) {
  const { fields, values } = named(model, key)
  return { where: fields.map((field) => `${columnOf(field)} IS ?`).join(' AND '), values }
}

/**
 * Refuses to read a column the table does not have, which is how a schema ahead of its database
 * shows. SQLite itself would not: a name in double quotes that is no column it takes for a text,
 * and hands the name back as the value of every row.
 */
function expectColumns(database: Database, model: Model, fields: readonly Field[]) {
  const columns = database
    .query('SELECT name FROM pragma_table_info(?)', [model.dbName ?? model.name])
    .rows.map(([name]) => String(name).toLowerCase())
  const missing = fields.find(
    (field) => !columns.includes((field.dbName ?? field.name).toLowerCase()),
  )
  // A table that is not there has no columns at all: reading it says so itself.
  if (columns.length > 0 && missing !== undefined) {
    throw new Error(`no such column: ${missing.dbName ?? missing.name}`)
  }
}

/**
 * One page of a model's rows, keyed by field name, how many rows the search finds in all, and the
 * statement that read the page.
 */
export function readRows(
  database: Database,
  model: Model,
  page: { readonly skip: number; readonly take: number; readonly search: string },
) {
  const fields = columnsOf(model)
  expectColumns(database, model, fields)
  const searched = page.search !== ''
  const where = searched
    ? ` WHERE ${fields.map((field) => `instr(lower(CAST(${columnOf(field)} AS TEXT)), lower(?))`).join(' OR ')}`
    : ''
  const terms = searched ? fields.map(() => page.search) : []
  const from = `FROM ${tableOf(model)}${where}`
  const read: Bound = {
    sql: `SELECT ${fields.map(columnOf).join(', ')} ${from} ORDER BY rowid LIMIT ? OFFSET ?`,
    values: [...terms, page.take, page.skip],
  }
  const { rows } = database.query(read.sql, [...read.values])
  return {
    sql: typed(read),
    total: Number(database.query(`SELECT count(*) ${from}`, terms).rows[0]?.[0]),
    rows: rows.map((row): DataRow =>
      Object.fromEntries(
        fields.map((field, index) => [field.name, cellOf(row[index] ?? null, field)]),
      ),
    ),
  }
}

/** The INSERT that adds a row. */
export function insertOf(model: Model, row: DataRow): Bound {
  const { columns, expressions, values } = written(model, row, true)
  const given = `(${columns.join(', ')}) VALUES (${expressions.join(', ')})`
  return {
    sql: `INSERT INTO ${tableOf(model)} ${columns.length === 0 ? 'DEFAULT VALUES' : given}`,
    values,
  }
}

/** The UPDATE that changes the row of a key. */
export function updateOf(model: Model, key: DataRow, changes: DataRow): Bound {
  const { columns, expressions, values } = written(model, changes, false)
  const { where, values: keyValues } = matching(model, key)
  const set = columns.map((column, index) => `${column} = ${expressions[index]}`).join(', ')
  return {
    sql: `UPDATE ${tableOf(model)} SET ${set} WHERE ${where}`,
    values: [...values, ...keyValues],
  }
}

/** The DELETE that removes the row of a key. */
export function deleteOf(model: Model, key: DataRow): Bound {
  const { where, values } = matching(model, key)
  return { sql: `DELETE FROM ${tableOf(model)} WHERE ${where}`, values }
}

/**
 * Runs a write: the rows it changed itself, and the rows changed after it by the foreign keys
 * that point at them (ON DELETE, ON UPDATE), which SQLite counts apart.
 */
export function write(database: Database, { sql, values }: Bound) {
  const total = () => Number(database.query('SELECT total_changes()').rows[0]?.[0])
  const before = total()
  const { changes } = database.query(sql, [...values])
  return { changes, followed: total() - before - changes }
}
