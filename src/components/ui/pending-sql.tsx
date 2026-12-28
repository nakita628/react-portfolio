import { Link } from '@tanstack/react-router'
import { CodeBlock } from 'er-studio-react'
import { LuArrowRight } from 'react-icons/lu'

/**
 * The SQL of the next migration, shown before it is run, with the way to the page that reads it
 * out a statement at a time, which is also where what becomes of the rows already there is
 * decided: `rows` says that it changes tables that hold some, `refused` why SQLite would not
 * take it as they stand.
 */
export function PendingSql({
  sql,
  rows,
  refused,
}: {
  readonly sql: string
  readonly rows: boolean
  readonly refused: string | null
}) {
  return (
    <div className="max-h-44 shrink-0 overflow-auto border-b border-(--erk-line) bg-(--erk-surface2) px-6 py-2">
      <p className="m-0 mb-1.5 flex flex-wrap items-center gap-x-3 text-[13px] text-(--erk-muted)">
        {refused === null ? (
          `The database is behind the schema. Migrating runs this SQL${rows ? ', which changes tables that hold rows' : ''}:`
        ) : (
          <span className="text-(--erk-danger)">
            The database is behind the schema, and as its rows stand SQLite would refuse this SQL (
            {refused}):
          </span>
        )}
        <Link
          to="/prisma/migrate"
          className="inline-flex items-center gap-1 font-semibold text-(--erk-accent-text) hover:underline"
        >
          {rows || refused !== null ? 'Decide what becomes of the rows' : 'Read what it does'}
          <LuArrowRight size={13} aria-hidden="true" />
        </Link>
      </p>
      <CodeBlock code={sql.trim()} language="sql" />
    </div>
  )
}
