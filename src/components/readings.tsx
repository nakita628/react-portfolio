import { CODE, CodeBlock } from 'er-studio-react'
import { Fragment } from 'react'
import {
  LuChevronRight,
  LuCircleCheck,
  LuCircleX,
  LuPencilLine,
  LuTriangleAlert,
} from 'react-icons/lu'

import { Notice } from '@/components/ui/notice'
import { Prose } from '@/components/ui/prose'
import type { Messages, Said } from '@/lib/messages'

type Labels = Pick<Messages, 'wordsTitle' | 'inPrisma' | 'dataMigration'>

type Statement = Said & {
  /**
   * What came of running it, for a statement that was run on its own, and for one that was
   * refused, what to do about that when there is a word on it.
   */
  readonly outcome?:
    | { readonly text: string; readonly hint: string | null; readonly failed: boolean }
    | undefined
}

/** The words of SQL a statement is written with: what each means, and what Prisma writes for it. */
function Words({ words, t }: { readonly words: Said['words']; readonly t: Labels }) {
  return (
    <details className="group/words text-[13px]">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-(--erk-accent-text) select-none hover:underline [&::-webkit-details-marker]:hidden">
        <LuChevronRight
          size={14}
          className="shrink-0 transition-transform group-open/words:rotate-90"
          aria-hidden="true"
        />
        {t.wordsTitle}
      </summary>
      <dl className="m-0 mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr] sm:gap-y-2.5">
        {words.map(({ word, prisma, means }) => (
          <Fragment key={word}>
            <dt className={`font-semibold whitespace-nowrap text-(--erk-tok-keyword) ${CODE}`}>
              {word}
            </dt>
            <dd className="m-0 mb-2 leading-relaxed text-(--erk-ink) sm:mb-0">
              <Prose>{means}</Prose>
              {prisma === null ? null : (
                <span className="mt-0.5 block text-(--erk-muted)">
                  {t.inPrisma} <code className={`text-(--erk-accent-text) ${CODE}`}>{prisma}</code>
                </span>
              )}
            </dd>
          </Fragment>
        ))}
      </dl>
    </details>
  )
}

/**
 * The statements of a file of SQL read out in the order they run: what each does, in a sentence,
 * then the SQL that says so, and under it its words, for whoever does not know them yet.
 */
export function Readings({
  statements,
  t,
  newestFirst = false,
}: {
  readonly statements: readonly Statement[]
  readonly t: Labels
  /** For statements listed from the one run last: each is numbered by when it ran, all the same. */
  readonly newestFirst?: boolean
}) {
  // A statement is known by its number, which it keeps as more are run: two of them may read
  // the same (`PRAGMA foreign_keys=OFF` comes once a table that is dropped).
  const numberOf = (index: number) => (newestFirst ? statements.length - index : index + 1)
  return (
    <ol className="m-0 flex list-none flex-col p-0" reversed={newestFirst}>
      {statements.map(({ sql, intro, byHand, says, asides, words, outcome }, index) => (
        <li
          key={numberOf(index)}
          className="border-b border-(--erk-line) px-4 py-4 last:border-b-0"
        >
          {intro === null ? null : (
            <div className="mb-4">
              <Notice tone="info">
                <p className="m-0">
                  <Prose>{intro}</Prose>
                </p>
              </Notice>
            </div>
          )}
          <div className="flex gap-3">
            <span
              className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-(--erk-accent-soft) text-[12px] font-bold text-(--erk-accent-text) tabular-nums"
              aria-hidden="true"
            >
              {numberOf(index)}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              {byHand ? (
                <p className="m-0 flex items-start gap-1.5 text-[12.5px] leading-relaxed font-semibold text-(--erk-accent-text)">
                  <LuPencilLine size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
                  {t.dataMigration}
                </p>
              ) : null}
              <p className="m-0 text-[14px] leading-relaxed text-(--erk-ink)">
                <Prose>{says}</Prose>
              </p>
              {asides.map(({ text, caution }) => (
                <p
                  key={text}
                  className={`m-0 flex items-start gap-1.5 text-[13px] leading-relaxed ${
                    caution ? 'text-(--erk-danger)' : 'text-(--erk-muted)'
                  }`}
                >
                  {caution ? (
                    <LuTriangleAlert size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
                  ) : null}
                  <span>
                    <Prose>{text}</Prose>
                  </span>
                </p>
              ))}
              <CodeBlock code={sql} language="sql" />
              {outcome === undefined ? null : (
                <p
                  className={`m-0 flex items-start gap-1.5 text-[13px] ${
                    outcome.failed ? 'text-(--erk-danger)' : 'text-(--erk-kind-source)'
                  }`}
                >
                  {outcome.failed ? (
                    <LuCircleX size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <LuCircleCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 break-words">
                    {outcome.text}
                    {outcome.hint === null ? null : (
                      <span className="mt-1 block leading-relaxed text-(--erk-ink)">
                        <Prose>{outcome.hint}</Prose>
                      </span>
                    )}
                  </span>
                </p>
              )}
              {words.length === 0 ? null : <Words words={words} t={t} />}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}
