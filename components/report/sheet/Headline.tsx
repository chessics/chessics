import { clinging, headlineDoor } from '@/lib/report/sheet'
import type { Points } from './use-pointed'

export default function Headline({ text, pressed, onPress, slice, points }: { text: string; pressed: boolean; onPress: (() => void) | null; slice?: string; points?: ReturnType<Points> }) {
  const door = onPress ? headlineDoor(text) : null
  if (!door) return <h1>{text}</h1>
  const [mark, rest] = clinging(door.after)
  return (
    <h1>
      {door.before}
      <span className="sheet-count">
        <button type="button" {...points} aria-pressed={pressed} onClick={onPress!} data-slice={slice}>{door.door}</button>
        {mark}
      </span>
      {rest}
    </h1>
  )
}
