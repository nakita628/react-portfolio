import { createFileRoute } from '@tanstack/react-router'

import { Diagram } from '@/features/diagram/diagram'
import { SchemaView } from '@/features/schema/schema-view'

export const Route = createFileRoute('/prisma/')({
  component: () => <SchemaView diagram={<Diagram />} />,
})
