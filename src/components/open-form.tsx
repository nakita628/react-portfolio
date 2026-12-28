import { Button } from '@heroui/react'

import { FIELD } from '@/components/ui/field'

/** Asks for the address of a document to open. `url` is the address of the one that is. */
export function OpenForm({
  url,
  isPending,
  onOpen,
}: {
  readonly url: string | undefined
  readonly isPending: boolean
  readonly onOpen: (url: string) => void
}) {
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2"
      action={(form) => {
        const address = form.get('url')
        if (typeof address === 'string') onOpen(address)
      }}
    >
      {/* What is typed into a field stays there, so each address comes with a field of its own. */}
      <input
        key={url}
        className={`flex-1 ${FIELD}`}
        name="url"
        type="url"
        required
        defaultValue={url}
        placeholder="Open a document by its URL: the page of a file on GitHub will do"
        aria-label="URL of a document to open"
      />
      <Button type="submit" variant="secondary" size="sm" isPending={isPending}>
        Open
      </Button>
    </form>
  )
}
