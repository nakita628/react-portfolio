import { createFileRoute } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'

import { Standby } from '@/components/ui/standby'
import { TakibiView } from '@/features/takibi/takibi-view'
import { useReload } from '@/hooks/use-reload'
import type { Share } from '@/lib/share'

const textOf = (value: unknown) => (typeof value === 'string' ? value : undefined)

export const Route = createFileRoute('/hono-takibi')({
  // What a link to a document carries: see src/lib/share.ts.
  validateSearch: ({ z, url }): Share => ({ z: textOf(z), url: textOf(url) }),
  component: TakibiPage,
  pendingComponent: () => <Standby>Loading the editor…</Standby>,
  // Without one of its own, an error here (the editor not downloading) takes the whole site's place.
  errorComponent: Failure,
})

function TakibiPage() {
  const share = Route.useSearch()
  const navigate = Route.useNavigate()
  return <TakibiView share={share} onOpen={(search) => void navigate({ search })} />
}

function Failure({ error }: ErrorComponentProps) {
  const reload = useReload()
  return <Standby onReload={reload}>The page could not go on: {String(error)}</Standby>
}
