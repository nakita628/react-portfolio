import type { ReactNode } from 'react'

/** The one line a page of the site says. */
export function Title({ children }: { readonly children: ReactNode }) {
  return <h1 className="p-8 text-4xl font-bold">{children}</h1>
}
