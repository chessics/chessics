import Link from 'next/link'

export default function SignInFooter({ confirming, guestInBrowser }: { confirming: boolean; guestInBrowser: boolean }) {
  if (confirming) return null
  return (
    <p>
      Already have an account?{' '}
      <Link href="/login">
        Sign in
      </Link>
      {guestInBrowser ? ' to keep the games you analyzed as a guest.' : ''}
    </p>
  )
}
