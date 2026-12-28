import type { ReactNode } from 'react'
import { LuInfo, LuTriangleAlert } from 'react-icons/lu'

const TONES = {
  info: {
    icon: LuInfo,
    box: 'border-(--erk-accent)/25 bg-(--erk-accent-soft)',
    mark: 'text-(--erk-accent-text)',
  },
  warn: {
    icon: LuTriangleAlert,
    box: 'border-(--erk-warn)/40 bg-(--erk-kind-filter-soft)',
    mark: 'text-(--erk-warn)',
  },
  danger: {
    icon: LuTriangleAlert,
    box: 'border-(--erk-danger)/40 bg-(--erk-kind-write-soft)',
    mark: 'text-(--erk-danger)',
  },
} as const

/**
 * Something to know set apart from what it is about: a word of background (`info`), what stands
 * in the way (`warn`), or what went wrong (`danger`).
 */
export function Notice({
  tone,
  title,
  children,
}: {
  readonly tone: keyof typeof TONES
  readonly title?: string
  readonly children: ReactNode
}) {
  const { icon: Icon, box, mark } = TONES[tone]
  return (
    <div
      role={tone === 'info' ? 'note' : 'alert'}
      className={`flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed text-(--erk-ink) ${box}`}
    >
      <Icon size={16} className={`mt-0.5 shrink-0 ${mark}`} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {title === undefined ? null : <strong className="font-semibold">{title}</strong>}
        {children}
      </div>
    </div>
  )
}
