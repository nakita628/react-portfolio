import type { Theme } from 'er-chart-react'
import { ResultTable } from 'er-data-react'

import { Message } from '@/components/ui/message'
import type { Outcome } from '@/lib/sql'

/** What running a statement gave: its rows in a table, how many it changed, or why it failed. */
export function SqlResult({
  outcome,
  theme,
}: {
  readonly outcome: Outcome | null
  readonly theme: Theme
}) {
  if (outcome === null) {
    return <Message tone="muted">Run the statement to see its rows here.</Message>
  }
  if ('error' in outcome) return <Message tone="danger">{outcome.error}</Message>
  const reads = outcome.columns.length > 0
  const count = reads ? outcome.rows.length : outcome.changes
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="m-0 border-b border-(--erk-line) bg-(--erk-surface2) px-4 py-1.5 text-[12.5px] text-(--erk-muted)">
        {count} {count === 1 ? 'row' : 'rows'}
        {reads ? '' : ' changed'} · {outcome.ms} ms
      </p>
      {reads ? (
        <ResultTable
          columns={outcome.columns}
          rows={outcome.rows}
          theme={theme}
          fileName="result"
        />
      ) : null}
    </div>
  )
}
