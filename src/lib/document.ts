import { dump, load, YAMLException } from 'js-yaml'

import type { Problem } from './prisma'

/** The ways a document that is an object is written, whatever it describes. */
export const FORMATS = ['json', 'yaml'] as const

export type Format = (typeof FORMATS)[number]

export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause)

const parse = (text: string, format: Format): unknown =>
  format === 'json' ? JSON.parse(text) : load(text)

const isObject = <Document extends object>(value: unknown): value is Document =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** What a text was read as: the document it holds, or why it holds none; and the places in it that show what is wrong. */
export type Reading<Document> = { readonly problems: readonly Problem[] } & (
  | { readonly document: Document; readonly error: null }
  | { readonly document?: undefined; readonly error: string }
)

/** Reads a text as the document it holds. `expected` is what to say of one that holds no object. */
export function readObject<Document extends object>(
  text: string,
  format: Format,
  expected: string,
): Reading<Document> {
  const refused = (error: string, problems: readonly Problem[] = []) => ({ error, problems })
  try {
    const document = parse(text, format)
    if (!isObject<Document>(document)) return refused(expected)
    return { document, error: null, problems: [] }
  } catch (cause) {
    // JSON's place is left out: Monaco reads JSON itself, and marks what it trips on.
    if (!(cause instanceof YAMLException) || !cause.mark) return refused(messageOf(cause))
    const { line, position } = cause.mark
    return refused(`Line ${line + 1}: ${cause.reason}`, [
      { from: position, to: position, message: cause.reason, severity: 'error' },
    ])
  }
}

/**
 * A text written in the other format. One that does not read is left as it is: it may well be in
 * that format already, pasted before the switch.
 */
export function rewrite(text: string, from: Format, to: Format) {
  if (from === to) return text
  try {
    const document = parse(text, from)
    return to === 'json'
      ? `${JSON.stringify(document, null, 2)}\n`
      : dump(document, { lineWidth: -1 })
  } catch {
    return text
  }
}

/** Loads what lays generated TypeScript out, the way the commands that generate it do. */
export async function loadLayout() {
  const [{ format }, estree, typescript] = await Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/estree'),
    import('prettier/plugins/typescript'),
  ])
  return (code: string) =>
    format(code, {
      parser: 'typescript',
      plugins: [estree, typescript],
      printWidth: 100,
      singleQuote: true,
      semi: false,
    })
}
