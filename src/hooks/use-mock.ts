import { useCallback, useEffect, useRef, useState } from 'react'

import { messageOf } from '@/lib/document'
import { LOCALES, serve } from '@/lib/mock'
import type { MockOptions } from '@/lib/mock'
import type { OpenAPI } from '@/lib/takibi'

type Server = ReturnType<typeof serve>

/** A server that mocks a document, for as long as its caller is on the page, and how it is to answer. */
export function useMock(document: OpenAPI) {
  const [options, setOptions] = useState<MockOptions>({ useExamples: true, locale: 'en' })
  const [start, setStart] = useState<{
    readonly document: OpenAPI
    readonly options: MockOptions
    readonly error: string | null
  } | null>(null)
  const serving = useRef<Server | null>(null)

  useEffect(() => {
    const server = serve(document, options)
    serving.current = server
    let current = true
    const settle = (error: string | null) => {
      if (current) setStart({ document, options, error })
    }
    server.started.then(
      () => {
        settle(null)
      },
      (cause: unknown) => {
        settle(messageOf(cause))
      },
    )
    return () => {
      current = false
      server.stop()
    }
  }, [document, options])

  const starting = start?.document !== document || start.options !== options
  return {
    options,
    setOptions,
    locales: LOCALES,
    starting,
    error: starting ? null : start.error,
    /** `fetch`, with the server where this site is. It stays the same function while the servers change. */
    request: useCallback(
      async (...request: Parameters<Server['fetch']>) =>
        serving.current?.fetch(...request) ?? fetch(...request),
      [],
    ),
  }
}
