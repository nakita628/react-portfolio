import type { JSONSchema } from 'schema-truth'

import { loadLayout, messageOf, readObject } from './document'
import type { Format, Reading } from './document'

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

/** Reads a text as the document it holds, or as why it holds none and where that shows. */
export function read(text: string, format: Format): Reading<JSONSchema> {
  const reading = readObject<JSONSchema>(text, format, 'A JSON Schema is an object.')
  // The generators would read one as a schema that says nothing, and let any value through.
  if (reading.document && ('openapi' in reading.document || 'swagger' in reading.document)) {
    return {
      error:
        'This is an OpenAPI document. Give one of its schemas, which are JSON Schemas, by itself.',
      problems: [],
    }
  }
  return reading
}

/** Generates a document's module for a library, laid out as the schema-truth command does it. */
export async function generate(document: JSONSchema, library: Library): Promise<Generated> {
  try {
    const [toModule, layOut] = await Promise.all([GENERATORS[library](), loadLayout()])
    return { library, code: await layOut(toModule(document)) }
  } catch (cause) {
    return { library, error: messageOf(cause) }
  }
}
