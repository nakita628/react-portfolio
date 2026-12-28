import * as english from '@faker-js/faker/locale/en'
import * as japanese from '@faker-js/faker/locale/ja'
import * as zodOpenAPI from '@hono/zod-openapi'
import * as cookie from 'hono/cookie'
import * as httpException from 'hono/http-exception'
import { transform } from 'sucrase'

// All that a server hono-takibi writes imports.
const PACKAGES: Readonly<Record<string, object>> = {
  '@faker-js/faker/locale/en': english,
  '@faker-js/faker/locale/ja': japanese,
  '@hono/zod-openapi': zodOpenAPI,
  'hono/cookie': cookie,
  'hono/http-exception': httpException,
}

type App = { readonly fetch: (request: Request) => Response | Promise<Response> }

/** What the page asks: to start a server, given its module, or to have a request answered. */
export type Question =
  | { readonly code: string }
  | {
      readonly url: string
      readonly method: string
      readonly headers: readonly [string, string][]
      readonly body: ArrayBuffer | null
    }

/** What it is told: that the server started, what it answered, or what went wrong. */
export type Answer = {
  readonly error?: string
  readonly status?: number
  readonly headers?: readonly [string, string][]
  readonly body?: ArrayBuffer | null
}

let app: App | undefined

function start(code: string) {
  const exports: { default?: App } = {}
  const script = transform(code, {
    transforms: ['typescript', 'imports'],
    disableESTransforms: true,
  }).code
  // oxlint-disable-next-line typescript/no-implied-eval -- running the server is what this worker is for, and why there is one: see src/lib/mock.ts
  new Function('require', 'exports', script)((name: string) => PACKAGES[name], exports)
  app = exports.default
  return {}
}

async function answer({ url, ...request }: Exclude<Question, { code: string }>) {
  const response = await app?.fetch(new Request(url, { ...request, headers: [...request.headers] }))
  if (response === undefined) return { error: 'The server has not started.' }
  const body = await response.arrayBuffer()
  return {
    status: response.status,
    headers: [...response.headers],
    // A 204 is not to have even an empty one.
    body: body.byteLength === 0 ? null : body,
  }
}

self.onmessage = async ({ data, ports }: MessageEvent<Question>) => {
  const reply = async (): Promise<Answer> => ('code' in data ? start(data.code) : answer(data))
  ports[0]?.postMessage(await reply().catch((cause: unknown) => ({ error: String(cause) })))
}
