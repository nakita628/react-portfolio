import glue from '@prisma/prisma-schema-wasm/src/prisma_schema_build.js?raw'
import parserUrl from '@prisma/prisma-schema-wasm/src/prisma_schema_build_bg.wasm?url'
import * as engine from '@prisma/schema-engine-wasm/schema_engine_bg'
import type { Docs } from 'er-studio-react'
import type { SqlValue } from 'sql.js'

// The package exports its bindings but not the module they bind to, so that is reached by path.
// oxlint-disable-next-line no-restricted-imports -- node_modules is outside src, where no alias reaches
import engineUrl from '../../node_modules/@prisma/schema-engine-wasm/schema_engine_bg.wasm?url'
import type { Database } from './database'
import type { Dmmf } from './dmmf'
import { docsOf } from './docs'
import type { Migration } from './migrate'
import { schemaOf } from './schema'
import type { Schema } from './schema'

/** Something said about a stretch of a text, as offsets into it: by Prisma, about the schema. */
export type Problem = {
  readonly from: number
  readonly to: number
  readonly message: string
  readonly severity: 'error' | 'warning'
}

export type Parsed = {
  /** Null when the text does not parse; `error` then holds Prisma's report. */
  readonly schema: Schema | null
  /** The documentation of the schema, null with it. */
  readonly docs: Docs | null
  readonly provider: string | null
  readonly error: string | null
  readonly problems: readonly Problem[]
}

export type Prisma = Awaited<ReturnType<typeof loadPrisma>>

type Lint = { start: number; end: number; text: string; is_warning: boolean }
type Config = { config: { datasources: { provider: string }[] } }

const FILE = 'schema.prisma'

/**
 * Both modules write their message here when the Rust in them panics, just before the WebAssembly
 * trap, which says nothing itself. They look for the registry on Node's `global`.
 */
const panics: { reject: ((reason: Error) => void) | null } = { reject: null }
const registry = {
  PRISMA_WASM_PANIC_REGISTRY: {
    set_message(message: string) {
      console.error(message)
      panics.reject?.(new Error(message))
    },
  },
}
Object.assign(globalThis, { global: globalThis }, registry)

async function bytesOf(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return new Uint8Array(await response.arrayBuffer())
}

/**
 * Prisma's own schema parser. It is published as a Node build only (CommonJS that reads its
 * module with `fs`), so the glue is evaluated here with a `require` that hands the bytes over.
 */
async function loadParser() {
  const bytes = await bytesOf(parserUrl)
  const module = { exports: {} }
  // oxlint-disable-next-line typescript/no-implied-eval -- the text is the package's own file, bundled at build time: this runs it as the CommonJS module it is
  const evaluate = new Function('module', 'exports', 'require', '__dirname', 'global', glue)
  evaluate(module, module.exports, () => ({ readFileSync: () => bytes }), '', registry)
  return module.exports as typeof import('@prisma/prisma-schema-wasm')
}

/** Prisma's schema engine, the one `prisma migrate` and `prisma db push` run. */
async function loadEngine() {
  const { instance } = await WebAssembly.instantiate(await bytesOf(engineUrl), {
    './schema_engine_bg.js': engine,
  })
  engine.__wbg_set_wasm(instance.exports)
  const start = instance.exports['__wbindgen_start']
  if (typeof start === 'function') start()
}

// How a driver adapter answers the engine: a result that holds a value or an error.
function ok<T>(value: T) {
  return {
    ok: true,
    value,
    map: <U>(fn: (value: T) => U) => ok(fn(value)),
    flatMap: <U>(fn: (value: T) => U) => fn(value),
  }
}

function attempt<T>(run: () => T) {
  try {
    return ok(run())
  } catch (cause) {
    const error = { kind: 'sqlite', extendedCode: 1, message: String(cause) }
    const failure: object = { ok: false, error, map: () => failure, flatMap: () => failure }
    return failure
  }
}

// The column types an adapter names: Int32 is 0, Double 3, Text 7 and Bytes 13.
function columnType(value: SqlValue | undefined) {
  if (typeof value === 'number') return Number.isInteger(value) ? 0 : 3
  return value instanceof Uint8Array ? 13 : 7
}

type Query = { readonly sql: string; readonly args: SqlValue[] }

/** sql.js as a Prisma driver adapter: the calls the engine makes to read and change a database. */
function connectionOf(database: Pick<Database, 'query' | 'run'>, dispose = () => {}) {
  return {
    provider: 'sqlite',
    adapterName: 'sql.js',
    queryRaw: async ({ sql, args }: Query) =>
      attempt(() => {
        const { columns, rows } = database.query(sql, args)
        const columnTypes = columns.map((_, index) =>
          columnType(rows.find((row) => row[index] !== null)?.[index]),
        )
        return { columnNames: columns, columnTypes, rows }
      }),
    executeRaw: async ({ sql, args }: Query) =>
      attempt(() => {
        // The engine asks for a lock on the file; a database in memory has no file to lock.
        if (/^\s*PRAGMA\s+(?:\w+\.)?locking_mode/iu.test(sql)) return 0
        // A migration replayed into the shadow database comes as one statement with nothing to
        // bind, and is the whole of its migration.sql.
        return args.length === 0 ? database.run(sql).changes : database.query(sql, args).changes
      }),
    executeScript: async (script: string) =>
      attempt(() => {
        database.run(script)
      }),
    dispose: async () => attempt(dispose),
  }
}

/**
 * The database as the engine connects to it, and the way to its shadow database: an empty one
 * the engine replays migrations into to see what they make, closed as the engine lets go of it.
 */
function adapterOf(database: Database) {
  const connection = connectionOf(database)
  return {
    provider: 'sqlite',
    adapterName: 'sql.js',
    connect: async () => ok(connection),
    connectToShadowDb: async () =>
      attempt(() => {
        const shadow = database.scratch()
        return connectionOf(shadow, shadow.close)
      }),
  }
}

/** The migrations as the engine reads them off a disk: a directory each, and the lock beside them. */
function directoryOf(migrations: readonly Pick<Migration, 'name' | 'sql'>[]) {
  return {
    baseDir: '/prisma/migrations',
    // Without the lock the engine cannot tell which database the migrations were written for.
    lockfile: { path: 'migration_lock.toml', content: 'provider = "sqlite"\n' },
    shadowDbInitScript: '',
    migrationDirectories: migrations.map(({ name, sql }) => ({
      path: name,
      migrationFile: { path: 'migration.sql', content: { tag: 'ok' as const, value: sql } },
    })),
  }
}

// Nothing of the schema is left out of a command.
const NO_FILTER = { externalTables: [], externalEnums: [] }

/**
 * Asks one thing of a schema engine made for the asking, on the schema `text`. The engine panics
 * on a schema written for another database, so it is only to be asked about SQLite.
 */
async function ask<Answer>(
  text: string,
  database: Database,
  question: (instance: engine.SchemaEngine) => Promise<Answer>,
) {
  const instance = await engine.SchemaEngine.new(
    { datamodels: [[FILE, text]] },
    () => undefined,
    adapterOf(database),
  )
  try {
    return await Promise.race([
      question(instance),
      new Promise<never>((_, reject) => {
        panics.reject = reject
      }),
    ])
  } finally {
    panics.reject = null
    try {
      instance.free()
    } catch {
      // An engine that panicked is still borrowed by the call that did, and cannot be freed.
    }
  }
}

export async function loadPrisma() {
  const [parser] = await Promise.all([loadParser(), loadEngine()])
  const files = (text: string): [string, string][] => [[FILE, text]]

  return {
    /** The schema the text describes, or what is wrong with it. */
    parse(text: string): Parsed {
      const prismaSchema = files(text)
      const lint: Lint[] = JSON.parse(parser.lint(JSON.stringify(prismaSchema)))
      const problems = lint.map((item): Problem => ({
        from: item.start,
        to: item.end,
        message: item.text,
        severity: item.is_warning ? 'warning' : 'error',
      }))
      try {
        const dmmf: Dmmf = JSON.parse(
          parser.get_dmmf(JSON.stringify({ prismaSchema, noColor: true })),
        )
        const { config }: Config = JSON.parse(
          parser.get_config(JSON.stringify({ prismaSchema, ignoreEnvVarErrors: true, env: {} })),
        )
        const provider = config.datasources[0]?.provider ?? null
        return { schema: schemaOf(dmmf), docs: docsOf(dmmf), provider, error: null, problems }
      } catch (cause) {
        // Prisma throws its report as JSON: `{ error_code, message }`.
        const report = cause instanceof Error ? cause.message : String(cause)
        const error = report.startsWith('{') ? String(JSON.parse(report).message) : report
        return { schema: null, docs: null, provider: null, error, problems }
      }
    },

    /** The text as `prisma format` lays it out. */
    format(text: string): string {
      const params = {
        textDocument: { uri: `file:///${FILE}` },
        options: { tabSize: 2, insertSpaces: true },
      }
      const formatted: [string, string][] = JSON.parse(
        parser.format(JSON.stringify(files(text)), JSON.stringify(params)),
      )
      return formatted[0]?.[1] ?? text
    },

    /**
     * The SQL of the next migration, as `prisma migrate dev` would write it: what takes a database
     * the migrations made to the schema. Null when they already make it.
     */
    async migration(text: string, migrations: readonly Migration[], database: Database) {
      const result = await ask(text, database, (instance) =>
        instance.diff({
          from: { tag: 'migrations', ...directoryOf(migrations) },
          to: { tag: 'schemaDatamodel', files: [{ path: FILE, content: text }] },
          script: true,
          exitCode: true,
          filters: NO_FILTER,
        }),
      )
      // 2 says the two differ; 0, that there is nothing to run.
      return result.exitCode === 2 ? result.stdout : null
    },

    /**
     * How the database differs from what its migrations make (its drift), as Prisma sums it up;
     * null when it does not. `prisma migrate dev` looks for this before it writes a migration.
     */
    async drift(text: string, migrations: readonly Migration[], database: Database) {
      const result = await ask(text, database, (instance) =>
        instance.diff({
          from: { tag: 'migrations', ...directoryOf(migrations) },
          to: {
            tag: 'schemaDatasource',
            files: [{ path: FILE, content: text }],
            configDir: '/',
          },
          script: false,
          exitCode: true,
          filters: NO_FILTER,
        }),
      )
      return result.exitCode === 2 ? (result.stdout ?? '').trim() : null
    },
  }
}
