import { CONNECT_ROWS, DATA_MIGRATION, UNCHECKED_ROWS, readingsOf } from './reading'
import type { Change, Difference, Given, Reading, Word } from './reading'

// Where the studio explains SQL (the Migrate page, and the SQL under a model's rows) it speaks
// English or Japanese: the explanation is for someone who does not read SQL yet, and it has to be
// read to be of use. The rest of the studio stays in English. What stands between backticks in
// these texts is set as code by the page.

export type Language = 'en' | 'ja'

/** The language chosen on the page before, else Japanese for a browser set to it, else English. */
export function resolveLanguage(stored: string | null, browser: readonly string[]): Language {
  if (stored === 'en' || stored === 'ja') return stored
  return (browser[0] ?? '').toLowerCase().startsWith('ja') ? 'ja' : 'en'
}

// A backtick within what is set as code would end it early.
const code = (name: string | null) => `\`${(name ?? '').replaceAll('`', "'")}\``

/** Names as the language lists them, each set as code: `a`, `b` and `c`. */
const listIn = (language: Language) => {
  const format = new Intl.ListFormat(language, { style: 'long', type: 'conjunction' })
  return (names: readonly string[]) => format.format(names.map(code))
}
const list = { en: listIn('en'), ja: listIn('ja') }

/** The same where any one of them will do: `a`, `b` or `c`. */
const eitherIn = (language: Language) => {
  const format = new Intl.ListFormat(language, { style: 'long', type: 'disjunction' })
  return (names: readonly string[]) => format.format(names.map(code))
}
const either = { en: eitherIn('en'), ja: eitherIn('ja') }

const rows = (n: number) => (n === 1 ? '1 row' : `${n} rows`)
const columns = (names: readonly string[]) =>
  `${names.length === 1 ? 'column' : 'columns'} ${list.en(names)}`
const be = (names: readonly string[]) => (names.length === 1 ? 'is' : 'are')
/** Whether a type keeps numbers: what does not read as one is 0 once cast to it. */
const numeric = (type: string) => /^(?:INTEGER|BIGINT|REAL|DECIMAL|BOOLEAN)$/iu.test(type)

const en = {
  title: 'Migrate',
  switchLanguage: '日本語で読む',
  intro:
    'A database is not changed by hand. Each change to the Prisma schema becomes a migration: a file of SQL, run on the database once and then kept. This page reads those files out a statement at a time: what the statement does, then the SQL that says so.',
  states: {
    'in-step': 'In step with the schema',
    behind: 'Behind the schema',
    stale: 'Rows behind the schema',
    drifted: 'Drifted from its migrations',
  },

  nextTitle: 'Next migration',
  nextDescription:
    'What the schema asks for that the database does not have yet: the SQL Prisma writes for it, with what is decided for the rows already there. None of it has run.',
  nextStale:
    'The tables are what the schema asks for, but rows in them hold a value the schema no longer has. Prisma writes no SQL for that here: SQLite keeps an enum as text, and takes any. What is decided below becomes a migration of its own, as you would write one by hand into the empty migration `prisma migrate dev --create-only` makes.',
  upToDate:
    'There is nothing to migrate: the database has everything the schema asks for. Change a model in the schema, and the SQL for the change shows here.',
  openSchema: 'Open the Prisma schema',
  notApplied: 'Not applied yet',
  migrate: 'Migrate',
  migrateNote:
    'Runs this SQL and keeps it in the history below, as `prisma migrate dev` does. If SQLite refuses a statement, none of it stays.',
  migrated: (name: string) => `Migrated: ${name} is in the history.`,
  driftBlocks:
    'Not while the database has drifted: this SQL starts from what the migrations make, and the database no longer holds that.',

  refusedTitle: 'SQLite refused the migration',
  refusedNote: 'None of it stays: the database is as it was before.',
  hints: {
    'not-null': (table: string, names: readonly string[]) =>
      `A row of ${code(table)} would be left with no value in ${list.en(names)}, where every row must hold one (NOT NULL). Say what the rows already there get, under “The rows already there” above. Or change the schema: give the field a default (\`@default(…)\`), or make it optional (\`?\`).`,
    unique: (table: string, names: readonly string[]) =>
      `Rows of ${code(table)} would hold the same value in ${list.en(names)}, where no two rows may. Where “The rows already there” above asks about them, say there what becomes of them. Else change those rows on the page of the model, or what was given for them above.`,
  },

  historyTitle: 'History',
  historyDescription:
    'Every migration run on this database, oldest first. They are how its tables came to be: run on an empty database in this order, they make the same tables again.',
  appliedAt: (time: string) => `Applied ${time}`,
  statements: (n: number) => (n === 1 ? '1 statement' : `${n} statements`),

  seedTitle: 'Seed',
  seedDescription:
    'The rows the database starts with. A reset runs this after the migrations, as `prisma db seed` does.',
  seedStale:
    'SQLite refused part of the seed: the tables have changed since it was written, and a statement of it no longer fits them. Put the rows right on the model pages, then make the seed from them again, below. Reloading the page starts over from the sample schema.',
  seedOutdated: (n: number) =>
    `The tables have changed since the seed was written: a reset would refuse ${n === 1 ? '1 statement' : `${n} statements`} of it, and leave ${n === 1 ? 'its' : 'their'} rows out. Make the seed from the rows as they are, below, to bring it up to date.`,
  seedUnfit: (reason: string) => `A reset would refuse it now: ${reason}`,
  seedConnects:
    'These tables point at each other, so neither can have all its rows in before the other: a row may not point at a row that is not there yet. So the rows above went in with the column that points at the other table left empty (NULL). Now that every row is there, the statements from here on fill that column in, a row each.',
  seedUnchecked:
    'This seed holds tables that point at each other with columns that may not be left empty. Whichever went first, its rows would point at rows that are not there yet, and SQLite would refuse them. So the checks are stopped while the seed runs, and start again with its last statement.',
  seedUncheckedOff:
    'Stops checking that rows point at rows that exist (foreign keys), while the seed runs.',
  seedEmpty: 'The seed is empty: a reset leaves every table without a row.',
  seedKeep: 'Seed from the rows as they are',
  seedKeepNote:
    'Writes the rows the database holds now as INSERT statements, and makes them the seed: from the next reset on, these are the rows it starts with.',
  seedKeepBlocked:
    'Not while the database has drifted: a reset does not make the tables as they are now, and their rows would not fit.',
  seedKept: (n: number) =>
    n === 0
      ? 'The database holds no rows, so the seed is now empty.'
      : `The seed is now the ${rows(n)} the database holds.`,
  rowsAdded: (n: number) => `${rows(n)} added`,
  rowsRead: (n: number) => `${rows(n)} read`,
  rowsChanged: (n: number) => `${rows(n)} changed`,
  rowsDeleted: (n: number) => `${rows(n)} deleted`,
  followed: (n: number) =>
    `, and ${rows(n)} more with it: rows that pointed at it, or at a row that went with it, which their ON DELETE or ON UPDATE deletes or changes too.`,
  refused: (reason: string) => `SQLite refused it: ${reason}`,

  sqlTitle: 'The SQL of this page',
  readTitle: 'Reading the rows',
  readDescription:
    'The rows in the grid are read by this statement. Search, or go to another page of rows, and it changes.',
  searching: (term: string) =>
    `The search box holds ${code(term.replaceAll('`', "'"))}: the WHERE lets through the rows that have it somewhere in a column. \`CAST(… AS TEXT)\` reads a column as text, \`lower(…)\` makes capitals no different, and \`instr(a, b)\` is where \`b\` stands in \`a\`: nowhere (0) when it is not there, which does not pass.`,
  writtenTitle: 'Changes made here',
  writtenDescription:
    'Each row added, edited or deleted in the grid is a statement run on the database: the last one first. The values are written into it as they would be typed by hand.',
  writtenEmpty: 'Add, edit or delete a row in the grid, and the statement that did it shows here.',
  writeHints: {
    'not-null': (table: string, names: readonly string[]) =>
      `Every row of ${code(table)} must hold a value in ${list.en(names)} (NOT NULL): give it one.`,
    unique: (table: string, names: readonly string[]) =>
      `${code(table)} already has a row with the same ${list.en(names)}, and no two rows may share ${names.length === 1 ? 'it' : 'them'}: a unique index says so, or the primary key.`,
    'foreign-key': () =>
      'A row may only point at a row that exists (a foreign key). Either the row this one points at is not there, or rows still point at the one being deleted or changed.',
  },

  reset: 'Reset database',
  resetTitle: 'Reset the database?',
  resetNote: 'A reset makes the database again from nothing, as `prisma migrate reset` does:',
  resetSteps: [
    'Every table is dropped, with every row in it.',
    'Every migration of the history is run again, oldest first.',
    'The seed puts the first rows back.',
  ],
  resetLoss: 'Rows you added or changed are lost. The schema and the migrations stay.',
  resetUnfit: (n: number) =>
    `The seed no longer fits the tables: ${n === 1 ? '1 statement' : `${n} statements`} of it will be refused, and ${n === 1 ? 'its' : 'their'} rows will not come back. To keep the rows there are now, make the seed from them first, under Seed.`,
  cancel: 'Cancel',
  confirmReset: 'Reset',
  resetDone: (migrations: number, seeded: number) =>
    `Reset: ${migrations === 1 ? '1 migration' : `${migrations} migrations`} run again, ${rows(seeded)} seeded.`,
  resetSeedRefused: (refused: number) =>
    `Reset, but SQLite refused ${refused === 1 ? '1 statement' : `${refused} statements`} of the seed: see Seed, below.`,

  driftTitle: 'The database has drifted from its migrations',
  driftDescription:
    'Its tables were changed by a statement run on the SQL page rather than by a migration, so they are no longer what the migrations make. `prisma migrate dev` stops here and asks for a reset, and so does this page. What differs, in Prisma’s words:',
  driftRemedy:
    'Reset the database to make it again from its migrations, or undo the change on the SQL page.',

  rebuild:
    'SQLite can change very little of a table that exists. So for most changes Prisma rebuilds the table: a new one is made with the columns as the schema now has them, the rows are copied into it, the old table is dropped, and the new one takes its name.',
  joinTable:
    'No model has this name. Prisma makes the table for a many-to-many relation: each of its rows pairs a row of one model (`A`) with a row of the other (`B`).',
  rebuilt: {
    removed: (names: readonly string[]) =>
      `The ${columns(names)} ${be(names)} gone from it: what the rows hold there is lost.`,
    carried: (name: string, into: readonly string[]) =>
      `The column ${code(name)} is gone from it, but not what the rows hold there: the copy below writes that into ${list.en(into)}.`,
    elsewhere: (name: string, into: readonly string[]) =>
      `The column ${code(name)} is gone from it, but not what the rows hold there: a copy above has written that into ${list.en(into)}.`,
    added: (names: readonly string[]) =>
      `The ${columns(names)} ${be(names)} new: the rows already there get the default there, or NULL.`,
    given: (names: readonly string[]) =>
      `The ${columns(names)} ${be(names)} new: the copy below says what the rows already there get.`,
    required: (names: readonly string[], table: string) =>
      `The ${columns(names)} ${be(names)} new, and must hold a value in every row (NOT NULL) with no default to give one: the copy below fails while ${code(table)} has rows.`,
    altered: ({ name, from, to, strict, given }: Difference['altered'][number]) =>
      `The column ${code(name)} changes from ${code(from)} to ${code(to)}.${given ? ' The copy below says what its rows get.' : strict ? ' The copy below fails if a row holds no value (NULL) there.' : ''}`,
    same: 'Its columns are as they were. What changes is a rule over them, such as a key or a relation to another table.',
    takes: (from: string) =>
      `It takes the rows of ${code(from)}: the copy below brings them over before that table is dropped.`,
    lent: (from: string) =>
      `Its rows are made from those of ${code(from)}, a table that stays: the copy below writes them.`,
  },
  /** What a copy writes into a column that it does not simply copy. */
  given: {
    column: ({ column, from }: Given) =>
      `${code(column)} takes what the row holds in ${code(from)}.`,
    value: ({ column, from }: Given) => `${code(column)} gets ${code(from)} in every row.`,
    fallback: ({ column, from }: Given) =>
      `${code(column)} keeps what it holds; a row that holds nothing there (NULL) gets ${code(from)}. That is \`coalesce\`.`,
    cast: ({ column, from }: Given) =>
      `${code(column)} is rewritten as ${code(from)} (\`CAST\`).${numeric(from) ? ' What does not read as a number becomes 0.' : ''}`,
    expression: ({ column, from }: Given) =>
      `${code(column)} is worked out for each row: ${code(from)}.`,
  } satisfies Record<Given['kind'], (given: Given) => string>,
  dataMigration: 'Data migration: written for the rows already there, not by Prisma.',
  repeats:
    'Its WHERE picks, of the rows that hold the same value, every one but the first: the row with the smallest number is the one that stays as it is.',

  carry: {
    title: 'The rows already there',
    description:
      'A migration changes the shape of a table. What becomes of the rows it already holds is a second decision (a data migration), and Prisma does not make it: its SQL only copies over what fits as it is. Decide here, and the answer is written into the SQL below, as you would write it by hand after `prisma migrate dev --create-only`.',
    table: (table: string, n: number) => `${code(table)}, which holds ${rows(n)}`,
    kinds: {
      fill: 'new column',
      require: 'no longer optional',
      retype: 'another type',
      move: 'table that is dropped',
      split: 'new table',
      unique: 'to be unique',
      stale: 'value the enum has lost',
    },
    asks: {
      split: (n: number, from: string, lost: readonly string[]) =>
        `This migration makes this table, and in the same go ${code(from)} loses the ${columns(lost)}. Are rows made here from the ${rows(n)} of ${code(from)}?`,
      fillMade: (n: number, from: string) =>
        `What do the ${rows(n)} made from ${code(from)} get in it?`,
      unique: (n: number) =>
        `${n === 1 ? '1 row holds' : `${n} rows hold`} there what a row before ${n === 1 ? 'it' : 'them'} already holds, and from now on no two rows may hold the same. What becomes of ${n === 1 ? 'it' : 'them'}?`,
      move: (n: number) =>
        `This migration drops the table, with the ${rows(n)} in it, and makes another. Do the rows move there?`,
      stale: (n: number, value: string, of: string) =>
        `${n === 1 ? '1 row holds' : `${n} rows hold`} ${code(value)} there, which the enum ${code(of)} of the schema does not have. SQLite keeps an enum as text and checks nothing, so no migration of Prisma’s changes ${n === 1 ? 'it' : 'them'}, and Prisma Client cannot read such a row. What ${n === 1 ? 'does it' : 'do they'} get?`,
      fill: (n: number) => `What do the ${rows(n)} already there get in it?`,
      require: (n: number) =>
        `${n === 1 ? '1 row holds' : `${n} rows hold`} nothing there (NULL), and from now on every row must hold a value. What ${n === 1 ? 'does it' : 'do they'} get?`,
      retype: (n: number, from: string, to: string) =>
        `Its values were kept as ${code(from)} and are to be ${code(to)}. How are those of the ${rows(n)} carried over?`,
    },
    ways: {
      nothing: (
        kind: 'fill' | 'require' | 'retype',
        blocking: boolean,
        hasDefault: boolean,
        numbered: boolean,
      ): string =>
        kind === 'retype'
          ? 'As they are: SQLite turns what it can into the new type'
          : blocking
            ? 'Nothing. SQLite then refuses the migration'
            : numbered
              ? 'Nothing: SQLite numbers the rows anew (1, 2, 3, …)'
              : hasDefault
                ? 'Nothing: they get the default of the column'
                : 'Nothing: it stays empty (NULL)',
      value: (kind: 'fill' | 'require' | 'retype'): string =>
        kind === 'require' ? 'This value' : 'The same value in every row',
      column: 'What the row holds in another column',
      columnOr:
        'What the row holds in another column, or what a table that is dropped holds for it',
      expression: 'An SQL expression, worked out for each row',
      cast: (type: string) =>
        `Converted to ${code(type)} with \`CAST\`${numeric(type) ? ': what does not read as a number becomes 0' : ''}`,
      stay: 'No: they go with the table',
      table: 'Yes: copy them into a table this migration makes',
      empty: 'No: the table starts without a row',
      each: (from: string) => `Yes: a row for each row of ${code(from)}`,
      some: (from: string, names: readonly string[]) =>
        `Yes: a row for each row of ${code(from)} that holds a value in ${either.en(names)}`,
      leave: 'Nothing. SQLite then refuses the migration',
      keep: 'Nothing: the value stays, and Prisma Client fails on these rows',
      replace: 'This value of the enum',
      suffix: 'Add the number of the row to its value, so that it differs from the others',
      delete: 'Delete them: of the rows that hold the same, only the first stays',
    },
    leaving: (name: string) => `${name} (going away)`,
    dropped: (name: string) => `${name} (of the table that is dropped)`,
    valueLabel: 'Value',
    columnLabel: 'Column',
    expressionLabel: 'Expression',
    tableLabel: 'Into the table',
    restated: (sql: string) =>
      `Written at the end of the SQL as ${code(sql)}. Where the seed holds the old value too, a reset brings it back: make the seed from the rows again once this has run.`,
    deduped: (way: 'suffix' | 'delete'): string =>
      way === 'suffix'
        ? 'Written into the SQL before the index is made: an `UPDATE` that rewrites the value of those rows.'
        : 'Written into the SQL before the index is made: a `DELETE` that takes those rows away.',
    moved: (from: string, into: string, crossed: boolean) =>
      `Written into the SQL: once the tables are made, the rows are copied into ${code(into)}${crossed ? '' : ', each column into the one of the same name'}, and only then is ${code(from)} dropped. Prisma's own SQL drops it first.${crossed ? ' `A` and `B` change places in the copy: Prisma gives the two models of the relation A and B in the order of their names, and that order has turned.' : ''}`,
    lent: (
      from: string,
      into: string,
      keyed: readonly (readonly [string, string])[],
      only: readonly string[],
    ) =>
      `Written into the SQL: once the table is made, and before ${code(from)} loses its column, a row of ${code(into)} is written for each row of ${code(from)}${only.length === 0 ? '' : ` that holds a value in ${either.en(only)}`}.${keyed.length === 0 ? '' : ` Each new row takes ${keyed.map(([column, source]) => `the row's ${code(source)} as its ${code(column)}`).join(' and ')}: that is what keeps the two together.`}`,
    expressionHelp: (example: string) =>
      `A column is written in double quotes, a text in single quotes, and \`||\` joins texts. For example: ${code(example)}`,
    written: (sql: string) => `Written into the SQL as ${code(sql)}.`,
    lookedUp: (sql: string, from: string, table: string, several: number) =>
      `Written into the SQL as ${code(sql)}: for each row of ${code(table)}, the row of ${code(from)} that belongs to it is looked up, and ${code(from)} is dropped only after that.${several === 0 ? '' : ` ${several === 1 ? '1 row has' : `${several} rows have`} more than one row there: ${several === 1 ? 'it gets' : 'they get'} the first, and the rest is lost.`}`,
    mistakes: {
      empty: (detail: string): string =>
        detail === 'datetime'
          ? 'Type a date and time as `2026-01-31 09:00:00` (the time may be left out), or `now` for the moment the migration runs.'
          : 'Type what the rows are to get.',
      datetime: () =>
        'A date and time is typed as `2026-01-31 09:00:00` (the time may be left out), or `now`.',
      integer: () => 'A whole number is needed here.',
      number: () => 'A number is needed here.',
      boolean: () => 'Choose true or false.',
      enum: (detail: string) => `Choose one of: ${detail}.`,
      bytes: () => 'Bytes are typed in as hex, two digits a byte.',
      shape: () =>
        'One expression only: no `;`, no comment, no comma outside brackets, and every bracket and quote closed.',
      name: (detail: string) =>
        `There is no column ${code(detail)} to read. SQLite would take the name for a text, without a word.`,
      sqlite: (detail: string) => `SQLite does not read it: ${detail}`,
    },
    losses: {
      column: (column: string, n: number) =>
        `The column ${code(column)} goes, and ${n === 1 ? '1 row holds' : `${n} rows hold`} a value there: as things stand, ${n === 1 ? 'it is' : 'they are'} lost.`,
      columnKept: (column: string, into: readonly string[]) =>
        `The column ${code(column)} goes, but what the rows hold there is carried into ${list.en(into)}.`,
      columnTip: (column: string) =>
        `To give only the field another name and keep the column, write \`@map("${column}")\` after the field in the schema: then there is nothing to migrate.`,
      table: (table: string, n: number) =>
        `The table ${code(table)} is dropped, with the ${rows(n)} in it.`,
      tableMoved: (table: string, n: number, into: string) =>
        `The table ${code(table)} is dropped, but not before its ${rows(n)} are copied into ${code(into)}.`,
      tableTakers: (table: string, takers: readonly string[]) =>
        `What its rows hold can be kept: under ${list.en(takers)}, above or below, the way that takes another column offers the columns of ${code(table)}, and reads them before the table goes.`,
      tableRead: (table: string, n: number, taken: readonly string[]) =>
        `The table ${code(table)} is dropped with the ${rows(n)} in it, but not before ${list.en(taken)} ${taken.length === 1 ? 'takes its values' : 'take their values'} from it. What nothing takes is lost.`,
      tableTip: (table: string) =>
        `If its model was only given another name, write \`@@map("${table}")\` in the model: the table stays, rows and all.`,
    },
    peek: {
      before: 'Now',
      after: 'After the migration',
      afterIn: (table: string) => `After the migration, in ${table}`,
      beforeRepeated: 'Now: the rows that hold the same',
      beforeStale: 'Now: the rows that hold such a value',
      afterRepeated: 'The same rows after the migration',
      more: (n: number) => `and ${rows(n)} more`,
      gone: 'The table is no longer there.',
      refused: 'SQLite refuses the migration as it stands, so there is nothing to show yet.',
    },
    trial: {
      ok: 'Tried on a copy of the database: SQLite takes it. Nothing has run on the real one.',
      refused: 'Tried on a copy of the database: as the rows stand, SQLite refuses it.',
      stillEmpty: (column: string) =>
        `What is given for ${code(column)} comes out as nothing (NULL) for some row: anything joined to NULL is NULL, and so is a column that holds none. Say what those rows get with \`coalesce(…, 'a value')\`, or give another answer.`,
      misfit: (column: string, n: number, type: string) =>
        `${n === 1 ? '1 value' : `${n} values`} of ${code(column)} would not become ${code(type)}: ${n === 1 ? 'it stays as it is' : 'they stay as they are'}, and Prisma Client cannot read ${n === 1 ? 'it' : 'them'} from this column.`,
      dangling: (table: string, parent: string, n: number) =>
        `${rows(n)} of ${code(table)} would point at ${n === 1 ? 'a row' : 'rows'} of ${code(parent)} that ${n === 1 ? 'is' : 'are'} not there.`,
      foreignKey:
        'A row would point at a row that is not there (a foreign key). Where rows are moved into a table that points at another new table, the rows of that one have to be moved as well.',
      shrunk: (table: string, before: number, after: number) =>
        `${code(table)} would be left with ${rows(after)} of the ${before} it holds now.`,
    },
  },

  wordsTitle: 'The words of this SQL',
  inPrisma: 'In Prisma',

  changes: {
    'create-table': (c) => `Creates the table ${code(c.table)}, with the ${columns(c.columns)}.`,
    'new-table': (c) =>
      `Creates ${code(c.target)}: the table ${code(c.table)} as it is to become, with the ${columns(c.columns)}.`,
    'copy-rows': (c) =>
      `Copies the rows of ${code(c.target)}${c.filtered ? ' that pass its WHERE' : ''} into ${code(c.table)}${c.columns.length === 0 ? '' : `: of each, the ${columns(c.columns)} as ${c.columns.length === 1 ? 'it is' : 'they are'}`}.`,
    'insert-rows': (c) => `Adds ${rows(c.rows)} to ${code(c.table)}.`,
    'read-rows': (c) =>
      `Reads the rows of ${code(c.table)}${c.filtered ? ' that pass its WHERE' : ''}${c.columns.length === 0 ? '' : `: of each, the ${columns(c.columns)}`}.`,
    'update-rows': (c) =>
      `Changes ${list.en(c.columns)} in ${c.filtered ? `the rows of ${code(c.table)} that pass its WHERE` : `every row of ${code(c.table)}`}.`,
    'delete-rows': (c) =>
      c.filtered
        ? `Deletes the rows of ${code(c.table)} that pass its WHERE.`
        : `Deletes every row of ${code(c.table)}.`,
    'drop-table': (c) => `Drops the table ${code(c.table)}, and every row in it.`,
    'drop-old-table': (c) =>
      `Drops the old ${code(c.table)}: its rows are in ${code(c.target)} by now.`,
    'rename-table': (c) => `Gives ${code(c.table)} the name ${code(c.target)}.`,
    'add-column': (c) => `Adds the ${columns(c.columns)} to ${code(c.table)}.`,
    'drop-column': (c) =>
      `Drops the ${columns(c.columns)} of ${code(c.table)}, and what the rows hold there.`,
    unique: (c) =>
      c.columns.length === 1
        ? `Makes ${list.en(c.columns)} unique in ${code(c.table)}: no two rows may hold the same value there.`
        : `Makes ${list.en(c.columns)} unique together in ${code(c.table)}: no two rows may hold the same values in all of them.`,
    index: (c) =>
      `Indexes ${code(c.table)} by ${list.en(c.columns)}, so that its rows are found by ${c.columns.length === 1 ? 'it' : 'them'} fast.`,
    'drop-index': (c) => `Drops the index ${code(c.table)}.`,
    'foreign-keys-off': () =>
      'Stops checking that rows point at rows that exist (foreign keys), while the tables are changed.',
    'foreign-keys-on': () => 'Checks again that rows point at rows that exist.',
    'defer-on': () =>
      'Lets rows point at rows that are not there yet, until the whole change is done.',
    'defer-off': () => 'Ends that: rows are again checked the moment they are written.',
    other: () => 'A statement this page does not explain yet.',
  } satisfies Record<Change['kind'], (change: Change) => string>,

  words: {
    'CREATE TABLE':
      'Makes a new table. Its columns are listed between the brackets, one to a line.',
    INTEGER: 'A whole number.',
    BIGINT: 'A very large whole number.',
    REAL: 'A number with a fraction.',
    DECIMAL: 'A number with a fraction, kept exactly.',
    TEXT: 'Text. An enum is kept as text as well, since SQLite has no enums.',
    BOOLEAN: 'True or false. SQLite keeps it as 1 or 0.',
    DATETIME: 'A date and a time.',
    JSONB: 'A JSON document.',
    BLOB: 'Raw bytes, such as a file.',
    'NOT NULL':
      'The column must hold a value in every row. In the schema that is a field whose type has no `?`.',
    NULL: 'No value at all. A column takes it unless it is NOT NULL: in the schema, a field whose type ends in `?`.',
    'PRIMARY KEY':
      'The column that tells one row from every other. No two rows share its value, and other tables point at a row by it.',
    AUTOINCREMENT: 'The database numbers each new row itself, one higher than the last.',
    DEFAULT: 'The value the column takes in a new row that gives none.',
    'FOREIGN KEY':
      'The column may only hold a value that exists in the column it REFERENCES: a row cannot point at a row that is not there. This is what keeps a relation true.',
    'ON DELETE':
      'What becomes of this row when the row it points at is deleted. CASCADE deletes it too, RESTRICT refuses the delete, SET NULL empties the column.',
    'ON UPDATE':
      'What becomes of this row when the key it points at changes. CASCADE changes it here as well.',
    'UNIQUE INDEX':
      'No two rows may hold the same value in these columns. The index kept to check it also makes a row fast to find by them.',
    'CREATE INDEX':
      'Keeps the values of a column sorted beside the table, so that rows are found by it without reading every row.',
    'ALTER TABLE': 'Changes a table that already exists.',
    'ADD COLUMN': 'Adds a column at the end. The rows already there get its default, or NULL.',
    'RENAME TO': 'Gives the table another name.',
    'DROP TABLE': 'Removes a table and every row in it. There is no undo.',
    'DROP INDEX': 'Removes an index. The rows stay: only the rule or the speed it gave goes.',
    'INSERT INTO': 'Adds rows to a table. The brackets name the columns the values are for.',
    VALUES: 'The rows to add: a pair of brackets a row, its values in the order of the columns.',
    SELECT:
      'Reads rows: the columns to read of each are listed after it. After INSERT INTO, the rows it reads are the rows that are added.',
    AS: 'Names what stands before it: in a copy, the column the value goes into. Within `CAST`, the type the value becomes.',
    COALESCE:
      'The first of its values that is not NULL: `coalesce(a, b)` is `a`, and `b` where `a` holds nothing.',
    CAST: 'Rewrites a value as another type: `CAST(x AS INTEGER)` reads `x` as a whole number.',
    '||': 'Joins two texts into one.',
    FROM: 'The table the rows are read from.',
    UPDATE: 'Changes rows that are already there.',
    SET: 'The columns to change, each with its new value.',
    'DELETE FROM': 'Removes rows from a table. The table itself stays.',
    WHERE:
      'Which rows: only those for which what follows is true. Without a WHERE, every row of the table is read, changed or deleted.',
    IN: 'Whether a value is one of those that follow in brackets: a list, or what a SELECT gives. `NOT IN` is the opposite.',
    MIN: 'The smallest value of a group of rows.',
    'GROUP BY':
      'Puts the rows that hold the same value together, so that something is worked out for each group rather than for each row.',
    rowid:
      'The number SQLite keeps every row by. In a table whose key is one whole number (`INTEGER PRIMARY KEY`), that column and `rowid` are the same thing.',
    'IS NOT NULL':
      'Whether the row holds a value there: true for every row but those left empty (NULL).',
    IS: 'Whether two values are the same. It is `=`, except that here NULL is the same as NULL.',
    AND: 'Both must be true.',
    OR: 'Either may be true.',
    'ORDER BY':
      'The order the rows come in. `rowid` is the number SQLite gives every row of its own accord, so this is the order they were added in.',
    LIMIT: 'At most this many rows.',
    OFFSET: 'How many rows to pass over first: those of the pages before this one.',
    CURRENT_TIMESTAMP: 'The date and time at which the statement runs.',
    PRAGMA: 'A setting of SQLite itself. It changes no data.',
  } satisfies Record<Word['word'], string>,
}

/** The words of the page. The Japanese carry the same keys, so one left untranslated does not compile. */
export type Messages = typeof en

const ja: Messages = {
  title: 'マイグレーション',
  switchLanguage: 'Read in English',
  intro:
    'データベースの構造は、手作業では変えません。Prisma スキーマを変更するたびに、その変更を SQL で書いたファイル（マイグレーション）が作られ、データベースに 1 度だけ実行されて、記録として残ります。このページでは、その SQL を 1 文ずつ読んでいきます。まず「何をする文か」を言葉で示し、その下に実際の SQL を表示します。',
  states: {
    'in-step': 'スキーマと一致',
    behind: '未適用の変更あり',
    stale: '行に古い値あり',
    drifted: 'ドリフトあり',
  },

  nextTitle: '次のマイグレーション',
  nextDescription:
    'スキーマにはあって、データベースにはまだない変更です。Prisma が生成した SQL に、今ある行について決めた内容を書き加えて表示しています。まだ実行されていません。',
  nextStale:
    'テーブルの形はスキーマと一致していますが、スキーマにもうない値が行に残っています。この変更に Prisma は SQL を作りません。SQLite は enum を文字として保存し、どんな値でも受け付けるためです。下で決めた内容は、それだけのマイグレーションになります。実際の開発で、`prisma migrate dev --create-only` が作る空のマイグレーションに SQL を手で書くのと同じ作業です。',
  upToDate:
    'マイグレーションするものはありません。データベースはスキーマどおりの形になっています。スキーマのモデルを変更すると、そのための SQL がここに表示されます。',
  openSchema: 'Prisma スキーマを開く',
  notApplied: '未適用',
  migrate: 'マイグレーションを実行',
  migrateNote:
    '`prisma migrate dev` と同じように、この SQL を実行して下の履歴に残します。SQLite が途中の文を拒否した場合は、すべて取り消されます。',
  migrated: (name) => `マイグレーション ${name} を実行し、履歴に追加しました。`,
  driftBlocks:
    'ドリフトがある間は実行できません。この SQL は「マイグレーションどおりのデータベース」から始める前提で書かれていますが、今のデータベースはその形ではないためです。',

  refusedTitle: 'SQLite がマイグレーションを拒否しました',
  refusedNote: 'マイグレーションはすべて取り消され、データベースは実行前の状態のままです。',
  hints: {
    'not-null': (table, names) =>
      `${code(table)} の行で、列 ${list.ja(names)} の値が空になってしまいます。この列は NOT NULL（どの行にも値が必須）なので拒否されます。上の「今ある行の引き継ぎ」で、今ある行に入れる値を決めてください。スキーマ側で、フィールドにデフォルト値（\`@default(…)\`）を付けるか、型に \`?\` を付けて任意にする方法もあります。`,
    unique: (table, names) =>
      `${code(table)} で、列 ${list.ja(names)} の値が同じ行ができてしまいます。ここには同じ値の行を 2 つ置けません。上の「今ある行の引き継ぎ」に質問が出ていれば、そこでどうするかを決めてください。出ていなければ、モデルのページで行の値を直すか、上で指定した内容を見直してください。`,
  },

  historyTitle: '履歴',
  historyDescription:
    'このデータベースに実行したマイグレーションです（古い順）。テーブルはこの積み重ねでできています。空のデータベースに同じ順で実行すれば、同じテーブルがもう一度できあがります。',
  appliedAt: (time) => `${time} に適用`,
  statements: (n) => `SQL ${n} 文`,

  seedTitle: 'シード',
  seedDescription:
    'データベースに最初から入れておく行（初期データ）です。リセットすると、マイグレーションのあとに実行されます（`prisma db seed` にあたります）。',
  seedStale:
    'シードの一部が SQLite に拒否されました。シードを書いたあとでテーブルの形が変わり、文が合わなくなっています。モデルのページで行を入れ直してから、下の「今の行をシードにする」で作り直せます。ページを再読み込みすると、サンプルスキーマの最初の状態からやり直せます。',
  seedOutdated: (n) =>
    `シードを書いたあとでテーブルの形が変わりました。このままリセットすると、シードの ${n} 文が拒否され、その行は入りません。下の「今の行をシードにする」で、今のテーブルに合ったシードに作り直せます。`,
  seedUnfit: (reason) => `今のテーブルでは、リセットのときに拒否されます: ${reason}`,
  seedConnects:
    '互いに参照し合うテーブルは、どちらを先に入れても、参照先の行がまだありません。そこで上の INSERT 文では、相手のテーブルを指す列を空（NULL）にして行を入れました。すべての行が入ったので、ここからの UPDATE 文で、その列に値を 1 行ずつ入れます。',
  seedUnchecked:
    'このシードには、互いに参照し合い、相手を指す列を空にもできないテーブルがあります。どちらを先に入れても参照先の行がまだなく、SQLite に拒否されます。そのため、シードを実行する間は外部キーのチェックを止め、最後の文で再開します。',
  seedUncheckedOff:
    'シードを実行する間、外部キーのチェック（参照先の行が実在するかの確認）を止めます。',
  seedEmpty: 'シードは空です。リセットすると、どのテーブルにも行が入りません。',
  seedKeep: '今の行をシードにする',
  seedKeepNote:
    '今データベースに入っている行を INSERT 文として書き出し、シードを置き換えます。次のリセットからは、この行が最初に入ります。',
  seedKeepBlocked:
    'ドリフトがある間は作れません。リセットで作り直されるテーブルは今のテーブルと形が違うため、書き出した行が合わなくなります。',
  seedKept: (n) =>
    n === 0
      ? 'データベースに行がないため、シードは空になりました。'
      : `今の ${n} 行をシードにしました。`,
  rowsAdded: (n) => `${n} 行を追加`,
  rowsRead: (n) => `${n} 行を読み出し`,
  rowsChanged: (n) => `${n} 行を変更`,
  rowsDeleted: (n) => `${n} 行を削除`,
  followed: (n) =>
    `。あわせて、ほかの ${n} 行も削除または変更されました。この行を（直接、または別の行を通じて）参照していた行で、外部キーの ON DELETE / ON UPDATE がそう決めています。`,
  refused: (reason) => `SQLite が拒否しました: ${reason}`,

  sqlTitle: 'この画面の SQL',
  readTitle: '表示中の行を読み出す SQL',
  readDescription:
    '上の表の行は、この文で読み出しています。検索したり、ページを送ったりすると、文も変わります。',
  searching: (term) =>
    `検索欄の ${code(term.replaceAll('`', "'"))} を、どれかの列に含む行だけに絞り込んでいます。\`CAST(… AS TEXT)\` は列の値を文字として扱い、\`lower(…)\` は大文字と小文字の違いをなくし、\`instr(a, b)\` は \`a\` の中で \`b\` が現れる位置を返します（含まれなければ 0 で、条件に合いません）。`,
  writtenTitle: 'この画面で行った変更',
  writtenDescription:
    '表で行を追加・編集・削除するたびに、データベースで文が 1 つ実行されます（新しい順に並びます）。値は、手で書くときと同じ形で文に埋め込んであります。',
  writtenEmpty: '表で行を追加・編集・削除すると、そのとき実行された文がここに並びます。',
  writeHints: {
    'not-null': (table, names) =>
      `${code(table)} の列 ${list.ja(names)} は NOT NULL（どの行にも値が必須）です。値を入れてください。`,
    unique: (table, names) =>
      `${code(table)} には、列 ${list.ja(names)} が同じ値の行がすでにあります。ここには同じ値の行を 2 つ作れません（一意のインデックス、または主キー）。`,
    'foreign-key': () =>
      '行は、実在する行しか参照できません（外部キー）。参照先の行が存在しないか、削除・変更しようとした行を参照している行が残っています。',
  },

  reset: 'データベースをリセット',
  resetTitle: 'データベースをリセットしますか？',
  resetNote: '`prisma migrate reset` と同じ手順で、データベースを最初から作り直します。',
  resetSteps: [
    'すべてのテーブルを、中の行ごと削除します。',
    '履歴のマイグレーションを、古い順にもう一度実行します。',
    'シードで最初の行を入れ直します。',
  ],
  resetLoss: '追加・変更した行は失われます。スキーマとマイグレーションはそのまま残ります。',
  resetUnfit: (n) =>
    `シードが今のテーブルに合っていません。このままリセットすると、シードの ${n} 文が拒否され、その行は戻りません。今の行を残すには、先に「シード」の「今の行をシードにする」を押してください。`,
  cancel: 'キャンセル',
  confirmReset: 'リセットする',
  resetDone: (migrations, seeded) =>
    `リセットしました。マイグレーション ${migrations} 件を再実行し、シードで ${seeded} 行を追加しました。`,
  resetSeedRefused: (refused) =>
    `リセットしましたが、シードの ${refused} 文が SQLite に拒否されました。下の「シード」を確認してください。`,

  driftTitle: 'データベースがマイグレーションと食い違っています（ドリフト）',
  driftDescription:
    'SQL ページで実行した文が、マイグレーションを通さずにテーブルの構造を変えました。そのため、マイグレーションから作られるはずの形と一致しなくなっています。`prisma migrate dev` はここで止まり、リセットを求めます。このページも同じです。Prisma が報告した差分は次のとおりです。',
  driftRemedy:
    'データベースをリセットすると、マイグレーションから作り直されます。SQL ページで変更を元に戻しても解消します。',

  rebuild:
    'SQLite は、既にあるテーブルをほとんど変更できません。そのため Prisma は、多くの変更でテーブルを作り直します。今のスキーマどおりの列で新しいテーブルを作り、行をコピーし、古いテーブルを削除して、新しいテーブルに元の名前を付けます。',
  joinTable:
    'この名前のモデルはありません。多対多のリレーションのために Prisma が作るテーブルです。1 行が、片方のモデルの行（`A`）ともう片方の行（`B`）の組み合わせを表します。',
  rebuilt: {
    removed: (names) => `列 ${list.ja(names)} がなくなります。入っていた値は失われます。`,
    carried: (name, into) =>
      `列 ${code(name)} はなくなりますが、入っていた値は失われません。このあとのコピーで ${list.ja(into)} に書き込まれます。`,
    elsewhere: (name, into) =>
      `列 ${code(name)} はなくなりますが、入っていた値は失われません。前のコピーで ${list.ja(into)} に書き込んであります。`,
    added: (names) =>
      `列 ${list.ja(names)} が新しく加わります。既存の行には、デフォルト値（なければ NULL）が入ります。`,
    given: (names) =>
      `列 ${list.ja(names)} が新しく加わります。既存の行に入れる値は、このあとのコピーで指定しています。`,
    required: (names, table) =>
      `列 ${list.ja(names)} が新しく加わります。NOT NULL（どの行にも値が必須）なのにデフォルト値がないため、${code(table)} に行があると、このあとのコピーで失敗します。`,
    altered: ({ name, from, to, strict, given }) =>
      `列 ${code(name)} の定義が ${code(from)} から ${code(to)} に変わります。${given ? '既存の行に入れる値は、このあとのコピーで指定しています。' : strict ? 'この列が空（NULL）の行があると、このあとのコピーで失敗します。' : ''}`,
    same: '列はそのままです。変わるのは、キーやほかのテーブルとのリレーションといった、列にかかるルールです。',
    takes: (from) =>
      `${code(from)} の行を引き継ぐテーブルです。このあとのコピーで、${code(from)} が削除される前に行を移します。`,
    lent: (from) =>
      `${code(from)} の行をもとに行を作るテーブルです（${code(from)} はそのまま残ります）。行を書き込むのは、このあとのコピーです。`,
  },
  given: {
    column: ({ column, from }) => `${code(column)} には、同じ行の ${code(from)} の値が入ります。`,
    value: ({ column, from }) => `${code(column)} には、すべての行で ${code(from)} が入ります。`,
    fallback: ({ column, from }) =>
      `${code(column)} は今の値をそのまま使い、空（NULL）の行にだけ ${code(from)} が入ります（\`coalesce\` の働きです）。`,
    cast: ({ column, from }) =>
      `${code(column)} の値は ${code(from)} に変換されます（\`CAST\`）。${numeric(from) ? '数として読めない値は 0 になります。' : ''}`,
    expression: ({ column, from }) =>
      `${code(column)} には、行ごとに式 ${code(from)} を計算した結果が入ります。`,
  },
  dataMigration:
    'データマイグレーション: 今ある行のために書き足した文です（Prisma が書いたものではありません）。',
  repeats:
    'この WHERE は、同じ値を持つ行のうち、最初の 1 行以外を選びます。番号がいちばん小さい行が、そのまま残る行です。',

  carry: {
    title: '今ある行の引き継ぎ',
    description:
      'マイグレーションはテーブルの形を変えます。すでに入っている行の値をどう引き継ぐかは、それとは別に決めることで（データマイグレーション）、Prisma は決めてくれません。Prisma が書く SQL は、そのまま移せる列をコピーするだけです。ここで選んだ内容は、下の SQL に書き込まれます。実際の開発で、`prisma migrate dev --create-only` のあとに SQL を手で書き足すのと同じ作業です。',
    table: (table, n) => `${code(table)}（${n} 行）`,
    kinds: {
      fill: '新しい列',
      require: '必須になる列',
      retype: '型が変わる列',
      move: '削除されるテーブル',
      split: '新しいテーブル',
      unique: '一意にする列',
      stale: 'enum にない値',
    },
    asks: {
      split: (n, from, lost) =>
        `このマイグレーションで新しく作られるテーブルです。同じマイグレーションで、${code(from)} から列 ${list.ja(lost)} がなくなります。${code(from)} の ${n} 行をもとに、このテーブルの行を作りますか？`,
      fillMade: (n, from) => `${code(from)} から作る ${n} 行には、この列に何を入れますか？`,
      unique: (n) =>
        `前の行と同じ値が入っている行が ${n} 行あります。これからは、同じ値の行を 2 つ置けません。この ${n} 行をどうしますか？`,
      move: (n) =>
        `このマイグレーションは、このテーブルを中の ${n} 行ごと削除し、別のテーブルを新しく作ります。行を新しいテーブルに移しますか？`,
      stale: (n, value, of) =>
        `${n} 行に ${code(value)} が入っていますが、スキーマの enum ${code(of)} にこの値はありません。SQLite は enum を文字として保存するだけで、値を確かめません。そのため Prisma のマイグレーションでは変わらず、Prisma Client はこの行を読めなくなります。この ${n} 行をどうしますか？`,
      fill: (n) => `今ある ${n} 行には、この列に何を入れますか？`,
      require: (n) =>
        `この列が空（NULL）の行が ${n} 行あります。これからは、どの行にも値が必要です。その行に何を入れますか？`,
      retype: (n, from, to) =>
        `値の型が ${code(from)} から ${code(to)} に変わります。今ある ${n} 行の値を、どう移しますか？`,
    },
    ways: {
      nothing: (kind, blocking, hasDefault, numbered) =>
        kind === 'retype'
          ? 'そのまま移す（変換できる値は、SQLite が新しい型に変換します）'
          : blocking
            ? '何も入れない（このままでは、SQLite がマイグレーションを拒否します）'
            : numbered
              ? '何も入れない（SQLite が 1 から順に番号を振り直します）'
              : hasDefault
                ? '何も入れない（列のデフォルト値が入ります）'
                : '何も入れない（空 = NULL のままにします）',
      value: (kind) => (kind === 'require' ? 'この値を入れる' : 'すべての行に同じ値を入れる'),
      column: '同じ行の、別の列の値を入れる',
      columnOr: '別の列の値を入れる（同じ行の列か、削除されるテーブルにあるこの行の分の値）',
      expression: 'SQL の式で、行ごとに計算した値を入れる',
      cast: (type) =>
        `\`CAST\` で ${code(type)} に変換する${numeric(type) ? '（数として読めない値は 0 になります）' : ''}`,
      stay: '移さない（行はテーブルと一緒に失われます）',
      table: '移す（このマイグレーションが作るテーブルにコピーします）',
      empty: '作らない（このテーブルは空のまま始まります）',
      each: (from) => `作る（${code(from)} の 1 行につき 1 行）`,
      some: (from, names) =>
        `作る（${code(from)} のうち、${either.ja(names)} に値が入っている行の分だけ）`,
      leave: 'そのままにする（このままでは、SQLite がマイグレーションを拒否します）',
      keep: 'そのままにする（値は残り、Prisma Client はこの行を読めません）',
      replace: 'enum のこの値に書き換える',
      suffix: '値の後ろに行の番号を付けて、ほかの行と区別できるようにする',
      delete: '削除する（同じ値の行は、最初の 1 行だけ残します）',
    },
    leaving: (name) => `${name}（この変更でなくなる列）`,
    dropped: (name) => `${name}（削除されるテーブルの列）`,
    valueLabel: '値',
    columnLabel: '列',
    expressionLabel: '式',
    tableLabel: '移す先のテーブル',
    restated: (sql) =>
      `SQL の最後に ${code(sql)} と書き込まれます。シードにも古い値が残っている場合は、リセットすると元に戻ります。実行したあとで、シードを今の行から作り直してください。`,
    deduped: (way) =>
      way === 'suffix'
        ? '一意のインデックスを作る文の前に、その行の値を書き換える `UPDATE` 文を書き込みます。'
        : '一意のインデックスを作る文の前に、その行を削除する `DELETE` 文を書き込みます。',
    moved: (from, into, crossed) =>
      `SQL には、テーブルを作ったあとで行を ${code(into)} にコピーする文${crossed ? '' : '（同じ名前の列どうし）'}を書き込み、${code(from)} の削除をそのあとに移します。Prisma が書く SQL は、先に削除してしまいます。${crossed ? 'コピーでは `A` と `B` を入れ替えます。Prisma はリレーションの 2 つのモデルを名前順に A・B とするため、モデル名が変わって順番が逆になったからです。' : ''}`,
    lent: (from, into, keyed, only) =>
      `テーブルを作った直後、${code(from)} から列がなくなる前に、${code(from)} の${only.length === 0 ? '' : `うち ${either.ja(only)} に値が入っている`}行をもとに ${code(into)} の行を書き込む文を、SQL に追加します。${keyed.length === 0 ? '' : `新しい行の ${keyed.map(([column, source]) => `${code(column)} には元の行の ${code(source)}`).join('、')} が入ります。どの行から作られたかは、これでたどれます。`}`,
    expressionHelp: (example) =>
      `列名は二重引用符、文字は一重引用符で囲みます。\`||\` は文字をつなげます。例: ${code(example)}`,
    written: (sql) => `SQL には ${code(sql)} と書き込まれます。`,
    lookedUp: (sql, from, table, several) =>
      `SQL には ${code(sql)} と書き込まれます。${code(table)} の行ごとに、対応する ${code(from)} の行を探して値を取り出します。${code(from)} が削除されるのは、そのあとです。${several === 0 ? '' : `${several} 行は、対応する行が ${code(from)} に複数あります。入るのは最初の 1 つだけで、残りは失われます。`}`,
    mistakes: {
      empty: (detail) =>
        detail === 'datetime'
          ? '日時を `2026-01-31 09:00:00` の形で入力してください（時刻は省略できます）。`now` と書くと、マイグレーションを実行した時点の日時になります。'
          : '入れる値を入力してください。',
      datetime: () =>
        '日時は `2026-01-31 09:00:00` の形で入力します（時刻は省略できます）。`now` でも指定できます。',
      integer: () => 'この列には整数を入力してください。',
      number: () => 'この列には数値を入力してください。',
      boolean: () => 'true か false を選んでください。',
      enum: (detail) => `次のいずれかを選んでください: ${detail}`,
      bytes: () => 'バイト列は 16 進数（1 バイト = 2 桁）で入力してください。',
      shape: () =>
        '式は 1 つだけ書けます。`;` やコメント、かっこの外のカンマは使えません。かっこと引用符は必ず閉じてください。',
      name: (detail) =>
        `${code(detail)} という列はありません。SQLite は存在しない名前を、エラーにせず文字として扱ってしまいます。`,
      sqlite: (detail) => `SQLite がこの式を読めません: ${detail}`,
    },
    losses: {
      column: (column, n) =>
        `列 ${code(column)} はなくなります。${n} 行に値が入っていて、このままでは失われます。`,
      columnKept: (column, into) =>
        `列 ${code(column)} はなくなりますが、入っていた値は ${list.ja(into)} に引き継がれます。`,
      columnTip: (column) =>
        `フィールド名だけを変えたいときは、スキーマでそのフィールドに \`@map("${column}")\` を付けます。列はそのまま残り、マイグレーション自体が不要になります。`,
      table: (table, n) => `テーブル ${code(table)} は、中の ${n} 行ごと削除されます。`,
      tableMoved: (table, n, into) =>
        `テーブル ${code(table)} は削除されますが、中の ${n} 行は先に ${code(into)} へコピーされます。`,
      tableTakers: (table, takers) =>
        `中の値を残したいときは、${list.ja(takers)} の質問で「別の列の値を入れる」を選ぶと、${code(table)} の列から値を受け取れます。テーブルが削除される前に読み出されます。`,
      tableRead: (table, n, taken) =>
        `テーブル ${code(table)} は中の ${n} 行ごと削除されますが、その前に ${list.ja(taken)} が値を受け取ります。どこにも受け取られない値は失われます。`,
      tableTip: (table) =>
        `モデル名だけを変えたいときは、モデルの中に \`@@map("${table}")\` と書きます。テーブルも行もそのまま残ります。`,
    },
    peek: {
      before: '今',
      after: 'マイグレーション後',
      afterIn: (table) => `マイグレーション後（${table}）`,
      beforeRepeated: '今（同じ値を持つ行）',
      beforeStale: '今（この値が入っている行）',
      afterRepeated: 'マイグレーション後（同じ行）',
      more: (n) => `ほか ${n} 行`,
      gone: 'このテーブルはなくなります。',
      refused: 'このままでは SQLite に拒否されるため、まだ表示できません。',
    },
    trial: {
      ok: 'データベースのコピーで試しました。SQLite はこのマイグレーションを受け付けます。本物のデータベースは、まだ何も変わっていません。',
      refused: 'データベースのコピーで試したところ、今の行のままでは SQLite に拒否されます。',
      stillEmpty: (column) =>
        `${code(column)} に指定した内容が、一部の行で空（NULL）になります。NULL に何をつなげても NULL のままで、空の列を選んだ場合も同じです。\`coalesce(…, '値')\` で空のときの値を決めるか、別の方法を選んでください。`,
      misfit: (column, n, type) =>
        `${code(column)} の値のうち ${n} 件は ${code(type)} に変換されず、元のまま残ります。Prisma Client は、この列からその値を読めません。`,
      dangling: (table, parent, n) =>
        `${code(table)} の ${n} 行が、${code(parent)} に存在しない行を参照する状態になります。`,
      foreignKey:
        '行が、存在しない行を参照することになります（外部キー）。移した行が別の新しいテーブルを参照している場合は、そのテーブルの行も移す必要があります。',
      shrunk: (table, before, after) =>
        `${code(table)} の行が ${before} 行から ${after} 行に減ります。`,
    },
  },

  wordsTitle: 'この SQL に出てくる言葉',
  inPrisma: 'Prisma では',

  changes: {
    'create-table': (c) =>
      `テーブル ${code(c.table)} を作成します。列は ${list.ja(c.columns)} です。`,
    'new-table': (c) =>
      `変更後の ${code(c.table)} になるテーブル ${code(c.target)} を作成します。列は ${list.ja(c.columns)} です。`,
    'copy-rows': (c) =>
      `${code(c.target)} の行${c.filtered ? 'のうち、WHERE の条件に合うもの' : ''}を ${code(c.table)} にコピーします。${c.columns.length === 0 ? '' : `そのままコピーする列は ${list.ja(c.columns)} です。`}`,
    'insert-rows': (c) => `${code(c.table)} に ${c.rows} 行を追加します。`,
    'read-rows': (c) =>
      `${code(c.table)} の行${c.filtered ? 'のうち、WHERE の条件に合うもの' : ''}を読み出します。${c.columns.length === 0 ? '' : `読む列は ${list.ja(c.columns)} です。`}`,
    'update-rows': (c) =>
      `${code(c.table)} の${c.filtered ? '行のうち、WHERE の条件に合うもの' : 'すべての行'}について、列 ${list.ja(c.columns)} の値を書き換えます。`,
    'delete-rows': (c) =>
      `${code(c.table)} の${c.filtered ? '行のうち、WHERE の条件に合うもの' : 'すべての行'}を削除します。`,
    'drop-table': (c) => `テーブル ${code(c.table)} を削除します。中の行もすべて失われます。`,
    'drop-old-table': (c) =>
      `古い ${code(c.table)} を削除します。行はすでに ${code(c.target)} にコピーしてあります。`,
    'rename-table': (c) => `${code(c.table)} の名前を ${code(c.target)} に変えます。`,
    'add-column': (c) => `${code(c.table)} に列 ${list.ja(c.columns)} を追加します。`,
    'drop-column': (c) =>
      `${code(c.table)} の列 ${list.ja(c.columns)} を削除します。入っていた値も失われます。`,
    unique: (c) =>
      c.columns.length === 1
        ? `${code(c.table)} の ${list.ja(c.columns)} を一意にします。同じ値を持つ行は 2 つ作れなくなります。`
        : `${code(c.table)} の ${list.ja(c.columns)} の組み合わせを一意にします。この組み合わせが同じ行は 2 つ作れなくなります。`,
    index: (c) =>
      `${code(c.table)} の ${list.ja(c.columns)} にインデックスを作ります。${c.columns.length === 1 ? 'この列' : 'これらの列'}で行を探すのが速くなります。`,
    'drop-index': (c) => `インデックス ${code(c.table)} を削除します。`,
    'foreign-keys-off': () =>
      'テーブルを変更する間、外部キーのチェック（参照先の行が実在するかの確認）を止めます。',
    'foreign-keys-on': () => '外部キーのチェックを再開します。',
    'defer-on': () =>
      '変更がすべて終わるまで、参照先の行がまだ存在しなくてもエラーにしないようにします。',
    'defer-off': () => 'その猶予を終わりにして、書き込んだ時点でチェックする通常の動作に戻します。',
    other: () => 'このページではまだ説明していない文です。',
  },

  words: {
    'CREATE TABLE': '新しいテーブルを作ります。かっこの中に、列を 1 行に 1 つずつ並べます。',
    INTEGER: '整数です。',
    BIGINT: 'とても大きな整数です。',
    REAL: '小数を含む数値です。',
    DECIMAL: '小数を誤差なく保存する数値です。',
    TEXT: '文字列です。SQLite には enum がないため、enum も文字列として保存されます。',
    BOOLEAN: '真偽値です。SQLite の中では 1 か 0 で保存されます。',
    DATETIME: '日付と時刻です。',
    JSONB: 'JSON のデータです。',
    BLOB: 'ファイルなどのバイト列です。',
    'NOT NULL':
      'どの行にも値が必須の列です。スキーマでは、型に `?` を付けていないフィールドにあたります。',
    NULL: '「値がない」ことを表します。NOT NULL でない列（スキーマで型に `?` を付けたフィールド）に入れられます。',
    'PRIMARY KEY':
      '行を 1 つに特定するための列（主キー）です。同じ値の行は作れず、ほかのテーブルはこの値で行を指します。',
    AUTOINCREMENT: '新しい行に、データベースが連番を自動で振ります。',
    DEFAULT: '値を指定せずに行を追加したときに入る値です。',
    'FOREIGN KEY':
      'この列には、REFERENCES の先の列に実在する値しか入れられません（外部キー）。存在しない行を指せないようにして、リレーションを守ります。',
    'ON DELETE':
      '参照先の行が削除されたときの動きです。CASCADE は一緒に削除、RESTRICT は削除を拒否、SET NULL は列を空（NULL）にします。',
    'ON UPDATE':
      '参照先のキーが変更されたときの動きです。CASCADE なら、こちらの値も一緒に変わります。',
    'UNIQUE INDEX':
      'これらの列に同じ値を持つ行を作れなくします。確認用のインデックスが作られるので、この列での検索も速くなります。',
    'CREATE INDEX':
      '列の値を並べ替えた索引を、テーブルの横に持ちます。すべての行を読まなくても、目的の行を見つけられます。',
    'ALTER TABLE': '既にあるテーブルを変更します。',
    'ADD COLUMN': '列を末尾に追加します。既存の行には、デフォルト値か NULL が入ります。',
    'RENAME TO': 'テーブルの名前を変えます。',
    'DROP TABLE': 'テーブルを、中の行ごと削除します。元には戻せません。',
    'DROP INDEX': 'インデックスを削除します。行は残り、その制約や検索の速さだけがなくなります。',
    'INSERT INTO': 'テーブルに行を追加します。かっこの中は、値を入れる列の名前です。',
    VALUES: '追加する行です。かっこ 1 組が 1 行で、値は列を挙げた順に並べます。',
    SELECT:
      '行を読み出します。読む列を、あとに並べて書きます。INSERT INTO のあとに書くと、読み出した行がそのまま追加されます。',
    AS: '直前の値に名前を付けます。コピーの文では、その値を入れる列の名前です。`CAST` の中では、変換先の型を表します。',
    COALESCE:
      '並べた値のうち、最初の NULL でない値になります。`coalesce(a, b)` は `a` の値で、`a` が空（NULL）のときだけ `b` になります。',
    CAST: '値を別の型に変換します。`CAST(x AS INTEGER)` は、`x` を整数として読みます。',
    '||': '2 つの文字列をつなげて 1 つにします。',
    FROM: '行を読み出すテーブルです。',
    UPDATE: '既にある行の値を書き換えます。',
    SET: '書き換える列と、その新しい値です。',
    'DELETE FROM': 'テーブルから行を削除します。テーブル自体は残ります。',
    WHERE:
      'どの行を対象にするかの条件です。あとに続く条件に合う行だけが対象になります。WHERE がなければ、テーブルのすべての行が読み出され、書き換えられ、削除されます。',
    IN: '値が、かっこの中に並ぶ値（リスト、または SELECT の結果）のどれかと同じかどうかを調べます。`NOT IN` はその逆です。',
    MIN: 'グループの中でいちばん小さい値です。',
    'GROUP BY':
      '同じ値を持つ行をひとまとめにします。行ごとではなく、グループごとに計算するときに使います。',
    rowid:
      'SQLite がどの行にも付けている通し番号です。主キーが整数 1 つ（`INTEGER PRIMARY KEY`）のテーブルでは、その列と `rowid` は同じものです。',
    'IS NOT NULL': 'その列に値が入っているかどうかを調べます。空（NULL）の行だけが外れます。',
    IS: '2 つの値が同じかどうかを比べます。`=` とほぼ同じですが、NULL 同士も「同じ」と判定します。',
    AND: '両方の条件に合う、という意味です。',
    OR: 'どちらかの条件に合えばよい、という意味です。',
    'ORDER BY':
      '行を並べる順番です。`rowid` は SQLite がどの行にも自動で付ける通し番号なので、ここでは追加された順になります。',
    LIMIT: '読み出す行数の上限です。',
    OFFSET: '先頭から読み飛ばす行数です。2 ページ目以降では、前のページまでの行数だけ飛ばします。',
    CURRENT_TIMESTAMP: 'この文を実行した時点の日時です。',
    PRAGMA: 'SQLite 自体の設定を変える文です。データは変わりません。',
  },
}

export const MESSAGES: Readonly<Record<Language, Messages>> = { en, ja }

/** Something more on a statement; `caution` when it tells of what is lost, or of what may fail. */
export type Aside = { readonly text: string; readonly caution: boolean }

/** A statement as the page says it: what it does, in a sentence, and what its words mean. */
export type Said = {
  readonly sql: string
  /** What is to be known of the statements from this one on, before they are read. */
  readonly intro: string | null
  /** Whether it was written for the rows already there (a data migration), not by Prisma. */
  readonly byHand: boolean
  readonly says: string
  /** More on what the statement is about, where its sentence leaves a question. */
  readonly asides: readonly Aside[]
  readonly words: readonly (Word & { readonly means: string })[]
}

/** The table Prisma makes for a many-to-many relation that names none: `_PostToTag`, of `A` and `B`. */
const isJoinTable = ({ kind, table, columns }: Change) =>
  kind === 'create-table' && table.startsWith('_') && columns.join() === 'A,B'

/**
 * What a rebuild changes of a table, which its SQL never says: it only writes the table out
 * again whole, and leaves what differs to be found by reading both.
 */
function rebuiltOf({ removed, added, altered }: Difference, table: string, t: Messages): Aside[] {
  const aside = (text: string, caution = false): Aside => ({ text, caution })
  const names = (columns: readonly { readonly name: string }[]) => columns.map(({ name }) => name)
  const lost = names(
    removed.filter(({ into, elsewhere }) => into.length === 0 && elsewhere.length === 0),
  )
  const given = names(added.filter((column) => column.given))
  const fresh = names(added.filter((column) => !column.given && !column.required))
  const required = names(added.filter((column) => !column.given && column.required))
  const asides = [
    ...(lost.length === 0 ? [] : [aside(t.rebuilt.removed(lost), true)]),
    ...removed.flatMap(({ name, into, elsewhere }) => [
      ...(into.length === 0 ? [] : [aside(t.rebuilt.carried(name, into))]),
      ...(elsewhere.length === 0 ? [] : [aside(t.rebuilt.elsewhere(name, elsewhere))]),
    ]),
    ...(fresh.length === 0 ? [] : [aside(t.rebuilt.added(fresh))]),
    ...(given.length === 0 ? [] : [aside(t.rebuilt.given(given))]),
    ...(required.length === 0 ? [] : [aside(t.rebuilt.required(required, table), true)]),
    ...altered.map((column) => aside(t.rebuilt.altered(column), column.strict && !column.given)),
  ]
  return asides
}

/**
 * What is to be known of a table a statement makes from the rows of another: for one made again,
 * what the rebuild changes of it, and for one that takes the rows of a table of another name,
 * that it does and how the two differ.
 */
function madeFrom(
  { kind, table, target, lent }: Change,
  difference: Difference | null,
  t: Messages,
) {
  if (kind === 'create-table') {
    if (target === null) return []
    const asides = difference === null ? [] : rebuiltOf(difference, target, t)
    // Of a table that is new, every column is: only what stands in the way of the copy is said.
    return lent
      ? [
          { text: t.rebuilt.lent(target), caution: false },
          ...asides.filter(({ caution }) => caution),
        ]
      : [{ text: t.rebuilt.takes(target), caution: false }, ...asides]
  }
  if (difference === null) return []
  const asides = rebuiltOf(difference, table, t)
  return asides.length === 0 ? [{ text: t.rebuilt.same, caution: false }] : asides
}

/** How a statement says "the rows that repeat what an earlier row holds": all but the first of each group. */
const REPEATS = /\browid\s+NOT\s+IN\s*\(\s*SELECT\s+min\(rowid\)/iu

/** A statement read out in the language of `t`. */
function saidOf({ sql, title, change, difference, given, words }: Reading, t: Messages): Said {
  return {
    sql,
    intro:
      title === 'RedefineTables'
        ? t.rebuild
        : title === CONNECT_ROWS
          ? t.seedConnects
          : title === UNCHECKED_ROWS
            ? t.seedUnchecked
            : null,
    byHand: title === DATA_MIGRATION,
    says: title === UNCHECKED_ROWS ? t.seedUncheckedOff : t.changes[change.kind](change),
    asides: [
      ...(isJoinTable(change) ? [{ text: t.joinTable, caution: false }] : []),
      ...madeFrom(change, difference, t),
      ...(REPEATS.test(sql) ? [{ text: t.repeats, caution: false }] : []),
      ...given.map((one) => ({ text: t.given[one.kind](one), caution: false })),
    ],
    words: words.map((word) => ({ ...word, means: t.words[word.word] })),
  }
}

/**
 * Scripts read out in the language of `t`, a statement at a time and in the order they ran: each
 * is read knowing the tables the ones before it made.
 */
export const readOut = (scripts: readonly string[], t: Messages): Said[][] =>
  readingsOf(scripts).map((readings) => readings.map((reading) => saidOf(reading, t)))

const REFUSED = /^(?<constraint>NOT NULL|UNIQUE) constraint failed: (?<places>.+)$/u

/**
 * The rule a refusal names and the columns it is over, for the two that name theirs; null for
 * any other reason.
 */
function ruleOf(reason: string) {
  const { constraint, places = '' } = REFUSED.exec(reason)?.groups ?? {}
  if (constraint === undefined) return null
  // `new_Post.views`, and `User.a, User.b` for a rule over several columns. A table being
  // rebuilt is named `new_` here, which is not the name its model goes by.
  const [table = '', ...names] = places.split(/, [^.]+\.|\./u)
  return {
    kind: constraint === 'UNIQUE' ? ('unique' as const) : ('not-null' as const),
    table: table.replace(/^new_/u, ''),
    names,
  }
}

/**
 * What to do about a migration SQLite refused, when its reason is one of the two a change to a
 * table with rows in it meets; null for any other. `answered` holds the columns, as
 * `<table>.<column>`, that the rows already there were given something for: where one of those
 * is left without a value all the same, what was given came out as NULL.
 */
export function hintOf(
  reason: string,
  t: Messages,
  answered: ReadonlySet<string> = new Set(),
): string | null {
  if (reason === 'FOREIGN KEY constraint failed') return t.carry.trial.foreignKey
  const rule = ruleOf(reason)
  if (rule === null) return null
  const [name = ''] = rule.names
  return rule.kind === 'not-null' && answered.has(`${rule.table}.${name}`)
    ? t.carry.trial.stillEmpty(name)
    : t.hints[rule.kind](rule.table, rule.names)
}

/** What a write to a row was refused for, in the words of whoever made it; null for a reason with none here. */
export function writeHintOf(reason: string, t: Messages): string | null {
  if (reason === 'FOREIGN KEY constraint failed') return t.writeHints['foreign-key']()
  const rule = ruleOf(reason)
  return rule === null ? null : t.writeHints[rule.kind](rule.table, rule.names)
}
