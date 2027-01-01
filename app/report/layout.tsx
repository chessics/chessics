import type { Metadata } from 'next'
import { NOT_IN_SEARCH } from '@/lib/site'

export const metadata: Metadata = { title: 'Your report', ...NOT_IN_SEARCH }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
