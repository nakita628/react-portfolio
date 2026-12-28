import { toast } from '@heroui/react'

import { hintOf, MESSAGES, readOut } from '@/lib/messages'
import type { Messages } from '@/lib/messages'
import { slugOf } from '@/lib/migrate'

import { useStudio } from './use-studio'

/** The word a statement of the seed opens with, past its title: a line of comment above it. */
const verbOf = (sql: string) => /^\s*(?:--[^\n]*\n\s*)*(\w+)/u.exec(sql)?.[1]?.toUpperCase()

/**
 * What a statement of the seed did when it ran, by what it is: rows added or rows changed. A
 * PRAGMA touches no row, and nothing is said of it.
 */
function doneBy(sql: string, changes: number, t: Messages) {
  const verb = verbOf(sql)
  return verb === 'INSERT'
    ? t.rowsAdded(changes)
    : verb === 'UPDATE'
      ? t.rowsChanged(changes)
      : null
}

/**
 * The Migrate page: the migrations that have run, the one that would be next and the seed, each
 * statement of them said in the studio's language, and what the page does to the database.
 */
export function useMigrate() {
  const studio = useStudio()
  const { migrations, pending, carry, drift, blocked, refused, language } = studio
  const t = MESSAGES[language]
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium' })
  // Read in the order they run, the pending one last: each is read knowing the tables the ones
  // before it made. The pending one is read as it would run, with what was decided for the rows
  // already there written into it.
  const next = (carry?.sql ?? pending) || null
  const said = readOut([...migrations.map(({ sql }) => sql), ...(next === null ? [] : [next])], t)

  // Drift is said first: while there is any, what is pending cannot be run.
  const standing =
    drift !== null
      ? ('drifted' as const)
      : pending !== null
        ? ('behind' as const)
        : blocked !== null
          ? null
          : // The tables are what the schema asks for; rows in them may still hold what it no
            // longer has.
            carry === null
            ? ('in-step' as const)
            : ('stale' as const)

  return {
    /** The page's words, in its language. */
    t,
    language,
    switchLanguage: studio.switchLanguage,
    /** How the database stands by its migrations and the schema; null while that cannot be told. */
    standing,
    /** The migration that would be made now, named as it would be; null when there is nothing to migrate. */
    next: next === null ? null : { name: slugOf(next), statements: said[migrations.length] ?? [] },
    history: migrations.map(({ name, appliedAt }, index) => ({
      name,
      applied: t.appliedAt(time.format(appliedAt)),
      statements: said[index] ?? [],
    })),
    /**
     * The seed's statements, each with what came of running it last, or with why a reset would
     * refuse it now, where the tables have changed since.
     */
    seed: studio.seed.flatMap(({ sql, changes, error, unfit }) => {
      const failed = error ?? unfit
      const text =
        error !== null
          ? t.refused(error)
          : unfit !== null
            ? t.seedUnfit(unfit)
            : changes === null
              ? null
              : doneBy(sql, changes, t)
      return readOut([sql], t)
        .flat()
        .map((statement) => ({
          ...statement,
          outcome: text === null ? undefined : { text, hint: null, failed: failed !== null },
        }))
    }),
    /** Whether SQLite refused a statement of the seed when it last ran. */
    seedRefused: studio.seed.some(({ error }) => error !== null),
    /** How many statements of the seed a reset would refuse, the tables being what they are now. */
    seedUnfit: studio.seed.filter(({ unfit }) => unfit !== null).length,
    drift,
    /** What SQLite said to the migration it refused, and what to do about it when the page knows. */
    refusal: refused === null ? null : { reason: refused, hint: hintOf(refused, t) },
    /** What else stands in the way: a refusal is said by `refusal`, in the page's language. */
    blocked: refused === null ? blocked : null,
    migrate: async () => {
      const made = await studio.migrate()
      // The page may be scrolled away from where either shows. What an earlier try said is over.
      toast.clear()
      if (made !== null) toast.success(t.migrated(made))
      else if (studio.current().refused !== null) toast.danger(t.refusedTitle)
    },
    reset: async () => {
      if (!(await studio.reset())) return
      const now = studio.current()
      const refused = now.seed.filter(({ error }) => error !== null).length
      // The rows it put in: what an UPDATE of it changed after that is no row more.
      const seeded = now.seed.reduce(
        (sum, { sql, changes }) => sum + (verbOf(sql) === 'INSERT' ? (changes ?? 0) : 0),
        0,
      )
      if (refused > 0) toast.warning(t.resetSeedRefused(refused))
      else toast.success(t.resetDone(now.migrations.length, seeded))
    },
    /** Makes the seed from the rows as they are, for the resets to come. */
    keepSeed: async () => {
      const kept = await studio.keepSeed()
      if (kept !== null) toast.success(t.seedKept(kept))
    },
  }
}
