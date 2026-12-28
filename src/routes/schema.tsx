import { createFileRoute } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'

import { Standby } from '@/components/ui/standby'
import { TruthView } from '@/features/truth/truth-view'
import { useReload } from '@/hooks/use-reload'

export const Route = createFileRoute('/schema')({
  component: TruthView,
  pendingComponent: () => <Standby>Loading the editor…</Standby>,
  // Without one of its own, an error here (the editor not downloading) takes the whole site's place.
  errorComponent: Failure,
})

function Failure({ error }: ErrorComponentProps) {
  const reload = useReload()
  return <Standby onReload={reload}>The page could not go on: {String(error)}</Standby>
}
