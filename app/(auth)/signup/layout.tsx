import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Sign up',
  description: 'Create a free Chessics account. Check up to 100 of your Chess.com or Lichess games together, keep your reports and practice positions from your own games.',
  alternates: { canonical: '/signup' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
