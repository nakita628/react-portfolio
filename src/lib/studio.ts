import type { Theme } from 'er-chart-react'
import { loadString, nextTheme, prefersDark, resolveTheme, saveString } from 'er-studio-react'
import type { Docs } from 'er-studio-react'

import { openDatabase } from './database'
import { loadPrisma } from './prisma'
import type { Problem } from './prisma'
import { SAMPLE_ROWS, SAMPLE_SCHEMA } from './sample'
import type { Schema } from './schema'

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
  /** The SQL that brings the database up to the schema; null when it already matches. */
  readonly pending: string | null
  /** Why the database cannot follow the schema, when it cannot. */
  readonly blocked: string | null
  /** Goes up with every write to the database, for the pages to read their rows again. */
  readonly revision: number
  readonly theme: Theme
}

const THEME_KEY = 'react-portfolio:studio:theme'
const CHECK_DELAY_MS = 300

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
  database.run((await prisma.migration(SAMPLE_SCHEMA, database)) ?? '')
  database.run(SAMPLE_ROWS)

  let state: State = {
    text: SAMPLE_SCHEMA,
    error: null,
    problems: sample.problems,
    source: SAMPLE_SCHEMA,
    schema: sample.schema,
    docs: sample.docs,
    provider: sample.provider,
    pending: null,
    blocked: null,
    revision: 0,
    theme: resolveTheme(loadString(THEME_KEY), prefersDark()),
  }
  const listeners = new Set<() => void>()
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }

  /** Works out what the database lacks of the schema as it stands. */
  async function check() {
    if (state.provider !== 'sqlite') {
      const blocked = 'The database in this tab is SQLite: set provider = "sqlite" to use it.'
      set({ pending: null, blocked })
      return
    }
    try {
      set({ pending: await prisma.migration(state.source, database), blocked: null })
    } catch (cause) {
      set({ pending: null, blocked: messageOf(cause) })
    }
  }

  // The engine and the database are asked one thing at a time.
  let last = Promise.resolve()
  const queue = (task: () => Promise<void>) => {
    last = last.then(task)
    return last
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const wrote = () => {
    set({ revision: state.revision + 1 })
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

    /** Brings the database up to the schema, as `prisma db push` does. */
    apply: () =>
      queue(async () => {
        await check()
        const { pending } = state
        if (pending === null) return
        try {
          database.atomic(() => database.run(pending))
        } catch (cause) {
          // `atomic` has put the database back as it was.
          set({
            blocked: `SQLite refused the change, and the database is as it was: ${messageOf(cause)}`,
          })
          return
        }
        wrote()
        await check()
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
