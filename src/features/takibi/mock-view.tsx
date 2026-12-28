import { ApiReferenceReact } from '@scalar/api-reference-react'
import type { Theme } from 'er-chart-react'
import { useMemo } from 'react'
import type { ComponentProps } from 'react'

import { MockForm } from '@/components/mock-form'
import { AlertBanner } from '@/components/ui/alert-banner'
import { useMock } from '@/hooks/use-mock'
import type { OpenAPI } from '@/lib/takibi'

type Configuration = ComponentProps<typeof ApiReferenceReact>['configuration']

/** An API as Scalar shows it, to be tried on a server that hono-takibi mocks it with. */
export function MockView({
  document,
  theme,
}: {
  readonly document: OpenAPI
  readonly theme: Theme
}) {
  const mock = useMock(document)
  const { request } = mock
  const configuration = useMemo<Configuration>(
    () => ({
      // Scalar writes into the document it is given.
      content: structuredClone(document),
      // Without a server, a request is to this site, whose place the mock server takes.
      servers: [],
      customFetch: request,
      proxyUrl: '',
      // The hash is where the site keeps its route.
      urlRouting: false,
      forceDarkModeState: theme,
      hideDarkModeToggle: true,
      // Nothing is loaded from Scalar's servers, and nothing told to them.
      withDefaultFonts: false,
      telemetry: false,
      agent: { disabled: true },
      showDeveloperTools: 'never',
      // The document itself, and no more of an application around it.
      showSidebar: false,
      hideSearch: true,
      hideClientButton: true,
      hiddenClients: true,
      documentDownloadType: 'none',
    }),
    [document, request, theme],
  )
  return (
    // On a phone the options scroll away with the rest, which would have too little room under them.
    <div className="sm:flex sm:h-full sm:flex-col">
      <MockForm options={mock.options} locales={mock.locales} onChange={mock.setOptions}>
        <span role="status">{mock.starting ? 'Starting…' : 'Runs in this tab'}</span>
      </MockForm>
      {mock.error === null ? null : (
        <AlertBanner>The mock server did not start: {mock.error}</AlertBanner>
      )}
      <div className="sm:min-h-0 sm:flex-1 sm:overflow-auto">
        {/* It reads the theme once, as it comes. */}
        <ApiReferenceReact key={theme} configuration={configuration} />
      </div>
    </div>
  )
}
