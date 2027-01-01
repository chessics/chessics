import type { Metadata } from 'next'
import { NOT_IN_SEARCH } from '@/lib/site'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { INVALID_LINK_PATH, RECOVERY_ACCOUNT_COOKIE } from '@/lib/auth/password-recovery'
import AuthShell from '@/components/auth/AuthShell'
import s from '@/components/auth/auth.module.css'
import { NewPassword } from '../RecoveryForm'

export const metadata: Metadata = { title: 'Set a new password', ...NOT_IN_SEARCH }

export default async function ResetPasswordPage(props: { searchParams: Promise<{ updated?: string }> }) {
  const searchParams = await props.searchParams;
  if (searchParams.updated === '1') {
    return (
      <AuthShell scene="quiet" story="Your move.">
        <div>
          <h1 className={`font-headline ${s.title}`}>Password updated</h1>
          <p className={s.lead}>Use it the next time you sign in.</p>
        </div>
        <Link href="/workbench" className={`${s.submit} ${s.submitLink}`}>Go to your report</Link>
      </AuthShell>
    )
  }

  const account = (await cookies()).get(RECOVERY_ACCOUNT_COOKIE)?.value
  if (!account) redirect(INVALID_LINK_PATH)
  return (
    <AuthShell scene="fresh" story="Set them up again.">
      <NewPassword account={account} />
    </AuthShell>
  )
}
