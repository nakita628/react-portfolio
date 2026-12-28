import { Button, Toast } from '@heroui/react'
import { Editor } from '@monaco-editor/react'
import { CopyButton, ModeSwitch, SplitPane, useThemeChoice } from 'er-studio-react'
import { lazy, Suspense } from 'react'
import { LuLink, LuMoon, LuSun } from 'react-icons/lu'

import { OpenForm } from '@/components/open-form'
import { AlertBanner } from '@/components/ui/alert-banner'
import { Message } from '@/components/ui/message'
import { Page } from '@/components/ui/page'
import { Palette } from '@/components/ui/palette'
import { Pane } from '@/components/ui/pane'
import { useCodeEditor } from '@/hooks/use-code-editor'
import { useDocumentTheme } from '@/hooks/use-document-theme'
import { useTakibi } from '@/hooks/use-takibi'
import type { Share } from '@/lib/share'

// Scalar is some megabytes, for those who open it.
const MockView = lazy(async () => ({ default: (await import('./mock-view')).MockView }))

/**
 * The hono-takibi page: an API on the left, as TypeSpec or as OpenAPI, and on the right the code
 * hono-takibi writes for it, or the API to be tried on a server that mocks it.
 */
export function TakibiView({
  share,
  onOpen,
}: {
  /** What the link to the page carries. */
  readonly share: Share
  readonly onOpen: (share: Share) => void
}) {
  const takibi = useTakibi(share, onOpen)
  const { code, document, error } = takibi
  // The studio's choice of theme, which goes for the pages beside it.
  const { theme, toggle } = useThemeChoice('react-portfolio:studio:theme')
  useDocumentTheme(theme)
  const apiEditor = useCodeEditor({
    path: takibi.path,
    label: 'API',
    language: takibi.format,
    text: takibi.text,
    theme,
    problems: takibi.problems,
    onChange: takibi.edit,
  })
  const codeEditor = useCodeEditor({
    path: 'routes.ts',
    label: 'Generated code',
    language: 'typescript',
    text: code ?? '',
    theme,
  })

  const api = (
    <Pane
      title="API"
      controls={
        <>
          <ModeSwitch
            modes={takibi.formats}
            selected={takibi.format}
            onSelect={takibi.setFormat}
            label="Format of the document"
          />
          <span
            role="status"
            title={error ?? undefined}
            className="min-w-0 truncate text-[12.5px] text-(--erk-danger)"
          >
            {error}
          </span>
        </>
      }
    >
      {takibi.ready && !(takibi.opening && code === null) ? (
        // The texts of TypeSpec and of OpenAPI are two, and so are their editors.
        <Editor key={takibi.path} {...apiEditor} />
      ) : error === null ? (
        <Message tone="muted">
          {takibi.opening ? 'Opening the document…' : 'Loading TypeSpec…'}
        </Message>
      ) : null}
    </Pane>
  )

  const generated = (
    <Pane
      title="Hono"
      controls={
        <>
          <div className="min-w-0 flex-1">
            <ModeSwitch
              modes={takibi.views}
              selected={takibi.view}
              onSelect={takibi.setView}
              label="What to show of the generated code"
            />
          </div>
          {code === null ? null : <CopyButton text={code} what="Code" />}
          <Button
            className="text-(--erk-muted)"
            variant="ghost"
            size="sm"
            isIconOnly
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onPress={toggle}
          >
            {theme === 'dark' ? <LuSun aria-hidden="true" /> : <LuMoon aria-hidden="true" />}
          </Button>
        </>
      }
    >
      {code === null || document === null ? (
        error === null ? (
          <Message tone="muted">Generating…</Message>
        ) : null
      ) : (
        // While the document does not read, what is shown is of the last one that did.
        <div className={`h-full ${error === null ? '' : 'opacity-50'}`}>
          {takibi.view === 'code' ? (
            <Editor {...codeEditor} />
          ) : (
            <Suspense fallback={<Message tone="muted">Loading the mock server…</Message>}>
              <MockView document={document} theme={theme} />
            </Suspense>
          )}
        </div>
      )}
    </Pane>
  )

  return (
    <div className="flex h-full flex-col bg-(--erk-surface) text-(--erk-ink)">
      <Palette theme={theme} />
      <Page>
        <div className="flex items-center gap-2 border-b border-(--erk-line) px-4 py-2">
          <OpenForm url={share.url} isPending={takibi.opening} onOpen={takibi.open} />
          <Button variant="ghost" size="sm" onPress={() => void takibi.share()}>
            <LuLink size={14} />
            Share
          </Button>
        </div>
        {takibi.notice === null ? null : <AlertBanner>{takibi.notice}</AlertBanner>}
        <SplitPane
          direction="row"
          storageKey="react-portfolio:hono-takibi:split"
          defaultRatio={0.45}
          label="Resize the generated code"
          first={api}
          second={generated}
        />
      </Page>
      <Toast.Provider placement="bottom end" />
    </div>
  )
}
