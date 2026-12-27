import type { Theme } from 'er-chart-react'
import { applyTheme } from 'er-studio-react'
import { useLayoutEffect } from 'react'

/**
 * Puts the theme on the document for as long as its caller is on the page: HeroUI reads it from
 * there, and so do the dialogs it draws outside the page.
 */
export function useDocumentTheme(theme: Theme) {
  useLayoutEffect(() => {
    applyTheme(theme)
    return () => {
      applyTheme('light')
    }
  }, [theme])
}
