import { CODE } from 'er-studio-react'

const MARKS = {
  new: { head: 'bg-(--erk-accent-soft) text-(--erk-accent-text)', cell: 'bg-(--erk-accent-soft)' },
  leaving: { head: 'text-(--erk-faint) line-through', cell: 'text-(--erk-faint)' },
} as const

/**
 * A glance at a table: its first rows under their columns. A column marked `new` is set off as
 * one the rows gain or have written anew, one marked `leaving` as one they lose.
 */
export function Peek({
  caption,
  columns,
  rows,
  more,
}: {
  readonly caption: string
  readonly columns: readonly { readonly name: string; readonly mark: keyof typeof MARKS | null }[]
  /** The cells of each row in the order of the columns; null for NULL. */
  readonly rows: readonly (readonly (string | null)[])[]
  /** A word on the rows not shown, or on a table with none to show. */
  readonly more: string | null
}) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5">
      <figcaption className="text-[12.5px] font-semibold text-(--erk-muted)">{caption}</figcaption>
      {columns.length === 0 ? null : (
        <div className="overflow-x-auto rounded-md border border-(--erk-line) bg-(--erk-surface)">
          <table className={`w-full border-collapse text-left text-[12px] ${CODE}`}>
            <thead>
              <tr>
                {columns.map(({ name, mark }) => (
                  <th
                    key={name}
                    scope="col"
                    className={`border-b border-(--erk-line) px-2 py-1 font-semibold whitespace-nowrap ${
                      mark === null ? 'text-(--erk-muted)' : MARKS[mark].head
                    }`}
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                // The rows of a peek never change places, so where a row stands is its key.
                <tr key={index} className="border-b border-(--erk-line) last:border-b-0">
                  {columns.map(({ name, mark }, at) => (
                    <td
                      key={name}
                      className={`max-w-56 truncate px-2 py-1 whitespace-nowrap ${
                        mark === null ? 'text-(--erk-ink)' : MARKS[mark].cell
                      }`}
                    >
                      {row[at] ?? <span className="text-(--erk-faint) italic">NULL</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more === null ? null : <p className="m-0 text-[12px] text-(--erk-faint)">{more}</p>}
    </figure>
  )
}
