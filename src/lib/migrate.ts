import { readingsOf } from './reading'
import type { Change } from './reading'

// What `prisma migrate dev` keeps of a change to the schema. The migrations are run by the
// studio, and their SQL is written by Prisma's engine.

/** A migration as Prisma Migrate keeps one, `<name>/migration.sql`, and when it last ran here. */
export type Migration = {
  /** Its directory: `<UTC timestamp>_<what it does>`. */
  readonly name: string
  /** Its migration.sql. */
  readonly sql: string
  readonly appliedAt: number
}

/** The verb a migration is named with for each kind of change, and whether its columns follow. */
const VERBS: Partial<Record<Change['kind'], readonly [verb: string, columns: boolean]>> = {
  'create-table': ['create', false],
  'new-table': ['alter', false],
  'drop-table': ['drop', false],
  'add-column': ['add', true],
  'drop-column': ['remove', true],
}

/** The same for what is changed about an index, which names a migration that changes nothing else. */
const INDEX_VERBS: typeof VERBS = {
  unique: ['unique', true],
  index: ['index', true],
  'drop-index': ['drop', false],
}

/** The same for what is changed of the rows, which names a migration that changes no table. */
const ROW_VERBS: typeof VERBS = {
  'update-rows': ['update', true],
  'delete-rows': ['delete', false],
}

/** What a change is called in the name of a migration; none for a change that names none. */
function calledBy({ kind, table, target, columns, lent }: Change, verbs: typeof VERBS): string[] {
  // A table made to take the rows of another that is dropped is that one under another name.
  if (kind === 'create-table' && target !== null && !lent) return ['rename', target, 'to', table]
  const [verb, named] = verbs[kind] ?? []
  return verb === undefined ? [] : [verb, table, ...(named === true ? columns : [])]
}

/**
 * A name for a migration, as one would pass to `prisma migrate dev --name`: after a table it
 * gives another name while keeping its rows (`rename_user_to_member`), else after the first
 * thing it changes of a table (`create_comment`, `add_user_bio`, `alter_post`), else after the
 * first thing it changes of an index (`unique_post_title`), else after the first thing it changes
 * of the rows (`update_user_role`).
 */
export function slugOf(script: string) {
  const changes = readingsOf([script])
    .flat()
    .map(({ change }) => change)
  const renamed = changes.filter(
    ({ kind, target, lent }) => kind === 'create-table' && target !== null && !lent,
  )
  const called = [
    ...renamed.map((change) => calledBy(change, VERBS)),
    ...changes.map((change) => calledBy(change, VERBS)),
    ...changes.map((change) => calledBy(change, INDEX_VERBS)),
    ...changes.map((change) => calledBy(change, ROW_VERBS)),
  ].find((words) => words.length > 0)
  return called === undefined
    ? 'migration'
    : called
        .join('_')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/gu, '_')
        .replaceAll(/^_+|_+$/gu, '')
}

/**
 * The directory Prisma Migrate would keep a migration made at `at` in: `<UTC timestamp>_<slug>`.
 * The directories are run in the order of their names, so one made in the same second as `last`
 * is named a second later.
 */
export function migrationName(at: number, slug: string, last: string | undefined): string {
  const stamp = new Date(at).toISOString().replaceAll(/\D/gu, '').slice(0, 14)
  return last !== undefined && stamp <= last.slice(0, 14)
    ? migrationName(at + 1000, slug, last)
    : `${stamp}_${slug}`
}
