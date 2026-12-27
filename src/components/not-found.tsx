import { Message } from '@/components/ui/message'

/** Said in place of the page of a model or an enum that the schema does not have. */
export function NotFound({
  what,
  name,
}: {
  readonly what: 'model' | 'enum'
  readonly name: string
}) {
  return (
    <Message>
      The schema has no {what} named {name}.
    </Message>
  )
}
