import { canvasVariables, resolvePalette } from 'er-chart-react'
import type { Theme } from 'er-chart-react'

/** A theme's colours as the `--erk-*` properties that er-kit's views and this site's parts draw with. */
export function Palette({ theme }: { readonly theme: Theme }) {
  const variables = Object.entries(canvasVariables(resolvePalette(theme)))
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ')
  return <style>{`:root { ${variables} }`}</style>
}
