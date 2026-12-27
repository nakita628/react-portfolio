import type { ReactNode } from 'react'

/** A page of the studio: what it holds, one under the other, in the height the shell leaves it. */
export function Page({ children }: { readonly children: ReactNode }) {
  return <section className="flex min-h-0 flex-1 flex-col">{children}</section>
}
