import { use, useSyncExternalStore } from 'react'

import { loadStudio } from '@/lib/studio'

/** The studio, once it has loaded, and what it holds now. */
export function useStudio() {
  const studio = use(loadStudio())
  return { ...studio, ...useSyncExternalStore(studio.subscribe, studio.current) }
}
