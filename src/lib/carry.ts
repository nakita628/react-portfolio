import { quoteIdentifier, splitTopLevel } from 'er-sql'
import type { SqlValue } from 'sql.js'

import type { Database } from './database'
import {
  addedColumnOf,
  bare,
  copyOf,
  DATA_MIGRATION,
  declaredIn,
  namesOf,
  numbered,
  pointersOf,
  readingsOf,
  statementsOf,
} from './reading'
import type { Copy } from './reading'
import { columnsOf, dataFields } from './schema'
import type { Schema } from './schema'
import { tablesOf } from './sql'

// Data migration: what becomes of the rows a table already holds when a migration changes its
// shape. Prisma's SQL changes the shape and copies over what fits as it is. The rest is a
// decision, and Prisma leaves it to whoever edits migration.sql by hand after `prisma migrate
// dev --create-only`. Here each decision is a question, and its answer is written into the SQL.

/**
 * How a question may be answered. `nothing` leaves the SQL as Prisma wrote it; `table` moves the
 * rows of a table that is dropped into one the migration makes, or (a `split`) makes the rows of
 * such a table from those of one that stays, and `some` does that for the rows alone that hold
 * something to bring; `suffix` and `delete` are for rows that repeat what is to be unique: make
 * their values differ, or take them away.
 */
export type Way =
  | 'nothing'
  | 'value'
  | 'column'
  | 'expression'
  | 'cast'
  | 'table'
  | 'some'
  | 'suffix'
  | 'delete'

/** An answer as it is given: the way chosen, and what was typed or picked for the ways that take something. */
export type Answer = {
  readonly way: Way
  readonly value: string
  readonly column: string
  readonly expression: string
  readonly table: string
}

export const NO_ANSWER: Answer = {
  way: 'nothing',
  value: '',
  column: '',
  expression: '',
  table: '',
}

/** What is wrong with an answer, for a page to say in its language; `detail` is what it is about. */
export type Mistake = {
  readonly kind:
    | 'empty'
    | 'integer'
    | 'number'
    | 'boolean'
    | 'enum'
    | 'bytes'
    | 'datetime'
    | 'shape'
    | 'name'
    | 'sqlite'
  readonly detail: string
}

/** How a value is typed in for a column, and the values to pick from where it takes only some. */
export type Typed = {
  readonly input: 'text' | 'integer' | 'number' | 'boolean' | 'enum' | 'bytes' | 'datetime'
  readonly options: readonly string[]
}

/** A column an answer may read for a row. */
export type Source = {
  /** The column; `<table>.<column>` for one of another table. */
  readonly name: string
  /** Whether the migration takes it away: the table loses the column, or is dropped. */
  readonly leaving: boolean
  /**
   * The table that is dropped, for a column of one: what the row gets is looked up in the row of
   * it that points at this one, or that this one points at. Null for a column of the row itself.
   */
  readonly of: string | null
  /** For such a column: the rows that have more than one row to look it up in, and get the first. */
  readonly several: number
  /** What is written for it where that is not the column by its name: the lookup. */
  readonly sql: string | null
}

/**
 * What a migration leaves open about the rows of a table: about one column of them, or about
 * where they go when the table is dropped (`move`), or about what is made of them in a table
 * the migration makes (`split`).
 */
export type Question = {
  /**
   * What its answer is kept by: `<table>.<column>`, with the table the column is in from now
   * on; for a `move`, the table that is dropped, and for a `split` both tables.
   */
  readonly id: string
  /** The table that holds the rows now. */
  readonly table: string
  /**
   * The table the column is in once the migration has run, which is another where the rows are
   * moved or a table is made from them; for a `split`, the table that is made, and for a `move`
   * the one that takes the rows, if any does.
   */
  readonly result: string
  /** The column in question, or those that are to be unique together; none for a `move` or `split`. */
  readonly column: string
  /**
   * `fill`: the column is new, and the rows already there have nothing for it. `require`: it took
   * NULL and no longer does, and rows hold NULL there. `retype`: its values are to be kept as
   * another type. `move`: the table is dropped, rows and all, while the migration makes a table
   * that could take them, as it does for a model given another name. `split`: the table stays
   * and loses a column, while the migration makes a table its rows could be the making of, as
   * where a column moves out into a table of its own. `unique`: no two rows may hold the same
   * there from now on, and rows hold what a row before them does. `stale`: the column is of an
   * enum, and rows hold a value there that the enum of the schema does not have: SQLite keeps
   * an enum as text, so no migration of Prisma's changes it.
   */
  readonly kind: 'fill' | 'require' | 'retype' | 'move' | 'split' | 'unique' | 'stale'
  /**
   * How the column is declared from now on, and how it was; null for a new one. For a `stale`:
   * the enum the column is of, and the value the rows hold that it does not have.
   */
  readonly declared: string
  readonly was: string | null
  /**
   * The rows in question: all the table holds, for `require` those that hold NULL there, for
   * `unique` those that repeat an earlier row, and for a `stale` those that hold the value.
   */
  readonly rows: number
  /** Whether SQLite refuses the migration while nothing is given. */
  readonly blocking: boolean
  readonly ways: readonly Way[]
  /**
   * What the way `column` may take: the columns of the row as it is now, and those of a table
   * the migration drops that the row is tied to by a foreign key. For a `split`, the columns the
   * new table takes as they are, which is what a row has to bring: the way `some` leaves out
   * the rows that hold nothing in any of them.
   */
  readonly sources: readonly Source[]
  /**
   * For a `move`: the tables the migration makes that could take the rows, the likeliest first.
   * For a `split`, the table it is about.
   */
  readonly targets: readonly string[]
  /** For a `split`: the columns the table loses that hold a value, which is why it is asked. */
  readonly lost: readonly string[]
  readonly typed: Typed
  /**
   * What the answer writes into the SQL; null while it is `nothing`, or mistaken. For a `move`
   * or a `split`, the table the rows are copied into, and for `unique` or a `stale` the
   * statement written in.
   */
  readonly written: string | null
  /**
   * For a `move` or a `split` that is answered: the columns the copy fills, each with the column
   * it takes. The two differ where the sides of a join table change places, and where a new row
   * is given the key of the row it is made from.
   */
  readonly pairs: readonly (readonly [string, string])[]
  readonly mistake: Mistake | null
}

/** What a migration takes from the rows, or what in the rows stands in its way. */
export type Loss =
  | {
      /** A column goes that `rows` rows hold a value in. `into`: the columns an answer carries it into. */
      readonly kind: 'column'
      readonly table: string
      readonly column: string
      readonly rows: number
      readonly into: readonly string[]
    }
  | {
      /**
       * A table goes that holds `rows` rows. `into`: the table an answer moves them into.
       * `takers`: the columns of other tables (`Table.column`) a question lets take their
       * values from it, and `taken`: those of them an answer does fill from it.
       */
      readonly kind: 'table'
      readonly table: string
      readonly rows: number
      readonly into: string | null
      readonly takers: readonly string[]
      readonly taken: readonly string[]
    }

/** The first rows of a table, each value as it is shown (null for NULL), and how many it holds. */
export type Sample = {
  readonly columns: readonly string[]
  readonly rows: readonly (readonly (string | null)[])[]
  readonly total: number
}

/** What came of running a migration on a copy of the database. */
export type Trial = {
  /** Why SQLite refuses it as the rows stand; null when it takes it. */
  readonly refused: string | null
  /**
   * The tables whose rows are in question, as they are and as they would be in `result`, the
   * table that holds them afterwards: null for one that is not there. `only`: the rows shown
   * are not the first of the table but those in question, which hold the same in what is to be
   * unique (`repeated`) or a value their enum does not have (`stale`).
   */
  readonly peeks: readonly {
    readonly table: string
    readonly result: string
    readonly only: Only['what'] | null
    readonly before: Sample | null
    readonly after: Sample | null
  }[]
  /** The columns given another `type` in which `rows` values would not be of it. */
  readonly misfits: readonly {
    readonly table: string
    readonly column: string
    readonly type: string
    readonly rows: number
  }[]
  /** The rows that would point at a row of `parent` that is not there. */
  readonly dangling: readonly {
    readonly table: string
    readonly parent: string
    readonly rows: number
  }[]
  /** The tables that would be left with fewer rows than they hold, without being dropped. */
  readonly shrunk: readonly {
    readonly table: string
    readonly before: number
    readonly after: number
  }[]
}

/** What the next migration means for the rows already there. */
export type Carry = {
  /** The migration.sql to run: Prisma's, with the answers written into it. */
  readonly sql: string
  /** The tables it changes that hold rows, each with what it asks and what it takes. */
  readonly tables: readonly {
    readonly table: string
    readonly rows: number
    readonly questions: readonly Question[]
    readonly losses: readonly Loss[]
  }[]
  readonly trial: Trial
}

const PEEK_ROWS = 5
const SHOWN_LENGTH = 48

const quote = (name: string) => quoteIdentifier('sqlite', name)
const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))
const mistake = (kind: Mistake['kind'], detail = ''): Mistake => ({ kind, detail })

/** The type a column is declared with: the first word of how it is declared. */
export const typeOf = (declared: string) => (/^\w+/u.exec(declared)?.[0] ?? '').toUpperCase()

type Reader = Pick<Database, 'query'>

/** A number SQLite counts; 0 where it cannot, as for a table that is not there. */
function count(database: Reader, sql: string) {
  try {
    return Number(database.query(sql).rows[0]?.[0] ?? 0)
  } catch {
    return 0
  }
}

const columnsIn = (database: Reader, table: string) =>
  database
    .query('SELECT name FROM pragma_table_info(?)', [table])
    .rows.map(([name]) => String(name))

/** The table each column of a table in the database points at. */
const referencesIn = (database: Reader, table: string) =>
  new Map(
    database
      .query('SELECT "from", "table" FROM pragma_foreign_key_list(?)', [table])
      .rows.map(([column, parent]) => [String(column), String(parent)]),
  )

/** The same with the column of that table each points at, for the keys of one column. */
const pointersIn = (database: Reader, table: string) =>
  new Map(
    database
      .query(
        `SELECT "from", "table", "to" FROM pragma_foreign_key_list(?1)
         WHERE id IN (SELECT id FROM pragma_foreign_key_list(?1) GROUP BY id HAVING count(*) = 1)`,
        [table],
      )
      .rows.map(([column, parent, key]) => [
        String(column),
        { table: String(parent), column: key === null ? null : String(key) },
      ]),
  )

/** The column the rows of a table are known by, where that is one. */
function keyIn(database: Reader, table: string) {
  const keys = database.query('SELECT name FROM pragma_table_info(?) WHERE pk > 0', [table]).rows
  return keys.length === 1 ? String(keys[0]?.[0]) : null
}

/** Whether no two rows of a table may hold the same in a column: it is the key, or a unique index is on it alone. */
function uniqueIn(database: Reader, table: string, column: string) {
  if (keyIn(database, table) === column) return true
  try {
    const { rows } = database.query(
      `SELECT count(*) FROM pragma_index_list(?1) AS list
       WHERE list."unique" = 1
         AND (SELECT group_concat(name, char(10)) FROM pragma_index_info(list.name)) = ?2`,
      [table, column],
    )
    return Number(rows[0]?.[0] ?? 0) > 0
  } catch {
    return false
  }
}

/** How SQLite keeps a value of each declared type: what `typeof` says of one that is of it. */
const KEPT_AS: Readonly<Record<string, readonly string[]>> = {
  INTEGER: ['integer'],
  BIGINT: ['integer'],
  REAL: ['real', 'integer'],
  DECIMAL: ['integer', 'real'],
  BOOLEAN: ['integer'],
  TEXT: ['text'],
}

const INPUTS: Readonly<Record<string, Typed['input']>> = {
  INTEGER: 'integer',
  BIGINT: 'integer',
  REAL: 'number',
  DECIMAL: 'number',
  BOOLEAN: 'boolean',
  BLOB: 'bytes',
  DATETIME: 'datetime',
}

/** How a value is typed in for a column: as its field in the schema says, else as its SQL type does. */
function typedOf(schema: Schema, table: string, column: string, declared: string): Typed {
  const model = schema.models.find((one) => (one.dbName ?? one.name) === table)
  const field = model?.fields.find(
    (one) => one.kind !== 'object' && (one.dbName ?? one.name) === column,
  )
  if (model !== undefined && field !== undefined) {
    if (field.type === 'Bytes') return { input: 'bytes', options: [] }
    if (field.type === 'DateTime' && !field.isList) return { input: 'datetime', options: [] }
    const typed = dataFields(model, schema.enums).find(({ name }) => name === field.name)
    if (typed !== undefined) return { input: typed.input, options: typed.options ?? [] }
  }
  return { input: INPUTS[typeOf(declared)] ?? 'text', options: [] }
}

const MOMENT = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/u

/**
 * A date and time typed in, as SQL writes it and as `CURRENT_TIMESTAMP` keeps one, which is how
 * the rows of a `@default(now())` hold theirs: `'2026-01-31 09:00:00'`. The time may be left
 * out, and `now` is the moment the migration runs. Null for what is neither.
 */
function momentOf(typed: string) {
  if (/^now$/iu.test(typed)) return 'CURRENT_TIMESTAMP'
  const [, year, month, day, hour = '00', minute = '00', second = '00'] = MOMENT.exec(typed) ?? []
  if (year === undefined) return null
  const text = `${year}-${month}-${day} ${hour}:${minute}:${second}`
  const read = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`)
  // A day the month has not is no date, or is read as one of the month after.
  if (Number.isNaN(read.getTime())) return null
  return read.toISOString().slice(0, 19).replace('T', ' ') === text ? `'${text}'` : null
}

/** A value typed in for a column, as SQL writes it; or what is wrong with it. */
function literalOf({ input, options }: Typed, text: string): string | Mistake {
  const typed = text.trim()
  if (typed === '') return mistake('empty', input)
  if (input === 'integer') return /^-?\d+$/u.test(typed) ? typed : mistake('integer')
  if (input === 'datetime') return momentOf(typed) ?? mistake('datetime')
  if (input === 'number') {
    return Number.isFinite(Number(typed)) ? String(Number(typed)) : mistake('number')
  }
  if (input === 'boolean') {
    return typed === 'true' || typed === 'false' ? typed : mistake('boolean')
  }
  if (input === 'bytes') {
    return /^(?:[\da-f]{2})+$/iu.test(typed) ? `X'${typed.toUpperCase()}'` : mistake('bytes')
  }
  if (input === 'enum' && !options.includes(text)) return mistake('enum', options.join(', '))
  return `'${text.replaceAll("'", "''")}'`
}

const QUOTED = /"(?:[^"]|"")*"|'(?:[^']|'')*'/gu

/**
 * What is wrong with an expression typed in to be written into a statement; null when SQLite
 * reads it over the rows of `source`. It has to be one expression, with nothing that ends the
 * statement around it or comments the rest of it out, and every name it holds in double quotes
 * has to be one of `known`: SQLite takes a name it does not know for a text, without a word.
 */
function expressionMistake(
  database: Reader,
  source: string,
  expression: string,
  known: ReadonlySet<string>,
): Mistake | null {
  const text = expression.trim()
  if (text === '') return mistake('empty')
  const plain = text.replaceAll(QUOTED, '')
  let depth = 0
  for (const character of plain) {
    if (character === '(') depth += 1
    if (character === ')') depth -= 1
    if (depth < 0) break
  }
  if (depth !== 0 || /["';]|--|\/\*/u.test(plain) || splitTopLevel(text).length !== 1) {
    return mistake('shape')
  }
  // A name the expression gives to something itself (`AS "n"`) is its own to use.
  const own = new Set(
    [...text.replaceAll(/'(?:[^']|'')*'/gu, "''").matchAll(/\bAS\s+"((?:[^"]|"")+)"/giu)].map(
      ([, name = '']) => name.replaceAll('""', '"').toLowerCase(),
    ),
  )
  const unknown = namesOf(text).find(
    (name) => !known.has(name.toLowerCase()) && !own.has(name.toLowerCase()),
  )
  if (unknown !== undefined) return mistake('name', unknown)
  try {
    database.query(`SELECT (${text}) FROM ${quote(source)} LIMIT 0`)
    return null
  } catch (cause) {
    return mistake('sqlite', messageOf(cause))
  }
}

/**
 * An answer as it stands for a question: a way the question does not offer is `nothing`, and
 * the column picked, while none is, is the first the question lists, which is the likeliest:
 * what a renamed field leaves behind, before the columns that stay.
 */
export function answerTo(
  { ways, sources, targets }: Pick<Question, 'ways' | 'sources' | 'targets'>,
  given: Answer | undefined,
): Answer {
  const answer = given ?? NO_ANSWER
  const picked = sources.some(({ name }) => name === answer.column)
  const [first] = sources
  return {
    ...answer,
    way: ways.includes(answer.way) ? answer.way : 'nothing',
    column: picked ? answer.column : (first?.name ?? ''),
    table: targets.includes(answer.table) ? answer.table : (targets[0] ?? ''),
  }
}

/** A table as a move reads it: its columns, and the table each of them points at. */
type Shape = {
  readonly name: string
  readonly columns: readonly string[]
  readonly references: ReadonlyMap<string, string>
}

/** A table the migration makes: where its statement stands, how it declares each column, and the column each foreign key names. */
type Made = Shape & {
  readonly at: number
  readonly declared: ReadonlyMap<string, string>
  readonly pointers: ReadonlyMap<string, { readonly table: string; readonly column: string | null }>
}

/**
 * A table that stays and is made again without some of its columns, as a split reads it: `lost`
 * are those of them that hold a value, `optional` the columns that take NULL, and `key` is the
 * column its rows are known by where that is one.
 */
type Lender = Shape & {
  readonly at: number
  readonly rows: number
  readonly lost: readonly string[]
  readonly optional: ReadonlySet<string>
  readonly key: string | null
}

/** The table Prisma keeps a many-to-many relation in: `A` and `B`, each pointing at one side. */
const isJoin = ({ name, columns, references }: Shape) =>
  name.startsWith('_') && columns.join() === 'A,B' && references.size === 2

/**
 * The columns of `into` that a copy of the rows of `from` fills, each with the column of `from`
 * it takes; null when none pair. Columns pair by name. Not so `A` and `B` of a join table, which
 * Prisma gives to the two models in the order of their names: there each goes with the side it
 * points at, and `moves` says where the rows of a side that is dropped go.
 */
function pairsOf(
  from: Shape,
  into: Shape,
  moves: ReadonlyMap<string, string>,
): readonly (readonly [string, string])[] | null {
  if (!isJoin(from) || !isJoin(into)) {
    const shared = into.columns.filter((column) => from.columns.includes(column))
    return shared.length === 0 ? null : shared.map((column) => [column, column] as const)
  }
  const side = (shape: Shape, column: string) => {
    const table = shape.references.get(column) ?? ''
    return shape === from ? (moves.get(table) ?? table) : table
  }
  const taken = new Set<string>()
  const pairs = new Map<string, string>()
  for (const column of into.columns) {
    const same = from.columns.filter(
      (one) => !taken.has(one) && side(from, one) === side(into, column),
    )
    const [only] = same
    if (same.length !== 1 || only === undefined) continue
    pairs.set(column, only)
    taken.add(only)
  }
  const open = into.columns.filter((column) => !pairs.has(column))
  const rest = from.columns.filter((column) => !taken.has(column))
  // The side whose model has another name now is the one that is left over.
  if (open.length === 1 && rest.length === 1) pairs.set(open[0] ?? '', rest[0] ?? '')
  if (pairs.size === into.columns.length) {
    return into.columns.map((column) => [column, pairs.get(column) ?? column] as const)
  }
  // A model related to itself has one table on both sides: A stays A.
  const single = (shape: Shape) => new Set(shape.references.values()).size === 1
  return single(from) && single(into)
    ? into.columns.map((column) => [column, column] as const)
    : null
}

/** What the answer to a `move` is kept by, which is not how a question about a column is. */
const moveId = (table: string) => `${table} \u2192`
/** And what the answer to a `split` is kept by: the table that lends its rows, and the one made of them. */
const splitId = (from: string, into: string) => `${from} \u2192 ${into}`

/**
 * How the rows of `into`, a table the migration makes, are made from those of `from`, a table
 * that stays: the columns a copy fills, each with the column of `from` it takes. `bring` are the
 * columns a row has to hold a value in to have anything for the new table, and where it `must`,
 * a row that holds none has no place there at all. Null where nothing says that `into` is made
 * of what `from` loses.
 *
 * A column that points at `from` takes the key of the row. Any other takes the column of its
 * name, but for the key of `into`, which is its own. A join table takes the key of the row on
 * the side of `from`, and on the other side the column `from` loses that pointed there: the one
 * the relation was kept in while a row could have only one of the other. `moves` says where the
 * rows of a table that is dropped go.
 */
function lendingOf(from: Lender, into: Made, moves: ReadonlyMap<string, string>) {
  const keyOf = (column: string) => {
    const key = into.pointers.get(column)?.column ?? from.key
    return key !== null && from.columns.includes(key) ? key : null
  }
  if (isJoin(into)) {
    const [mine, ...more] = into.columns.filter(
      (column) => into.references.get(column) === from.name,
    )
    const other = into.columns.find((column) => column !== mine)
    const parent = into.references.get(other ?? '')
    if (mine === undefined || more.length > 0 || other === undefined) return null
    const pointed = from.lost.filter((column) => {
      const table = from.references.get(column)
      return table !== undefined && (moves.get(table) ?? table) === parent
    })
    const [held] = pointed
    const key = keyOf(mine)
    if (pointed.length !== 1 || held === undefined || key === null) return null
    const source = new Map([
      [mine, key],
      [other, held],
    ])
    // A row that points at none has no pair to make.
    const must = from.optional.has(held)
    return {
      pairs: into.columns.map((column) => [column, source.get(column) ?? column] as const),
      bring: must ? [held] : [],
      must,
    }
  }
  const pointing = into.columns.flatMap((column): [string, string][] => {
    const key = into.references.get(column) === from.name ? keyOf(column) : null
    return key === null ? [] : [[column, key]]
  })
  const carried = into.columns.filter(
    (column) =>
      !pointing.some(([one]) => one === column) &&
      from.columns.includes(column) &&
      !/\bPRIMARY\s+KEY\b/iu.test(into.declared.get(column) ?? ''),
  )
  // Either the new table has a column the old one loses, or it points at it while it loses one.
  if (!carried.some((column) => from.lost.includes(column)) && pointing.length === 0) return null
  const source = new Map([
    ...pointing,
    ...carried.map((column): [string, string] => [column, column]),
  ])
  return {
    pairs: into.columns.flatMap((column) => {
      const taken = source.get(column)
      return taken === undefined ? [] : [[column, taken] as const]
    }),
    bring: carried,
    must: false,
  }
}

/** What an answer writes for its column, as SQL over the row as it is now; null for `nothing`. */
function writtenOf(
  {
    column,
    kind,
    declared,
    typed,
    sources,
  }: Pick<Question, 'column' | 'kind' | 'declared' | 'typed' | 'sources'>,
  answer: Answer,
  check: (expression: string) => Mistake | null,
): string | Mistake | null {
  const own = quote(column)
  // A column that no longer takes NULL keeps what it holds: the answer is for the rows without.
  const orElse = (sql: string) => (kind === 'require' ? `coalesce(${own}, ${sql})` : sql)
  if (answer.way === 'nothing') return null
  if (answer.way === 'cast') return `CAST(${own} AS ${typeOf(declared)})`
  if (answer.way === 'column') {
    // A column of a table that is dropped is looked up; one of the row is read by its name.
    const lookup = sources.find(({ name }) => name === answer.column)?.sql
    return orElse(lookup ?? quote(answer.column))
  }
  if (answer.way === 'value') {
    const literal = literalOf(typed, answer.value)
    return typeof literal === 'string' ? orElse(literal) : literal
  }
  return check(answer.expression) ?? orElse(answer.expression.trim())
}

/** A copy with the answers written into it: what Prisma copies, then the columns only an answer fills. */
function recopied(copy: Copy, written: ReadonlyMap<string, string>) {
  const columns = [
    ...copy.columns,
    ...[...written.keys()].filter((name) => !copy.columns.includes(name)),
  ]
  const items = columns.map((column) => {
    const item = written.get(column) ?? copy.items[copy.columns.indexOf(column)] ?? quote(column)
    return item === quote(column) ? item : `${item} AS ${quote(column)}`
  })
  return [
    `-- ${DATA_MIGRATION}`,
    `INSERT INTO ${quote(copy.into)} (${columns.map(quote).join(', ')})`,
    `SELECT ${items.join(', ')}`,
    `FROM ${quote(copy.from)}`,
    ...(copy.where === null ? [] : [`WHERE ${copy.where}`]),
  ].join('\n')
}

/** A value as a peek at a table shows it; null for NULL. */
function shown(value: SqlValue) {
  if (value === null) return null
  if (value instanceof Uint8Array) {
    return `X'${Array.from(value.slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')}${value.length > 8 ? '…' : ''}'`
  }
  const text = String(value)
  return text.length > SHOWN_LENGTH ? `${text.slice(0, SHOWN_LENGTH)}…` : text
}

/** The first rows of a table, or of those of it that pass `where`, in `order`; null for a table that is not there. */
function sampleOf(database: Reader, table: string, where = '', order = 'rowid'): Sample | null {
  try {
    const from = `FROM ${quote(table)}${where === '' ? '' : ` WHERE ${where}`}`
    const { columns, rows } = database.query(
      `SELECT * ${from} ORDER BY ${order} LIMIT ${PEEK_ROWS}`,
    )
    return {
      columns,
      rows: rows.map((row) => row.map(shown)),
      total: count(database, `SELECT count(*) ${from}`),
    }
  } catch {
    return null
  }
}

const tablesIn = (database: Reader) =>
  database
    .query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .rows.map(([name]) => String(name))

/** What says of a row that every one of `columns` holds a value in it. */
const filledIn = (columns: readonly string[]) =>
  columns.map((column) => `${quote(column)} IS NOT NULL`).join(' AND ')

/** The first row of each value that `columns` hold together in `table`, as a SELECT of their numbers. */
const firstsIn = (table: string, columns: readonly string[]) =>
  `SELECT min(rowid) FROM ${quote(table)} WHERE ${filledIn(columns)} GROUP BY ${columns.map(quote).join(', ')}`

/**
 * What says of a row of `table` that it holds in `columns` what a row before it holds there. NULL
 * is no value, and no two of them are the same: a row that holds one there repeats nothing.
 */
const repeatsIn = (table: string, columns: readonly string[]) =>
  `${filledIn(columns)} AND rowid NOT IN (${firstsIn(table, columns)})`

/** The rows that point at a row that is not there, counted by the two tables. */
function danglingIn(database: Reader): Trial['dangling'] {
  try {
    return database
      .query('SELECT "table", "parent", count(*) FROM pragma_foreign_key_check GROUP BY 1, 2')
      .rows.map(([table, parent, rows]) => ({
        table: String(table),
        parent: String(parent),
        rows: Number(rows),
      }))
  } catch {
    return []
  }
}

type Retyped = {
  readonly table: string
  /** The table that holds the rows once the migration has run. */
  readonly result: string
  readonly column: string
  readonly declared: string
}

/** The rows of a table that are in question, where those are not all of them, and what they are. */
type Only = {
  readonly what: 'repeated' | 'stale'
  readonly where: string
  readonly order: string
}

/** A table to look at before a trial and after it: all of it, or `only` the rows in question. */
type Peeked = { readonly table: string; readonly result: string; readonly only: Only | null }

/**
 * Every row that holds in `columns` what another does, the ones that hold the same next to each
 * other.
 */
function repeatedIn(table: string, columns: readonly string[]): Only {
  const list = columns.map(quote).join(', ')
  return {
    what: 'repeated',
    where: `(${list}) IN (SELECT ${list} FROM ${quote(table)} WHERE ${filledIn(columns)} GROUP BY ${list} HAVING count(*) > 1)`,
    order: `${list}, rowid`,
  }
}

/**
 * Runs a migration on a copy of the database, which is closed again: whether SQLite takes it as
 * the rows stand, and what it would leave of the tables whose rows are in question.
 */
function trialOf(
  database: Database,
  sql: string,
  tables: readonly Peeked[],
  retyped: readonly Retyped[],
): Trial {
  const peeks = tables.map(({ table, result, only }) => {
    if (only === null) {
      return { table, result, only: null, ids: null, before: sampleOf(database, table) }
    }
    // Afterwards the same rows are looked up by the number SQLite keeps each by.
    const { what, where, order } = only
    let ids: number[] = []
    try {
      ids = database
        .query(
          `SELECT rowid FROM ${quote(table)} WHERE ${where} ORDER BY ${order} LIMIT ${PEEK_ROWS}`,
        )
        .rows.map(([id]) => Number(id))
    } catch {
      // A table that keeps no such number shows none of its rows.
    }
    return { table, result, only: what, ids, before: sampleOf(database, table, where, order) }
  })
  const pointing = danglingIn(database)
  const held = tablesIn(database).map((table) => ({
    table,
    before: count(database, `SELECT count(*) FROM ${quote(table)}`),
  }))
  const copy = database.copy()
  try {
    try {
      copy.run(sql)
    } catch (cause) {
      return {
        refused: messageOf(cause),
        peeks: peeks.map(({ table, result, only, before }) => ({
          table,
          result,
          only,
          before,
          after: null,
        })),
        misfits: [],
        dangling: [],
        shrunk: [],
      }
    }
    const left = new Set(tablesIn(copy))
    return {
      refused: null,
      peeks: peeks.map(({ table, result, only, before, ids }) => ({
        table,
        result,
        only,
        before,
        after:
          ids === null
            ? sampleOf(copy, result)
            : sampleOf(
                copy,
                result,
                `rowid IN (${ids.join(', ')})`,
                ids.length === 0
                  ? 'rowid'
                  : `CASE rowid ${ids.map((id, at) => `WHEN ${id} THEN ${at}`).join(' ')} END`,
              ),
      })),
      misfits: retyped.flatMap(({ table, result, column, declared }) => {
        const kept = KEPT_AS[typeOf(declared)]
        if (kept === undefined) return []
        const wrong = `typeof(${quote(column)}) NOT IN ('null', ${kept.map((one) => `'${one}'`).join(', ')})`
        const rows = count(copy, `SELECT count(*) FROM ${quote(result)} WHERE ${wrong}`)
        return rows === 0 ? [] : [{ table, column, type: typeOf(declared), rows }]
      }),
      // Only what the migration brings about: rows that pointed nowhere before it are no news.
      dangling: danglingIn(copy).filter(
        (after) =>
          after.rows >
          (pointing.find((before) => before.table === after.table && before.parent === after.parent)
            ?.rows ?? 0),
      ),
      // A table that is dropped is said by what drops it: these are the ones that stay.
      shrunk: held.flatMap(({ table, before }) => {
        if (!left.has(table)) return []
        const after = count(copy, `SELECT count(*) FROM ${quote(table)}`)
        return after < before ? [{ table, before, after }] : []
      }),
    }
  } finally {
    copy.close()
  }
}

/** A statement of a script as it is put together again, and whether it is set apart from the one before. */
type Piece = { readonly text: string; readonly apart: boolean }

// Prisma sets a group of statements apart from the one before it, under its title.
const piecesOf = (statements: readonly string[]): Piece[] =>
  statements.map((statement) => ({
    text: statement.trim(),
    apart: /^\s*--/u.test(statement),
  }))

const scriptOf = (pieces: readonly Piece[]) =>
  `${pieces.map(({ text, apart }, index) => `${index === 0 ? '' : apart ? '\n\n' : '\n'}${text};`).join('')}\n`

/**
 * What the next migration means for the rows already there: what it leaves open about them,
 * with the answers given so far written into its SQL, what it takes from them, and how a run of
 * it on a copy of the database goes. `history` is the migrations before it, oldest first.
 */
export function carryOf(
  database: Database,
  schema: Schema,
  history: readonly string[],
  pending: string,
  answers: Readonly<Record<string, Answer>>,
): Carry {
  const rowsOf = (table: string) => count(database, `SELECT count(*) FROM ${quote(table)}`)

  type Target = { table: string; rows: number; questions: Question[]; losses: Loss[] }
  const targets = new Map<string, Target>()
  const targetOf = (table: string, rows: number) => {
    const target = targets.get(table) ?? { table, rows, questions: [], losses: [] }
    targets.set(table, target)
    return target
  }

  // First, the tables: Prisma drops one and makes another where a model is given another name,
  // and the rows go with the one dropped. A table that could take them is offered them, and the
  // answer is a copy written in after the tables are made, with the drop moved to after it.
  const prisma = statementsOf(pending)
  const asWritten = readingsOf([...history, pending]).at(-1) ?? []
  const created = asWritten.flatMap(({ change }, at): Made[] => {
    if (change.kind !== 'create-table') return []
    const statement = bare(prisma[at] ?? '')
    const pointers = pointersOf(statement)
    return [
      {
        name: change.table,
        columns: change.columns,
        references: new Map([...pointers].map(([column, { table }]) => [column, table])),
        pointers,
        declared: declaredIn(statement),
        at,
      },
    ]
  })
  const dropped = asWritten.flatMap(({ change }, at) => {
    const rows = change.kind === 'drop-table' ? rowsOf(change.table) : 0
    return rows === 0
      ? []
      : [
          {
            name: change.table,
            columns: columnsIn(database, change.table),
            references: referencesIn(database, change.table),
            pointers: pointersIn(database, change.table),
            at,
            rows,
          },
        ]
  })
  // A join table goes by where the rows of its two sides go, so those are settled first. While
  // nothing is said of a side that is dropped, it is taken to go to the table most like it.
  const inTurn = [...dropped.filter((one) => !isJoin(one)), ...dropped.filter(isJoin)]
  const likely = new Map(
    dropped.flatMap((from): [string, string][] => {
      if (isJoin(from)) return []
      const [best] = created
        .flatMap((into) => {
          const pairs = into.name === from.name ? null : pairsOf(from, into, new Map())
          return pairs === null ? [] : [{ into, pairs }]
        })
        .toSorted((one, other) => other.pairs.length - one.pairs.length)
      return best === undefined ? [] : [[from.name, best.into.name]]
    }),
  )
  const moves = new Map<string, string>()
  const moved: { from: (typeof dropped)[number]; into: (typeof created)[number]; copy: Copy }[] = []
  for (const from of inTurn) {
    const fits = created
      .flatMap((into) => {
        // One table takes the rows of one, and none its own: a table made under the name of
        // the one dropped cannot be there before that one is gone.
        const free = into.name !== from.name && !moved.some((one) => one.into === into)
        const pairs = free ? pairsOf(from, into, new Map([...likely, ...moves])) : null
        return pairs === null ? [] : [{ into, pairs }]
      })
      .toSorted((one, other) => other.pairs.length - one.pairs.length)
    if (fits.length === 0) continue
    const asked = {
      ways: ['nothing', 'table'] as const,
      sources: [],
      targets: fits.map(({ into }) => into.name),
    }
    const answer = answerTo(asked, answers[moveId(from.name)])
    const fit = answer.way === 'table' ? fits.find(({ into }) => into.name === answer.table) : null
    if (fit !== null && fit !== undefined) {
      moves.set(from.name, fit.into.name)
      moved.push({
        from,
        into: fit.into,
        copy: {
          into: fit.into.name,
          from: from.name,
          columns: fit.pairs.map(([column]) => column),
          items: fit.pairs.map(([, source]) => quote(source)),
          where: null,
        },
      })
    }
    const target = targetOf(from.name, from.rows)
    target.questions.push({
      ...asked,
      id: moveId(from.name),
      table: from.name,
      result: fit?.into.name ?? '',
      column: '',
      kind: 'move',
      declared: '',
      was: null,
      rows: from.rows,
      blocking: false,
      lost: [],
      typed: { input: 'text', options: [] },
      written: fit?.into.name ?? null,
      pairs: fit?.pairs ?? [],
      mistake: null,
    })
    if (fit !== null && fit !== undefined) {
      target.losses.push({
        kind: 'table',
        table: from.name,
        rows: from.rows,
        into: fit.into.name,
        takers: [],
        taken: [],
      })
    }
  }
  // A table that points at another the rows move into is filled after that one.
  const waiting = [...moved]
  const inOrder: typeof moved = []
  while (waiting.length > 0) {
    const free = waiting.findIndex(
      ({ into }) =>
        !waiting.some(
          (other) => other.into !== into && [...into.references.values()].includes(other.into.name),
        ),
    )
    inOrder.push(...waiting.splice(Math.max(free, 0), 1))
  }
  // The statements that drop a table, with the two around it that Prisma stops the checks by.
  const groupOf = (at: number) =>
    asWritten[at - 1]?.change.kind === 'foreign-keys-off' &&
    asWritten[at + 1]?.change.kind === 'foreign-keys-on'
      ? [at - 1, at, at + 1]
      : [at]
  const lifted = new Set(inOrder.flatMap(({ from }) => groupOf(from.at)))
  const last = Math.max(...created.map(({ at }) => at))

  // Second, the tables that stay. Where one loses a column while the migration makes a table
  // that has it, or that points back at it, the column is moving out: a row of the new table
  // can be made for each row of the old one, by a copy written in before the column goes.
  const lenders = asWritten.flatMap(({ change, difference }, at): Lender[] => {
    // The copy stands after the last table is made: a table made again before that is no source.
    if (change.kind !== 'new-table' || difference === null || created.length === 0 || at < last) {
      return []
    }
    const { table } = change
    const rows = rowsOf(table)
    const lost = difference.removed
      .map(({ name }) => name)
      .filter(
        (name) =>
          count(database, `SELECT count(*) FROM ${quote(table)} WHERE ${quote(name)} IS NOT NULL`) >
          0,
      )
    if (rows === 0 || lost.length === 0) return []
    const info = database.query('SELECT name, "notnull", pk FROM pragma_table_info(?)', [
      table,
    ]).rows
    const keys = info.filter(([, , pk]) => Number(pk) > 0)
    return [
      {
        name: table,
        columns: info.map(([name]) => String(name)),
        references: referencesIn(database, table),
        at,
        rows,
        lost,
        optional: new Set(
          info.flatMap(([name, notnull]) => (Number(notnull) === 0 ? [String(name)] : [])),
        ),
        key: keys.length === 1 ? String(keys[0]?.[0]) : null,
      },
    ]
  })
  const lent: { from: Lender; into: Made; copy: Copy }[] = []
  for (const from of lenders) {
    for (const into of created) {
      // A table takes the rows of one: one that rows are moved into, or made for already, is taken.
      if ([...moved, ...lent].some((one) => one.into === into)) continue
      const lending = lendingOf(from, into, new Map([...likely, ...moves]))
      if (lending === null) continue
      const { pairs, bring, must } = lending
      // The rows that would bring nothing: those that hold no value in any column carried over.
      const empty =
        bring.length === 0
          ? 0
          : count(
              database,
              `SELECT count(*) FROM ${quote(from.name)} WHERE ${bring.map((column) => `${quote(column)} IS NULL`).join(' AND ')}`,
            )
      const asked = {
        ways: must
          ? ['nothing', 'some']
          : ['nothing', 'table', ...(empty > 0 && empty < from.rows ? (['some'] as const) : [])],
        sources: bring.map((name) => ({
          name,
          leaving: from.lost.includes(name),
          of: null,
          several: 0,
          sql: null,
        })),
        targets: [into.name],
      } satisfies Pick<Question, 'ways' | 'sources' | 'targets'>
      const { way } = answerTo(asked, answers[splitId(from.name, into.name)])
      const made = way === 'table' || way === 'some'
      if (made) {
        lent.push({
          from,
          into,
          copy: {
            into: into.name,
            from: from.name,
            columns: pairs.map(([column]) => column),
            items: pairs.map(([, source]) => quote(source)),
            where:
              way === 'some'
                ? bring.map((column) => `${quote(column)} IS NOT NULL`).join(' OR ')
                : null,
          },
        })
      }
      targetOf(from.name, from.rows).questions.push({
        ...asked,
        id: splitId(from.name, into.name),
        table: from.name,
        result: into.name,
        column: '',
        kind: 'split',
        declared: '',
        was: null,
        rows: from.rows,
        blocking: false,
        lost: from.lost,
        typed: { input: 'text', options: [] },
        written: made ? into.name : null,
        pairs: made ? pairs : [],
        mistake: null,
      })
    }
  }

  const asPrisma = piecesOf(prisma)
  const written = [...inOrder, ...lent]
  const script =
    written.length === 0
      ? pending
      : scriptOf(
          asPrisma.flatMap((piece, at) =>
            lifted.has(at)
              ? []
              : at === last
                ? [
                    piece,
                    ...written.map(({ copy }) => ({
                      text: recopied(copy, new Map()),
                      apart: true,
                    })),
                    ...inOrder.flatMap(({ from }) =>
                      groupOf(from.at).map((one, index) => ({
                        text: asPrisma[one]?.text ?? '',
                        apart: index === 0,
                      })),
                    ),
                  ]
                : [piece],
          ),
        )

  // Then the columns, over the script as the moves and the splits leave it.
  const statements = statementsOf(script)
  const readings =
    written.length === 0 ? asWritten : (readingsOf([...history, script]).at(-1) ?? [])

  // Every table and column SQLite knows: an expression may read any of them.
  let names: ReadonlySet<string> | undefined
  const known = () => {
    names ??= new Set(
      tablesOf(database).flatMap(({ name, columns }) =>
        [name, ...columns.map((column) => column.name)].map((one) => one.toLowerCase()),
      ),
    )
    return names
  }

  /**
   * The columns of the tables the migration drops that a row of `source` is tied to, each as a
   * lookup: the row of the dropped table that points at this one, or the one this row points at.
   * A table tied to it in more than one way is left out, as none says which is meant.
   */
  const lookups = new Map<string, readonly Source[]>()
  const lookupsOf = (source: string) => {
    const known = lookups.get(source)
    if (known !== undefined) return known
    const own = pointersIn(database, source)
    const found = dropped.flatMap((from): Source[] => {
      if (from.name === source) return []
      const down = [...from.pointers].filter(([, at]) => at.table === source)
      const up = [...own].filter(([, at]) => at.table === from.name)
      const [[held, pointed] = [], ...more] = [...down, ...up]
      if (held === undefined || pointed === undefined || more.length > 0) return []
      // Its rows point here (and there may be several of them), or the row points there.
      const below = down.length === 1
      const key = pointed.column ?? keyIn(database, pointed.table)
      if (key === null) return []
      const [theirs, mine] = below ? [held, key] : [key, held]
      const many = below && !uniqueIn(database, from.name, held)
      const several = many
        ? count(
            database,
            `SELECT count(*) FROM (SELECT 1 FROM ${quote(from.name)} WHERE ${quote(held)} IS NOT NULL GROUP BY ${quote(held)} HAVING count(*) > 1)`,
          )
        : 0
      return from.columns
        .filter((column) => column !== theirs)
        .map((column) => ({
          name: `${from.name}.${column}`,
          leaving: true,
          of: from.name,
          several,
          sql: `(SELECT ${quote(column)} FROM ${quote(from.name)} WHERE ${quote(from.name)}.${quote(theirs)} = ${quote(source)}.${quote(mine)}${many ? ' LIMIT 1' : ''})`,
        }))
    })
    lookups.set(source, found)
    return found
  }
  /**
   * What an answer about `column` may read, the likeliest first, which is the one picked until
   * another is. A column of the same name comes before all, then what goes away: a column its
   * name has something in common with (`name` for `fullName`), the other columns the table
   * loses, those of a table that is dropped, and the column that only pointed at such a table.
   * The columns that stay come last. `kept` is the column itself, where the rows hold it
   * already: what it holds is no other value to give it.
   */
  const sourcesOf = (
    source: string,
    column: string,
    leaving: ReadonlySet<string>,
    kept: boolean,
  ): Source[] => {
    const links = new Set(
      [...pointersIn(database, source)].flatMap(([name, at]) =>
        dropped.some((from) => from.name === at.table) ? [name] : [],
      ),
    )
    const asked = column.toLowerCase()
    const rank = ({ name, leaving: goes, of }: Source) => {
      const own = (of === null ? name : name.slice(of.length + 1)).toLowerCase()
      // A name of a letter or two is in every other.
      const alike =
        own.length > 2 && asked.length > 2 && (asked.includes(own) || own.includes(asked))
      if (own === asked) return 0
      if (!goes) return alike ? 5 : 6
      if (alike) return 1
      return of !== null ? 3 : links.has(name) ? 4 : 2
    }
    return [
      ...columnsIn(database, source)
        .filter((name) => !kept || name !== column)
        .map((name) => ({ name, leaving: leaving.has(name), of: null, several: 0, sql: null })),
      ...lookupsOf(source),
    ].toSorted((one, other) => rank(one) - rank(other))
  }

  type Asked = Omit<
    Question,
    'id' | 'table' | 'result' | 'typed' | 'written' | 'mistake' | 'targets' | 'lost' | 'pairs'
  >
  /** Asks about a column of `result`, the table the rows of `table` are in from now on. */
  const ask = (table: string, result: string, rows: number, asked: Asked) => {
    const typed = typedOf(schema, result, asked.column, asked.declared)
    const id = `${result}.${asked.column}`
    const question = { ...asked, targets: [], lost: [] }
    const written = writtenOf({ ...asked, typed }, answerTo(question, answers[id]), (expression) =>
      expressionMistake(database, table, expression, known()),
    )
    targetOf(table, rows).questions.push({
      ...question,
      id,
      table,
      result,
      typed,
      written: typeof written === 'string' ? written : null,
      pairs: [],
      mistake: written === null || typeof written === 'string' ? null : written,
    })
  }

  const retyped: Retyped[] = []
  // Where an answer is written: into the copy that fills the table its column is in, or after
  // the statement that adds a column to one that stays.
  const copies = new Map<string, number>()
  const additions = new Map<string, number>()
  // What is written before a statement: the rows that repeat are seen to before the index that
  // would refuse them is made. And the columns of each such question.
  const before: { at: number; text: string }[] = []
  const uniques = new Map<string, readonly string[]>()

  for (const [index, { change, difference }] of readings.entries()) {
    const { kind, table } = change
    if (kind === 'copy-rows' && change.target !== null) {
      // A table made again is filled under another name, which it has only until it is done.
      copies.set(table === `new_${change.target}` ? change.target : table, index)
    }
    // A table made again holds its own rows, one that takes those of another holds that one's.
    const source = kind === 'new-table' ? table : kind === 'create-table' ? change.target : null
    if (source !== null && difference !== null) {
      for (const { name, from, to } of difference.altered) {
        if (typeOf(from) !== typeOf(to)) {
          retyped.push({ table: source, result: table, column: name, declared: to })
        }
      }
      // A table made of the rows of one that stays: what that one loses, and which rows it gives.
      const lending = change.lent ? lent.find(({ into }) => into.name === table) : undefined
      const given = lending?.copy.where ?? null
      const those = given === null ? '' : ` AND (${given})`
      const rows =
        given === null
          ? rowsOf(source)
          : count(database, `SELECT count(*) FROM ${quote(source)} WHERE ${given}`)
      if (rows === 0) continue
      const leaving = new Set(lending?.from.lost ?? difference.removed.map(({ name }) => name))
      for (const { name, declared, required, given: filled } of difference.added) {
        // A row made for a table that is new comes with a number of its own.
        if (filled || (change.lent && numbered(declared))) continue
        const others = sourcesOf(source, name, leaving, false)
        ask(source, table, rows, {
          column: name,
          kind: 'fill',
          declared,
          was: null,
          rows,
          blocking: required,
          ways: [
            'nothing',
            ...(others.length === 0 ? [] : (['column'] as const)),
            'value',
            'expression',
          ],
          sources: others,
        })
      }
      for (const { name, from, to, strict, given: filled } of difference.altered) {
        if (filled) continue
        const empty = strict
          ? count(
              database,
              `SELECT count(*) FROM ${quote(source)} WHERE ${quote(name)} IS NULL${those}`,
            )
          : 0
        const others = sourcesOf(source, name, leaving, true)
        if (empty > 0) {
          ask(source, table, rows, {
            column: name,
            kind: 'require',
            declared: to,
            was: from,
            rows: empty,
            blocking: true,
            ways: [
              'nothing',
              'value',
              ...(others.length === 0 ? [] : (['column'] as const)),
              'expression',
            ],
            sources: others,
          })
        } else if (typeOf(from) !== typeOf(to)) {
          ask(source, table, rows, {
            column: name,
            kind: 'retype',
            declared: to,
            was: from,
            rows,
            blocking: false,
            ways: ['nothing', 'cast', 'expression'],
            sources: others,
          })
        }
      }
      for (const { name } of difference.removed) {
        const held = count(
          database,
          `SELECT count(*) FROM ${quote(source)} WHERE ${quote(name)} IS NOT NULL`,
        )
        if (held === 0) continue
        targetOf(source, rows).losses.push({
          kind: 'column',
          table: source,
          column: name,
          rows: held,
          into: [],
        })
      }
    }
    if (kind === 'add-column') {
      const added = addedColumnOf(bare(statements[index] ?? ''))
      const rows = rowsOf(table)
      if (added === null || rows === 0) continue
      const others = sourcesOf(table, added.column, new Set(), false)
      additions.set(`${table}.${added.column}`, index)
      ask(table, table, rows, {
        column: added.column,
        kind: 'fill',
        declared: added.declared,
        was: null,
        rows,
        blocking: false,
        ways: [
          'nothing',
          ...(others.length === 0 ? [] : (['column'] as const)),
          'value',
          'expression',
        ],
        sources: others,
      })
    }
    if (kind === 'drop-table') {
      const rows = rowsOf(table)
      if (rows > 0) {
        targetOf(table, rows).losses.push({
          kind: 'table',
          table,
          rows,
          into: null,
          takers: [],
          taken: [],
        })
      }
    }
    // What is to be unique is looked at in the rows as they are, where the table holds the
    // columns already: in a table this migration makes, only a run of it tells.
    if (
      kind === 'unique' &&
      change.columns.every((one) => columnsIn(database, table).includes(one))
    ) {
      const { columns } = change
      const repeats = repeatsIn(table, columns)
      const rows = count(database, `SELECT count(*) FROM ${quote(table)} WHERE ${repeats}`)
      if (rows === 0) continue
      const [only = ''] = columns
      const info = database.query('SELECT name, type, pk FROM pragma_table_info(?)', [table]).rows
      const keys = info.filter(([, , pk]) => Number(pk) > 0)
      // The number of a row: its key where that is one whole number, else the one SQLite keeps.
      const [key] = keys
      const numbered =
        keys.length === 1 && key !== undefined && typeOf(String(key[1])) === 'INTEGER'
          ? quote(String(key[0]))
          : 'rowid'
      const text =
        columns.length === 1 &&
        typeOf(String(info.find(([name]) => name === only)?.[1] ?? '')) === 'TEXT'
      const id = `${table} (${columns.join(', ')})`
      const ways: Way[] = ['nothing', ...(text ? (['suffix'] as const) : []), 'delete']
      const { way } = answerTo({ ways, sources: [], targets: [] }, answers[id])
      // The same rows as are counted, said over lines as one would write it.
      const picked = `WHERE ${filledIn(columns)}\n  AND rowid NOT IN (${firstsIn(table, columns)})`
      const written =
        way === 'suffix'
          ? `UPDATE ${quote(table)} SET ${quote(only)} = ${quote(only)} || ' (' || ${numbered} || ')'\n${picked}`
          : way === 'delete'
            ? `DELETE FROM ${quote(table)}\n${picked}`
            : null
      if (written !== null) before.push({ at: index, text: `-- ${DATA_MIGRATION}\n${written}` })
      uniques.set(id, columns)
      targetOf(table, rowsOf(table)).questions.push({
        id,
        table,
        result: table,
        column: columns.join(', '),
        kind: 'unique',
        declared: '',
        was: null,
        rows,
        blocking: true,
        ways,
        sources: [],
        targets: [],
        lost: [],
        typed: { input: 'text', options: [] },
        written,
        pairs: [],
        mistake: null,
      })
    }
  }

  // Last, the values an enum no longer has. SQLite keeps an enum as text and checks nothing, so
  // Prisma writes no SQL for a value that is taken out of one or given another name: the rows
  // keep the old one, and Prisma Client cannot read them. What is answered is an UPDATE of its
  // own at the end, where the tables are what the schema says.
  const after: string[] = []
  const stale = new Map<string, string>()
  const text = (value: string) => `'${value.replaceAll("'", "''")}'`
  for (const model of schema.models) {
    const table = model.dbName ?? model.name
    for (const field of columnsOf(model)) {
      const options = (schema.enums.find(({ name }) => name === field.type)?.values ?? []).map(
        ({ name, dbName }) => dbName ?? name,
      )
      if (field.kind !== 'enum' || field.isList || options.length === 0) continue
      const column = field.dbName ?? field.name
      // A column this migration makes is not there yet, and SQLite would read a name it does
      // not know as text.
      if (!columnsIn(database, table).includes(column)) continue
      const held = database.query(
        `SELECT ${quote(column)}, count(*) FROM ${quote(table)}
         WHERE ${quote(column)} IS NOT NULL AND ${quote(column)} NOT IN (${options.map(text).join(', ')})
         GROUP BY 1 ORDER BY 1`,
      ).rows
      for (const [value, rows] of held) {
        const was = String(value)
        const id = `${table}.${column} = ${was}`
        const ways: Way[] = ['nothing', 'value']
        const typed: Typed = { input: 'enum', options }
        const answer = answerTo({ ways, sources: [], targets: [] }, answers[id])
        const literal = answer.way === 'value' ? literalOf(typed, answer.value) : null
        const where = `${quote(column)} = ${text(was)}`
        const written =
          typeof literal === 'string'
            ? `UPDATE ${quote(table)} SET ${quote(column)} = ${literal} WHERE ${where}`
            : null
        if (written !== null) after.push(`-- ${DATA_MIGRATION}\n${written}`)
        stale.set(id, where)
        targetOf(table, rowsOf(table)).questions.push({
          id,
          table,
          result: table,
          column,
          kind: 'stale',
          declared: field.type,
          was,
          rows: Number(rows),
          blocking: false,
          ways,
          sources: [],
          targets: [],
          lost: [],
          typed,
          written,
          pairs: [],
          mistake: literal === null || typeof literal === 'string' ? null : literal,
        })
      }
    }
  }

  // The answers, written where each goes. Without one, the SQL is Prisma's to the letter.
  const pieces = piecesOf(statements)
  /** The copy that fills a table, and where it stands; null for a table none fills. */
  const copyInto = (result: string) => {
    const at = copies.get(result)
    const copy = at === undefined ? null : copyOf(bare(statements[at] ?? ''))
    return at === undefined || copy === null ? null : { at, copy }
  }
  const aboutColumn = ({ kind }: Question) =>
    kind === 'fill' || kind === 'require' || kind === 'retype'
  // A question whose answer has nowhere to be written is not asked.
  const open = (question: Question) =>
    !aboutColumn(question) || additions.has(question.id) || copyInto(question.result) !== null
  /** The questions about a column, which are the ones that may read a table that goes. */
  const aboutColumns = [...targets.values()].flatMap(({ questions }) =>
    questions.filter((question) => aboutColumn(question) && open(question)),
  )
  const nameOf = ({ result, column }: Question) => `${result}.${column}`
  const tables = [...targets.values()].map((target) => {
    // The answers about a column are the ones a copy takes: the copy that fills its table.
    const answered = target.questions.filter(
      (question) => aboutColumn(question) && question.written !== null,
    )
    for (const result of new Set(answered.map((question) => question.result))) {
      const place = copyInto(result)
      if (place === null) continue
      const given = new Map(
        answered
          .filter((question) => question.result === result)
          .map((question) => [question.column, question.written ?? '']),
      )
      pieces[place.at] = {
        text: recopied(place.copy, given),
        apart: pieces[place.at]?.apart ?? false,
      }
    }
    // A column of a table the rows are not in afterwards is said with that table.
    const named = (result: string, column: string) =>
      result === target.table || result === moves.get(target.table) ? column : `${result}.${column}`
    return {
      ...target,
      questions: target.questions.filter(open),
      losses: target.losses.map((loss) =>
        loss.kind === 'column'
          ? {
              ...loss,
              into: [
                ...new Set([
                  ...answered
                    .filter(({ written: sql }) => namesOf(sql ?? '').includes(loss.column))
                    .map(({ result, column }) => named(result, column)),
                  // What a table made of these rows takes as it is.
                  ...lent
                    .filter(({ from }) => from.name === target.table)
                    .flatMap(({ into, copy }) =>
                      copy.columns
                        .filter((_, index) => copy.items[index] === quote(loss.column))
                        .map((column) => named(into.name, column)),
                    ),
                ]),
              ],
            }
          : {
              ...loss,
              takers: aboutColumns.flatMap((question) =>
                question.sources.some(({ of }) => of === loss.table) ? [nameOf(question)] : [],
              ),
              taken: aboutColumns.flatMap((question) =>
                namesOf(question.written ?? '').includes(loss.table) ? [nameOf(question)] : [],
              ),
            },
      ),
    }
  })
  // What is put in between Prisma's statements: after the one that adds a column, what fills
  // it; before the one that makes an index, what sees to the rows it would refuse. From the last
  // to the first, so that the place of none is moved by another put in, and where two share a
  // place, the one that goes before a statement is the later of them.
  const put = [
    ...tables
      .flatMap(({ questions }) => questions)
      .flatMap((question) => {
        const at = additions.get(question.id)
        return at === undefined || question.written === null
          ? []
          : [
              {
                at: at + 1,
                late: false,
                text: `-- ${DATA_MIGRATION}\nUPDATE ${quote(question.table)} SET ${quote(question.column)} = ${question.written}`,
              },
            ]
      }),
    ...before.map((one) => ({ ...one, late: true })),
  ].toSorted((one, other) => other.at - one.at || Number(other.late) - Number(one.late))
  for (const { at, text } of put) pieces.splice(at, 0, { text, apart: true })
  // A table that is dropped has to be there while an answer reads it. Where Prisma drops it
  // first, its drop goes to the end, with the two statements around it: put between the
  // statements that make a table again, they would start the checks again in the middle of that.
  for (const { name } of dropped) {
    const at = pieces.findIndex(({ text }) => bare(text) === `DROP TABLE ${quote(name)}`)
    const read = pieces.findLastIndex(
      ({ text }, index) =>
        index !== at && text.startsWith(`-- ${DATA_MIGRATION}`) && namesOf(text).includes(name),
    )
    if (at === -1 || read < at) continue
    const guarded =
      /^PRAGMA\s+foreign_keys\s*=\s*off$/iu.test(bare(pieces[at - 1]?.text ?? '')) &&
      /^PRAGMA\s+foreign_keys\s*=\s*on$/iu.test(bare(pieces[at + 1]?.text ?? ''))
    const group = guarded ? pieces.splice(at - 1, 3) : pieces.splice(at, 1)
    pieces.push(...group.map((piece, index) => ({ ...piece, apart: index === 0 })))
  }
  pieces.push(...after.map((written) => ({ text: written, apart: true })))
  const edited = pieces.some((piece, index) => piece.text !== statements[index]?.trim())
  const sql = edited ? scriptOf(pieces) : script

  const asked = tables.filter(({ questions, losses }) => questions.length + losses.length > 0)
  return {
    sql,
    tables: asked,
    trial: trialOf(
      database,
      sql,
      asked
        .filter(
          ({ questions, losses }) =>
            questions.length > 0 || losses.some(({ kind }) => kind === 'column'),
        )
        .flatMap(({ table, questions }) => {
          // Where all that is asked is about some of the rows, those are the rows to look at:
          // the ones that repeat, or the ones that hold what their enum does not have.
          const [first] = questions
          const repeated = uniques.get(first?.id ?? '')
          const only =
            first === undefined
              ? null
              : repeated !== undefined && questions.every(({ kind }) => kind === 'unique')
                ? repeatedIn(table, repeated)
                : questions.every(({ kind }) => kind === 'stale')
                  ? {
                      what: 'stale' as const,
                      where: questions.map(({ id }) => stale.get(id)).join(' OR '),
                      order: 'rowid',
                    }
                  : null
          return [
            { table, result: moves.get(table) ?? table, only },
            // And the tables made of its rows.
            ...lent
              .filter(({ from }) => from.name === table)
              .map(({ into }) => ({ table, result: into.name, only: null })),
          ]
        }),
      retyped,
    ),
  }
}
