/** The type declarations of a library, by the path of the file: see the `types` plugin of vite.config.ts. */
declare module 'types:*' {
  const files: Readonly<Record<string, string>>
  export default files
}
