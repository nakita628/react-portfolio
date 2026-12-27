import { useLocation, useNavigate } from '@tanstack/react-router'
import { DocsView as DocsPage } from 'er-studio-react'

import { useStudio } from '@/hooks/use-studio'

/** The docs of the last schema that parsed, drawn by er-studio-react as hekireki's Studio draws them. */
export function DocsView() {
  const hash = useLocation({ select: (location) => location.hash })
  const navigate = useNavigate()
  const { docs } = useStudio()
  return (
    // The docs link to their sections as `#model-User`, and this site keeps its routes in the
    // URL's hash, where such a link would be read as a route. So the click is taken here, and the
    // section goes after the route (`#/prisma/docs#model-User`), which is also a link to keep.
    <div
      className="flex min-h-0 flex-1"
      onClick={(event) => {
        const link = event.target instanceof Element ? event.target.closest('a') : null
        const href = link?.getAttribute('href')
        if (href?.startsWith('#') !== true) return
        event.preventDefault()
        void navigate({ to: '/prisma/docs', hash: href.slice(1) })
      }}
    >
      <DocsPage docs={docs} hash={hash} />
    </div>
  )
}
