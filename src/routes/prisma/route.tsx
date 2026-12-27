import { createFileRoute, Outlet } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'

import { Standby } from '@/components/ui/standby'
import { Shell } from '@/features/shell/shell'
import { useReload } from '@/hooks/use-reload'

export const Route = createFileRoute('/prisma')({
  component: () => (
    <Shell>
      <Outlet />
    </Shell>
  ),
  pendingComponent: () => <Standby>Loading Prisma’s engines and SQLite…</Standby>,
  // Without one of its own, an error here (the engines not downloading) takes the whole site's place.
  errorComponent: Failure,
})

function Failure({ error }: ErrorComponentProps) {
  const reload = useReload()
  return <Standby onReload={reload}>The studio could not go on: {String(error)}</Standby>
}
