import type { ReactNode } from 'react'

/**
 * One pane of a split page: a line with its name and its controls, and what it holds under that.
 * Between the two goes a `note`, for something to know about all of it. A `quiet` pane is one beside
 * those the page is about, and its line draws less of the eye.
 */
export function Pane({
  title,
  controls,
  note,
  quiet = false,
  children,
}: {
  readonly title: string
  readonly controls?: ReactNode
  readonly note?: ReactNode
  readonly quiet?: boolean
  readonly children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-col bg-(--erk-surface)">
      <div
        className={`flex items-center gap-3 border-b border-(--erk-line) px-4 ${quiet ? 'min-h-8 bg-(--erk-canvas)' : 'min-h-12 py-1'}`}
      >
        <h2
          className={`m-0 shrink-0 ${quiet ? 'text-[12px] font-medium text-(--erk-muted)' : 'text-[15px] font-bold text-(--erk-ink)'}`}
        >
          {title}
        </h2>
        {controls}
      </div>
      {note === undefined ? null : (
        <p className="m-0 border-b border-(--erk-line) bg-(--erk-canvas) px-4 py-2 text-[12.5px] leading-relaxed text-(--erk-muted)">
          {note}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto text-[13px]">{children}</div>
    </section>
  )
}
