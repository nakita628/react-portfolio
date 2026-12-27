/** The way out of a page that cannot go on, such as a studio whose engines did not load. */
export function useReload() {
  return () => {
    window.location.reload()
  }
}
