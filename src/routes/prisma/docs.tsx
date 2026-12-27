import { createFileRoute } from '@tanstack/react-router'

import { DocsView } from '@/features/docs/docs-view'

export const Route = createFileRoute('/prisma/docs')({ component: DocsView })
