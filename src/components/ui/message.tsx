import type { ReactNode } from 'react'

const TONES = {
  plain: '',
  muted: 'text-(--erk-muted)',
  danger: 'text-(--erk-danger)',
} as const

/** A few words where a page's content would be: that there is none yet, or why there is none. */
export function Message({
  tone = 'plain',
  children,
}: {
  readonly tone?: keyof typeof TONES
  readonly children: ReactNode
}) {
  return <p className={`m-0 p-6 whitespace-pre-wrap ${TONES[tone]}`}>{children}</p>
}
