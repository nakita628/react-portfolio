import { createFileRoute } from '@tanstack/react-router'

import { Title } from '@/components/ui/title'

export const Route = createFileRoute('/')({
  component: () => <Title>hello</Title>,
})
