import type { ReactNode } from 'react'

/** A part of a page that reads top to bottom: its heading, a word on what it holds, and that. */
export function Section({
  title,
  description,
  children,
}: {
  readonly title: string
  readonly description: ReactNode
  readonly children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="m-0 text-[16px] font-bold tracking-tight text-(--erk-ink)">{title}</h2>
        <p className="m-0 mt-1 text-[13px] leading-relaxed text-(--erk-muted)">{description}</p>
      </div>
      {children}
    </section>
  )
}
