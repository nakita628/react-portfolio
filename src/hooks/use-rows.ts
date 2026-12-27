import type { DataRow } from 'er-data-react'
import { useMemo, useState } from 'react'

import { deleteRows, insertRow, readRows, updateRow } from '@/lib/rows'
import { dataFields } from '@/lib/schema'
import type { Model } from '@/lib/schema'

import { useStudio } from './use-studio'

const PAGE_SIZE = 100

/**
 * A model's rows as er-data-react's grid takes them: one page of them read from SQLite, the
 * search and the place in them, and the writes, each of which SQLite may refuse by throwing.
 */
export function useRows(model: Model) {
  const { schema, database, revision, wrote } = useStudio()
  const [search, setSearch] = useState('')
  const [skip, setSkip] = useState(0)
  const fields = useMemo(() => dataFields(model, schema.enums), [model, schema.enums])
  // SQLite answers at once, so the page is read while rendering, again after every write.
  const page = useMemo(() => {
    try {
      return { ...readRows(database, model, { skip, take: PAGE_SIZE, search }), error: null }
    } catch (cause) {
      return { rows: [], total: 0, error: String(cause) }
    }
    // oxlint-disable-next-line react/exhaustive-deps -- the revision is how a write to SQLite shows
  }, [database, model, skip, search, revision])

  return {
    ...page,
    fields,
    pageSize: PAGE_SIZE,
    skip,
    setSkip,
    search,
    setSearch: (value: string) => {
      setSearch(value)
      setSkip(0)
    },
    insert: async (values: DataRow) => {
      insertRow(database, model, values)
      wrote()
    },
    update: async (key: DataRow, values: DataRow) => {
      updateRow(database, model, key, values)
      wrote()
    },
    remove: async (keys: readonly DataRow[]) => {
      try {
        deleteRows(database, model, keys)
      } finally {
        wrote()
      }
    },
  }
}
