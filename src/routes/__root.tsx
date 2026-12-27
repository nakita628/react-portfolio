import { createRootRoute, Link, Outlet } from '@tanstack/react-router'

export const Route = createRootRoute({
  component: () => (
    <div className="p-8">
      <nav className="flex gap-4">
        <Link className="underline" to="/">
          hello
        </Link>
        <Link className="underline" to="/about">
          about
        </Link>
      </nav>
      <Outlet />
    </div>
  ),
})
