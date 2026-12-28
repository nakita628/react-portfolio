import { globSync, readFileSync } from 'node:fs'

import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { typespecBundlePlugin } from '@typespec/bundler/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

// oxlint-disable-next-line no-restricted-imports -- this file is outside src, where no alias reaches
import { LIBRARIES } from './src/lib/typespec'

// How src is laid out, and what lint holds each part to:
//
//   components/ui/  pure components with one job each, which use no other component
//   components/     pure components put together from those
//   features/       the UI of one feature a folder: hooks and components made into a view
//   hooks/          use***: the state and the side effects, and the only way into lib/
//   lib/            what runs without React: Prisma's engines, SQLite, the schema between them
//   routes/         a URL a file (TanStack Router): the features of a page, put together
//
// A dependency runs one way: routes -> features -> components -> components/ui for what is
// drawn, and routes / features -> hooks -> lib for what is done. An override's
// `no-restricted-imports` replaces the one before it whole, so every override below lists all
// that it forbids.

// Why: a file is named by where it is, not by where its importer sits. It moves without its
//      imports breaking, and no relative path walks round the rules below.
// No:  import { x } from '../../lib/x'    import { X } from './ui/x'
// Yes: import { x } from '@/lib/x'        import { X } from '@/components/ui/x'
//      import { y } from './y'            (the file's own folder)
const relativeImport = {
  regex: '^(\\.\\.(/|$)|\\./.+/)',
  message:
    "Only a file's own folder is imported with ./. Reach any other folder by the alias: @/components/, @/features/, @/hooks/, @/lib/.",
}

// Why: a route is where a page is put together, so nothing below it reaches back up to one.
// No:  import { Route } from '@/routes/prisma/models.$name'   (anywhere but routes/)
// Yes: readonly name: string                                   (a prop: the route reads its URL)
const routeImport = {
  regex: '^@/routes/',
  message:
    'routes/ puts the pages together: nothing below it depends on a route. Take what the route knows as props.',
}

// Why: a feature can be read, moved or deleted on its own.
// No:  import { Diagram } from '@/features/diagram/diagram'   (in features/sql/)
// Yes: readonly diagram: ReactNode                             (a prop: the route hands it in)
const otherFeatureImport = {
  regex: '^@/features/',
  message:
    'A feature does not depend on another feature. Use ./ within a feature, and put features together in routes/.',
}

// Why: a component is drawn, a hook is called and lib/ is run without any feature.
// No:  import { SqlView } from '@/features/sql/sql-view'   (in components/, hooks/, lib/)
const featureImport = {
  regex: '^@/features/',
  message:
    'Only a route depends on a feature. Hand what the feature works out on as props or arguments.',
}

// Why: a pure component is handed what it draws.
// No:  const { theme } = useStudio()   (in components/)
// Yes: readonly theme: Theme            (a prop: the feature calls the hook)
const hookImport = {
  regex: '^@/hooks/',
  message:
    'components/ are pure and lib/ runs without React: neither calls a hook. Call it in features/ and hand what it gives on as props or arguments.',
}

// Why: a hook gives values and lib/ does things; neither draws.
// No:  import { Message } from '@/components/ui/message'   (in hooks/, lib/)
const componentImport = {
  regex: '^@/components/',
  message: 'hooks/ and lib/ draw nothing: they depend on no component.',
}

// Why: components/ui/ holds the parts with one job. A part made of other parts is a composite,
//      and belongs in components/.
// No:  import { X } from './x'   import { X } from '@/components/ui/x'   (in components/ui/)
const otherComponentImport = {
  regex: '^(@/components/|\\./)',
  message:
    'components/ui/ holds single-purpose parts that use no other component. Put a part made of several in components/.',
}

// Why: lib/ is where things are done (the engines, the database, storage), and a hook is how
//      the UI asks for them: what a page does is then read in hooks/ alone.
// No:  import { readRows } from '@/lib/rows'       (in routes/, features/, components/)
// Yes: import type { Model } from '@/lib/schema'   (a type does nothing)
//      const rows = useRows(model)                 (the hook reads them)
const libImport = {
  regex: '^@/lib/',
  allowTypeImports: true,
  message:
    'Only hooks/ runs what lib/ holds. Here lib/ is imported for its types alone (import type): call a use*** from hooks/ for the rest.',
}

// Why: what keeps state, reads a context or runs an effect is a use***, and those live in
//      hooks/. A component gives the same markup for the same props; a feature and a route
//      give the same for the same props and the same answers from their hooks.
// No:  const [open, setOpen] = useState(false)   (in routes/, features/, components/)
// Yes: const { open, toggle } = useDisclosure()  (in features/: the hook is in hooks/)
//      readonly open: boolean                    (in components/: a prop)
//      useMemo, useCallback and useId stay allowed: they keep nothing of their own. `default`
//      is the whole of React, which holds every one of these as `React.useState`.
const effectMessage =
  'Only hooks/ keeps state, refs or context, or runs an effect. In features/ and routes/ call a use*** from hooks/; in components/ take what it gives as props.'
const stateAndEffects = [
  {
    name: 'react',
    importNames: [
      'default',
      'use',
      'useActionState',
      'useContext',
      'useDeferredValue',
      'useEffect',
      'useEffectEvent',
      'useImperativeHandle',
      'useInsertionEffect',
      'useLayoutEffect',
      'useOptimistic',
      'useReducer',
      'useRef',
      'useState',
      'useSyncExternalStore',
      'useTransition',
    ],
    message: effectMessage,
  },
  { name: 'react-dom', importNames: ['useFormState', 'useFormStatus'], message: effectMessage },
]

// er-studio-react's own helpers and hooks, held to the same: its helpers reach the clipboard,
// storage and the document, so they are a hook's to call, and its hooks keep state, so a pure
// component is handed what they give.
// No:  copyText(snippet, 'Types')            (in routes/, features/, components/)
// Yes: const { copyTypes } = useSql()        (in features/: the hook copies)
const kitHelpers = {
  name: 'er-studio-react',
  importNames: [
    'applyTheme',
    'copyText',
    'loadPositions',
    'loadString',
    'prefersDark',
    'savePositions',
    'saveString',
  ],
  message:
    'Only hooks/ and lib/ touch what is outside the function, and this helper does. Call it in a use*** from hooks/.',
}
const kitHooks = {
  name: 'er-studio-react',
  importNames: ['useChord', 'useDebounced', 'useSplit', 'useThemeChoice', 'useWidth'],
  message: effectMessage,
}

// Why: where the page is and where it goes next are the router's state. A component draws a
//      link; a feature reads the location and navigates.
// No:  const navigate = useNavigate()   (in components/)
// Yes: <Link to="/prisma">              (in components/)
const routerImport = {
  name: '@tanstack/react-router',
  allowImportNames: ['Link'],
  allowTypeImports: true,
  message:
    'components/ take only Link from the router. Read the location or navigate in features/, and hand the result on as props.',
}

// Why: lib/ is what the studio is without a screen: it can be run, and read, without React.
// No:  import { useMemo } from 'react'   (in lib/)
const reactMessage = 'lib/ runs without React. What needs it is a use*** in hooks/.'
const reactImports = ['react', 'react-dom', 'react-dom/client', '@tanstack/react-router'].map(
  (name) => ({ name, message: reactMessage }),
)

// Why: what a function reads or changes outside itself (the page, storage, the clock, the
//      network) is a side effect, and those are a hook's to run.
// No:  const narrow = window.innerWidth < 640   (in routes/, features/, components/)
// Yes: const narrow = useNarrow()               (in features/: the hook measures the width)
const outsideWorld = [
  'window',
  'document',
  'globalThis',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'matchMedia',
  'fetch',
  'performance',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
].map((name) => ({
  name,
  message:
    'Only hooks/ and lib/ touch what is outside the function. Ask for it through a use*** from hooks/.',
}))

// Where the type declarations are of each library that code is generated for, in node_modules.
const declarations: Readonly<Record<string, string>> = {
  zod: 'zod/{package.json,index.d.cts,v4/{classic,core}/*.d.cts}',
  valibot: 'valibot/{package.json,dist/index.d.mts}',
  effect: 'effect/{package.json,dist/*.d.ts}',
  typebox: 'typebox/{package.json,build/**/*.d.mts}',
  arktype: '{arktype,arkregex,@ark/*}/{package.json,out/**/*.d.ts}',
  ajv: '{ajv,ajv-formats,fast-uri}/{package.json,{dist,types}/**/*.d.ts}',
  yup: '{yup,type-fest}/{package.json,**/*.d.ts}',
  hono: '{hono/{package.json,dist/types/{,client/,request/,utils/}*.d.ts},{@hono/zod-openapi,@asteasolutions/zod-to-openapi,openapi3-ts}/{package.json,dist/**/*.d.{ts,mts}}}',
}

/**
 * `import files from 'types:zod'`: a library's type declarations, the text of each file by its path,
 * for Monaco to infer types with. Without their comments, which are 6 MB of Effect's 7.
 */
const types = {
  name: 'types',
  resolveId: (id: string) => (id.startsWith('types:') ? `\0${id}` : undefined),
  load(id: string) {
    const pattern = id.startsWith('\0types:')
      ? declarations[id.slice('\0types:'.length)]
      : undefined
    if (pattern === undefined) return undefined
    const files = globSync(pattern, { cwd: 'node_modules' }).map((path) => [
      path,
      readFileSync(`node_modules/${path}`, 'utf8').replaceAll(/^\s*\/\*\*[^]*?\*\//gmu, ''),
    ])
    return `export default ${JSON.stringify(Object.fromEntries(files))}`
  },
}

export default defineConfig({
  // Relative asset URLs: with hash routing the document path never changes,
  // so the build works under any GitHub Pages path without naming the repo.
  base: './',
  resolve: {
    // `@/…` is `src/…`. The alias is read from the `paths` of tsconfig.json, so it is written once.
    tsconfigPaths: true,
    alias: [
      // Monaco has its TypeScript worker bundled from source, which takes a build a quarter more memory.
      // The site serves the built one (see src/lib/monaco.ts), so what stands here is never started.
      { find: 'ts.worker.js', replacement: 'monaco-editor/editor/editor.worker.js' },
      // @typespec/playground asks for all of Monaco, with every language it knows. This is the part
      // src/lib/monaco.ts builds on, so TypeSpec is registered with the editors the site draws.
      { find: /^monaco-editor$/u, replacement: 'monaco-editor/editor/editor.api.js' },
      // Scalar built for the browser, which brings its styles with it. Its sources are 5,000 modules,
      // as many as all the rest of the site.
      {
        find: /^@scalar\/api-reference$/u,
        replacement: `${import.meta.dirname}/node_modules/@scalar/api-reference/dist/browser/standalone.esm.js`,
      },
    ],
  },
  optimizeDeps: {
    // What src/lib/mock-worker.ts imports. `vp dev` does not look into a worker before it runs, and
    // would then bundle every dependency anew and load the page again.
    include: [
      '@faker-js/faker/locale/en',
      '@faker-js/faker/locale/ja',
      '@hono/zod-openapi',
      'hono/cookie',
      'hono/http-exception',
    ],
  },
  build: {
    // The compiler is what the page's import map says it is, for TypeSpec's libraries to share.
    rolldownOptions: { external: ['@typespec/compiler'] },
  },
  // tanstackRouter generates src/routeTree.gen.ts from src/routes and must come before react().
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    types,
    // Bundles the compiler and its libraries for the browser, and writes the import map to them.
    typespecBundlePlugin({ folderName: 'typespec', libraries: LIBRARIES }),
  ],
  lint: {
    // Setting `plugins` replaces oxlint's default list, so the defaults are restated before react.
    plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'react'],
    options: {
      typeAware: true,
      typeCheck: true,
      // A disable comment that silences nothing is an error, so none outlives its reason.
      reportUnusedDisableDirectives: 'error',
      // `vp check` passes on a warning. Nothing here is meant as one, so a rule that defaults
      // to `warn` fails the check like the rest.
      denyWarnings: true,
    },
    rules: {
      // Only a component or a use*** calls a hook, which is what makes "a use*** lives in
      // hooks/" mean something.
      'react/rules-of-hooks': 'error',
      // The layout of src (the top of this file): another folder is reached by its alias.
      'no-restricted-imports': ['error', { patterns: [relativeImport] }],
    },
    overrides: [
      // routes/: a page put together. No state, no effect, nothing of lib/ but its types.
      {
        files: ['src/routes/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            { paths: [...stateAndEffects, kitHelpers], patterns: [relativeImport, libImport] },
          ],
          'no-restricted-globals': ['error', ...outsideWorld],
        },
      },
      // features/: the UI of one feature. What it knows comes from hooks, what it draws from
      // components, and no other feature is part of it.
      {
        files: ['src/features/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              paths: [...stateAndEffects, kitHelpers],
              patterns: [relativeImport, otherFeatureImport, routeImport, libImport],
            },
          ],
          'no-restricted-globals': ['error', ...outsideWorld],
        },
      },
      // components/: pure components. No hook, no feature, nothing outside the function.
      {
        files: ['src/components/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              paths: [...stateAndEffects, kitHelpers, kitHooks, routerImport],
              patterns: [relativeImport, featureImport, hookImport, routeImport, libImport],
            },
          ],
          'no-restricted-globals': ['error', ...outsideWorld],
        },
      },
      // components/ui/: the parts with one job. No other component either.
      {
        files: ['src/components/ui/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              paths: [...stateAndEffects, kitHelpers, kitHooks, routerImport],
              patterns: [
                relativeImport,
                featureImport,
                hookImport,
                routeImport,
                libImport,
                otherComponentImport,
              ],
            },
          ],
        },
      },
      // hooks/: use***, and nothing else. A hook draws nothing, and belongs to no feature.
      {
        files: ['src/hooks/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            { patterns: [relativeImport, componentImport, featureImport, routeImport] },
          ],
          // Why: what a file of hooks/ gives the rest is a hook, named as one.
          // No:  export const PAGE_SIZE = 100   export function rowsOf() {}   export default useRows
          // Yes: export function useRows() {}
          // The pattern is every name that does not begin `use` and a capital, spelt without a
          // look-ahead, which oxlint's regular expressions do not have.
          'no-restricted-exports': [
            'error',
            {
              restrictedNamedExportsPattern: '^([^u]|u([^s]|$)|us([^e]|$)|use([^A-Z]|$))',
              restrictDefaultExports: {
                direct: true,
                named: true,
                defaultFrom: true,
                namedFrom: true,
                namespaceFrom: true,
              },
            },
          ],
        },
      },
      // lib/: what runs without React. It depends on none of the layers above it.
      {
        files: ['src/lib/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              paths: reactImports,
              patterns: [relativeImport, componentImport, featureImport, hookImport, routeImport],
            },
          ],
        },
      },
    ],
  },
  fmt: {
    singleQuote: true,
    semi: false,
    sortImports: {},
  },
})
