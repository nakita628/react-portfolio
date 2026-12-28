import { Link } from '@tanstack/react-router'
import type { LinkRenderer } from 'er-studio-react'

/** The pages er-studio-react's parts link to by id, and the route each one is. */
const PAGES = {
  schema: '/prisma',
  migrate: '/prisma/migrate',
  sql: '/prisma/sql',
  docs: '/prisma/docs',
} as const

/** The link er-studio-react's parts draw, as a route of this studio. */
export const studioLink: LinkRenderer = ({ target, children, ...rest }) => {
  if (target.kind === 'model') {
    return (
      <Link to="/prisma/models/$name" params={{ name: target.name }} {...rest}>
        {children}
      </Link>
    )
  }
  if (target.kind === 'enum') {
    return (
      <Link to="/prisma/enums/$name" params={{ name: target.name }} {...rest}>
        {children}
      </Link>
    )
  }
  const page = Object.entries(PAGES).find(([id]) => id === target.id)?.[1] ?? PAGES.schema
  return (
    <Link to={page} hash={target.hash} {...rest}>
      {children}
    </Link>
  )
}
