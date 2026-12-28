import { FORMATS } from './takibi'
import type { Format } from './takibi'

/** What a link to the playground carries: a document, packed into it (`z`), or the address of one. */
export type Share = { readonly z?: string; readonly url?: string }

/** The document a link carried, and its address if it has one. */
export type Opened = { readonly format: Format; readonly text: string; readonly url?: string }

const through = (data: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Response(new Blob([data]).stream().pipeThrough(stream))

/** Packs a document for a link: the name of its format, a dot, and its text, deflated and in the Base64 of URLs. */
export async function pack(format: Format, text: string) {
  const deflated = await through(text, new CompressionStream('deflate-raw')).arrayBuffer()
  const bytes = Array.from(new Uint8Array(deflated), (byte) => String.fromCodePoint(byte))
  const base64 = btoa(bytes.join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  return `${format}.${base64}`
}

async function unpack(z: string): Promise<Opened> {
  const dot = z.indexOf('.')
  const format = FORMATS.find((name) => name === z.slice(0, dot))
  try {
    if (format === undefined) throw new Error(`No format is named ${z.slice(0, dot)}`)
    const base64 = z
      .slice(dot + 1)
      .replaceAll('-', '+')
      .replaceAll('_', '/')
    const deflated = Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0))
    const text = await through(deflated, new DecompressionStream('deflate-raw')).text()
    return { format, text }
  } catch (cause) {
    throw new Error('This link was cut short or changed: no document can be read from it.', {
      cause,
    })
  }
}

/** The format of a file by its name, or by its text when the name does not tell: only JSON starts with a brace. */
function formatOf(name: string, text: string): Format {
  if (/\.tsp$/iu.test(name)) return 'typespec'
  if (/\.ya?ml$/iu.test(name)) return 'yaml'
  return /\.json$/iu.test(name) || text.trimStart().startsWith('{') ? 'json' : 'yaml'
}

async function download(address: string): Promise<Opened> {
  const url = URL.parse(address)
  if (url === null || !/^https?:$/u.test(url.protocol)) {
    throw new Error(`Cannot load ${address}: it is not the address of a web page.`)
  }
  // The page GitHub shows a file on cannot be read from another site. The file itself can.
  const file = /^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/u.exec(url.pathname)
  const source =
    url.hostname === 'github.com' && file !== null
      ? `https://raw.githubusercontent.com/${file[1]}/${file[2]}`
      : url
  const response = await fetch(source, { credentials: 'omit' }).catch((cause: unknown) => {
    throw new Error(
      `Cannot load ${url.href}: its site did not answer, or lets no other site read it.`,
      { cause },
    )
  })
  if (!response.ok) throw new Error(`Cannot load ${url.href}: HTTP ${response.status}`)
  const text = await response.text()
  return { format: formatOf(url.pathname, text), text, url: url.href }
}

/** Reads the document a link carries, or rejects with what to say of one that cannot be read. */
export async function open({ z, url }: Share) {
  if (z !== undefined) return unpack(z)
  return url === undefined ? null : download(url)
}

/** The address of the page the browser is on, with what a link carries in the place of what it carries now. */
export function addressOf(share: Share) {
  const { origin, pathname, hash } = window.location
  return `${origin}${pathname}${hash.split('?')[0]}?${new URLSearchParams(share)}`
}
