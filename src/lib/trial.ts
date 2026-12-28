import type { ValidateFunction } from 'ajv'
import type { Schema } from 'effect'
import { transform } from 'sucrase'
import type { TSchema } from 'typebox'

import { messageOf } from './document'
import type { Library } from './truth'

/** What a generated schema says of a value: what it reads it as, what is wrong with it, or why it cannot say. */
export type Trial =
  | { readonly output: string }
  | { readonly issues: readonly { readonly place: string; readonly message: string }[] }
  | { readonly error: string }

type Issue = {
  readonly message?: string | undefined
  /** The way to it, as a Standard Schema gives it. */
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined
  /** The way to it as a JSON Pointer, which is what Ajv and TypeBox give. */
  readonly instancePath?: string
}

type Answer = { readonly value?: unknown; readonly issues?: readonly Issue[] | null | undefined }

/** The interface most of the libraries give their schemas (https://standardschema.dev). */
type StandardSchema = {
  readonly '~standard': { readonly validate: (value: unknown) => Answer | Promise<Answer> }
}

type Runtime = {
  /** What a module for the library imports, by the names of the packages it imports it from. */
  readonly packages: Readonly<Record<string, object>>
  /** Asks what the module exports about a value. A method, so that each may name the kind of schema its library makes. */
  ask(exported: unknown, value: unknown): Answer | Promise<Answer>
}

const askStandard = (schema: StandardSchema, value: unknown) => schema['~standard'].validate(value)

// The libraries themselves, each loaded when a schema for it is first tried.
const RUNTIMES: Readonly<Record<Library, () => Promise<Runtime>>> = {
  zod: async () => ({ packages: { zod: await import('zod') }, ask: askStandard }),
  valibot: async () => ({ packages: { valibot: await import('valibot') }, ask: askStandard }),
  effect: async () => {
    const effect = await import('effect')
    return {
      packages: { effect },
      ask: (schema: Schema.Codec<unknown>, value) =>
        askStandard(effect.Schema.toStandardSchemaV1(schema), value),
    }
  },
  typebox: async () => {
    const [typebox, { Errors }] = await Promise.all([import('typebox'), import('typebox/value')])
    return {
      packages: { typebox },
      ask: (schema: TSchema, value) => ({ value, issues: Errors(schema, value) }),
    }
  },
  arktype: async () => ({ packages: { arktype: await import('arktype') }, ask: askStandard }),
  ajv: async () => {
    const [ajv, formats] = await Promise.all([import('ajv'), import('ajv-formats')])
    return {
      packages: { ajv: ajv.default, 'ajv-formats': formats.default },
      ask: (validate: ValidateFunction, value) => {
        validate(value)
        return { value, issues: validate.errors }
      },
    }
  },
  yup: async () => ({ packages: { yup: await import('yup') }, ask: askStandard }),
}

/**
 * A generated module as the body of a function that is handed `packages` and fills `exports`: a
 * page cannot resolve `import … from 'zod'` while it runs. A generated module starts a line with
 * each of its imports and exports, so they are found without a parser. Sucrase could rewrite them
 * too, but would call what is imported through `.call`, which ArkType's `type` does not have.
 */
function bodyOf(code: string) {
  const script = transform(code, { transforms: ['typescript'], disableESTransforms: true }).code
  return script
    .replace(/^import (?:\* as )?([^']+) from ('[^']+')/gmu, 'const $1 = packages[$2]')
    .replace(/^export const ([\w$]+)/gmu, 'const $1 = exports.$1')
}

async function start(library: Library, code: string) {
  const runtime = await RUNTIMES[library]()
  const exports: Record<string, unknown> = {}
  // oxlint-disable-next-line typescript/no-implied-eval -- running the code the page shows is what trying it means; it is made in this tab, from the document typed into it
  new Function('packages', 'exports', bodyOf(code))(runtime.packages, exports)
  // The schema is all a module exports, but for Ajv's, whose validator comes after it.
  const exported = Object.values(exports).at(-1)
  return async (value: unknown) => runtime.ask(exported, value)
}

// The module tried last, kept running while only the value changes.
let started: { readonly code: string; readonly schema: ReturnType<typeof start> } | null = null

/** Where in a value an issue is, as code reaches it: `address.city`, `tags[0]`. */
function placeOf({ path = [], instancePath }: Issue) {
  const keys =
    instancePath === undefined
      ? // Not `map`: ArkType's path is an array of its own class, and mapping an empty one gives [0].
        Array.from(path, (step) => String(typeof step === 'object' ? step.key : step))
      : instancePath
          .split('/')
          .slice(1)
          .map((key) => key.replaceAll('~1', '/').replaceAll('~0', '~'))
  return keys
    .map((key, index) => (/^\d+$/u.test(key) ? `[${key}]` : index === 0 ? key : `.${key}`))
    .join('')
}

/**
 * A value as text: JSON, but for the 64-bit integers it has no way to write. Those stand as code
 * writes them, `12n`: marked on the way in, to be told from the strings when their quotes come off.
 */
const textOf = (value: unknown) =>
  JSON.stringify(value, (_, part) => (typeof part === 'bigint' ? `\0${part}n` : part), 2).replace(
    /"\\u0000(-?\d+n)"/gu,
    '$1',
  )

/** Runs a generated module with the library it is for, and asks its schema about a value written as JSON. */
export async function tryOn(library: Library, code: string, text: string): Promise<Trial> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    return { error: `The value is not JSON: ${messageOf(cause)}` }
  }
  try {
    if (started?.code !== code) started = { code, schema: start(library, code) }
    const answer = await (await started.schema)(value)
    if (!answer.issues?.length) return { output: textOf(answer.value) }
    return {
      issues: answer.issues.map((issue) => ({
        place: placeOf(issue),
        message: issue.message ?? 'Invalid value',
      })),
    }
  } catch (cause) {
    return { error: `The generated schema does not run: ${messageOf(cause)}` }
  }
}
