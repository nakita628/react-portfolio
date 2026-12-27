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

/** One page of a model's rows, keyed by field name, and how many rows the search finds in all. */
export function readRows(
  database: Database,
  model: Model,
  page: { readonly skip: number; readonly take: number; readonly search: string },
) {
  const fields = columnsOf(model)
  const searched = page.search !== ''
  const where = searched
    ? ` WHERE ${fields.map((field) => `instr(lower(CAST(${columnOf(field)} AS TEXT)), lower(?))`).join(' OR ')}`
    : ''
  const terms = searched ? fields.map(() => page.search) : []
  const from = `FROM ${tableOf(model)}${where}`
  const { rows } = database.query(
    `SELECT ${fields.map(columnOf).join(', ')} ${from} ORDER BY rowid LIMIT ? OFFSET ?`,
    [...terms, page.take, page.skip],
  )
  return {
    total: Number(database.query(`SELECT count(*) ${from}`, terms).rows[0]?.[0]),
    rows: rows.map((row): DataRow =>
      Object.fromEntries(
        fields.map((field, index) => [field.name, cellOf(row[index] ?? null, field)]),
      ),
    ),
  }
}

export function insertRow(database: Database, model: Model, row: DataRow) {
  const { columns, expressions, values } = written(model, row, true)
  const given = `(${columns.join(', ')}) VALUES (${expressions.join(', ')})`
  database.query(
    `INSERT INTO ${tableOf(model)} ${columns.length === 0 ? 'DEFAULT VALUES' : given}`,
    values,
  )
}

export function updateRow(database: Database, model: Model, key: DataRow, changes: DataRow) {
  const { columns, expressions, values } = written(model, changes, false)
  const { where, values: keyValues } = matching(model, key)
  const set = columns.map((column, index) => `${column} = ${expressions[index]}`).join(', ')
  database.query(`UPDATE ${tableOf(model)} SET ${set} WHERE ${where}`, [...values, ...keyValues])
}

export function deleteRows(database: Database, model: Model, keys: readonly DataRow[]) {
  for (const key of keys) {
    const { where, values } = matching(model, key)
    database.query(`DELETE FROM ${tableOf(model)} WHERE ${where}`, values)
  }
}
