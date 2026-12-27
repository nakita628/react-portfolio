import type { ReactNode } from 'react'

/**
 * What stands where the studio would be while there is none: a line that says why, and, when
 * there is a way to load the page again, the button for it.
 */
export function Standby({
  onReload,
  children,
}: {
  readonly onReload?: () => void
  readonly children: ReactNode
}) {
  return (
    <div className="p-8">
      <p>{children}</p>
      {onReload === undefined ? null : (
        <button type="button" className="mt-2 cursor-pointer underline" onClick={onReload}>
          Reload
        </button>
      )}
    </div>
  )
}
