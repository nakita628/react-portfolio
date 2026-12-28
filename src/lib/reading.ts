import { splitStatements, splitTopLevel } from 'er-sql'

// How SQL reads: what each statement of a script does, and the words it is written with. All of
// it is text. The scripts are Prisma's migration.sql files, a seed, and what the data grid runs.

/**
 * What one statement does: the kind of change and the names it is about, for a page to say in
 * its own language.
 */
export type Change = {
  readonly kind:
    | 'create-table'
    | 'new-table'
    | 'copy-rows'
    | 'insert-rows'
    | 'read-rows'
    | 'update-rows'
    | 'delete-rows'
    | 'drop-table'
    | 'drop-old-table'
    | 'rename-table'
    | 'add-column'
    | 'drop-column'
    | 'unique'
    | 'index'
    | 'drop-index'
    | 'foreign-keys-off'
    | 'foreign-keys-on'
    | 'defer-on'
    | 'defer-off'
    | 'other'
  /** The table the statement is about (the index, for one dropped). */
  readonly table: string
  readonly columns: readonly string[]
  /**
   * The other table of a copy, a rename or a rebuild; for a table that is created, the one whose
   * rows a copy brings into it, and for one dropped after such a copy, where its rows are by
   * then. Null for the rest.
   */
  readonly target: string | null
  /** How many rows an INSERT lists; 0 for the rest. */
  readonly rows: number
  /**
   * Whether a WHERE says which rows a SELECT, an UPDATE, a DELETE or a copy is about; without
   * one, all of them.
   */
  readonly filtered: boolean
  /**
   * For a table that is created with a `target`: whether that table stays, and only lends its
   * rows for those of this one to be made from, as where a column moves out into a table of its
   * own. Otherwise it is dropped once its rows are here.
   */
  readonly lent: boolean
}

/**
 * How a table that is rebuilt differs from the one whose place it takes, a column at a time, and
 * whether the copy of its rows does anything about it. `given`: the copy writes something of
 * its own into the column, rather than what the same column held.
 */
export type Difference = {
  /**
   * The columns only the old table has, each with the columns of the new one the copy writes it
   * `into`, and the columns of other tables (`Table.column`) that another copy of the script
   * writes it into, `elsewhere`: with neither, what its rows hold there is not kept.
   */
  readonly removed: readonly {
    readonly name: string
    readonly into: readonly string[]
    readonly elsewhere: readonly string[]
  }[]
  /** The columns only the new one has. `required`: no row may be without a value there, and no default gives one. */
  readonly added: readonly {
    readonly name: string
    readonly declared: string
    readonly required: boolean
    readonly given: boolean
  }[]
  /** The columns of both that are declared otherwise. `strict`: it took NULL before, and no longer does. */
  readonly altered: readonly {
    readonly name: string
    readonly from: string
    readonly to: string
    readonly strict: boolean
    readonly given: boolean
  }[]
}

/** A copy as it is written: the table it fills and the one it reads, and what goes into each column. */
export type Copy = {
  readonly into: string
  readonly from: string
  readonly columns: readonly string[]
  /** What goes into each of the columns, as SQL and without its `AS`: `"name"`, `coalesce("name", 'x')`. */
  readonly items: readonly string[]
  /** Which rows it reads, as its WHERE says it; null for all of them. */
  readonly where: string | null
}

/**
 * What a copy writes into a column when that is not simply what the same column held: another
 * `column` of the row, one `value` for every row, a `fallback` for the rows that hold NULL there,
 * what the column held `cast` to another type, or an `expression` of any other kind.
 */
export type Given = {
  readonly column: string
  readonly kind: 'column' | 'value' | 'fallback' | 'cast' | 'expression'
  /** The other column's name; else the SQL of the value, of the fallback, of the type, of the expression. */
  readonly from: string
}

/** A word of SQL a statement is written with, and what Prisma writes for the same. */
export type Word = Pick<(typeof WORDS)[number], 'word' | 'prisma'>

/** One statement of a script as it is read out: its text, what it does, and the words it uses. */
export type Reading = {
  readonly sql: string
  /** What Prisma titles the group of statements this one opens (`RedefineTables`); null within one. */
  readonly title: string | null
  readonly change: Change
  /**
   * For the statement that makes a table again (`new-table`), when the table it was is known,
   * and for one that makes a table another's rows are copied into (`create-table` with a
   * `target`): how it differs from the table the rows come from.
   */
  readonly difference: Difference | null
  /** For a copy (`copy-rows`): the columns it does not simply copy, and what it writes there. */
  readonly given: readonly Given[]
  readonly words: readonly Word[]
}

/**
 * The title of a statement written for the rows already there (a data migration) rather than by
 * Prisma for the tables, as Prisma titles its own: `-- CreateTable`, `-- RedefineTables`.
 */
export const DATA_MIGRATION = 'DataMigration'

/**
 * The titles of what a seed writes for tables whose rows point at each other, which no order
 * puts each after the rows it points at: over the statements that tie the rows together once
 * all are in, and over the one that stops the checks where that cannot be done.
 */
export const CONNECT_ROWS = 'ConnectRows'
export const UNCHECKED_ROWS = 'UncheckedRows'

/**
 * The lines of comment above a statement, which is where Prisma titles a group of statements,
 * and the title in the first of them. A line that opens with `--` further down may stand in a
 * value.
 */
const COMMENTS = /^(?:\s*--[^\n]*(?:\n|$))*/u
const TITLE = /^\s*--[^\S\n]*(?<title>[^\n]*?)\s*(?:\n|$)/u
/** What a statement holds in quotes: a name in double ones, a value in single ones. */
const QUOTED = /"(?:[^"]|"")*"|'(?:[^']|'')*'/gu

// A name as Prisma writes every one of them for SQLite: in double quotes, a quote in it doubled.
const NAME = String.raw`"((?:[^"]|"")+)"`
const named = (pattern: string, flags = 'iu') => new RegExp(pattern.replaceAll('@', NAME), flags)

const CREATE_TABLE = named(String.raw`^CREATE\s+TABLE\s+@\s*\(([\s\S]*)\)$`)
const COPY_ROWS = named(
  String.raw`^INSERT\s+INTO\s+@\s*\(([^)]*)\)\s*SELECT\s+([\s\S]+?)\s+FROM\s+@$`,
)
const COPY_HEAD = named(String.raw`^INSERT\s+INTO\s+@\s*\(([^)]*)\)\s*SELECT\s+`)
const ALIASED = named(String.raw`^([\s\S]+?)\s+AS\s+@$`)
const WHOLE_NAME = named('^@$')
const FALLBACK = named(String.raw`^coalesce\(\s*@\s*,([\s\S]+)\)$`)
const CAST = named(String.raw`^CAST\(\s*@\s+AS\s+(\w+)\s*\)$`)
const LITERAL =
  /^(?:'(?:[^']|'')*'|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|NULL|TRUE|FALSE|X'[\da-f]*'|CURRENT_(?:TIMESTAMP|DATE|TIME))$/iu
const INSERT_ROWS = named(String.raw`^INSERT\s+INTO\s+@\s*(?:\(([^)]*)\))?\s*VALUES\b([\s\S]*)$`)
const INSERT_DEFAULTS = named(String.raw`^INSERT\s+INTO\s+@\s+DEFAULT\s+VALUES$`)
const READ_ROWS = named(String.raw`^SELECT\s+([\s\S]+?)\s+FROM\s+@(\s+WHERE\b)?`)
const UPDATE_ROWS = named(String.raw`^UPDATE\s+@\s+SET\s+([\s\S]+?)(\s+WHERE\b[\s\S]*)?$`)
const DELETE_ROWS = named(String.raw`^DELETE\s+FROM\s+@(\s+WHERE\b)?`)
const SET_NAME = named(String.raw`@\s*=`, 'gu')
const DROP_TABLE = named(String.raw`^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?@$`)
const RENAME_TABLE = named(String.raw`^ALTER\s+TABLE\s+@\s+RENAME\s+TO\s+@$`)
const ADD_COLUMN = named(String.raw`^ALTER\s+TABLE\s+@\s+ADD\s+COLUMN\s+@([\s\S]*)$`)
const DROP_COLUMN = named(String.raw`^ALTER\s+TABLE\s+@\s+DROP\s+COLUMN\s+@`)
const CREATE_INDEX = named(String.raw`^CREATE\s+(UNIQUE\s+)?INDEX\s+@\s+ON\s+@\s*\(([^)]*)\)`)
const DROP_INDEX = named(String.raw`^DROP\s+INDEX\s+(?:IF\s+EXISTS\s+)?@$`)
const PRAGMA = /^PRAGMA\s+(defer_foreign_keys|foreign_keys)\s*=\s*(\w+)$/iu
const LEADING_NAME = named(String.raw`^\s*@`)
const REFERENCE = named(
  String.raw`\bFOREIGN\s+KEY\s*\(\s*@\s*\)\s*REFERENCES\s+@(?:\s*\(\s*@\s*\))?`,
  'giu',
)
const EVERY_NAME = named('@', 'gu')

const unquoted = (name: string | undefined) => (name ?? '').replaceAll('""', '"')
const namesIn = (list: string | undefined) =>
  [...(list ?? '').matchAll(EVERY_NAME)].map(([, name]) => unquoted(name))

/** The names a piece of SQL holds in double quotes; what stands in a value is no name. */
export const namesOf = (sql: string) => namesIn(unvalued(sql))

/** The statement without the comments above it, which is the part SQLite runs. */
export const bare = (sql: string) => sql.replace(COMMENTS, '').trim()

/** The statements of a script, each with the comments above it; a comment over nothing is left out. */
export const statementsOf = (script: string) =>
  splitStatements(script).filter((statement) => bare(statement) !== '')

/**
 * A statement with its values emptied: a value may be any text, a word of SQL as well, and is
 * put out of the way before the statement is read for its words. A name stays, whatever it holds.
 */
const unvalued = (sql: string) =>
  sql.replaceAll(QUOTED, (found) => (found.startsWith("'") ? "''" : found))

/** The columns of the tables the scripts read so far have made, each with how it is declared. */
type Tables = Map<string, Map<string, string>>

const declared = (text: string) => text.trim().replaceAll(/\s+/gu, ' ')

/** Where a word of SQL first stands in a text outside every bracket, name and value; -1 for nowhere. */
function topLevel(text: string, word: string) {
  const found = new RegExp(String.raw`\b${word}\b`, 'iuy')
  let depth = 0
  let quote = ''
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] ?? ''
    if (quote !== '') {
      if (character === quote) quote = ''
      continue
    }
    if (character === '"' || character === "'") quote = character
    else if (character === '(') depth += 1
    else if (character === ')') depth -= 1
    else if (depth === 0 && !/\w/u.test(text[index - 1] ?? '')) {
      found.lastIndex = index
      if (found.test(text)) return index
    }
  }
  return -1
}

/**
 * Reads a copy, the statement a table's rows are carried over by: `INSERT INTO … (columns) SELECT
 * … FROM … [WHERE …]`, with one thing written for each column. Null for any other statement.
 */
export function copyOf(statement: string): Copy | null {
  const head = COPY_HEAD.exec(statement)
  if (head === null) return null
  const rest = statement.slice(head[0].length)
  // What is written for a column may read another table: the FROM of the copy is its own.
  const at = topLevel(rest, 'FROM')
  if (at === -1) return null
  const read = rest.slice(at + 'FROM'.length).trim()
  const from = LEADING_NAME.exec(read)
  if (from === null) return null
  const tail = read.slice(from[0].length).trim()
  const where = /^WHERE\s+([\s\S]+)$/iu.exec(tail)?.[1]
  if (tail !== '' && where === undefined) return null
  const copy = {
    into: unquoted(head[1]),
    from: unquoted(from[1]),
    columns: namesIn(head[2]),
    items: splitTopLevel(rest.slice(0, at)).map((item) =>
      (ALIASED.exec(item.trim())?.[1] ?? item).trim(),
    ),
    where: where?.trim() ?? null,
  }
  return copy.columns.length === copy.items.length ? copy : null
}

/**
 * The table each column of a CREATE TABLE points at, and the column of it where the statement
 * names one, for the columns that are a foreign key by themselves.
 */
export const pointersOf = (statement: string) =>
  new Map(
    [...unvalued(statement).matchAll(REFERENCE)].map(([, column, parent, key]) => [
      unquoted(column),
      { table: unquoted(parent), column: key === undefined ? null : unquoted(key) },
    ]),
  )

/** The table each column of a CREATE TABLE points at, for the columns that are a foreign key by themselves. */
export const referencesOf = (statement: string) =>
  new Map([...pointersOf(statement)].map(([column, { table }]) => [column, table]))

/** The column an `ALTER TABLE … ADD COLUMN` adds, and how it declares it. Null for any other statement. */
export function addedColumnOf(statement: string) {
  const [, table, column, rest = ''] = ADD_COLUMN.exec(statement) ?? []
  return table === undefined
    ? null
    : { table: unquoted(table), column: unquoted(column), declared: declared(rest) }
}

/** Whether the first bracket a text opens is the one it ends on: `f(a)`, and not `f(a) || g(b)`. */
function enclosed(text: string) {
  const plain = text.replaceAll(QUOTED, '')
  let depth = 0
  for (let index = 0; index < plain.length; index += 1) {
    if (plain[index] === '(') depth += 1
    if (plain[index] !== ')') continue
    depth -= 1
    // The bracket that closes all that is open has to be the last character.
    if (depth <= 0) return depth === 0 && index === plain.length - 1
  }
  return false
}

/** What a copy writes into `column`, when it is not what the same column held (then null). */
function givenOf(column: string, item: string): Given | null {
  const [, name] = WHOLE_NAME.exec(item) ?? []
  if (name !== undefined) {
    return unquoted(name) === column ? null : { column, kind: 'column', from: unquoted(name) }
  }
  if (LITERAL.test(item)) return { column, kind: 'value', from: item }
  if (enclosed(item)) {
    const [, own, other = ''] = FALLBACK.exec(item) ?? []
    if (own !== undefined && unquoted(own) === column) {
      return { column, kind: 'fallback', from: other.trim() }
    }
    const [, cast, type = ''] = CAST.exec(item) ?? []
    if (cast !== undefined && unquoted(cast) === column) {
      return { column, kind: 'cast', from: type.toUpperCase() }
    }
  }
  return { column, kind: 'expression', from: item }
}

const givenBy = (copy: Copy) =>
  copy.columns.flatMap((column, index) => givenOf(column, copy.items[index] ?? '') ?? [])

/**
 * The columns a CREATE TABLE lists, in its order: a column is the item that opens with a name
 * (the rest are the table's own rules), and how it is declared is all that follows the name.
 */
function columnsOf(body: string) {
  return new Map(
    splitTopLevel(body).flatMap((item): [string, string][] => {
      const leading = LEADING_NAME.exec(item)
      return leading === null
        ? []
        : [[unquoted(leading[1]), declared(item.slice(leading[0].length))]]
    }),
  )
}

/** The columns a CREATE TABLE lists, each with how it declares it; none for any other statement. */
export const declaredIn = (statement: string): ReadonlyMap<string, string> =>
  columnsOf(CREATE_TABLE.exec(statement)?.[2] ?? '')

const NOT_NULL = /\bNOT\s+NULL\b/iu
const DEFAULT = /\bDEFAULT\b/iu
const PRIMARY_KEY = /\bPRIMARY\s+KEY\b/iu

/**
 * Whether a column declared so is the number SQLite keeps a row by, which it gives every row
 * that comes without one: the key of the table by itself, and a whole number (`INTEGER`).
 */
export const numbered = (definition: string) =>
  /^INTEGER\b/iu.test(definition.trim()) && PRIMARY_KEY.test(unvalued(definition))

function differenceOf(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
  copy: Copy | undefined,
): Difference {
  // A default may hold any words: what is in quotes is no part of how the column is declared.
  const has = (word: RegExp, definition: string) => word.test(unvalued(definition))
  // What a row is left without when the copy gives it nothing: a column that must hold a value
  // and has no default (Prisma writes the default into the copy where there is one).
  const demands = (definition: string) => has(NOT_NULL, definition) && !has(DEFAULT, definition)
  const given = copy === undefined ? [] : givenBy(copy)
  const isGiven = (name: string) => given.some(({ column }) => column === name)
  // What is written into a column reads another when it is that column, or names it.
  const reads = ({ kind, from }: Given, name: string) =>
    kind === 'column' ? from === name : namesOf(from).includes(name)
  return {
    removed: [...before.keys()]
      .filter((name) => !after.has(name))
      .map((name) => ({
        name,
        into: given.filter((one) => reads(one, name)).map(({ column }) => column),
        elsewhere: [],
      })),
    added: [...after].flatMap(([name, to]) =>
      before.has(name)
        ? []
        : [
            {
              name,
              declared: to,
              // The row's own number comes without being given.
              required: demands(to) && !numbered(to),
              given: isGiven(name),
            },
          ],
    ),
    altered: [...after].flatMap(([name, to]) => {
      const from = before.get(name)
      if (from === undefined || from === to) return []
      return [{ name, from, to, strict: demands(to) && !has(NOT_NULL, from), given: isGiven(name) }]
    }),
  }
}

/**
 * The tables a script rebuilds. SQLite alters little of a table that exists, so for most changes
 * Prisma makes `new_<table>`, copies the rows over, drops the old table and gives the new one its
 * name: the rename is what tells that dance from a table that is simply created, or dropped.
 */
function rebuiltIn(statements: readonly string[]) {
  return new Set(
    statements.flatMap((statement) => {
      const [, from, to] = RENAME_TABLE.exec(statement) ?? []
      return from !== undefined && unquoted(from) === `new_${unquoted(to)}` ? [unquoted(to)] : []
    }),
  )
}

/**
 * What is known of a script before its statements are read one by one: the tables it makes again,
 * its copies by the table each fills, of the tables a copy takes into one of another name where
 * their rows go, and the tables it drops.
 */
type Script = {
  readonly rebuilt: ReadonlySet<string>
  readonly copies: ReadonlyMap<string, Copy>
  readonly moved: ReadonlyMap<string, string>
  readonly gone: ReadonlySet<string>
}

/**
 * What a statement does, and how the table it makes differs from the one its rows come from.
 * `tables` is what the statements before it left, and is left as this one leaves it.
 */
function changeOf(statement: string, { rebuilt, copies, moved, gone }: Script, tables: Tables) {
  const change = (
    kind: Change['kind'],
    table: string,
    more: Partial<Omit<Change, 'kind' | 'table'>> = {},
    difference: Difference | null = null,
    given: readonly Given[] = [],
  ): Pick<Reading, 'change' | 'difference' | 'given'> => ({
    change: {
      kind,
      table,
      columns: [],
      target: null,
      rows: 0,
      filtered: false,
      lent: false,
      ...more,
    },
    difference,
    given,
  })

  const created = CREATE_TABLE.exec(statement)
  if (created !== null) {
    const table = unquoted(created[1])
    const columns = columnsOf(created[2] ?? '')
    tables.set(table, columns)
    const original = table.replace(/^new_/u, '')
    if (table === original || !rebuilt.has(original)) {
      // A table made to take the rows of another, as a model given another name is.
      const copy = copies.get(table)
      if (copy === undefined || copy.from === table) {
        return change('create-table', table, { columns: [...columns.keys()] })
      }
      const source = tables.get(copy.from)
      const lent = !gone.has(copy.from)
      // A column of both that the copy leaves alone is not carried over: here it is a new one.
      const brought =
        source === undefined
          ? undefined
          : new Map(
              [...source].filter(([name]) => !columns.has(name) || copy.columns.includes(name)),
            )
      const difference = brought === undefined ? null : differenceOf(brought, columns, copy)
      return change(
        'create-table',
        table,
        { columns: [...columns.keys()], target: copy.from, lent },
        // A table that stays loses nothing by lending its rows.
        difference !== null && lent ? { ...difference, removed: [] } : difference,
      )
    }
    const before = tables.get(original)
    const difference =
      before === undefined ? null : differenceOf(before, columns, copies.get(table))
    // What another table has taken of this one's rows before it is made again.
    const lent = [...copies.values()].filter(
      (copy) => copy.from === original && copy.into !== table,
    )
    return change(
      'new-table',
      original,
      { columns: [...columns.keys()], target: table },
      difference === null || lent.length === 0
        ? difference
        : {
            ...difference,
            removed: difference.removed.map((one) => ({
              ...one,
              elsewhere: lent.flatMap((copy) =>
                copy.columns.flatMap((column, index) =>
                  namesOf(copy.items[index] ?? '').includes(one.name)
                    ? [`${copy.into}.${column}`]
                    : [],
                ),
              ),
            })),
          },
    )
  }
  const copied = copyOf(statement)
  if (copied !== null) {
    // The sentence names the columns copied as they are; the rest are said one by one.
    const given = givenBy(copied)
    const plain = copied.columns.filter((name) => !given.some(({ column }) => column === name))
    return change(
      'copy-rows',
      copied.into,
      { columns: plain, target: copied.from, filtered: copied.where !== null },
      null,
      given,
    )
  }
  // A copy that does not write one thing a column is read for its tables and columns alone.
  const loose = COPY_ROWS.exec(statement)
  if (loose !== null) {
    return change('copy-rows', unquoted(loose[1]), {
      columns: namesIn(loose[2]),
      target: unquoted(loose[4]),
    })
  }
  const inserted = INSERT_ROWS.exec(statement)
  if (inserted !== null) {
    const rows = splitTopLevel(inserted[3] ?? '').length
    return change('insert-rows', unquoted(inserted[1]), { columns: namesIn(inserted[2]), rows })
  }
  const defaults = INSERT_DEFAULTS.exec(statement)
  if (defaults !== null) return change('insert-rows', unquoted(defaults[1]), { rows: 1 })
  const dropped = DROP_TABLE.exec(statement)
  if (dropped !== null) {
    const table = unquoted(dropped[1])
    tables.delete(table)
    const into = rebuilt.has(table) ? `new_${table}` : moved.get(table)
    return into === undefined
      ? change('drop-table', table)
      : change('drop-old-table', table, { target: into })
  }
  const renamed = RENAME_TABLE.exec(statement)
  if (renamed !== null) {
    const [from, to] = [unquoted(renamed[1]), unquoted(renamed[2])]
    const columns = tables.get(from)
    if (columns !== undefined) tables.set(to, columns)
    tables.delete(from)
    return change('rename-table', from, { target: to })
  }
  const added = addedColumnOf(statement)
  if (added !== null) {
    tables.get(added.table)?.set(added.column, added.declared)
    return change('add-column', added.table, { columns: [added.column] })
  }
  const removed = DROP_COLUMN.exec(statement)
  if (removed !== null) {
    const [table, column] = [unquoted(removed[1]), unquoted(removed[2])]
    tables.get(table)?.delete(column)
    return change('drop-column', table, { columns: [column] })
  }
  const indexed = CREATE_INDEX.exec(statement)
  if (indexed !== null) {
    const [, unique, , table, columns] = indexed
    return change(unique === undefined ? 'index' : 'unique', unquoted(table), {
      columns: namesIn(columns),
    })
  }
  const index = DROP_INDEX.exec(statement)
  if (index !== null) return change('drop-index', unquoted(index[1]))
  const [, pragma = '', value = ''] = PRAGMA.exec(statement) ?? []
  if (pragma !== '') {
    const on = /^(?:on|1|true|yes)$/iu.test(value) ? 'on' : 'off'
    return change(
      pragma.toLowerCase() === 'foreign_keys' ? `foreign-keys-${on}` : `defer-${on}`,
      '',
    )
  }

  // The statements that read and write rows are told apart without the values they hold.
  const plain = unvalued(statement)
  const read = READ_ROWS.exec(plain)
  if (read !== null) {
    return change('read-rows', unquoted(read[2]), {
      columns: namesIn(read[1]),
      filtered: read[3] !== undefined,
    })
  }
  const updated = UPDATE_ROWS.exec(plain)
  if (updated !== null) {
    const columns = [...(updated[2] ?? '').matchAll(SET_NAME)].map(([, name]) => unquoted(name))
    return change('update-rows', unquoted(updated[1]), {
      columns,
      filtered: updated[3] !== undefined,
    })
  }
  const deleted = DELETE_ROWS.exec(plain)
  if (deleted !== null) {
    return change('delete-rows', unquoted(deleted[1]), { filtered: deleted[2] !== undefined })
  }
  return change('other', '')
}

/**
 * The words of SQL the studio explains, each with the pattern that finds it in a statement and
 * what Prisma writes for the same thing: in the schema, or to Prisma Client for the words that
 * read and write rows.
 */
const WORDS = [
  { word: 'CREATE TABLE', pattern: /\bCREATE\s+TABLE\b/iu, prisma: 'model' },
  { word: 'INTEGER', pattern: /\bINTEGER\b/iu, prisma: 'Int' },
  { word: 'BIGINT', pattern: /\bBIGINT\b/iu, prisma: 'BigInt' },
  { word: 'REAL', pattern: /\bREAL\b/iu, prisma: 'Float' },
  { word: 'DECIMAL', pattern: /\bDECIMAL\b/iu, prisma: 'Decimal' },
  { word: 'TEXT', pattern: /\bTEXT\b/iu, prisma: 'String' },
  { word: 'BOOLEAN', pattern: /\bBOOLEAN\b/iu, prisma: 'Boolean' },
  { word: 'DATETIME', pattern: /\bDATETIME\b/iu, prisma: 'DateTime' },
  { word: 'JSONB', pattern: /\bJSONB\b/iu, prisma: 'Json' },
  { word: 'BLOB', pattern: /\bBLOB\b/iu, prisma: 'Bytes' },
  { word: 'NOT NULL', pattern: /(?<!\bIS\s+)\bNOT\s+NULL\b/iu, prisma: null },
  { word: 'NULL', pattern: /(?<!\bNOT\s+)\bNULL\b/iu, prisma: null },
  { word: 'PRIMARY KEY', pattern: /\bPRIMARY\s+KEY\b/iu, prisma: '@id' },
  { word: 'AUTOINCREMENT', pattern: /\bAUTOINCREMENT\b/iu, prisma: '@default(autoincrement())' },
  { word: 'DEFAULT', pattern: /\bDEFAULT\b/iu, prisma: '@default(…)' },
  { word: 'FOREIGN KEY', pattern: /\bFOREIGN\s+KEY\b/iu, prisma: '@relation(fields, references)' },
  { word: 'ON DELETE', pattern: /\bON\s+DELETE\b/iu, prisma: 'onDelete' },
  { word: 'ON UPDATE', pattern: /\bON\s+UPDATE\b/iu, prisma: 'onUpdate' },
  { word: 'UNIQUE INDEX', pattern: /\bUNIQUE\s+INDEX\b/iu, prisma: '@unique' },
  { word: 'CREATE INDEX', pattern: /\bCREATE\s+INDEX\b/iu, prisma: '@@index' },
  { word: 'ALTER TABLE', pattern: /\bALTER\s+TABLE\b/iu, prisma: null },
  { word: 'ADD COLUMN', pattern: /\bADD\s+COLUMN\b/iu, prisma: null },
  { word: 'RENAME TO', pattern: /\bRENAME\s+TO\b/iu, prisma: null },
  { word: 'DROP TABLE', pattern: /\bDROP\s+TABLE\b/iu, prisma: null },
  { word: 'DROP INDEX', pattern: /\bDROP\s+INDEX\b/iu, prisma: null },
  { word: 'INSERT INTO', pattern: /\bINSERT\s+INTO\b/iu, prisma: 'create()' },
  { word: 'VALUES', pattern: /\bVALUES\b/iu, prisma: null },
  { word: 'SELECT', pattern: /\bSELECT\b/iu, prisma: 'findMany()' },
  { word: 'AS', pattern: /\bAS\b/iu, prisma: null },
  { word: 'COALESCE', pattern: /\bCOALESCE\s*\(/iu, prisma: null },
  { word: 'CAST', pattern: /\bCAST\s*\(/iu, prisma: null },
  { word: '||', pattern: /\|\|/u, prisma: null },
  { word: 'FROM', pattern: /(?<!\bDELETE\s+)\bFROM\b/iu, prisma: null },
  { word: 'UPDATE', pattern: /(?<!\bON\s+)\bUPDATE\b/iu, prisma: 'update()' },
  { word: 'SET', pattern: /\bSET\b(?!\s+(?:NULL|DEFAULT)\b)/iu, prisma: 'data' },
  { word: 'DELETE FROM', pattern: /\bDELETE\s+FROM\b/iu, prisma: 'delete()' },
  { word: 'WHERE', pattern: /\bWHERE\b/iu, prisma: 'where' },
  { word: 'IN', pattern: /\bIN\s*\(/iu, prisma: 'in' },
  { word: 'MIN', pattern: /\bMIN\s*\(/iu, prisma: '_min' },
  { word: 'GROUP BY', pattern: /\bGROUP\s+BY\b/iu, prisma: 'groupBy()' },
  { word: 'rowid', pattern: /\browid\b/iu, prisma: null },
  { word: 'IS NOT NULL', pattern: /\bIS\s+NOT\s+NULL\b/iu, prisma: 'not: null' },
  { word: 'IS', pattern: /\bIS\b(?!\s+NOT\s+NULL\b)/iu, prisma: null },
  { word: 'AND', pattern: /\bAND\b/iu, prisma: null },
  { word: 'OR', pattern: /\bOR\b/iu, prisma: null },
  { word: 'ORDER BY', pattern: /\bORDER\s+BY\b/iu, prisma: 'orderBy' },
  { word: 'LIMIT', pattern: /\bLIMIT\b/iu, prisma: 'take' },
  { word: 'OFFSET', pattern: /\bOFFSET\b/iu, prisma: 'skip' },
  { word: 'CURRENT_TIMESTAMP', pattern: /\bCURRENT_TIMESTAMP\b/iu, prisma: 'now()' },
  { word: 'PRAGMA', pattern: /\bPRAGMA\b/iu, prisma: null },
] as const

/**
 * The words a statement is written with, in the order it first uses them. What it holds in quotes
 * is a value or a name, not a word.
 */
function wordsOf(statement: string): Word[] {
  const written = unvalued(statement).replaceAll(EVERY_NAME, '""')
  return WORDS.flatMap(({ word, prisma, pattern }) => {
    const at = written.search(pattern)
    return at === -1 ? [] : [{ word, prisma, at }]
  })
    .toSorted((one, other) => one.at - other.at)
    .map(({ word, prisma }) => ({ word, prisma }))
}

/**
 * Scripts read a statement at a time, in the order they ran: Prisma's migration.sql files, a
 * seed, or a statement of the data grid's. Each is read knowing the tables the ones before it
 * made, which is how a table that is rebuilt is compared with what it was. A comment with no
 * statement under it (an empty migration) reads as nothing.
 */
export function readingsOf(scripts: readonly string[]): Reading[][] {
  const tables: Tables = new Map()
  return scripts.map((script) => {
    const statements = statementsOf(script)
    const bares = statements.map(bare)
    const rebuilt = rebuiltIn(bares)
    // A table made again is read before the copy that fills it, and is said knowing that copy.
    const copies = new Map(
      bares.flatMap((statement): [string, Copy][] => {
        const copy = copyOf(statement)
        return copy === null ? [] : [[copy.into, copy]]
      }),
    )
    // The tables a copy empties into one of another name, which is no rebuild: a move.
    const moved = new Map(
      [...copies.values()].flatMap(({ into, from }): [string, string][] =>
        into === `new_${from}` || into === from ? [] : [[from, into]],
      ),
    )
    const gone = new Set(
      bares.flatMap((statement) => {
        const [, name] = DROP_TABLE.exec(statement) ?? []
        return name === undefined || rebuilt.has(unquoted(name)) ? [] : [unquoted(name)]
      }),
    )
    const known = { rebuilt, copies, moved, gone }
    return statements.map((statement) => {
      const title = TITLE.exec(statement)?.groups?.['title']
      const sql = bare(statement)
      return {
        sql: `${statement.trim()};`,
        title: title ?? null,
        ...changeOf(sql, known, tables),
        words: wordsOf(sql),
      }
    })
  })
}
