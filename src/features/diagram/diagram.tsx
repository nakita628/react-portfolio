import { useNavigate } from '@tanstack/react-router'
import { SchemaCanvas } from 'er-chart-react'
import type { DiagramNodeRef, SchemaHighlight } from 'er-chart-react'
import { useCallback } from 'react'

import { usePositions } from '@/hooks/use-positions'
import { useStudio } from '@/hooks/use-studio'

/**
 * The ER diagram of the schema, on er-chart-react's canvas. The cards stay where they were dragged
 * while the schema changes around them, and the button on a card opens its page.
 */
export function Diagram({ touched = null }: { readonly touched?: SchemaHighlight | null }) {
  const { schema, theme } = useStudio()
  const navigate = useNavigate()
  const [positions, keep] = usePositions(schema)
  const open = useCallback(
    ({ kind, name }: DiagramNodeRef) =>
      void navigate({
        to: kind === 'model' ? '/prisma/models/$name' : '/prisma/enums/$name',
        params: { name },
      }),
    [navigate],
  )
  return (
    <SchemaCanvas
      schema={schema}
      positions={positions}
      onPositionsChange={keep}
      theme={theme}
      touched={touched}
      onOpenNode={open}
    />
  )
}
