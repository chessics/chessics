'use client'

import { useEffect, useState } from 'react'
import s from './lost-games.module.css'

export default function Cite({ text }: { text: string }) {
  const [said, setSaid] = useState<'' | 'Copied' | 'Select the text to copy it'>('')
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 2500); return () => clearTimeout(t) }, [said])
  return (
    <div className={s.cite}>
      <p>{text}</p>
      <button type="button" onClick={() => { (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(() => setSaid('Copied'), () => setSaid('Select the text to copy it')) }}>Copy this citation</button>
      <span role="status">{said}</span>
    </div>
  )
}
