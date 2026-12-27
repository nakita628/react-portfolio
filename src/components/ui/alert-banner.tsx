import type { ReactNode } from 'react'

/** A line across a page that says what stands in the way. */
export function AlertBanner({ children }: { readonly children: ReactNode }) {
  return (
    <p
      role="alert"
      className="m-0 border-b border-(--erk-line) px-6 py-2 text-[13px] whitespace-pre-wrap text-(--erk-danger)"
    >
      {children}
    </p>
  )
}
