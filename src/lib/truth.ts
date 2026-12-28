import { dump, load, YAMLException } from 'js-yaml'
import type { JSONSchema } from 'schema-truth'

import type { Problem } from './prisma'

/** The ways a document is written. */
export const FORMATS = ['json', 'yaml'] as const

export type Format = (typeof FORMATS)[number]

/** The libraries schema-truth writes a schema for, each by the name of its package. */
export const LIBRARIES = ['zod', 'valibot', 'effect', 'typebox', 'arktype', 'ajv', 'yup'] as const

export type Library = (typeof LIBRARIES)[number]

/** The libraries it covers only part of JSON Schema for. What it leaves out, it leaves out unsaid. */
export const PARTIAL: ReadonlySet<Library> = new Set(['ajv', 'yup'])

/** A document as a module of a library, or why there is none. */
export type Generated =
  | { readonly library: Library; readonly code: string }
  | { readonly library: Library; readonly error: string }

// Each is loaded when its library is first picked, and from the package's entry for that library:
// the main one also holds the command's formatter, oxfmt, which is native and runs in no browser.
const GENERATORS: Readonly<Record<Library, () => Promise<(document: JSONSchema) => string>>> = {
  zod: async () => (await import('schema-truth/zod')).schemaToZod,
  valibot: async () => (await import('schema-truth/valibot')).schemaToValibot,
  effect: async () => (await import('schema-truth/effect')).schemaToEffect,
  typebox: async () => (await import('schema-truth/typebox')).schemaToTypebox,
  arktype: async () => (await import('schema-truth/arktype')).schemaToArktype,
  ajv: async () => (await import('schema-truth/ajv')).schemaToAjv,
  yup: async () => (await import('schema-truth/yup')).schemaToYup,
}

export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause)

const parse = (text: string, format: Format): unknown =>
  format === 'json' ? JSON.parse(text) : load(text)

const isObject = (value: unknown): value is JSONSchema =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads a text as the document it holds, or as why it holds none and where that shows. */
export function read(text: string, format: Format) {
  const refused = (error: string, problems: readonly Problem[] = []) => ({ error, problems })
  try {
    const document = parse(text, format)
    if (!isObject(document)) return refused('A JSON Schema is an object.')
    // The generators would read one as a schema that says nothing, and let any value through.
    if ('openapi' in document || 'swagger' in document) {
      return refused(
        'This is an OpenAPI document. Give one of its schemas, which are JSON Schemas, by itself.',
      )
    }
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
  try {
    const document = parse(text, from)
    return to === 'json'
      ? `${JSON.stringify(document, null, 2)}\n`
      : dump(document, { lineWidth: -1 })
  } catch {
    return text
  }
}

/** Generates a document's module for a library, laid out as the schema-truth command does it. */
export async function generate(document: JSONSchema, library: Library): Promise<Generated> {
  try {
    const [toModule, { format }, estree, typescript] = await Promise.all([
      GENERATORS[library](),
      import('prettier/standalone'),
      import('prettier/plugins/estree'),
      import('prettier/plugins/typescript'),
    ])
    const code = await format(toModule(document), {
      parser: 'typescript',
      plugins: [estree, typescript],
      printWidth: 100,
      singleQuote: true,
      semi: false,
    })
    return { library, code }
  } catch (cause) {
    return { library, error: messageOf(cause) }
  }
}
