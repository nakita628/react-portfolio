import { CODE, CodeBlock } from 'er-studio-react'

import { Message } from '@/components/ui/message'
import type { Trial } from '@/lib/trial'

/** What the generated schema said of a value: the value as it reads it, or what is wrong with it. */
export function TrialResult({ trial }: { readonly trial: Trial | null }) {
  if (trial === null) return null
  if ('error' in trial) return <Message tone="danger">{trial.error}</Message>
  if ('output' in trial) {
    return <CodeBlock code={trial.output} className="min-h-full rounded-none border-0" />
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-4">
      {trial.issues.map(({ place, message }, index) => (
        // The issues of one answer never change places, so where one stands is its key.
        <li key={index} className="flex flex-wrap gap-x-3 text-(--erk-ink)">
          <code className={`text-(--erk-danger) ${CODE}`}>{place === '' ? '(value)' : place}</code>
          <span className="min-w-0 break-words">{message}</span>
        </li>
      ))}
    </ul>
  )
}
