import { Button, Chip, Toast } from '@heroui/react'
import { Editor } from '@monaco-editor/react'
import { CopyButton, ModeSwitch, SplitPane, useThemeChoice } from 'er-studio-react'
import { LuMoon, LuSun } from 'react-icons/lu'

import { TrialResult } from '@/components/trial-result'
import { Message } from '@/components/ui/message'
import { Page } from '@/components/ui/page'
import { Palette } from '@/components/ui/palette'
import { Pane } from '@/components/ui/pane'
import { useCodeEditor } from '@/hooks/use-code-editor'
import { useDocumentTheme } from '@/hooks/use-document-theme'
import { useTruth } from '@/hooks/use-truth'

/**
 * The schema page: a JSON Schema on the left, as JSON or YAML, and on the right the code
 * schema-truth writes for it. Under them the playground, where a value is put to that code.
 */
export function TruthView() {
  const truth = useTruth()
  const { error, generated, trial } = truth
  // The studio's choice of theme, which is the site's only other page to have one.
  const { theme, toggle } = useThemeChoice('react-portfolio:studio:theme')
  useDocumentTheme(theme)
  // While the document does not read, what is shown is of the last one that did.
  const faded = error === null ? '' : 'opacity-50'
  const documentEditor = useCodeEditor({
    path: 'document',
    label: 'JSON Schema',
    language: truth.format,
    text: truth.text,
    theme,
    problems: truth.problems,
    onChange: truth.edit,
  })
  const codeEditor = useCodeEditor({
    path: 'schema.ts',
    label: 'Generated schema',
    language: 'typescript',
    text: generated !== null && 'code' in generated ? generated.code : '',
    theme,
  })
  const valueEditor = useCodeEditor({
    path: 'value.json',
    label: 'Value to check',
    language: 'json',
    text: truth.value,
    theme,
    onChange: truth.editValue,
  })

  const document = (
    <Pane
      title="JSON Schema"
      controls={
        <>
          <ModeSwitch
            modes={truth.formats}
            selected={truth.format}
            onSelect={truth.setFormat}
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
      <Editor {...documentEditor} />
    </Pane>
  )

  const code = (
    <Pane
      title="Generated schema"
      controls={
        <>
          {/* On a phone they do not all fit on one line. */}
          <div className="min-w-0 flex-1 [&>fieldset]:flex-wrap">
            <ModeSwitch
              modes={truth.libraries}
              selected={truth.library}
              onSelect={truth.setLibrary}
              label="Library to generate for"
            />
          </div>
          {generated !== null && 'code' in generated ? (
            <CopyButton text={generated.code} what="Schema" />
          ) : null}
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
      note={
        truth.partial
          ? 'For this library, schema-truth leaves much of JSON Schema out so far, such as enum, $ref and arrays. What it leaves out is not checked.'
          : undefined
      }
    >
      {generated === null ? null : 'error' in generated ? (
        <Message tone="danger">{generated.error}</Message>
      ) : (
        <div className={`h-full ${faded}`}>
          <Editor {...codeEditor} />
        </div>
      )}
    </Pane>
  )

  const value = (
    <Pane
      quiet
      title="Playground"
      controls={<span className="text-[12.5px] text-(--erk-muted)">a value to check, as JSON</span>}
    >
      <Editor {...valueEditor} />
    </Pane>
  )

  const result = (
    <Pane
      quiet
      title="Result"
      controls={
        trial === null || 'error' in trial ? null : 'output' in trial ? (
          <Chip color="success" variant="soft" size="sm" className={faded}>
            valid
          </Chip>
        ) : (
          <Chip color="danger" variant="soft" size="sm" className={faded}>
            {trial.issues.length} {trial.issues.length === 1 ? 'issue' : 'issues'}
          </Chip>
        )
      }
    >
      <div className={`h-full ${faded}`}>
        <TrialResult trial={trial} />
      </div>
    </Pane>
  )

  return (
    <div className="flex h-full flex-col bg-(--erk-surface) text-(--erk-ink)">
      <Palette theme={theme} />
      <Page>
        <SplitPane
          direction="column"
          storageKey="react-portfolio:schema:rows"
          defaultRatio={0.7}
          label="Resize the playground"
          first={
            <SplitPane
              direction="row"
              storageKey="react-portfolio:schema:code"
              defaultRatio={0.45}
              label="Resize the generated schema"
              first={document}
              second={code}
            />
          }
          second={
            <SplitPane
              direction="row"
              storageKey="react-portfolio:schema:result"
              defaultRatio={0.45}
              label="Resize the result"
              first={value}
              second={result}
            />
          }
        />
      </Page>
      <Toast.Provider placement="bottom end" />
    </div>
  )
}
