import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching } from '@codemirror/language'
import { setDiagnostics } from '@codemirror/lint'
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import type { Problem } from '@/lib/prisma'
import { prismaLanguage } from '@/lib/prisma-language'

/**
 * A CodeMirror editor of the Prisma schema, in the element the returned ref is given to: what is
 * typed goes to `onChange`, a `value` the editor does not hold (a formatted text) replaces what
 * is there, and `problems` are underlined where they are.
 */
export function useSchemaEditor({
  value,
  problems,
  onChange,
}: {
  readonly value: string
  readonly problems: readonly Problem[]
  readonly onChange: (text: string) => void
}) {
  const parent = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const [initial] = useState(value)
  const changed = useEffectEvent(onChange)

  useEffect(() => {
    if (parent.current === null) return
    const view = new EditorView({
      parent: parent.current,
      doc: initial,
      extensions: [
        lineNumbers(),
        history(),
        highlightActiveLine(),
        bracketMatching(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        prismaLanguage,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changed(update.state.doc.toString())
        }),
      ],
    })
    editor.current = view
    return () => {
      view.destroy()
    }
  }, [initial])

  useEffect(() => {
    const view = editor.current
    if (view === null || view.state.doc.toString() === value) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }, [value])

  useEffect(() => {
    const view = editor.current
    if (view === null) return
    const { length } = view.state.doc
    const diagnostics = problems.map(({ from, to, severity, message }) => ({
      from: Math.min(from, length),
      to: Math.min(to, length),
      severity,
      message,
    }))
    view.dispatch(setDiagnostics(view.state, diagnostics))
  }, [problems])

  return parent
}
