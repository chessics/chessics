import { scrollBehavior } from '@/lib/motion'

export function keepAboveFoot(row: HTMLElement | null | undefined): void {
  const panel = row?.closest<HTMLElement>('.training-panel')
  if (!row || !panel || getComputedStyle(panel).overflowY === 'visible') return
  const foot = panel.querySelector('.training-actions')
  const floor = foot ? foot.getBoundingClientRect().top : panel.getBoundingClientRect().bottom
  const box = row.getBoundingClientRect()
  const below = box.bottom - floor + 16
  const above = panel.getBoundingClientRect().top - box.top + 16
  if (below > 0) panel.scrollBy({ top: below, behavior: scrollBehavior() })
  else if (above > 0) panel.scrollBy({ top: -above, behavior: scrollBehavior() })
}
