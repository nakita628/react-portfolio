import type { zodOpenAPIHono } from 'hono-takibi/zod-openapi-hono'

import { loadLayout, messageOf, readObject } from './document'
import { compile } from './typespec'

/** The ways to write an API down that hono-takibi reads. */
export const FORMATS = ['typespec', 'yaml', 'json'] as const

export type Format = (typeof FORMATS)[number]

export type OpenAPI = Parameters<typeof zodOpenAPIHono>[0]

/** Puts a document and its references the way the hono-takibi command does before it generates. */
async function bundle(document: object) {
  const { default: parser } = await import('@apidevtools/swagger-parser')
  type Document = Awaited<ReturnType<typeof parser.bundle>>
  // What a document refers to outside itself is left alone: one from a link is a stranger's, and
  // is not to say what this browser fetches.
  const bundled = await parser.bundle(document as Document, { resolve: { external: false } })
  return bundled as OpenAPI
}

/** Generates the code for a text, laid out as the hono-takibi command does it, or says why there is none. */
export async function generate(text: string, format: Format) {
  try {
    const { document, error, problems } =
      format === 'typespec'
        ? await compile(text)
        : readObject(text, format, 'An OpenAPI document is an object.')
    if (document === undefined) return { error, problems }
    // Generated for, it would come without its schemas, and nothing would say so.
    if ('swagger' in document) {
      return { error: 'This is Swagger 2.0. hono-takibi reads OpenAPI 3.', problems }
    }
    const [bundled, { zodOpenAPIHono }, layOut] = await Promise.all([
      bundle(document),
      import('hono-takibi/zod-openapi-hono'),
      loadLayout(),
    ])
    return { document: bundled, code: await layOut(zodOpenAPIHono(bundled)), error, problems }
  } catch (cause) {
    // The parser names the document by turning it into a string.
    return { error: messageOf(cause).replace('[object Object]', 'This'), problems: [] }
  }
}
