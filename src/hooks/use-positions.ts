import type { LayoutPositions } from 'er-chart-react'
import { loadPositions, savePositions } from 'er-studio-react'
import { useMemo } from 'react'

import type { Schema } from '@/lib/schema'

const KEY = 'react-portfolio:studio:positions'

function keep(positions: LayoutPositions) {
  savePositions(KEY, positions)
}

/**
 * Where the cards of the diagram were dragged to, kept in this browser, and the way to keep
 * them. They are read again with every schema: the canvas places the cards it has not drawn yet
 * from them.
 */
export function usePositions(schema: Schema) {
  // oxlint-disable-next-line react/exhaustive-deps -- a new schema is what makes the stored places worth reading again
  const positions = useMemo(() => loadPositions(KEY), [schema])
  return [positions, keep] as const
}
