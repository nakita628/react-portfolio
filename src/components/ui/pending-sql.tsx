import { CodeBlock } from 'er-studio-react'

/** The SQL that would bring the database up to the schema, shown before it is run. */
export function PendingSql({ sql }: { readonly sql: string }) {
  return (
    <div className="max-h-44 shrink-0 overflow-auto border-b border-(--erk-line) bg-(--erk-surface2) px-6 py-2">
      <p className="m-0 mb-1.5 text-[13px] text-(--erk-muted)">
        The database differs from the schema. Applying it runs:
      </p>
      <CodeBlock code={sql.trim()} language="sql" />
    </div>
  )
}
