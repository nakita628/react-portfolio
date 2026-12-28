import { Link } from '@tanstack/react-router'
import { DataGrid } from 'er-data-react'

import { NotFound } from '@/components/not-found'
import { SqlLog } from '@/components/sql-log'
import { Message } from '@/components/ui/message'
import { Page } from '@/components/ui/page'
import { PageHeader } from '@/components/ui/page-header'
import { useRows } from '@/hooks/use-rows'
import { useStudio } from '@/hooks/use-studio'
import type { Model } from '@/lib/schema'

/**
 * A model's rows on er-data-react's grid, read from SQLite and written back to it, and under the
 * grid the SQL that does both.
 */
function Rows({ model }: { readonly model: Model }) {
  const { theme } = useStudio()
  const rows = useRows(model)
  return (
    <Page>
      <PageHeader title={model.name}>
        <span className="text-(--erk-muted)">{model.documentation}</span>
      </PageHeader>
      {rows.error === null ? (
        <>
          <div className="min-h-0 flex-1">
            <DataGrid
              table={model.name}
              fields={rows.fields}
              rows={rows.rows}
              total={rows.total}
              skip={rows.skip}
              pageSize={rows.pageSize}
              onPage={rows.setSkip}
              search={rows.search}
              onSearchChange={rows.setSearch}
              theme={theme}
              // A write that SQLite refuses rejects, and the grid says why.
              onInsert={rows.insert}
              onUpdate={rows.update}
              onDelete={rows.remove}
            />
          </div>
          <SqlLog {...rows.sql} />
        </>
      ) : (
        <Message>
          {rows.error}
          {'\n'}The database may be behind the schema:{' '}
          <Link className="underline" to="/prisma/migrate">
            migrate it
          </Link>{' '}
          first.
        </Message>
      )}
    </Page>
  )
}

/** A model's page. Each model starts its own grid: the search and the place in one are not the next one's. */
export function ModelView({ name }: { readonly name: string }) {
  const { schema } = useStudio()
  const model = schema.models.find((candidate) => candidate.name === name)
  if (model === undefined) return <NotFound what="model" name={name} />
  return <Rows key={name} model={model} />
}
