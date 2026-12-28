import type { Reading } from './document'
import type { Problem } from './prisma'

/**
 * What a TypeSpec document may import. vite.config.ts takes the list from here, to bundle each for
 * the browser and name it in the page's import map, which is how the compiler finds them.
 */
export const LIBRARIES = [
  '@typespec/compiler',
  '@typespec/http',
  '@typespec/rest',
  '@typespec/openapi',
  '@typespec/openapi3',
  '@typespec/versioning',
  '@typespec/streams',
  '@typespec/events',
  '@typespec/sse',
  '@typespec/json-schema',
  '@typespec/xml',
]

// Where the compiler's host for a browser keeps the document.
const PATH = '/test/main.tsp'

/** The address its text has to have in an editor, which is where the language server looks for it. */
export const TYPESPEC_URI = 'inmemory://test/main.tsp'

// A name that Vite does not follow, for the import map to answer: bundled with the site, what is
// under it would bring a compiler of its own.
const OPENAPI3: string = '@typespec/openapi3'

async function load() {
  const { createBrowserHost, registerMonacoLanguage } = await import('@typespec/playground')
  const host = await createBrowserHost(LIBRARIES)
  const { getOpenAPI3 }: typeof import('@typespec/openapi3') = await import(
    /* @vite-ignore */ OPENAPI3
  )
  await registerMonacoLanguage(host)
  return { host, getOpenAPI3 }
}

let loading: ReturnType<typeof load> | null = null

/** Loads the TypeSpec compiler, and with it the language for the editors. Once: what it registers stays. */
export const loadTypeSpec = () => (loading ??= load())

/** Compiles a document to the OpenAPI it describes, or says why it does not compile. */
export async function compile(text: string): Promise<Reading<object>> {
  const { host, getOpenAPI3 } = await loadTypeSpec()
  await host.writeFile(PATH, text)
  const program = await host.compiler.compile(host, PATH, { noEmit: true })
  const problems: Problem[] = []
  let error: string | null = null
  for (const { target, message, severity } of program.diagnostics) {
    const place = host.compiler.getSourceLocation(target, { locateId: true })
    // What is said of a library, and not of the document, shows at the start of the document.
    const here = place?.file.path === PATH ? place : null
    problems.push({ from: here?.pos ?? 0, to: here?.end ?? 0, message, severity })
    if (severity === 'warning') continue
    const line = here && here.file.getLineAndCharacterOfPosition(here.pos).line + 1
    error ??= line === null ? message : `Line ${line}: ${message}`
  }
  if (error !== null) return { error, problems }
  const [service] = await getOpenAPI3(program)
  const document = service?.versioned === true ? service.versions[0]?.document : service?.document
  if (document === undefined) return { error: 'This TypeSpec describes no API.', problems }
  // As it would be in a file, which is without what is not JSON.
  return { document: JSON.parse(JSON.stringify(document)), error, problems }
}
