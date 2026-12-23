'use client'

import Link from 'next/link'
import { useState } from 'react'
import { cleanUsername, PLATFORM_LABEL, type AccountPlatform } from '@/lib/accounts/rules'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'
import RankLoader from './RankLoader'
import SlidingTabs from './SlidingTabs'
import ReplayBoard, { PLAY_MS } from './ReplayBoard'
import type { ImportRefusal } from './use-live-import'
import type { GameReplay } from '@/lib/games/replay'

const SITES = (['chess_com', 'lichess'] as const).map((value) => ({ value, label: PLATFORM_LABEL[value] }))

function refusal(code: ImportRefusal, site: string, name: string): string {
  if (code === 'username_not_found') return `${site} has no player called ${name}. Check the spelling.`
  if (code === 'site_unavailable') return `${site} didn’t answer. Try again in a minute.`
  if (code === 'invalid_username') return 'That doesn’t look like a username. Use letters, digits, _ and -.'
  return 'Your games couldn’t be fetched. Try again.'
}

export default function ConnectAccount({ onConnect, fetching, nothingFound, example }: {
  onConnect: (account: { platform: AccountPlatform; username: string }) => Promise<ImportRefusal | null>
  fetching: string | null
  nothingFound: boolean
  example: GameReplay | null
}) {
  const [platform, setPlatform] = useState<AccountPlatform>('chess_com')
  const [username, setUsername] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const site = PLATFORM_LABEL[platform]

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (fetching) return
    const name = cleanUsername(username)
    if (!name) return setProblem(username.trim() ? refusal('invalid_username', site, '') : `Enter your ${site} username first.`)
    setProblem(null)
    const code = await onConnect({ platform, username: name })
    if (code) setProblem(refusal(code, site, name))
  }

  return (
    <div className="lib-connect-page">
    <div className="lib-connect">
      <h2>No games yet.</h2>
      <p>Enter your username to see your rapid and blitz games here.</p>
      <form onSubmit={submit}>
        <SlidingTabs label="Site" value={platform} options={SITES} onChange={setPlatform} />
        <div className="lib-connect-line">
          <input
            {...CHESS_USERNAME_FIELD}
            aria-label={chessUsernameText(`${site} username`)}
            aria-describedby={problem ? 'lib-connect-problem' : undefined}
            aria-invalid={problem ? true : undefined}
            placeholder={chessUsernameText(`${site} username`)}
            maxLength={50}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <button type="submit" className="editorial-action" aria-disabled={fetching ? true : undefined}>Get my games</button>
        </div>
        {problem ? (
          <p id="lib-connect-problem" role="alert" className="lib-connect-problem">{problem}</p>
        ) : nothingFound ? (
          <p role="status" className="lib-connect-problem">There are no rapid or blitz games on that account.</p>
        ) : null}
      </form>
      {fetching ? (
        <div className="lib-filling">
          <p role="status"><RankLoader /> {fetching}</p>
          <div aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 90}ms` }} />)}</div>
        </div>
      ) : (
        <p className="lib-connect-other">
          Want a full report instead? <Link href="/analyze">Analyze a batch of games</Link>
        </p>
      )}
    </div>
    {example && (
      <figure className="lib-example">
        <ReplayBoard replay={example} orientation="white" waiting pace={PLAY_MS} />
        <figcaption>Every game you import plays through like this one: Morphy at the Paris Opera, 1858.</figcaption>
      </figure>
    )}
    </div>
  )
}
