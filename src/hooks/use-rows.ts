import type { DataRow } from 'er-data-react'
import { loadString, saveString } from 'er-studio-react'
import { useMemo, useState } from 'react'

import { MESSAGES, readOut, writeHintOf } from '@/lib/messages'
import { deleteOf, insertOf, readRows, typed, updateOf, write } from '@/lib/rows'
import type { Bound } from '@/lib/rows'
import { dataFields } from '@/lib/schema'
import type { Model } from '@/lib/schema'

import { useStudio } from './use-studio'

const PAGE_SIZE = 100
const SQL_KEY = 'react-portfolio:studio:rows-sql'
/** The room the SQL takes under the grid without crowding it: on less, it starts folded. */
const ROOMY = '(min-width: 40rem) and (min-height: 44rem)'

/** A write the page made: its statement as it would be typed by hand, and what came of it. */
type Written = {
  readonly kind: keyof typeof DONE
  readonly sql: string
  readonly changes: number
  readonly followed: number
  readonly error: string | null
}

/** The words for what each kind of write did. */
const DONE = { insert: 'rowsAdded', update: 'rowsChanged', delete: 'rowsDeleted' } as const

/**
 * A model's rows as er-data-react's grid takes them: one page of them read from SQLite, the
 * search and the place in them, and the writes, each of which SQLite may refuse by throwing.
 * And the SQL of all that, said in the studio's language for whoever does not read SQL yet.
 */
export function useRows(model: Model) {
  const { schema, database, revision, wrote, language, switchLanguage } = useStudio()
  const [search, setSearch] = useState('')
  const [skip, setSkip] = useState(0)
  const [written, setWritten] = useState<readonly Written[]>([])
  // The write made last, until the rows are read another way: what the page ran last is then the read.
  const [last, setLast] = useState<string | null>(null)
  // Unfolded where there is room for it, until it is folded or unfolded by hand.
  const [shown, setShown] = useState(
    () =>
      (loadString(SQL_KEY) ?? (window.matchMedia(ROOMY).matches ? 'shown' : 'shut')) === 'shown',
  )
  const fields = useMemo(() => dataFields(model, schema.enums), [model, schema.enums])
  // SQLite answers at once, so the page is read while rendering, again after every write.
  const page = useMemo(() => {
    try {
      return { ...readRows(database, model, { skip, take: PAGE_SIZE, search }), error: null }
    } catch (cause) {
      return { sql: '', rows: [], total: 0, error: String(cause) }
    }
    // oxlint-disable-next-line react/exhaustive-deps -- the revision is how a write to SQLite shows
  }, [database, model, skip, search, revision])

  /** Runs a write and keeps what came of it. A refusal is kept too, and goes on to the grid, which says it. */
  const run = (kind: Written['kind'], bound: Bound) => {
    const sql = typed(bound)
    const keep = (result: Omit<Written, 'kind' | 'sql'>) => {
      setWritten((before) => [...before, { kind, sql, ...result }])
      setLast(sql)
    }
    try {
      keep({ ...write(database, bound), error: null })
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause)
      keep({ changes: 0, followed: 0, error })
      throw cause
    }
  }

  const t = MESSAGES[language]
  const say = (sql: string) => readOut([sql], t).flat()

  return {
    ...page,
    fields,
    pageSize: PAGE_SIZE,
    skip,
    setSkip: (next: number) => {
      setSkip(next)
      setLast(null)
    },
    search,
    setSearch: (value: string) => {
      setSearch(value)
      setSkip(0)
      setLast(null)
    },
    insert: async (values: DataRow) => {
      run('insert', insertOf(model, values))
      wrote()
    },
    update: async (key: DataRow, values: DataRow) => {
      run('update', updateOf(model, key, values))
      wrote()
    },
    remove: async (keys: readonly DataRow[]) => {
      try {
        for (const key of keys) run('delete', deleteOf(model, key))
      } finally {
        wrote()
      }
    },
    /** The SQL under the grid: what reads its rows and what each write ran, a statement at a time. */
    sql: {
      t,
      language,
      switchLanguage,
      shown,
      setShown: (next: boolean) => {
        saveString(SQL_KEY, next ? 'shown' : 'shut')
        setShown(next)
      },
      /** The statement the page ran last. */
      latest: last ?? page.sql,
      read: say(page.sql).map((statement) => ({
        ...statement,
        asides:
          search === ''
            ? statement.asides
            : [...statement.asides, { text: t.searching(search), caution: false }],
        outcome: { text: t.rowsRead(page.rows.length), hint: null, failed: false },
      })),
      /** The writes made from this page, the last one first. */
      written: written.toReversed().flatMap(({ kind, sql, changes, followed, error }) =>
        say(sql).map((statement) => ({
          ...statement,
          outcome:
            error === null
              ? {
                  text: `${t[DONE[kind]](changes)}${followed > 0 ? t.followed(followed) : ''}`,
                  hint: null,
                  failed: false,
                }
              : { text: t.refused(error), hint: writeHintOf(error, t), failed: true },
        })),
      ),
    },
  }
}
