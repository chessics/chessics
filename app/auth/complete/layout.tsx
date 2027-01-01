import type { Metadata } from 'next'
import { NOT_IN_SEARCH } from '@/lib/site'

export const metadata: Metadata = { title: 'Signing in', ...NOT_IN_SEARCH }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
