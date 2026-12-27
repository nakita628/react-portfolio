import { PAGE_TITLE } from 'er-studio-react'
import type { ReactNode } from 'react'

/** The bar at the top of a page of the studio: its title, then what the page puts beside it. */
export function PageHeader({
  title,
  children,
}: {
  readonly title: string
  readonly children?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-(--erk-line) bg-(--erk-surface) px-6 py-3">
      <h1 className={`${PAGE_TITLE} shrink-0`}>{title}</h1>
      {children}
    </header>
  )
}
