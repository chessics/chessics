import { playChime } from '@/lib/board/sound'
import { pref } from './store'

export type NotifyAccess = 'unsupported' | 'default' | 'granted' | 'denied'

export function notifyAccess(): NotifyAccess {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

export async function askToNotify(): Promise<NotifyAccess> {
  if (notifyAccess() !== 'default') return notifyAccess()
  try {
    const answer = await new Promise<NotificationPermission>((resolve, reject) => {
      const asked = Notification.requestPermission(resolve)
      asked?.then(resolve, reject)
    })
    return answer
  } catch {
    return notifyAccess()
  }
}

function send(title: string, body: string, href: string | null): boolean {
  if (notifyAccess() !== 'granted') return false
  try {
    const note = new Notification(title, { body, icon: '/apple-icon.png', tag: 'chessics-analysis' })
    note.onclick = () => {
      window.focus()
      note.close()
      if (href && window.location.pathname !== href) window.location.assign(href)
    }
    return true
  } catch {
    return false
  }
}

export function tellAnalysisDone({ title, body, href }: { title: string; body: string; href: string | null }) {
  const chime = pref('chime')
  if (chime !== 'off') playChime(chime)
  if (pref('notify') === 'on' && typeof document !== 'undefined' && (document.visibilityState === 'hidden' || !document.hasFocus())) send(title, body, href)
}

export function sendTestNotification(): boolean {
  return send('Your report is ready', 'This is a test. The real one opens your report.', null)
}
