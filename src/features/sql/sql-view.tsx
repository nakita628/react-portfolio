import { Button, Kbd } from '@heroui/react'
import { useNavigate } from '@tanstack/react-router'
import type { SchemaHighlight } from 'er-chart-react'
import { ColumnsView, FlowView, PlanView, SqlEditor, TypeView } from 'er-sql-react'
import { DiagnosticsList, ModeSwitch, SplitPane } from 'er-studio-react'
import type { ReactNode } from 'react'
import { LuPlay } from 'react-icons/lu'

import { SqlResult } from '@/components/sql-result'
import { Page } from '@/components/ui/page'
import { PageHeader } from '@/components/ui/page-header'
import { useSql } from '@/hooks/use-sql'
import { useStudio } from '@/hooks/use-studio'

/**
 * The SQL page: a statement, what er-sql reads in it, and what SQLite answers when it is run.
 * The diagram is another feature's, so the page hands it in, to be drawn with what the statement
 * touches lit up.
 */
export function SqlView({
  diagram,
}: {
  readonly diagram: (touched: SchemaHighlight | null) => ReactNode
}) {
  const { schema, theme } = useStudio()
  const navigate = useNavigate()
  const sql = useSql()
  const { statement, statements } = sql
  const diagnostics = statement?.diagnostics ?? []
  const openTable = (table: string) => {
    const model = schema.models.find(
      ({ name, dbName }) => (dbName ?? name).toLowerCase() === table.toLowerCase(),
    )
    if (model !== undefined) void navigate({ to: '/prisma/models/$name', params: model })
  }

  const editor = (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="min-h-0 flex-1">
        <SqlEditor
          value={sql.sql}
          onChange={sql.setSql}
          onRun={sql.run}
          dialect="sqlite"
          tables={sql.editorTables}
          highlight={sql.highlight}
          diagnostics={diagnostics}
          theme={theme}
        />
      </div>
      <DiagnosticsList diagnostics={diagnostics} onPick={sql.point} />
    </div>
  )

  const views = (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-(--erk-line) bg-(--erk-surface) px-4 py-2">
        <ModeSwitch
          modes={sql.views}
          selected={sql.view}
          onSelect={sql.setView}
          label="Views of the statement"
        />
        {statements.length > 1 ? (
          <ModeSwitch
            modes={statements.map((_, index) => `${index + 1}`)}
            selected={`${sql.position + 1}`}
            onSelect={(position) => {
              sql.pick(Number(position) - 1)
            }}
            label="Statement"
          />
        ) : null}
        <span className="ml-auto text-[12.5px] text-(--erk-faint)">{statement?.kind}</span>
      </div>
      {sql.view === 'flow' ? (
        <FlowView
          nodes={statement?.nodes ?? []}
          edges={statement?.edges ?? []}
          selected={sql.node}
          onSelect={sql.setNode}
          theme={theme}
        />
      ) : null}
      {sql.view === 'columns' && statement !== null ? (
        <ColumnsView statement={statement} onOpenTable={openTable} />
      ) : null}
      {sql.view === 'type' && statement !== null ? (
        <TypeView statement={statement} onCopy={sql.copyTypes} />
      ) : null}
      {sql.view === 'result' ? <SqlResult outcome={sql.outcome} theme={theme} /> : null}
      {sql.view === 'plan' ? (
        <PlanView
          plan={sql.plan.plan}
          pending={false}
          error={sql.plan.error}
          onExplain={sql.explain}
        />
      ) : null}
    </div>
  )

  return (
    <Page>
      <SplitPane
        direction="row"
        storageKey="react-portfolio:studio:sql-split"
        defaultRatio={0.6}
        label="Resize the schema"
        first={
          <div className="flex min-h-0 min-w-0 flex-col">
            <PageHeader title="SQL">
              <span className="ml-auto hidden items-center gap-1.5 text-[12.5px] text-(--erk-faint) sm:flex">
                <Kbd>⌘/Ctrl</Kbd>
                <Kbd>Enter</Kbd>
                to run
              </span>
              <Button className="ml-auto sm:ml-0" variant="primary" onPress={sql.run}>
                <LuPlay size={14} />
                Run
              </Button>
            </PageHeader>
            <SplitPane
              direction="column"
              storageKey="react-portfolio:studio:sql-editor"
              defaultRatio={0.4}
              label="Resize the editor"
              first={editor}
              second={views}
            />
          </div>
        }
        second={diagram(sql.touched)}
      />
    </Page>
  )
}
