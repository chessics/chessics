import SectionLinks from './SectionLinks'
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
      <div className="hidden sm:block sm:mt-auto">
        <SettingsMenu variant="sidebar" linkedAccounts={linkedAccounts} signedIn={signedIn} />
      </div>
    </nav>
  )
}
