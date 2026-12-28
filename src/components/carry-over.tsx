import { CellInput } from 'er-data-react'
import type { DataField } from 'er-data-react'
import { CODE } from 'er-studio-react'
import { LuArrowRight, LuLightbulb, LuRows3, LuTriangleAlert } from 'react-icons/lu'

import { Peek } from '@/components/ui/peek'
import { Prose } from '@/components/ui/prose'
import type { Answer, Way } from '@/lib/carry'
import type { Messages } from '@/lib/messages'

type Labels = Pick<
  Messages['carry'],
  'title' | 'description' | 'valueLabel' | 'columnLabel' | 'expressionLabel' | 'tableLabel'
>

type PeekProps = Parameters<typeof Peek>[0]

type Asked = {
  readonly id: string
  /** The column the question is about, or the table. */
  readonly name: string
  /** What kind of question it is, in a word, and how the column is declared from now on. */
  readonly kind: string
  readonly declared: string
  readonly ask: string
  readonly ways: readonly { readonly way: Way; readonly label: string }[]
  readonly given: Answer
  /** The column as a value is typed in for it. */
  readonly field: DataField
  readonly sources: readonly { readonly name: string; readonly label: string }[]
  /** The tables the rows may move into. */
  readonly targets: readonly string[]
  /** How an expression is written, with one over this table's columns. */
  readonly help: string
  readonly refusing: boolean
  readonly written: string | null
  readonly mistake: { readonly text: string; readonly gentle: boolean } | null
}

type Table = {
  readonly table: string
  readonly heading: string
  readonly questions: readonly Asked[]
  readonly losses: readonly {
    readonly text: string
    readonly tip: string | null
    readonly caution: boolean
  }[]
  readonly peek: {
    readonly before: PeekProps
    readonly after: PeekProps
    /** The tables made of its rows, as they would be. */
    readonly also: readonly PeekProps[]
  } | null
}

/** The columns two peeks may have and still stand side by side. */
const WIDE = 4

/** The ways that take something more: a value, a column, an expression, a table. */
const TAKING: ReadonlySet<Way> = new Set(['value', 'column', 'expression', 'table'])

const BOX =
  'w-full min-w-0 rounded-md border border-(--erk-line-strong) bg-(--erk-surface) px-2 py-1 text-[13px] text-(--erk-ink) outline-none focus:border-(--erk-accent) focus:ring-2 focus:ring-(--erk-accent-soft)'

/** One question about the rows of a table, the ways to answer it, and what the way chosen takes. */
function Asking({
  question,
  t,
  onAnswer,
}: {
  readonly question: Asked
  readonly t: Labels
  readonly onAnswer: (id: string, given: Partial<Answer>) => void
}) {
  const { id, name, kind, declared, ask, ways, given, field, sources, targets, help } = question
  return (
    <fieldset
      className={`m-0 flex min-w-0 flex-col gap-2.5 rounded-lg border bg-(--erk-surface) px-3.5 pt-2 pb-3.5 ${
        question.refusing ? 'border-(--erk-danger)/50' : 'border-(--erk-line)'
      }`}
    >
      <legend className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[13px]">
        <code className={`font-semibold text-(--erk-ink) ${CODE}`}>{name}</code>
        <span className="rounded-full bg-(--erk-accent-soft) px-2 py-px text-[11.5px] font-semibold text-(--erk-accent-text)">
          {kind}
        </span>
        {declared === '' ? null : (
          <code className={`text-[12px] text-(--erk-muted) ${CODE}`}>{declared}</code>
        )}
      </legend>
      <p className="m-0 text-[13.5px] leading-relaxed text-(--erk-ink)">
        <Prose>{ask}</Prose>
      </p>
      <div className="flex flex-col gap-2">
        {ways.map(({ way, label }) => (
          <div key={way} className="flex flex-col gap-1.5">
            <label className="flex cursor-pointer items-start gap-2 text-[13.5px] leading-relaxed text-(--erk-ink)">
              <input
                type="radio"
                name={id}
                className="mt-[5px] shrink-0 accent-(--erk-accent)"
                checked={given.way === way}
                onChange={() => {
                  onAnswer(id, { way })
                }}
              />
              <span>
                <Prose>{label}</Prose>
              </span>
            </label>
            {given.way !== way ||
            !TAKING.has(way) ||
            (way === 'table' && targets.length === 0) ? null : (
              <div className="ml-6 flex max-w-[28rem] flex-col gap-1.5">
                {way === 'value' ? (
                  <label className="flex flex-col gap-1 text-[12px] text-(--erk-muted)">
                    {t.valueLabel}
                    <CellInput
                      field={field}
                      value={given.value}
                      id={`${id}:value`}
                      error={question.mistake?.gentle === false ? question.mistake.text : null}
                      onChange={(value) => {
                        onAnswer(id, { value })
                      }}
                    />
                  </label>
                ) : null}
                {way === 'column' ? (
                  <label className="flex flex-col gap-1 text-[12px] text-(--erk-muted)">
                    {t.columnLabel}
                    <select
                      className={`${BOX} ${CODE}`}
                      value={given.column}
                      onChange={(event) => {
                        onAnswer(id, { column: event.target.value })
                      }}
                    >
                      {sources.map(({ name: source, label: text }) => (
                        <option key={source} value={source}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {way === 'table' ? (
                  <label className="flex flex-col gap-1 text-[12px] text-(--erk-muted)">
                    {t.tableLabel}
                    <select
                      className={`${BOX} ${CODE}`}
                      value={given.table}
                      onChange={(event) => {
                        onAnswer(id, { table: event.target.value })
                      }}
                    >
                      {targets.map((target) => (
                        <option key={target} value={target}>
                          {target}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {way === 'expression' ? (
                  <>
                    <label className="flex flex-col gap-1 text-[12px] text-(--erk-muted)">
                      {t.expressionLabel}
                      <input
                        type="text"
                        className={`${BOX} ${CODE}`}
                        value={given.expression}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoComplete="off"
                        onChange={(event) => {
                          onAnswer(id, { expression: event.target.value })
                        }}
                      />
                    </label>
                    <p className="m-0 text-[12.5px] leading-relaxed text-(--erk-muted)">
                      <Prose>{help}</Prose>
                    </p>
                  </>
                ) : null}
              </div>
            )}
          </div>
        ))}
      </div>
      {question.mistake === null ? (
        question.written === null ? null : (
          <p className="m-0 text-[12.5px] leading-relaxed text-(--erk-muted)">
            <Prose>{question.written}</Prose>
          </p>
        )
      ) : (
        <p
          className={`m-0 text-[12.5px] leading-relaxed ${
            question.mistake.gentle ? 'text-(--erk-muted)' : 'text-(--erk-danger)'
          }`}
        >
          <Prose>{question.mistake.text}</Prose>
        </p>
      )}
    </fieldset>
  )
}

/**
 * The data migration of a migration: for each table it changes that holds rows, what it leaves
 * open about them, with the ways to answer, what it takes from them, and a glance at the rows as
 * they are and as they would be. Pure: the answers are the caller's.
 */
export function CarryOver({
  t,
  tables,
  onAnswer,
}: {
  readonly t: Labels
  readonly tables: readonly Table[]
  readonly onAnswer: (id: string, given: Partial<Answer>) => void
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-(--erk-line) bg-(--erk-surface2)">
      <div className="flex flex-col gap-1.5 border-b border-(--erk-line) bg-(--erk-surface) px-4 py-3.5">
        <h3 className="m-0 flex items-center gap-2 text-[14.5px] font-bold text-(--erk-ink)">
          <LuRows3 size={16} className="shrink-0 text-(--erk-accent-text)" aria-hidden="true" />
          {t.title}
        </h3>
        <p className="m-0 text-[13px] leading-relaxed text-(--erk-muted)">
          <Prose>{t.description}</Prose>
        </p>
      </div>
      {tables.map(({ table, heading, questions, losses, peek }) => (
        <section
          key={table}
          className="flex flex-col gap-3 border-b border-(--erk-line) px-4 py-4 last:border-b-0"
        >
          <h4 className="m-0 text-[13.5px] font-semibold text-(--erk-ink)">
            <Prose>{heading}</Prose>
          </h4>
          {questions.map((question) => (
            <Asking key={question.id} question={question} t={t} onAnswer={onAnswer} />
          ))}
          {losses.map(({ text, tip, caution }) => (
            <div key={text} className="flex flex-col gap-1 text-[13px] leading-relaxed">
              <p
                className={`m-0 flex items-start gap-1.5 ${
                  caution ? 'text-(--erk-danger)' : 'text-(--erk-kind-source)'
                }`}
              >
                {caution ? (
                  <LuTriangleAlert size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
                ) : (
                  <LuArrowRight size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
                )}
                <span>
                  <Prose>{text}</Prose>
                </span>
              </p>
              {tip === null ? null : (
                <p className="m-0 flex items-start gap-1.5 text-(--erk-muted)">
                  <LuLightbulb size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
                  <span>
                    <Prose>{tip}</Prose>
                  </span>
                </p>
              )}
            </div>
          ))}
          {peek === null ? null : (
            <div className="flex min-w-0 flex-col gap-3">
              {/* Side by side while both fit so: a table of many columns takes the whole width. */}
              <div
                className={`grid min-w-0 grid-cols-1 gap-3 ${
                  Math.max(peek.before.columns.length, peek.after.columns.length) > WIDE
                    ? ''
                    : 'lg:grid-cols-2'
                }`}
              >
                <Peek {...peek.before} />
                <Peek {...peek.after} />
              </div>
              {peek.also.map((other) => (
                <Peek key={other.caption} {...other} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
