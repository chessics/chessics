import SectionLinks from './SectionLinks'
import { MessageSquare } from 'lucide-react'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import SettingsMenu from './SettingsMenu'

export default function Sidebar({
  linkedAccounts = false,
  signedIn = false,
  course = false,
}: {
  signedIn?: boolean
  course?: boolean
  linkedAccounts?: boolean
}) {
  return (
    <nav
      aria-label="Sections"
      data-app-bar
      className="flex flex-wrap items-center gap-1 border-b px-2 py-1 sm:flex-col sm:flex-nowrap sm:items-stretch sm:border-b-0 sm:border-r sm:py-4 shrink-0 sm:z-[2] sm:sticky sm:top-14 sm:self-start sm:h-[calc(100vh-3.5rem)]"
      style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
    >
      <SectionLinks course={course} />
      <div className="hidden sm:flex sm:flex-col sm:mt-auto">
        <FeedbackButton signedIn={signedIn} className="bar-quiet inline-flex w-full items-center gap-1.5 px-2 py-2 text-sm">
          <MessageSquare size={16} aria-hidden />
          Feedback
        </FeedbackButton>
        <SettingsMenu variant="sidebar" linkedAccounts={linkedAccounts} signedIn={signedIn} />
      </div>
    </nav>
  )
}
