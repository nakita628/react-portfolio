import { createId } from '@paralleldrive/cuid2'
import cuid from 'cuid'
import { nanoid } from 'nanoid'
import { ulid } from 'ulidx'
import { v4 as uuid4, v7 as uuid7 } from 'uuid'

const GENERATED = /^(?<name>uuid|cuid|nanoid|ulid)\((?<argument>\d*)\)$/u

/**
 * The id Prisma Client makes up for a new row whose `@default(...)` is written this way
 * (`uuid()`, `cuid(2)`, `nanoid(10)`, `ulid()`); null for every other default, which the
 * database holds itself. No client runs here, so the studio asks the libraries one would.
 */
export function generatedId(written: string): string | null {
  const { name, argument } = GENERATED.exec(written)?.groups ?? {}
  switch (name) {
    case 'uuid':
      return argument === '7' ? uuid7() : uuid4()
    case 'cuid':
      return argument === '2' ? createId() : cuid()
    case 'nanoid':
      return argument === undefined || argument === '' ? nanoid() : nanoid(Number(argument))
    case 'ulid':
      return ulid()
    default:
      return null
  }
}
