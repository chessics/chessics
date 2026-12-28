import Link from 'next/link'
import AuthScene from './AuthScene'
import s from './auth.module.css'

export default function AuthShell({ scene, story, children }: { scene: 'mate' | 'quiet'; story: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className={s.page} data-scene={scene}>
      <AuthScene scene={scene} />
      <div className={s.stage}>
        <Link href="/" className={`font-logo ${s.logo}`}>chessics</Link>
        <p className={`font-headline ${s.story}`}>{story}</p>
      </div>
      <div className={s.side}>
        <div className={s.column}>{children}</div>
      </div>
    </main>
  )
}
