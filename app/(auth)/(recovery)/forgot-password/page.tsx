import type { Metadata } from 'next'
import { NOT_IN_SEARCH } from '@/lib/site'
import AuthShell from '@/components/auth/AuthShell'
import { RequestLink } from '../RecoveryForm'

export const metadata: Metadata = { title: 'Reset your password', ...NOT_IN_SEARCH }

export default async function ForgotPasswordPage(props: { searchParams: Promise<{ error?: string }> }) {
  const searchParams = await props.searchParams;
  return (
    <AuthShell scene="fresh" story="Set them up again.">
      <RequestLink invalidLink={searchParams.error === 'link'} />
    </AuthShell>
  )
}
