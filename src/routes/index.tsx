import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: () => <h1 className="mt-8 text-4xl font-bold">hello</h1>,
})
