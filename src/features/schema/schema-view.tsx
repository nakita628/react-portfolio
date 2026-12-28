import { Button } from '@heroui/react'
import { Editor } from '@monaco-editor/react'
import { Link } from '@tanstack/react-router'
import { SchemaErrorStatus, SplitPane } from 'er-studio-react'
import type { FileDiagnostic } from 'er-studio-react'
import type { ReactNode } from 'react'
import { LuDatabase, LuWandSparkles } from 'react-icons/lu'

import { AlertBanner } from '@/components/ui/alert-banner'
import { Page } from '@/components/ui/page'
import { PageHeader } from '@/components/ui/page-header'
import { PendingSql } from '@/components/ui/pending-sql'
import { useCodeEditor } from '@/hooks/use-code-editor'
import { useStudio } from '@/hooks/use-studio'
import type { Problem } from '@/lib/prisma'

/** The problems as a language server places them, by line and character, which the error chip counts. */
function diagnosticsOf(text: string, problems: readonly Problem[]): FileDiagnostic[] {
  const position = (offset: number) => {
    const before = text.slice(0, offset)
    return {
      line: before.split('\n').length - 1,
      character: offset - before.lastIndexOf('\n') - 1,
    }
  }
  return problems.map(({ from, to, message, severity }) => ({
    path: 'schema.prisma',
    range: { start: position(from), end: position(to) },
    message,
    severity,
  }))
}

/**
 * The schema as text beside the diagram it draws, and the way to bring the database up to it: a
 * migration, as `prisma migrate dev` makes one. The diagram is another feature's, so the page
 * hands it in.
 */
export function SchemaView({ diagram }: { readonly diagram: ReactNode }) {
  const studio = useStudio()
  const { text, error, problems, provider, pending, carry, drift, blocked } = studio
  const { theme, edit, format, migrate } = studio
  const editor = useCodeEditor({
    path: 'schema.prisma',
    label: 'Prisma schema',
    language: 'prisma',
    text,
    theme,
    problems,
    onChange: edit,
  })
  // What migrating would run: Prisma's SQL with what was decided for the rows, or that alone.
  const sql = (carry?.sql ?? pending) || null
  return (
    <Page>
      <PageHeader title="Prisma schema">
        <span className="hidden shrink-0 text-(--erk-muted) sm:inline">
          {text.split('\n').length} lines{provider === null ? '' : ` · ${provider}`}
        </span>
        <span className="ml-auto flex min-w-0 items-center gap-3">
          <SchemaErrorStatus error={error} diagnostics={diagnosticsOf(text, problems)} />
          <Button variant="ghost" onPress={format}>
            <LuWandSparkles size={15} />
            Format
          </Button>
          <Button
            variant="primary"
            isDisabled={sql === null || drift !== null}
            onPress={() => void migrate()}
          >
            <LuDatabase size={15} />
            Migrate
          </Button>
        </span>
      </PageHeader>
      {blocked === null ? null : <AlertBanner>{blocked}</AlertBanner>}
      {drift === null ? null : (
        <AlertBanner>
          The database has drifted from its migrations, so it cannot be migrated.{' '}
          <Link to="/prisma/migrate" className="font-semibold underline">
            See what differs, and reset it
          </Link>
        </AlertBanner>
      )}
      {sql === null ? null : (
        <PendingSql
          sql={sql}
          rows={(carry?.tables.length ?? 0) > 0}
          refused={carry?.trial.refused ?? null}
        />
      )}
      {/* Nothing to run yet, and still something to decide: the rows are behind, not the tables. */}
      {sql !== null || carry === null ? null : (
        <AlertBanner>
          Rows hold a value that an enum of the schema no longer has. On SQLite, Prisma writes no
          SQL for that.{' '}
          <Link to="/prisma/migrate" className="font-semibold underline">
            Decide what becomes of those rows
          </Link>
        </AlertBanner>
      )}
      <SplitPane
        direction="row"
        storageKey="react-portfolio:studio:schema-split"
        defaultRatio={0.45}
        label="Resize the diagram"
        // The diagram takes the space bar and the backspace wherever they are pressed but in an
        // input, and it does not see Monaco as one. With `nokey` it leaves this editor's keys alone.
        first={<Editor {...editor} className="nokey" />}
        second={diagram}
      />
    </Page>
  )
}
