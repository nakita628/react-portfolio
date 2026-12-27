import { createFileRoute } from '@tanstack/react-router'

import { Diagram } from '@/features/diagram/diagram'
import { SqlView } from '@/features/sql/sql-view'

export const Route = createFileRoute('/prisma/sql')({
  component: () => <SqlView diagram={(touched) => <Diagram touched={touched} />} />,
})
