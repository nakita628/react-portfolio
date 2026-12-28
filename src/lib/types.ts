import { typescriptDefaults } from 'monaco-editor/languages/features/typescript/register.js'

import type { Library } from './truth'

// The type declarations of each library, put together by the `types` plugin of vite.config.ts. Those
// of `hono` are of all that code for @hono/zod-openapi needs, but for Zod.
const TYPES: Readonly<Record<Library | 'hono', () => Promise<typeof import('types:*')>>> = {
  zod: () => import('types:zod'),
  valibot: () => import('types:valibot'),
  effect: () => import('types:effect'),
  typebox: () => import('types:typebox'),
  arktype: () => import('types:arktype'),
  ajv: () => import('types:ajv'),
  yup: () => import('types:yup'),
  hono: () => import('types:hono'),
}

/** Gives Monaco a library's type declarations, for it to infer the types of code that imports it. */
export async function loadTypes(library: keyof typeof TYPES) {
  const { default: files } = await TYPES[library]()
  for (const [path, text] of Object.entries(files)) {
    // A file that Monaco has already changes nothing.
    typescriptDefaults.addExtraLib(text, `file:///node_modules/${path}`)
  }
}
