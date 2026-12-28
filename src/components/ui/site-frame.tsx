import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

/** The frame around every page of the site: the links to its pages, and the page under them. */
export function SiteFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <nav className="flex gap-4 px-8 py-4">
        <Link className="underline" to="/">
          hello
        </Link>
        <Link className="underline" to="/about">
          about
        </Link>
        <Link className="underline" to="/prisma">
          prisma
        </Link>
        <Link className="underline" to="/schema">
          schema
        </Link>
      </nav>
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  )
}
