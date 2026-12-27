import { createRootRoute, Outlet } from '@tanstack/react-router'

import { SiteFrame } from '@/components/ui/site-frame'

export const Route = createRootRoute({
  component: () => (
    <SiteFrame>
      <Outlet />
    </SiteFrame>
  ),
})
