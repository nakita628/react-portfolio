import type { ReactNode } from 'react'
import { LuChevronRight, LuFileCode } from 'react-icons/lu'

/**
 * A file of SQL as a card that folds: its path and a word on where it stands, and under them
 * what the page has to show of it. It is open or shut as `open` says until its summary is pressed.
 */
export function SqlFile({
  path,
  meta,
  open,
  children,
}: {
  readonly path: string
  readonly meta: ReactNode
  readonly open: boolean
  readonly children: ReactNode
}) {
  return (
    <details
      open={open}
      className="group overflow-hidden rounded-xl border border-(--erk-line) bg-(--erk-surface)"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2.5 select-none hover:bg-(--erk-surface2) [&::-webkit-details-marker]:hidden">
        <LuChevronRight
          size={15}
          className="shrink-0 text-(--erk-faint) transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <LuFileCode size={15} className="shrink-0 text-(--erk-accent-text)" aria-hidden="true" />
        <span className="min-w-0 font-(family-name:--erk-font-mono) text-[13px] font-semibold break-all text-(--erk-ink)">
          {path}
        </span>
        <span className="ml-auto flex items-center gap-2 text-[12.5px] text-(--erk-muted)">
          {meta}
        </span>
      </summary>
      <div className="border-t border-(--erk-line)">{children}</div>
    </details>
  )
}
