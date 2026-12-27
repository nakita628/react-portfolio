import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

/** Enough of the Prisma schema language to colour it: blocks, types, attributes, strings, comments. */
const language = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null
    if (stream.match('//')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/u)) return 'string'
    if (stream.match(/^@@?[\w.]*/u)) return 'meta'
    if (stream.match(/^\d+(?:\.\d+)?/u)) return 'number'
    // A block's keyword only where it opens one: `type` is a field's name as often as not.
    if (stream.match(/^(?:datasource|generator|model|enum|type|view)(?=\s+\w+\s*\{)/u)) {
      return 'keyword'
    }
    if (stream.match(/^(?:true|false)\b/u)) return 'atom'
    if (stream.match(/^\w+/u)) return /^[A-Z]/u.test(stream.current()) ? 'typeName' : 'variableName'
    stream.next()
    return null
  },
})

const mix = (colour: string, percent: number) =>
  `color-mix(in srgb, var(${colour}) ${percent}%, transparent)`

// The same colours er-sql-react's SQL editor is drawn in: the `--erk-*` properties of the theme.
const look = [
  EditorView.theme({
    '&': { height: '100%', fontSize: '12.5px', background: 'var(--erk-surface)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'var(--erk-font-mono)', lineHeight: '1.6' },
    '.cm-content': { caretColor: 'var(--erk-ink)' },
    '.cm-cursor': { borderLeftColor: 'var(--erk-ink)' },
    '.cm-gutters': {
      background: 'var(--erk-surface)',
      color: 'var(--erk-faint)',
      borderRight: '1px solid var(--erk-line)',
    },
    '.cm-activeLine, .cm-activeLineGutter': { background: mix('--erk-accent', 6) },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      background: `${mix('--erk-accent', 22)} !important`,
    },
    '.cm-tooltip': {
      background: 'var(--erk-surface)',
      border: '1px solid var(--erk-line-strong)',
      color: 'var(--erk-ink)',
    },
  }),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.keyword, color: 'var(--erk-tok-keyword)' },
      { tag: tags.comment, color: 'var(--erk-muted)', fontStyle: 'italic' },
      { tag: tags.string, color: 'var(--erk-tok-string)' },
      { tag: [tags.number, tags.atom], color: 'var(--erk-tok-number)' },
      { tag: tags.typeName, color: 'var(--erk-tok-definition)' },
      { tag: tags.meta, color: 'var(--erk-accent-text)' },
    ]),
  ),
]

/** What makes a CodeMirror editor one of Prisma schemas: the language, in the studio's colours. */
export const prismaLanguage = [language, look]
