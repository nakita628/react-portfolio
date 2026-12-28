import { toast } from '@heroui/react'
import type { DataField } from 'er-data-react'

import { answerTo, typeOf } from '@/lib/carry'
import type { Loss, Question, Sample, Trial, Way } from '@/lib/carry'
import { hintOf, MESSAGES } from '@/lib/messages'
import type { Messages } from '@/lib/messages'
import { numbered } from '@/lib/reading'

import { useStudio } from './use-studio'

/** How a column of a peek is set off: one the table gains or that is written anew, one it loses. */
type Mark = 'new' | 'leaving' | null

/** A sample of a table as a peek at it draws it. */
function peekOf(
  sample: Sample | null,
  caption: string,
  mark: (name: string) => Mark,
  t: Messages['carry'],
) {
  if (sample === null) return { caption, columns: [], rows: [], more: t.peek.gone }
  const left = sample.total - sample.rows.length
  return {
    caption,
    columns: sample.columns.map((name) => ({ name, mark: mark(name) })),
    rows: sample.rows,
    more: left > 0 ? t.peek.more(left) : null,
  }
}

/**
 * An expression over the columns an answer may read, to show how one is written. A row's number
 * makes a poor example where there is anything else to join.
 */
function exampleOf(all: Question['sources']) {
  // A column of another table is not read by its name.
  const sources = all.filter(({ of }) => of === null)
  const named = sources.filter(({ name }) => name.toLowerCase() !== 'id')
  const [first, second] = (named.length === 0 ? sources : named).map(
    ({ name }) => `"${name.replaceAll('"', '""')}"`,
  )
  if (first === undefined) return "'new'"
  return second === undefined ? `upper(${first})` : `${first} || ' ' || ${second}`
}

/** A loss as the page says it; `caution` unless an answer keeps what would be lost. */
function lossOf(loss: Loss, t: Messages['carry']) {
  if (loss.kind === 'table') {
    if (loss.into !== null) {
      return {
        text: t.losses.tableMoved(loss.table, loss.rows, loss.into),
        tip: null,
        caution: false,
      }
    }
    return loss.taken.length > 0
      ? { text: t.losses.tableRead(loss.table, loss.rows, loss.taken), tip: null, caution: false }
      : {
          text: t.losses.table(loss.table, loss.rows),
          // What can be done about it here comes before what could have been written in the
          // schema. The table of a many-to-many relation is no model: there is none to map.
          tip:
            loss.takers.length > 0
              ? t.losses.tableTakers(loss.table, loss.takers)
              : loss.table.startsWith('_')
                ? null
                : t.losses.tableTip(loss.table),
          caution: true,
        }
  }
  return loss.into.length > 0
    ? { text: t.losses.columnKept(loss.column, loss.into), tip: null, caution: false }
    : {
        text: t.losses.column(loss.column, loss.rows),
        tip: t.losses.columnTip(loss.column),
        caution: true,
      }
}

/**
 * The data migration of the Migrate page: what the next migration leaves open about the rows
 * already there, said in the studio's language with the answer given to each, what it takes from
 * them, and how a run of it on a copy of the database went.
 */
export function useCarry() {
  const { carry, answers, answer, language } = useStudio()
  const t = MESSAGES[language].carry
  const trial: Trial | null = carry?.trial ?? null
  // The columns something is written for, which a refusal is read in the light of.
  const answered = new Set(
    (carry?.tables ?? []).flatMap(({ questions }) =>
      questions.flatMap(({ id, written }) => (written === null ? [] : [id])),
    ),
  )

  return {
    /** Gives or changes the answer to a question. What an earlier try was told is over with it. */
    answer: (id: string, given: Parameters<typeof answer>[1]) => {
      toast.clear()
      answer(id, given)
    },
    /** The tables the migration changes that hold rows; none when it asks and takes nothing. */
    tables: (carry?.tables ?? []).map(({ table, rows, questions, losses }) => {
      // The table as it is and as it would be, then the tables made of its rows.
      const [peek, ...others] = trial?.peeks.filter((one) => one.table === table) ?? []
      const asked = new Set(
        questions.flatMap(({ result, column }) => (result === peek?.result ? [column] : [])),
      )
      // The tables the migration makes of these rows, as far as it is told to.
      const made = new Set(
        questions.flatMap((one) =>
          one.kind === 'split' && one.written !== null ? [one.written] : [],
        ),
      )
      // The columns the table loses, which a trial SQLite refused cannot tell.
      const leaving = new Set([
        ...questions.flatMap(({ sources }) =>
          sources.flatMap((one) => (one.leaving ? [one.name] : [])),
        ),
        ...losses.flatMap((loss) => (loss.kind === 'column' ? [loss.column] : [])),
      ])
      return {
        table,
        heading: t.table(table, rows),
        questions: questions.map((question) => {
          const { id, column, declared, was, typed, written, mistake } = question
          const kind = question.kind
          // What was typed shows at once: what it writes into the SQL follows when it is weighed.
          const given = answerTo(question, answers[id])
          const field: DataField = {
            name: column,
            // Bytes and a date are typed as text, and read by the studio.
            input: typed.input === 'bytes' || typed.input === 'datetime' ? 'text' : typed.input,
            isRequired: true,
            isId: false,
            options: typed.options,
          }
          const bring = question.sources.map(({ name }) => name)
          // The column of a table that is dropped, where that is what the answer takes.
          const lookup =
            given.way === 'column'
              ? question.sources.find(({ name, of }) => of !== null && name === given.column)
              : undefined
          // The ways a question about a table has are worded for it alone.
          const labels: Record<Way, string> = {
            nothing:
              kind === 'move'
                ? t.ways.stay
                : kind === 'split'
                  ? t.ways.empty
                  : kind === 'unique'
                    ? t.ways.leave
                    : kind === 'stale'
                      ? t.ways.keep
                      : t.ways.nothing(
                          kind,
                          question.blocking,
                          /\bDEFAULT\b/iu.test(declared),
                          numbered(declared),
                        ),
            value:
              kind === 'stale'
                ? t.ways.replace
                : kind === 'fill' || kind === 'require' || kind === 'retype'
                  ? t.ways.value(kind)
                  : '',
            cast: t.ways.cast(typeOf(declared)),
            column: question.sources.some(({ of }) => of !== null)
              ? t.ways.columnOr
              : t.ways.column,
            expression: t.ways.expression,
            table: kind === 'split' ? t.ways.each(table) : t.ways.table,
            some: t.ways.some(table, bring),
            suffix: t.ways.suffix,
            delete: t.ways.delete,
          }
          return {
            id,
            /**
             * The column in question, with its table where that is not the one the rows are in
             * now; for a move, the table, and for a split, the table that is made.
             */
            name:
              kind === 'move'
                ? table
                : kind === 'split'
                  ? question.result
                  : question.result === table
                    ? column
                    : `${question.result}.${column}`,
            kind: t.kinds[kind],
            declared,
            ask:
              kind === 'retype'
                ? t.asks.retype(question.rows, typeOf(was ?? ''), typeOf(declared))
                : kind === 'split'
                  ? t.asks.split(question.rows, table, question.lost)
                  : kind === 'stale'
                    ? t.asks.stale(question.rows, was ?? '', declared)
                    : kind === 'fill' && made.has(question.result)
                      ? t.asks.fillMade(question.rows, table)
                      : t.asks[kind](question.rows),
            ways: question.ways.map((way) => ({ way, label: labels[way] })),
            given,
            field,
            sources: question.sources.map(({ name, leaving, of }) => ({
              name,
              label: of !== null ? t.dropped(name) : leaving ? t.leaving(name) : name,
            })),
            // A split is about one table, and names it already.
            targets: kind === 'split' ? [] : question.targets,
            help: t.expressionHelp(exampleOf(question.sources)),
            /** Whether leaving it as it is has SQLite refuse the migration. */
            refusing: question.blocking && given.way === 'nothing',
            written:
              written === null
                ? null
                : kind === 'move'
                  ? t.moved(
                      table,
                      written,
                      question.pairs.some(([filled, taken]) => filled !== taken),
                    )
                  : kind === 'split'
                    ? t.lent(
                        table,
                        written,
                        question.pairs.filter(([filled, taken]) => filled !== taken),
                        given.way === 'some' ? bring : [],
                      )
                    : kind === 'stale'
                      ? t.restated(written)
                      : kind !== 'unique'
                        ? lookup?.of === null || lookup?.of === undefined
                          ? t.written(written)
                          : t.lookedUp(written, lookup.of, table, lookup.several)
                        : given.way === 'suffix' || given.way === 'delete'
                          ? t.deduped(given.way)
                          : null,
            /** What is wrong with the answer; `gentle` for one that is only not typed yet. */
            mistake:
              mistake === null
                ? null
                : {
                    text: t.mistakes[mistake.kind](mistake.detail),
                    gentle: mistake.kind === 'empty',
                  },
          }
        }),
        losses: [
          ...losses.map((loss) => lossOf(loss, t)),
          ...(trial?.misfits ?? [])
            .filter((misfit) => misfit.table === table)
            .map(({ column, type, rows: values }) => ({
              text: t.trial.misfit(column, values, type),
              tip: null,
              caution: true,
            })),
        ],
        peek:
          peek === undefined || peek.before === null
            ? null
            : {
                before: peekOf(
                  peek.before,
                  peek.only === 'repeated'
                    ? t.peek.beforeRepeated
                    : peek.only === 'stale'
                      ? t.peek.beforeStale
                      : t.peek.before,
                  (name) =>
                    leaving.has(name) || (peek.after !== null && !peek.after.columns.includes(name))
                      ? 'leaving'
                      : null,
                  t,
                ),
                // A migration SQLite refuses leaves nothing to look at.
                after:
                  trial?.refused === null
                    ? peekOf(
                        peek.after,
                        peek.only !== null
                          ? t.peek.afterRepeated
                          : peek.result === table
                            ? t.peek.after
                            : t.peek.afterIn(peek.result),
                        (name) =>
                          asked.has(name) || peek.before?.columns.includes(name) === false
                            ? 'new'
                            : null,
                        t,
                      )
                    : { caption: t.peek.after, columns: [], rows: [], more: t.peek.refused },
                /** The tables made of its rows, as they would be. */
                also:
                  trial?.refused === null
                    ? others.map((one) =>
                        peekOf(one.after, t.peek.afterIn(one.result), () => null, t),
                      )
                    : [],
              },
      }
    }),
    /** How the migration went on a copy of the database; null with none to try. */
    trial:
      trial === null
        ? null
        : {
            refused: trial.refused,
            text: trial.refused === null ? t.trial.ok : t.trial.refused,
            hint:
              trial.refused === null ? null : hintOf(trial.refused, MESSAGES[language], answered),
            /** What it would leave wrong without being refused. */
            cautions: [
              ...trial.dangling.map(({ table, parent, rows }) =>
                t.trial.dangling(table, parent, rows),
              ),
              ...trial.shrunk.map(({ table, before, after }) =>
                t.trial.shrunk(table, before, after),
              ),
            ],
          },
  }
}
