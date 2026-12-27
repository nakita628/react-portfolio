import { createFileRoute } from '@tanstack/react-router'

import { ModelView } from '@/features/data/model-view'

export const Route = createFileRoute('/prisma/models/$name')({ component: ModelPage })

function ModelPage() {
  const { name } = Route.useParams()
  return <ModelView name={name} />
}
