import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  // Relative asset URLs: with hash routing the document path never changes,
  // so the build works under any GitHub Pages path without naming the repo.
  base: './',
  // tanstackRouter generates src/routeTree.gen.ts from src/routes and must come before react().
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    singleQuote: true,
    semi: false,
    sortImports: {},
  },
})
