import { loader } from '@monaco-editor/react'
import type { Theme } from 'er-chart-react'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'

import { monaco } from '@/lib/monaco'
import type { Problem } from '@/lib/prisma'

// Without this the wrapper fetches Monaco from a CDN.
loader.config({ monaco })

const OPTIONS = {
  fontFamily: 'var(--erk-font-mono)',
  fontSize: 12.5,
  lineHeight: 20,
  tabSize: 2,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  padding: { top: 10, bottom: 10 },
  lineNumbersMinChars: 3,
  renderLineHighlightOnlyWhenFocus: true,
  overviewRulerLanes: 0,
  stickyScroll: { enabled: false },
  fixedOverflowWidgets: true,
  // TypeSpec is coloured by its language server alone.
  'semanticHighlighting.enabled': true,
}

/**
 * The props of a Monaco `Editor` that holds `text`: to edit, or only to read when it is given no
 * `onChange`. What `problems` say is underlined where it is.
 */
export function useCodeEditor({
  path,
  label,
  language,
  text,
  theme,
  problems,
  onChange,
}: {
  /** What tells the text from those of the page's other editors. */
  readonly path: string
  readonly label: string
  readonly language: 'json' | 'prisma' | 'typescript' | 'typespec' | 'yaml'
  readonly text: string
  readonly theme: Theme
  readonly problems?: readonly Problem[]
  readonly onChange?: (text: string) => void
}) {
  const [editor, setEditor] = useState<monaco.editor.IStandaloneCodeEditor | null>(null)
  const readOnly = onChange === undefined

  // A text from elsewhere, such as a formatted one, is undone by itself and not together with what
  // was typed before it. This runs before the editor is given it.
  useLayoutEffect(() => {
    if (editor !== null && editor.getValue() !== text) editor.pushUndoStop()
  }, [editor, text])

  useEffect(() => {
    const model = editor?.getModel()
    if (!model || problems === undefined) return
    const markers = problems.map(({ from, to, message, severity }) => {
      const start = model.getPositionAt(from)
      const end = model.getPositionAt(to)
      return {
        severity: monaco.MarkerSeverity[severity === 'error' ? 'Error' : 'Warning'],
        message,
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: end.lineNumber,
        endColumn: end.column,
      }
    })
    monaco.editor.setModelMarkers(model, 'problems', markers)
  }, [editor, problems])

  return {
    path,
    language,
    theme,
    value: text,
    options: useMemo(() => ({ ...OPTIONS, ariaLabel: label, readOnly }), [label, readOnly]),
    loading: null,
    onMount: setEditor,
    onChange: (typed = '') => {
      if (onChange === undefined) return
      // Rendered before the next key press. Any later, and the text handed back to the editor is
      // one without the keys pressed since, which it then loses.
      flushSync(() => {
        onChange(typed)
      })
    },
  }
}
