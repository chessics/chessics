import type { Metadata } from 'next'
import { NOT_IN_SEARCH } from '@/lib/site'

export const metadata: Metadata = { title: 'Reading your games', ...NOT_IN_SEARCH }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
