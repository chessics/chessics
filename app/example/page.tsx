import { publicPageMetadata } from '@/lib/public-page-metadata'
import Link from 'next/link'
import { REPORT_COLUMN_WIDE } from '@/components/report/column'
import ReportSheet from '@/components/report/sheet/ReportSheet'
import '@/components/report/guest/guest.css'
import { EXAMPLE_INTRO, exampleBoard, type ExampleReport } from '@/lib/diagnosis/example'
import data from './example-report.json'

const report = data as unknown as ExampleReport
const { headline } = report.blunders
const board = exampleBoard(report)
export const metadata = publicPageMetadata(
  '/example',
  'Example chess game review',
  "See where one player's rapid and blitz chess games went wrong. This example report shows the recurring mistake and the positions where it appeared.",
  {
    url: '/example/opengraph-image',
    alt: board ? `${board.label}. ${headline.text}` : headline.text,
  },
)

export default function ExamplePage() {
  return (
    <>
      <header className="guest-top" data-beside="">
        <div className={REPORT_COLUMN_WIDE}>
          <Link href="/" className="font-logo">chessics</Link>
          <nav aria-label="Site"><Link href="/" className="guest-join">Analyze your games</Link></nav>
        </div>
      </header>
      <main className="guest-page" data-beside="">
        <div className={REPORT_COLUMN_WIDE}>
          <ReportSheet
            id="example"
            meta={<p className="sheet-meta" data-example-intro>{EXAMPLE_INTRO}</p>}
            headline={headline.text}
            line={headline.line}
            tail={null}
            report={report.blunders}
            games={report.games}
            reviewLinks={false}
            action={{ href: '/', text: 'Analyze your games' }}
            facts={
              <dl className="sheet-facts">
                <div><dt>Rating</dt><dd>{report.rating ?? '—'}</dd></div>
                <div><dt>Accuracy</dt><dd>{report.accuracy}%</dd></div>
              </dl>
            }
          />
        </div>
      </main>
    </>
  )
}
