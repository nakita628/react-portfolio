// The colours a language server gives a text, which `register.all` leaves out.
import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js'
import 'monaco-editor/features/register.all.js'
import 'monaco-editor/languages/definitions/typescript/register.js'
import 'monaco-editor/languages/definitions/yaml/register.js'
import 'monaco-editor/languages/features/json/register.js'
import { resolvePalette } from 'er-chart-react'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import JsonWorker from 'monaco-editor/languages/features/json/json.worker.js?worker'
import {
  ModuleKind,
  ScriptTarget,
  typescriptDefaults,
} from 'monaco-editor/languages/features/typescript/register.js'

// The TypeScript worker as Monaco comes with it built, under a name that changes with the version.
const [typescriptWorker = ''] = Object.values(
  import.meta.glob<string>('/node_modules/monaco-editor/min/vs/assets/ts.worker-*.js', {
    query: '?url',
    import: 'default',
    eager: true,
    exhaustive: true,
  }),
)

Object.assign(globalThis, {
  MonacoEnvironment: {
    getWorker: (_: string, label: string) =>
      label === 'json'
        ? new JsonWorker()
        : label === 'typescript'
          ? new Worker(typescriptWorker)
          : new EditorWorker(),
  },
})

// `Bundler`, the way of finding a package that reads its `exports`. Monaco's enum has no name for it.
const BUNDLER: number = 100

// As strict as schema-truth checks what it generates.
typescriptDefaults.setCompilerOptions({
  target: ScriptTarget.ESNext,
  module: ModuleKind.ESNext,
  moduleResolution: BUNDLER,
  strict: true,
  exactOptionalPropertyTypes: true,
})

// Monaco brings no grammar of Prisma schemas: this is enough of one to colour them.
monaco.languages.register({ id: 'prisma' })
monaco.languages.setLanguageConfiguration('prisma', {
  comments: { lineComment: '//' },
  brackets: [
    ['{', '}'],
    ['[', ']'],
    ['(', ')'],
  ],
})
monaco.languages.setMonarchTokensProvider('prisma', {
  tokenizer: {
    root: [
      [/\/\/.*/u, 'comment'],
      [/"(?:[^"\\]|\\.)*"?/u, 'string'],
      // An `@` before a name stands for something else in a grammar, so it is written as a class.
      [/[@]{1,2}[\w.]*/u, 'annotation'],
      [/\d+(?:\.\d+)?/u, 'number'],
      // A block's keyword only where it opens one: `type` is a field's name as often as not.
      [/(?:datasource|generator|model|enum|type|view)(?=\s+\w+\s*\{)/u, 'keyword'],
      [/(?:true|false)\b/u, 'number'],
      [/[A-Z]\w*/u, 'type'],
      [/\w+/u, ''],
    ],
  },
})

// The colours er-sql-react's SQL editor is drawn in, under the names of the studio's two themes.
// Monaco draws some of them on a canvas, so it takes the colours themselves and not the properties.
for (const theme of ['light', 'dark'] as const) {
  const colours = resolvePalette(theme)
  const rule = (token: string, foreground: string) => ({ token, foreground })
  monaco.editor.defineTheme(theme, {
    base: theme === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      rule('', colours.ink),
      rule('keyword', colours.tokKeyword),
      rule('string', colours.tokString),
      rule('string.value.json', colours.tokString),
      rule('string.yaml', colours.tokString),
      rule('number', colours.tokNumber),
      rule('type', colours.tokDefinition),
      rule('string.key.json', colours.tokDefinition),
      rule('annotation', colours.accentText),
      // A decorator and an operation, as TypeSpec's language server names them.
      rule('macro', colours.accentText),
      rule('function', colours.tokDefinition),
      { ...rule('comment', colours.muted), fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': colours.surface,
      'editor.foreground': colours.ink,
      'editor.lineHighlightBackground': `${colours.accent}0f`,
      'editor.selectionBackground': `${colours.accent}38`,
      'editorLineNumber.foreground': colours.faint,
      'editorLineNumber.activeForeground': colours.muted,
      'editorWidget.background': colours.surface2,
      'editorWidget.border': colours.lineStrong,
    },
  })
}

/** Monaco with the languages the page writes in, served by the site itself. */
export { monaco }
