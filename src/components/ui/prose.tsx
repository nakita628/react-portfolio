import { CODE } from 'er-studio-react'

/**
 * A text of the studio's own, in which what stands between backticks is set as code: the name of
 * a table, a word of the schema, a command.
 */
export function Prose({ children }: { readonly children: string }) {
  return children.split('`').map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      // The parts of one text never change places, so where a part stands is its key.
      <code
        key={index}
        className={`rounded-sm bg-(--erk-surface2) px-0.5 py-px text-[0.92em] text-(--erk-ink) ${CODE}`}
      >
        {part}
      </code>
    ),
  )
}
