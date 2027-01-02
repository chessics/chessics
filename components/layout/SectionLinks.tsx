'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, Crosshair, FileText, House, Route, TrendingUp } from 'lucide-react'
import { FLAGS } from '@/lib/flags'

const sections = [
  { href: '/workbench', label: 'Home', icon: House },
  { href: '/reports', label: 'Reports', icon: FileText },
  { href: '/course', label: 'Course', icon: Route },
  { href: '/train', label: 'Train', icon: Crosshair },
  { href: '/games', label: 'Games', icon: BookOpen },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
]

export default function SectionLinks({ course = false }: { course?: boolean }) {
  const pathname = usePathname()

  return sections.map(({ href, label, icon: Icon }) => {
    if (href === '/progress' && !FLAGS.progressPage) return null
    if (href === '/course' && !course) return null
    const current = isCurrent(href, pathname)
    return (
      <Link
        key={href}
        href={href}
        aria-current={current ? 'page' : undefined}
        className={`inline-flex items-center gap-1.5 px-2 py-2 text-sm transition-colors${course ? ' max-[359px]:px-1.5' : ''}`}
        style={{
          color: current ? 'var(--gold)' : 'var(--text-muted)',
          background: current ? 'rgb(var(--accent-rgb) / 0.1)' : 'transparent',
          fontWeight: current ? 500 : 400,
        }}
      >
        <Icon size={16} aria-hidden="true" className={course ? 'max-[479px]:hidden' : undefined} />
        {label}
      </Link>
    )
  })
}

export function isCurrent(href: string, pathname: string): boolean {
  if (href === '/workbench') return pathname === '/workbench'
  if (href === '/reports') return pathname === '/reports' || pathname.startsWith('/reports/') || pathname.startsWith('/workbench/batch/')
  if (href === '/games' && pathname === '/play') return true
  return pathname === href || pathname.startsWith(href + '/')
}
