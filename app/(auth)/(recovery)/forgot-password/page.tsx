import type { Metadata } from 'next'
import AuthShell from '@/components/auth/AuthShell'
import { RequestLink } from '../RecoveryForm'

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPasswordPage({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <AuthShell scene="fresh" story="Set them up again.">
      <RequestLink invalidLink={searchParams.error === 'link'} />
    </AuthShell>
  )
}
