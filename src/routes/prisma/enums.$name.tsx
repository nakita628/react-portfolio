import { createFileRoute } from '@tanstack/react-router'

import { EnumView } from '@/features/data/enum-view'

export const Route = createFileRoute('/prisma/enums/$name')({ component: EnumPage })

function EnumPage() {
  const { name } = Route.useParams()
  return <EnumView name={name} />
}
