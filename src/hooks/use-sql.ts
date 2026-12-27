import { analyze } from 'er-sql'
import { copyText } from 'er-studio-react'
import { useDeferredValue, useMemo, useState } from 'react'

import { SAMPLE_SQL } from '@/lib/sample'
import { outcomeOf, planFor, tablesOf, touchedOf } from '@/lib/sql'
import type { Outcome, Plan } from '@/lib/sql'

import { useStudio } from './use-studio'

const VIEWS = ['flow', 'columns', 'type', 'result', 'plan'] as const

/** A stretch of the statement's text. */
type Range = { readonly start: number; readonly end: number }

/**
 * The SQL page's statement: the text, what er-sql reads in it against the tables SQLite has, the
 * view of it that is open, and what SQLite answers when it is run or asked for its plan.
 */
export function useSql() {
  const { database, revision, execute } = useStudio()
  const [sql, setSql] = useState(SAMPLE_SQL)
  const [view, setView] = useState<(typeof VIEWS)[number]>('flow')
  const [picked, setPicked] = useState(0)
  const [node, setNode] = useState<string | null>(null)
  const [pointed, setPointed] = useState<Range | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [plan, setPlan] = useState<Plan>({ plan: null, error: null })

  // Read again after every write: a statement run here may have changed the tables themselves.
  // oxlint-disable-next-line react/exhaustive-deps -- the revision is how a write to SQLite shows
  const tables = useMemo(() => tablesOf(database), [database, revision])
  const editorTables = useMemo(
    () =>
      tables.map(({ name, columns }) => ({
        name,
        detail: 'table',
        columns: columns.map((column) => ({ name: column.name, detail: column.dataType })),
      })),
    [tables],
  )
  // The analysis follows the typing rather than holding it up.
  const settled = useDeferredValue(sql)
  const statements = useMemo(
    () => analyze(settled, { dialect: 'sqlite', tables }).statements,
    [settled, tables],
  )
  const position = Math.min(picked, statements.length - 1)
  const statement = statements[position] ?? null
  const touched = useMemo(() => touchedOf(statement), [statement])
  // What runs: the picked statement when the text holds several, else the whole text.
  const text = statement !== null && statements.length > 1 ? statement.text : sql

  return {
    sql,
    setSql,
    views: VIEWS,
    view,
    setView,
    statements,
    /** The statement the views show: the one picked, of those the text holds. */
    statement,
    position,
    pick: (next: number) => {
      setPicked(next)
      setNode(null)
    },
    /** The node of the flow that is selected, and the stretch of the text to light up for it. */
    node,
    setNode,
    highlight:
      node === null ? pointed : (statement?.nodes.find(({ id }) => id === node)?.range ?? null),
    point: (range: Range | null) => {
      setNode(null)
      setPointed(range)
    },
    editorTables,
    touched,
    outcome,
    plan,
    run: () => {
      if (text.trim() === '') return
      setOutcome(outcomeOf(() => execute(text)))
      setView('result')
    },
    explain: () => {
      setPlan(planFor(database, text))
    },
    copyTypes: (snippet: string) => copyText(snippet, 'Types'),
  }
}
