import { createFileRoute } from '@tanstack/react-router'

import { MigrateView } from '@/features/migrate/migrate-view'

export const Route = createFileRoute('/prisma/migrate')({ component: MigrateView })
