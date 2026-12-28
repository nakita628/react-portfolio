import { useDebounced } from 'er-studio-react'
import { useEffect, useState } from 'react'
import type { JSONSchema } from 'schema-truth'

import { FORMATS, rewrite } from '@/lib/document'
import type { Format } from '@/lib/document'
import type { Problem } from '@/lib/prisma'
import { SAMPLE_DOCUMENT, SAMPLE_VALUE } from '@/lib/sample'
import { tryOn } from '@/lib/trial'
import type { Trial } from '@/lib/trial'
import { generate, LIBRARIES, PARTIAL, read } from '@/lib/truth'
import type { Generated, Library } from '@/lib/truth'
import { loadTypes } from '@/lib/types'

const SETTLE_MS = 250

type Source = {
  readonly format: Format
  readonly text: string
  /** What the text describes, or did when it last read: the page shows that while it does not. */
  readonly document: JSONSchema
  /** Why the text does not read, and the places in it that show it, when they are known. */
  readonly error: string | null
  readonly problems: readonly Problem[]
}

/**
 * The schema page: a document as it is typed, the module schema-truth makes of it for the library
 * picked, and what that module, run with the library itself, says of a value.
 */
export function useTruth() {
  const [source, setSource] = useState<Source>(() => ({
    format: 'json',
    text: SAMPLE_DOCUMENT,
    document: {},
    ...read(SAMPLE_DOCUMENT, 'json'),
  }))
  const [library, setLibrary] = useState<Library>('zod')
  const [value, setValue] = useState(SAMPLE_VALUE)
  const [generated, setGenerated] = useState<Generated | null>(null)
  const [trial, setTrial] = useState<Trial | null>(null)
  const document = useDebounced(source.document, SETTLE_MS)
  const settled = useDebounced(value, SETTLE_MS)

  useEffect(() => {
    let current = true
    // The code waits for the library's types, not to be marked wrong for want of them. If they do not
    // load, it is shown without.
    void Promise.all([generate(document, library), loadTypes(library).catch(() => null)]).then(
      ([next]) => {
        if (current) setGenerated(next)
      },
    )
    return () => {
      current = false
    }
  }, [document, library])

  useEffect(() => {
    if (generated === null || 'error' in generated) return
    let current = true
    void tryOn(generated.library, generated.code, settled).then((next) => {
      if (current) setTrial(next)
    })
    return () => {
      current = false
    }
  }, [generated, settled])

  return {
    ...source,
    formats: FORMATS,
    edit: (text: string) => {
      setSource((last) => ({ ...last, text, ...read(text, last.format) }))
    },
    setFormat: (format: Format) => {
      setSource((last) => {
        if (format === last.format) return last
        const text = rewrite(last.text, last.format, format)
        return { ...last, format, text, ...read(text, format) }
      })
    },
    libraries: LIBRARIES,
    library,
    setLibrary,
    partial: PARTIAL.has(library),
    generated,
    value,
    editValue: setValue,
    // With no code there is nothing to try: what the code before it said is no longer an answer.
    trial: generated !== null && 'code' in generated ? trial : null,
  }
}
