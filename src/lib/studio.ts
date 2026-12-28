import type { Theme } from 'er-chart-react'
import { loadString, nextTheme, prefersDark, resolveTheme, saveString } from 'er-studio-react'
import type { Docs } from 'er-studio-react'

import { carryOf, NO_ANSWER } from './carry'
import type { Answer, Carry } from './carry'
import { openDatabase } from './database'
import { resolveLanguage } from './messages'
import type { Language } from './messages'
import { migrationName, slugOf } from './migrate'
import type { Migration } from './migrate'
import { loadPrisma } from './prisma'
import type { Problem } from './prisma'
import { SAMPLE_SCHEMA } from './sample'
import type { Schema } from './schema'
import { fitted, sampleSeed, seedOf, sow } from './seed'
import type { Seeded } from './seed'

type State = {
  /** The schema as it stands in the editor. */
  readonly text: string
  /** Prisma's report on it, while it does not parse. */
  readonly error: string | null
  readonly problems: readonly Problem[]
  /** The last text that parsed, and what it describes: the pages show it while the text is broken. */
  readonly source: string
  readonly schema: Schema
  readonly docs: Docs
  readonly provider: string | null
  /** The migrations run on the database, oldest first: what Prisma keeps in `prisma/migrations`. */
  readonly migrations: readonly Migration[]
  /** The SQL of the next migration, which takes what they make to the schema; null when they make it. */
  readonly pending: string | null
  /** What was answered to what the next migration asks about the rows already there, by question. */
  readonly answers: Readonly<Record<string, Answer>>
  /**
   * What the next migration means for those rows, and its SQL with the answers written into it,
   * which is what migrating runs; null with nothing to migrate, or while the database has drifted.
   * With `pending` null it is there for what only the rows are behind in: they hold a value an
   * enum of the schema no longer has, for which Prisma writes no SQL.
   */
  readonly carry: Carry | null
  /** How the database differs from what its migrations make, as Prisma sums it up; null when it does not. */
  readonly drift: string | null
  /** Why the database cannot follow the schema, when it cannot. */
  readonly blocked: string | null
  /** What SQLite said when it refused the migration last tried, until the three are compared again. */
  readonly refused: string | null
  /** The seed a statement at a time, each with what it did when the seed last ran. */
  readonly seed: readonly Seeded[]
  /** Goes up with every write to the database, for the pages to read their rows again. */
  readonly revision: number
  readonly theme: Theme
  /** The language the studio explains SQL in. */
  readonly language: Language
}

const THEME_KEY = 'react-portfolio:studio:theme'
const LANGUAGE_KEY = 'react-portfolio:studio:language'
const CHECK_DELAY_MS = 300

// A name given with a double quote in it: `@map("say \"hi\"")`. Prisma's engine writes a name
// into SQL between double quotes as it stands, so this one ends early there, and SQLite makes a
// column of the part before the quote without a word. No migration is made from such a schema.
const QUOTE_IN_NAME = /(?:@@?map\(\s*(?:name:\s*)?|\bmap:\s*)"(?:[^"\\\n]|\\[^"\n])*\\"/u

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

/**
 * The studio: Prisma's engines, a database, and the schema between them. What the pages read of
 * it is `current()`, which `subscribe` tells them has changed; the rest is what they may do to it.
 */
async function startStudio() {
  const [prisma, database] = await Promise.all([loadPrisma(), openDatabase()])
  const sample = prisma.parse(SAMPLE_SCHEMA)
  if (sample.schema === null || sample.docs === null) {
    throw new Error(sample.error ?? 'The sample schema does not parse.')
  }

  // The studio opens as a project does after its first `prisma migrate dev`: one migration, which
  // makes the sample schema's tables, and the seed's rows in them.
  const init = (await prisma.migration(SAMPLE_SCHEMA, [], database)) ?? ''
  database.run(init)
  const opened = Date.now()

  let state: State = {
    text: SAMPLE_SCHEMA,
    error: null,
    problems: sample.problems,
    source: SAMPLE_SCHEMA,
    schema: sample.schema,
    docs: sample.docs,
    provider: sample.provider,
    migrations: [{ name: migrationName(opened, 'init', undefined), sql: init, appliedAt: opened }],
    pending: null,
    answers: {},
    carry: null,
    drift: null,
    blocked: null,
    refused: null,
    seed: sow(database, sampleSeed()),
    revision: 0,
    theme: resolveTheme(loadString(THEME_KEY), prefersDark()),
    language: resolveLanguage(loadString(LANGUAGE_KEY), navigator.languages),
  }
  const listeners = new Set<() => void>()
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }

  /**
   * What a pending migration means for the rows already there, with the answers given so far
   * written into its SQL. An answer to what is no longer asked is forgotten. Not while the
   * database has drifted: its tables are then not the ones the SQL starts from.
   */
  function weighed(pending: string | null, drift: string | null): Pick<State, 'carry' | 'answers'> {
    const kept = pending === null ? {} : state.answers
    // Nor for a schema the database is not compared with at all (see `check`).
    if (state.provider !== 'sqlite' || QUOTE_IN_NAME.test(state.source)) {
      return { carry: null, answers: kept }
    }
    if (drift !== null) return { carry: null, answers: kept }
    const history = state.migrations.map(({ sql }) => sql)
    try {
      // With no SQL of Prisma's to run, the rows may still hold what the schema no longer has.
      const carry = carryOf(database, state.schema, history, pending ?? '', state.answers)
      const asked = new Set(carry.tables.flatMap(({ questions }) => questions.map(({ id }) => id)))
      const answers = Object.fromEntries(
        Object.entries(state.answers).filter(([id]) => asked.has(id)),
      )
      return { carry: pending === null && carry.tables.length === 0 ? null : carry, answers }
    } catch {
      // Not to be met. Without it, migrating runs the SQL as Prisma wrote it.
      return { carry: null, answers: kept }
    }
  }

  /**
   * Works out how the three stand: whether the database is still what its migrations make, and
   * what the schema asks for that they do not make.
   */
  async function check() {
    if (state.provider !== 'sqlite') {
      const blocked = 'The database in this tab is SQLite: set provider = "sqlite" to use it.'
      set({ pending: null, carry: null, blocked, refused: null })
      return
    }
    const { source, migrations } = state
    if (QUOTE_IN_NAME.test(source)) {
      const blocked =
        'A name in the schema holds a double quote (in @map, @@map or map:). Prisma writes it into SQL as it stands, where SQLite reads the name short: take the quote out of the name.'
      set({ pending: null, carry: null, blocked, refused: null })
      return
    }
    try {
      const drift = await prisma.drift(source, migrations, database)
      const pending = await prisma.migration(source, migrations, database)
      set({ drift, pending, blocked: null, refused: null, ...weighed(pending, drift) })
    } catch (cause) {
      set({ pending: null, carry: null, blocked: messageOf(cause), refused: null })
    }
  }

  // The engine and the database are asked one thing at a time. A task says how it went in what
  // it resolves to: one that rejected would stop every task after it.
  let last: Promise<unknown> = Promise.resolve()
  const queue = <Done>(task: () => Promise<Done>) => {
    const done = last.then(task)
    last = done
    return done
  }
  // The rows are weighed again as they or the answers change, which may be with every key: of
  // the weighings asked for while the queue is busy, only the last is done.
  let weighings = 0
  const reweigh = () => {
    weighings += 1
    const mine = weighings
    return queue(async () => {
      if (mine === weighings) set(weighed(state.pending, state.drift))
    })
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const wrote = () => {
    set({ revision: state.revision + 1 })
    // What a migration means for the rows is told from the rows, and they have changed.
    void reweigh()
  }

  /** Takes what was typed: the pages follow at once, the database is compared once typing pauses. */
  function edit(text: string) {
    if (text === state.text) return
    const { schema, docs, provider, error, problems } = prisma.parse(text)
    // A schema that reads the same is the same object, so the diagram is not drawn again.
    const same = JSON.stringify(schema) === JSON.stringify(state.schema)
    const read =
      schema === null || docs === null
        ? {}
        : { source: text, provider, docs, schema: same ? state.schema : schema }
    set({ text, error, problems, ...read })
    clearTimeout(timer)
    timer = setTimeout(() => void queue(check), CHECK_DELAY_MS)
  }

  return {
    database,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    current: () => state,
    wrote,
    edit,
    format: () => {
      edit(prisma.format(state.text))
    },

    /**
     * Answers what the next migration asks about the rows already there, or changes an answer:
     * what is given here is laid over what was given before.
     */
    answer: (id: string, given: Partial<Answer>) => {
      const answers = { ...state.answers, [id]: { ...NO_ANSWER, ...state.answers[id], ...given } }
      // What SQLite refused was the migration as it stood before this answer.
      set({ answers, ...(state.refused === null ? {} : { refused: null, blocked: null }) })
      void reweigh()
    },

    /**
     * Brings the database up to the schema as `prisma migrate dev` does: the SQL for what the
     * schema asks is run, with what was answered for the rows already there written into it, and
     * kept as the next migration. Not while the database has drifted, when what the SQL starts
     * from is not what the database holds. Resolves to the name of the migration made, or to
     * null when none was.
     */
    migrate: () =>
      queue(async () => {
        await check()
        const { pending, drift, migrations, carry } = state
        const sql = carry?.sql ?? pending ?? ''
        if (sql.trim() === '' || drift !== null) return null
        try {
          database.atomic(() => database.run(sql))
        } catch (cause) {
          // `atomic` has put the database back as it was.
          const refused = messageOf(cause)
          set({
            blocked: `SQLite refused the migration, and the database is as it was: ${refused}`,
            refused,
          })
          return null
        }
        const name = migrationName(Date.now(), slugOf(sql), migrations.at(-1)?.name)
        const made = [...migrations, { name, sql, appliedAt: Date.now() }]
        // The tables have changed, and the seed was written for what they were.
        const scripts = made.map((migration) => migration.sql)
        set({
          migrations: made,
          pending: null,
          answers: {},
          carry: null,
          seed: fitted(database, scripts, state.seed),
        })
        wrote()
        await check()
        return name
      }),

    /**
     * Makes the database again from nothing, as `prisma migrate reset` does: every table and row
     * goes, every migration is run again, oldest first, and the seed puts its rows back. Resolves
     * to whether it did.
     */
    reset: () =>
      queue(async () => {
        try {
          database.reset()
          for (const { sql } of state.migrations) database.run(sql)
        } catch (cause) {
          // Not to be met: each of them has run before, on a database that held more.
          set({ blocked: `The reset stopped at a migration SQLite refused: ${messageOf(cause)}` })
          wrote()
          return false
        }
        const appliedAt = Date.now()
        set({
          migrations: state.migrations.map((migration) => ({ ...migration, appliedAt })),
          seed: sow(
            database,
            state.seed.map(({ sql }) => sql),
          ),
        })
        wrote()
        await check()
        return true
      }),

    /**
     * Makes the seed from the rows the database holds now, for the resets to come to put these
     * back. Not while the database has drifted: a reset makes the tables of the migrations, which
     * the rows of other tables would not fit. Resolves to how many rows the seed holds, or to
     * null when it was not made.
     */
    keepSeed: () =>
      queue(async () => {
        await check()
        if (state.drift !== null) return null
        const { statements, rows } = seedOf(database)
        set({
          seed: statements.map((sql) => ({ sql, changes: null, error: null, unfit: null })),
        })
        return rows
      }),

    /** Runs what the SQL page holds, which may change the tables as well as the rows. */
    execute: (sql: string) => {
      try {
        return database.run(sql)
      } finally {
        wrote()
        void queue(check)
      }
    },

    toggleTheme: () => {
      const theme = nextTheme(state.theme)
      saveString(THEME_KEY, theme)
      set({ theme })
    },

    switchLanguage: () => {
      const language = state.language === 'en' ? 'ja' : 'en'
      saveString(LANGUAGE_KEY, language)
      set({ language })
    },
  }
}

let started: ReturnType<typeof startStudio> | undefined

// Prisma's bindings can be given their WebAssembly only once in a page (they keep views of its
// memory). So under the dev server, a change to this module or to one beneath it loads the page
// again rather than starting a second studio in it.
import.meta.hot?.accept(() => {
  window.location.reload()
})

/**
 * The one studio of the page, started when first asked for. A start that fails stays failed
 * until the page is loaded again: starting another while React draws would start one with every
 * attempt to draw.
 */
export function loadStudio() {
  started ??= startStudio()
  return started
}
