import Link from 'next/link'
import BatchControls from '@/components/workbench/BatchControls'
import Diagnosis from '@/components/diagnosis/Diagnosis'
import SittingLine from '@/components/diagnosis/SittingLine'
import { REPORT_COLUMN_WIDE } from '@/components/report/column'
import type { Verdict } from '@/lib/diagnosis/verdict'
import type { Finding } from '@/lib/diagnosis/finding'
import type { SittingReport } from '@/lib/diagnosis/sittings'
import type { BlunderReport as BlunderReportData } from '@/lib/report/blunder-report'
import type { StripGame } from '@/lib/report/game-strip'
import PlainSheet from '@/components/report/sheet/PlainSheet'
import ReportSheet from '@/components/report/sheet/ReportSheet'
import { countNoun } from '@/lib/count-noun'

export interface ReportGame extends StripGame {
  accuracy: number | null
  evaluated: boolean
  opening?: string | null
  color?: 'white' | 'black' | null
}

export interface ReportViewProps {
  id: string
  gameCount: number
  generatedAt: string
  verdict: Verdict | null
  tail: string | null
  games: ReportGame[]
  affected: ReadonlySet<string>
  blunders: BlunderReportData | null
  findings: Finding[]
  opened?: string
  initialTag?: string
  fatigue: SittingReport | null
  rating: number | null
  accuracy: number | null
  delta: number | null
  username: string | null
  platform: 'chess.com' | 'lichess' | null
  calibrationLevel: number
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function ReportView({ id, gameCount, generatedAt, verdict, tail, games, affected, blunders, findings, opened, initialTag, fatigue, rating, accuracy, delta, username, platform, calibrationLevel }: ReportViewProps) {
  const meta = (
    <div className="sheet-meta">
      <Link href="/reports" className="sheet-link">Back to reports</Link>
      <p>{countNoun(gameCount, 'game')}, {formatDate(generatedAt)}</p>
    </div>
  )
  const facts = (
    <dl className="sheet-facts">
      <div><dt>Rating</dt><dd>{rating ?? '—'}</dd></div>
      <div><dt>Accuracy</dt><dd>{accuracy !== null ? `${accuracy}%` : '—'}</dd></div>
      {delta !== null && <div><dt>Change since the last report</dt><dd>{delta >= 0 ? '+' : '−'}{Math.abs(delta)}%</dd></div>}
    </dl>
  )
  const shared = { meta, facts, headline: verdict?.text ?? null, line: verdict?.line ?? null, needsMoreGames: !!verdict?.needsMoreGames, tail, games }
  const sitting = fatigue && <SittingLine line={fatigue} reviewLinks rows />
  const more = <BatchControls username={username} platform={platform} calibrationLevel={calibrationLevel} isGuest={false} gameCount={gameCount} />
  return (
    <div className={`flex flex-col gap-[72px] ${REPORT_COLUMN_WIDE}`}>
      {blunders ? (
        <ReportSheet id={id} {...shared} report={blunders} opened={opened} reviewLinks after={more}>{sitting}</ReportSheet>
      ) : (
        <PlainSheet id={id} {...shared} affected={Array.from(affected)}>
          {(findings.length > 0 || !verdict?.needsMoreGames) && <Diagnosis findings={findings} reviewLinks initialTag={initialTag} />}
          {sitting}
        </PlainSheet>
      )}
      {!blunders && more}
    </div>
  )
}
