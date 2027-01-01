import type { ReactNode } from 'react'
import Link from 'next/link'
import { publicPageMetadata } from '@/lib/public-page-metadata'
import { CONTACT_EMAIL } from '@/lib/site'
import ContactLink from '@/components/layout/ContactLink'

export const metadata = publicPageMetadata(
  '/privacy',
  'Privacy policy: what Chessics keeps about your chess games',
  'What Chessics keeps when it reviews your chess games, why, who handles it, how long it stays, and how to get a copy or have it deleted.',
)

const UPDATED = 'January 1, 2027'

type Line = readonly [string, ReactNode]

const SECTIONS: ReadonlyArray<{ heading: string; before?: ReactNode; lines?: readonly Line[]; after?: ReactNode }> = [
  {
    heading: 'If you have an account',
    before: 'Chessics keeps:',
    lines: [
      ['Your login', 'Your email address and password. The sign-in service stores the password scrambled, so nobody at Chessics can read it. It also notes the internet address and browser of each sign-in.'],
      ['Your chess names', 'The Chess.com and Lichess usernames you analyze or link.'],
      ['Your games', 'The moves, date, result, clock times and opening, and both players’ usernames and ratings. New games are brought in when you visit, and for 30 days after, so they can be reviewed before you come back.'],
      ['What the engine found', 'The score of each move, your mistakes and your reports.'],
      ['Your training', 'The moves you draw and play in training, the course and play-outs, whether they were right, and how long an answer took.'],
      ['Your settings', 'So they follow you to your other devices.'],
      ['A few steps', 'Such as signing up, starting an analysis or answering a position. They are linked to your account and show which parts of Chessics get used. Starting an analysis also notes the kind of site you came from, such as Google or Reddit.'],
    ],
  },
  {
    heading: 'If you don’t have an account',
    lines: [
      ['Your report', 'The username you type, up to 10 of that player’s recent games and the report made from them. They are deleted after 7 days.'],
      ['A random code', 'Kept in your browser, so you can come back to the report.'],
      ['A few steps', 'Such as starting an analysis, linked to a scrambled version of that code. If you sign up, they can be linked to your account. They also note the kind of site you came from, such as Google or Reddit.'],
      ['A single game review', 'Your browser gets the game from Chess.com or Lichess and checks it itself. Chessics only counts that a review was done, on which chess site, and the kind of site you came from.'],
      ['Your internet address', 'Used for up to two days to stop one visitor from overloading the site.'],
    ],
  },
  {
    heading: 'If you never used Chessics',
    before: 'A chess game has two players. When someone reviews a game they played against you, Chessics keeps your username, your rating at the time and the moves. Anyone can also type a username to see a report on that player’s public games.',
    after: <>All of it comes from the public pages of Chess.com and Lichess. To have your username removed, write to <ContactLink /> with the username and the site it is on.</>,
  },
  {
    heading: 'Why Chessics uses it',
    before: 'To give you what you asked for: your account, games, reports and training. And because there is a fair reason to: reviewing a game needs both players’ moves, the site has to be kept safe, and it helps to know which parts get used and what people think of them. You can object to that second group by email.',
    after: 'There are no ads, and your data is not sold.',
  },
  {
    heading: 'AI',
    before: 'Stockfish, a chess engine, finds the mistakes. Some sentences in a report may be written by Claude, an AI model made by Anthropic. It is sent moves, the names of mistakes, how often they happened and the reading level you chose, and never your username or email. AI sentences can be wrong, so check them against the board.',
  },
  {
    heading: 'Who else handles it',
    before: 'These services run parts of Chessics and get only what that part needs. They may store it outside your country, including in the United States.',
    lines: [
      ['Supabase', 'The database and sign-in.'],
      ['Vercel', 'Hosts the site and counts page visits.'],
      ['Upstash', 'Reports made without an account, the waiting line for analyses, and limits.'],
      ['Hack Club Nest', 'The server that runs the chess engine. Its log notes the username of each analysis.'],
      ['Anthropic', 'Writes some report sentences, from chess facts only.'],
      ['Chess.com and Lichess', 'Are asked for a player’s public games by username.'],
      ['YouTube', 'Plays a course video, only after you press play.'],
      ['Resend', 'Emails your feedback to Chessics, and emails you a code to confirm your address.'],
      ['Cloudflare', 'Checks that a sign-up, a sign-in or a password reset comes from a person. It sees your internet address and details of your browser.'],
      ['Have I Been Pwned', 'Says whether a new password has been leaked by another site. It is sent five characters of a scrambled version, never the password or your email.'],
      ['Zoho', 'Carries the email between you and the person who runs Chessics.'],
    ],
    after: 'Data can also be handed over when the law requires it.',
  },
  {
    heading: 'Emails you may get',
    before: 'If you have an account, the person who runs Chessics may email you to ask what you think of it. Reply that you don’t want these and you won’t get another.',
  },
  {
    heading: 'Feedback you send',
    before: 'Chessics keeps what you write, the page you were on, your browser and your screen size. If you report a problem with a board, the position and what the page said about it go along. So does your email address, if you type it. With an account you can add a screenshot, the note is linked to the account, and any answer goes to its email.',
  },
  {
    heading: 'Links you share',
    before: 'If you share a position, anyone with the link sees the board and the move you played, not your name. Visits to it are counted once each, using a scrambled version of the visitor’s internet address that is kept for 30 days.',
  },
  {
    heading: 'Cookies and visits',
    before: 'There are no advertising cookies. Chessics uses cookies and your browser’s storage to keep you signed in, and to remember which chess account you are viewing, your settings, your report and what you have already seen.',
    after: <>Vercel counts which pages get opened, without cookies. You can turn that off in <Inline href="/settings/data">Settings, under Your data</Inline>. That switch doesn’t stop the few steps described above. Chessics doesn’t follow you across other sites, so it doesn’t respond to “Do Not Track” signals.</>,
  },
  {
    heading: 'How long it stays',
    lines: [
      ['Your account', 'Until you delete it.'],
      ['Reports without an account', '7 days.'],
      ['Feedback', 'Until you delete your account. Without one, until you ask for it to be removed. The emailed copy goes when you ask.'],
      ['Steps counted without an account', 'No end date yet. They hold no name, username or internet address.'],
    ],
    after: 'After you delete your account, some temporary copies and markers expire by themselves within 100 days. The engine server’s log and any backups go when newer ones replace them.',
  },
  {
    heading: 'Your choices',
    before: <>You can download everything you did here, or delete your account, in <Inline href="/settings/data">Settings, under Your data</Inline>. Your games stay on Chess.com and Lichess.</>,
    after: <>To ask what is kept about you, correct it, object to it or have it removed, write to <ContactLink />. You’ll get an answer within 30 days. In the EU or UK you can also complain to your data protection regulator.</>,
  },
  {
    heading: 'Children',
    before: <>Chessics isn’t made for children under 13 and doesn’t knowingly keep their data. If you think a child under 13 has an account, write to <ContactLink /> and it will be deleted.</>,
  },
  {
    heading: 'Safety',
    before: 'Connections are encrypted, and the database lets each account read only its own data. No site is perfectly safe. If a breach affects you, you’ll be told as the law requires.',
  },
  {
    heading: 'Changes',
    before: 'When this page changes, so does the date at the top. A change that matters will also be announced on the site.',
  },
]

function Inline({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: 3 }}>{children}</Link>
}

const BODY = { color: 'var(--text-muted)', lineHeight: 1.6 } as const

export default function PrivacyPage() {
  return (
    <main className="plain-page min-h-screen px-6 pt-20 pb-16 sm:px-16 sm:pt-28" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-xl flex flex-col gap-8">
        <Link href="/" className="font-logo self-start" style={{ fontSize: 28, lineHeight: 1, color: 'var(--text)' }}>
          chess<span style={{ color: 'var(--gold)' }}>ics</span>
        </Link>
        <div>
          <h1 className="font-headline" style={{ fontSize: 34, lineHeight: 1.2, fontWeight: 500, color: 'var(--text)' }}>Privacy policy</h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>Last updated {UPDATED}</p>
        </div>
        <p className="text-base" style={{ color: 'var(--text)', lineHeight: 1.6 }}>
          Chessics reviews chess games. It reads them from public pages and never asks for your Chess.com or Lichess password. This page says what it keeps, why, and how to have it removed.
        </p>
        <p className="text-base" style={{ color: 'var(--text)', lineHeight: 1.6 }}>
          Questions? Write to <ContactLink />, the person who runs Chessics.
        </p>
        {SECTIONS.map((s) => (
          <section key={s.heading} className="flex flex-col gap-3">
            <hr className="hairline w-full" />
            <h2 className="font-headline" style={{ fontSize: 24, fontWeight: 500, color: 'var(--text)' }}>{s.heading}</h2>
            {s.before && <p className="text-base" style={BODY}>{s.before}</p>}
            {s.lines && (
              <dl className="flex flex-col gap-3">
                {s.lines.map(([name, about]) => (
                  <div key={name}>
                    <dt className="text-base font-medium" style={{ color: 'var(--text)', lineHeight: 1.6 }}>{name}</dt>
                    <dd className="text-base" style={BODY}>{about}</dd>
                  </div>
                ))}
              </dl>
            )}
            {s.after && <p className="text-base" style={BODY}>{s.after}</p>}
          </section>
        ))}
        <hr className="hairline w-full" />
        <p className="text-sm" style={BODY}>Chessics is not affiliated with Chess.com or Lichess.</p>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--gold)', textDecoration: 'underline' }}>Ask a question</a>
          <Link href="/about" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>How Chessics works</Link>
        </div>
      </div>
    </main>
  )
}
