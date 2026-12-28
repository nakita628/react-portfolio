import { Toast } from '@heroui/react'
import { useLocation } from '@tanstack/react-router'
import { canvasVariables, resolvePalette } from 'er-chart-react'
import { SidebarFrame, StudioShell } from 'er-studio-react'
import type { ReactNode } from 'react'
import { LuBook, LuFileText, LuHistory, LuList, LuTable, LuTerminal, LuZap } from 'react-icons/lu'

import { studioLink } from '@/components/ui/studio-link'
import { useDocumentTheme } from '@/hooks/use-document-theme'
import { useStudio } from '@/hooks/use-studio'

const PAGES = [
  { id: 'schema', label: 'Prisma schema', icon: <LuFileText />, path: '/prisma' },
  { id: 'migrate', label: 'Migrate', icon: <LuHistory />, path: '/prisma/migrate' },
  { id: 'sql', label: 'SQL', icon: <LuTerminal />, path: '/prisma/sql' },
  { id: 'docs', label: 'Docs', icon: <LuBook />, path: '/prisma/docs' },
] as const

const BRAND = {
  name: 'Hekireki Studio',
  icon: <LuZap size={18} />,
  target: { kind: 'page', id: 'schema' },
} as const

/**
 * Hekireki's Studio with nothing behind it but this tab: Prisma's own parser and schema engine
 * and SQLite, all three as WebAssembly, under er-kit's views. This is the frame around its pages,
 * on er-studio-react's shell: the sidebar, with what the schema holds and how the database stands.
 */
export function Shell({ children }: { readonly children: ReactNode }) {
  const { schema, error, pending, carry, drift, blocked, theme, toggleTheme } = useStudio()
  const pathname = useLocation({ select: (location) => location.pathname })
  useDocumentTheme(theme)
  const variables = Object.entries(canvasVariables(resolvePalette(theme)))
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ')
  // With nothing pending, what is weighed is rows that hold what the schema no longer has.
  const differs = pending !== null || carry !== null || drift !== null || blocked !== null

  return (
    <div className="h-full">
      <style>{`:root { ${variables} }`}</style>
      <StudioShell
        storageKey="react-portfolio:studio:sidebar"
        bar={<strong className="truncate">Hekireki Studio</strong>}
        sidebar={({ hide }) => (
          <SidebarFrame
            brand={BRAND}
            theme={theme}
            onToggleTheme={toggleTheme}
            onHide={hide}
            pages={PAGES.map(({ id, label, icon, path }) => ({
              id,
              label,
              icon,
              target: { kind: 'page', id },
              active: pathname === path,
            }))}
            sections={[
              {
                title: 'Models',
                items: schema.models.map(({ name }) => ({
                  id: name,
                  label: name,
                  icon: <LuTable size={15} />,
                  target: { kind: 'model', name },
                  active: pathname === `/prisma/models/${name}`,
                })),
              },
              {
                title: 'Enums',
                items: schema.enums.map(({ name }) => ({
                  id: name,
                  label: name,
                  icon: <LuList size={15} />,
                  target: { kind: 'enum', name },
                  active: pathname === `/prisma/enums/${name}`,
                })),
              },
            ]}
            status={[
              {
                id: 'schema',
                label: error === null ? 'schema.prisma' : 'schema.prisma · error',
                state: error === null ? 'on' : 'warn',
              },
              {
                id: 'database',
                label: differs ? 'SQLite · not in sync' : 'SQLite · in memory',
                state: differs ? 'warn' : 'on',
              },
            ]}
            link={studioLink}
          />
        )}
      >
        <main className="flex min-h-0 min-w-0 flex-col overflow-hidden">{children}</main>
      </StudioShell>
      <Toast.Provider placement="bottom end" />
    </div>
  )
}
