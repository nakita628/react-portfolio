import { enumUses, EnumView as EnumPage } from 'er-studio-react'

import { NotFound } from '@/components/not-found'
import { studioLink } from '@/components/ui/studio-link'
import { useStudio } from '@/hooks/use-studio'

/** An enum's page, on er-studio-react's: its values, and the fields that use it. */
export function EnumView({ name }: { readonly name: string }) {
  const { schema } = useStudio()
  const value = schema.enums.find((candidate) => candidate.name === name)
  if (value === undefined) return <NotFound what="enum" name={name} />
  return <EnumPage value={value} uses={enumUses(schema.models, name)} link={studioLink} />
}
