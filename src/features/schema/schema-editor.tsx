import { useSchemaEditor } from '@/hooks/use-schema-editor'
import type { Problem } from '@/lib/prisma'

/** The Prisma schema as text to edit, with what Prisma says about it underlined in place. */
export function SchemaEditor(props: {
  readonly value: string
  readonly problems: readonly Problem[]
  readonly onChange: (text: string) => void
}) {
  const parent = useSchemaEditor(props)
  return <div ref={parent} className="h-full min-h-0 overflow-hidden" />
}
