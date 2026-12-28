import MockWorker from './mock-worker?worker'
import type { Answer, Question } from './mock-worker'
import type { OpenAPI } from './takibi'

/** The languages the server makes values up in: those the worker has faker's words for. */
export const LOCALES = ['en', 'ja'] as const

/** How the server is to answer, as hono-takibi's `mock` options put it. */
export type MockOptions = {
  /** Whether with the examples of the responses, or `all` with those of their schemas too, where there are any. */
  readonly useExamples: boolean | 'all'
  readonly locale: (typeof LOCALES)[number]
  /** With a seed, the values it makes up are the same each time. */
  readonly seed?: number | undefined
  readonly delay?: number | undefined
  readonly arrayMin?: number | undefined
  readonly arrayMax?: number | undefined
}

/**
 * Starts the server hono-takibi mocks a document with, in a worker of its own. A document can bring
 * code (`x-transform`, `x-refine` and the like are written into the server as they stand), and one
 * from a link is a stranger's: there it reaches neither the page nor what the site has stored.
 */
export function serve(document: OpenAPI, options: MockOptions) {
  const worker = new MockWorker()
  const over = new AbortController()
  worker.addEventListener('error', () => {
    over.abort(new Error('The worker of the mock server did not load.'))
  })

  const ask = async (question: Question, signal: AbortSignal) =>
    new Promise<Answer>((resolve, reject) => {
      const { port1, port2 } = new MessageChannel()
      const drop = () => {
        reject(signal.reason)
      }
      if (signal.aborted) drop()
      signal.addEventListener('abort', drop)
      port1.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
        port1.close()
        if (data.error === undefined) resolve(data)
        else reject(new Error(data.error))
      })
      port1.start()
      worker.postMessage(question, [port2])
    })

  const started = import('hono-takibi/mock').then(async ({ makeMock }) =>
    ask({ code: makeMock(document, '', options) }, over.signal),
  )

  return {
    started,
    /** Has a request answered: by the server when it is to this site, which stands for it, or else by whom it is to. */
    async fetch(input: string | URL | Request, init?: RequestInit) {
      const request = new Request(input, init)
      if (new URL(request.url).origin !== window.location.origin) return fetch(request)
      await started
      const { url, method, signal } = request
      const bodiless = method === 'GET' || method === 'HEAD'
      const { status, headers, body } = await ask(
        {
          url,
          method,
          headers: [...request.headers],
          body: bodiless ? null : await request.arrayBuffer(),
        },
        AbortSignal.any([signal, over.signal]),
      )
      return new Response(body, { status, headers: [...(headers ?? [])] })
    },
    stop() {
      over.abort(new Error('The document has changed since.'))
      worker.terminate()
    },
  }
}
