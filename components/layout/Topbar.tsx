import Link from 'next/link'
import { MessageSquare } from 'lucide-react'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import SettingsMenu from './SettingsMenu'

export default function Topbar({ signedIn, linkedAccounts = false }: { signedIn: boolean; linkedAccounts?: boolean }) {
  return (
    <header
      data-app-bar
      className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14 shrink-0"
      style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        position: 'sticky',
        top: 0,
        zIndex: 50,
      }}
    >
      <Link href={signedIn ? '/workbench' : '/'} className="font-logo select-none" style={{ fontSize: 20, lineHeight: 1 }}>
        <span style={{ color: 'var(--text)' }}>chess</span>
        <span style={{ color: 'var(--text-muted)' }}>ics</span>
      </Link>

      <div className="flex items-center gap-3">
        {signedIn ? (
          <Link href="/analyze" className="topbar-action">
            Analyze games
          </Link>
        ) : (
          <Link href="/login" className="topbar-action">
            Sign in
          </Link>
        )}
        <div className="flex items-center gap-4 sm:hidden">
          <FeedbackButton signedIn={signedIn} aria-label="Feedback" tip="Feedback" className="bar-quiet settings-gear bar-square flex items-center justify-center">
            <MessageSquare size={14} aria-hidden />
          </FeedbackButton>
          <SettingsMenu linkedAccounts={linkedAccounts} signedIn={signedIn} />
        </div>
      </div>
    </header>
  )
}
