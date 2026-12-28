import { copyText, useDebounced } from 'er-studio-react'
import { useEffect, useState } from 'react'

import { messageOf, rewrite } from '@/lib/document'
import type { Format as Notation } from '@/lib/document'
import type { Problem } from '@/lib/prisma'
import { SAMPLE_OPENAPI, SAMPLE_TYPESPEC } from '@/lib/sample'
import { addressOf, open, pack } from '@/lib/share'
import type { Opened, Share } from '@/lib/share'
import { FORMATS, generate } from '@/lib/takibi'
import type { Format, OpenAPI } from '@/lib/takibi'
import { loadTypes } from '@/lib/types'
import { loadTypeSpec, TYPESPEC_URI } from '@/lib/typespec'

const SETTLE_MS = 250

// Past this, a link may be cut off where it is pasted: a chat message holds a few thousand characters.
const LONG = 2000

const VIEWS = ['code', 'mock'] as const

type View = (typeof VIEWS)[number]

/** The two documents of the page, one in TypeSpec and one in OpenAPI, and the format of the one shown. */
type Source = {
  readonly format: Format
  readonly typespec: string
  readonly openapi: { readonly format: Notation; readonly text: string }
}

type Result = {
  readonly format: Format | null
  /** What the text describes, or did when it last read, and the code for that. */
  readonly document: OpenAPI | null
  readonly code: string | null
  /** Why the text does not read, and the places in it that show it. */
  readonly error: string | null
  readonly problems: readonly Problem[]
}

const NO_PROBLEMS: readonly Problem[] = []

const textOf = ({ format, typespec, openapi }: Source) =>
  format === 'typespec' ? typespec : openapi.text

const withText = (source: Source, format: Format, text: string): Source =>
  format === 'typespec'
    ? { ...source, format, typespec: text }
    : { ...source, format, openapi: { format, text } }

/**
 * The hono-takibi page: an API as it is typed, or as a link brought it, and the code hono-takibi
 * writes for it. `share` is what the link to the page carries, and `onOpen` goes to another one.
 */
export function useTakibi({ z, url }: Share, onOpen: (share: Share) => void) {
  const [source, setSource] = useState<Source>({
    format: 'typespec',
    typespec: SAMPLE_TYPESPEC,
    openapi: { format: 'yaml', text: SAMPLE_OPENAPI },
  })
  const [result, setResult] = useState<Result>({
    format: null,
    document: null,
    code: null,
    error: null,
    problems: NO_PROBLEMS,
  })
  const [view, setView] = useState<View>('code')
  const [typespec, setTypespec] = useState(false)
  // An address asked for again is read again, as what is there may have changed.
  const [attempt, setAttempt] = useState(0)
  const [arrival, setArrival] = useState<{
    readonly of: string
    readonly opened: Opened | null
  } | null>(null)
  const [notice, setNotice] = useState<{ readonly of: string; readonly text: string } | null>(null)
  const settled = useDebounced(source, SETTLE_MS)

  const { format } = source
  const text = textOf(source)
  const asked = `${attempt} ${z ?? ''} ${url ?? ''}`
  const opening = (z ?? url) !== undefined && arrival?.of !== asked

  useEffect(() => {
    if (z === undefined && url === undefined) return
    let current = true
    open({ z, url }).then(
      (opened) => {
        if (!current) return
        setArrival({ of: asked, opened })
        if (opened !== null) setSource((last) => withText(last, opened.format, opened.text))
      },
      (cause: unknown) => {
        if (!current) return
        setArrival({ of: asked, opened: null })
        setNotice({ of: asked, text: messageOf(cause) })
      },
    )
    return () => {
      current = false
    }
  }, [z, url, asked])

  useEffect(() => {
    if (format !== 'typespec') return
    // When it does not load, what compiles the document says so.
    void loadTypeSpec().then(
      () => {
        setTypespec(true)
      },
      () => {},
    )
  }, [format])

  useEffect(() => {
    // Not the sample while a link's document is on its way, nor a text that is still being typed.
    if (opening || settled !== source) return
    let current = true
    const { format: written } = settled
    // The code waits for the types it is inferred with, as on the schema page.
    void Promise.all([
      generate(textOf(settled), written),
      loadTypes('zod').catch(() => null),
      loadTypes('hono').catch(() => null),
    ]).then(([next]) => {
      if (current) setResult((last) => ({ ...last, ...next, format: written }))
    })
    return () => {
      current = false
    }
  }, [opening, settled, source])

  const change = (next: (last: Source) => Source) => {
    setSource(next)
    // Whoever goes on with the document has read what there was to say of its link.
    setNotice(null)
  }

  return {
    ...result,
    // Those of a document in another format are of another text.
    problems: result.format === format ? result.problems : NO_PROBLEMS,
    formats: FORMATS,
    format,
    setFormat: (next: Format) => {
      change((last) =>
        next === 'typespec'
          ? { ...last, format: next }
          : withText(last, next, rewrite(last.openapi.text, last.openapi.format, next)),
      )
    },
    text,
    edit: (typed: string) => {
      change((last) => withText(last, last.format, typed))
    },
    /** What tells the text from the page's others in its editor. */
    path: format === 'typespec' ? TYPESPEC_URI : 'openapi',
    /** Whether the editor can be there: the language of TypeSpec has to be before a text in it is. */
    ready: format !== 'typespec' || typespec,
    views: VIEWS,
    view,
    setView,
    /** Whether the document of a link is on its way. */
    opening,
    /** What there is to say of a link: why its document did not open, or that one to the document is long. */
    notice: notice?.of === asked ? notice.text : null,
    open: (address: string) => {
      if (address === url) setAttempt((last) => last + 1)
      else onOpen({ url: address })
    },
    /** Copies a link to the document: to where it was opened from, for as long as it is as it was there. */
    share: async () => {
      const opened = arrival?.opened
      const same = opened?.url !== undefined && opened.format === format && opened.text === text
      const link = addressOf(same ? { url: opened.url } : { z: await pack(format, text) })
      copyText(link, 'Link')
      const long = `At ${link.length.toLocaleString('en-US')} characters, the link may be cut off where you paste it. For a short one, open the document from the web by its URL.`
      setNotice(link.length > LONG ? { of: asked, text: long } : null)
    },
  }
}
