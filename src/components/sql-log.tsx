import { Button } from '@heroui/react'
import { CODE } from 'er-studio-react'
import type { ComponentProps } from 'react'
import { LuChevronRight, LuLanguages, LuSquareTerminal } from 'react-icons/lu'

import { Section } from '@/components/ui/section'
import type { Language, Messages } from '@/lib/messages'

import { Readings } from './readings'

type Statements = ComponentProps<typeof Readings>['statements']

/**
 * The SQL under a model's grid, at the foot of its page: the statements each change to the rows
 * ran, the last one first, and the statement that reads the rows shown, all read out as the
 * Migrate page reads a migration. Folded, it is one line: the statement the page ran last.
 */
export function SqlLog({
  t,
  language,
  switchLanguage,
  shown,
  setShown,
  latest,
  read,
  written,
}: {
  readonly t: Messages
  readonly language: Language
  readonly switchLanguage: () => void
  readonly shown: boolean
  readonly setShown: (shown: boolean) => void
  readonly latest: string
  readonly read: Statements
  readonly written: Statements
}) {
  return (
    <details
      open={shown}
      onToggle={(event) => {
        setShown(event.currentTarget.open)
      }}
      lang={language}
      className="group shrink-0 border-t border-(--erk-line-strong) bg-(--erk-surface)"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2 text-[13px] select-none hover:bg-(--erk-surface2) [&::-webkit-details-marker]:hidden">
        <LuChevronRight
          size={15}
          className="shrink-0 text-(--erk-faint) transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <LuSquareTerminal
          size={15}
          className="shrink-0 text-(--erk-accent-text)"
          aria-hidden="true"
        />
        <span className="shrink-0 font-semibold text-(--erk-ink)">{t.sqlTitle}</span>
        <code className={`min-w-0 flex-1 truncate text-(--erk-muted) group-open:hidden ${CODE}`}>
          {latest}
        </code>
      </summary>
      {shown ? (
        <div className="flex max-h-[min(44vh,30rem)] flex-col gap-6 overflow-y-auto border-t border-(--erk-line) bg-(--erk-canvas) px-4 pt-4 pb-6 sm:px-6">
          <Section title={t.writtenTitle} description={t.writtenDescription}>
            {written.length === 0 ? (
              <p className="m-0 rounded-xl border border-dashed border-(--erk-line-strong) px-4 py-3 text-[13px] leading-relaxed text-(--erk-muted)">
                {t.writtenEmpty}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-(--erk-line) bg-(--erk-surface)">
                <Readings statements={written} t={t} newestFirst />
              </div>
            )}
          </Section>
          <Section title={t.readTitle} description={t.readDescription}>
            <div className="overflow-hidden rounded-xl border border-(--erk-line) bg-(--erk-surface)">
              <Readings statements={read} t={t} />
            </div>
          </Section>
          <Button className="self-start" variant="ghost" size="sm" onPress={switchLanguage}>
            <LuLanguages size={14} />
            {t.switchLanguage}
          </Button>
        </div>
      ) : null}
    </details>
  )
}
