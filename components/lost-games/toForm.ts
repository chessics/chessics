import { scrollBehavior } from '@/lib/motion'

export function toForm(e: React.MouseEvent<HTMLAnchorElement>) {
  const form = document.querySelector<HTMLElement>(e.currentTarget.hash)
  if (!form) return
  e.preventDefault()
  form.scrollIntoView({ behavior: scrollBehavior() })
  form.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
}
