'use client'

import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import Link from 'next/link'
import { trainReportHref } from '@/lib/training/report-scope'
import ReportStage from '@/components/reports/ReportStage'
import type { BatchPatternGroup, Trajectory } from '@/lib/supabase/types'
import { firstSentence } from '@/lib/first-sentence'
import { checkBatchProse } from '@/lib/prose/check'
import { sentenceCase } from '@/lib/diagnosis/finding'
import { countNoun } from '@/lib/count-noun'
import { MORE_GAMES_HINT } from '@/lib/diagnosis/verdict'
import { namedGroups } from '@/lib/report/named-groups'
import { findingHref } from '@/lib/workbench/finding-link'
import { SUDDEN_TAG } from '@/lib/diagnosis/out-of-nowhere'
import { headlineDoor } from '@/lib/report/timeline'
import type { ReportHeadline } from '@/lib/report/headline'

interface BatchReportSummaryProps {
  latestBatch: {
    id: string
    game_count: number
    calibration_level_used: number
    claude_narrative: string | null
    overall_accuracy: number | null
    accuracy_delta?: number | null
    pattern_groups: BatchPatternGroup[]
    game_ids: string[]
    generated_at: string
  } | null
  trajectories: Record<string, Trajectory>
  results?: Record<string, 'win' | 'loss' | 'draw' | null>
  recounted?: BatchPatternGroup[]
  outOfNowhere?: number | null
  chainGames?: number | null
  reportV2?: boolean
  headline?: ReportHeadline | null
}

function formatDate(dateStr: string, timeZone: string | undefined): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  })
}

function TrajectoryLabel({ trajectory }: { trajectory: Trajectory | undefined }) {
  if (trajectory === 'improving') return <span style={{ color: 'var(--good)' }}>↑ improving</span>
  if (trajectory === 'declining') return <span style={{ color: 'var(--oxblood)' }}>↓ worsening</span>
  if (trajectory === 'stable') return <span style={{ color: 'var(--text-muted)' }}>→ stable</span>
  return null
}

export default function BatchReportSummary({
  latestBatch,
  trajectories,
  results,
  recounted,
  outOfNowhere,
  chainGames,
  reportV2,
  headline: named,
}: BatchReportSummaryProps) {
  const timeZone = useDisplayTimeZone()
  if (!latestBatch) {
    return (
      <div
        className="p-10 flex flex-col items-center gap-4 text-center"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <p className="text-base font-medium" style={{ color: 'var(--text)' }}>
          No analysis yet
        </p>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Analyze your last games to find the habit behind your losses.
        </p>
        <Link
          href="/analyze"
          className="inline-flex items-center px-5 py-2.5 text-sm font-medium transition-opacity hover:opacity-80"
          style={{ background: 'var(--brass)', color: 'var(--on-accent)' }}
        >
          Analyze my games →
        </Link>
      </div>
    )
  }

  const byScore = (list: BatchPatternGroup[]) => [...list].sort((a, b) => b.score - a.score)
  const storedGroups = byScore(latestBatch.pattern_groups ?? [])
  const groups = namedGroups(recounted ? byScore(recounted) : storedGroups, reportV2 === true)
  const storedHeadline = storedGroups.find((g) => g.recurring) ?? null
  const headline = groups.find((g) => g.recurring) ?? null

  const storedVerdict = storedHeadline?.insight ?? (latestBatch.claude_narrative ? firstSentence(latestBatch.claude_narrative) : null)
  const verdict = checkBatchProse({
    storedVerdict,
    narrative: null,
    generatedAt: latestBatch.generated_at,
    gameCount: latestBatch.game_count,
    storedGroups,
    recounted: groups,
    results: results ? new Map(Object.entries(results)) : null,
    outOfNowhere,
    chainGames,
    suddenFirst: reportV2 === true,
    headline: named,
  }).verdict
  const sudden = verdict?.suddenLeads === true
  const counted = new Set(sudden ? [] : (headline?.gameIds ?? []))
  const tag = sudden ? named?.slice ?? SUDDEN_TAG : headline?.tag
  const door = verdict && tag ? headlineDoor(verdict.text) : null
  const rows = reportV2 === true && sudden ? [] : groups.filter((g) => !door || g.tag !== tag).slice(0, 4)

  return (
    <ReportStage reportId={latestBatch.id} count={new Set(latestBatch.game_ids ?? []).size || latestBatch.game_count} counted={counted}>
      <h1 className="report-title">Reports</h1>
      {verdict && (
        <h2 className="report-headline" data-long={verdict.text.length > 60 ? '' : undefined}>
          {door ? (
            <>
              {door.before}
              <Link href={findingHref(latestBatch.id, tag!)} prefetch={false}>{door.door}</Link>
              {door.after}
            </>
          ) : verdict.text}
        </h2>
      )}
      {verdict?.line && <p className="report-line-under">{verdict.line}</p>}
      <p className="report-meta">
        {!door && `${countNoun(latestBatch.game_count, 'game')} · `}{formatDate(latestBatch.generated_at, timeZone)}
        {latestBatch.overall_accuracy !== null && ` · ${latestBatch.overall_accuracy}% accuracy`}
      </p>
      {verdict?.needsMoreGames && (
        <Link href="/analyze" className="report-link">{MORE_GAMES_HINT}</Link>
      )}
      {rows.length > 0 && (
        <ul className="report-findings">
          {rows.map((g) => (
            <li key={g.tag}>
              <Link href={findingHref(latestBatch.id, g.tag)} prefetch={false}>
                <span>{sentenceCase(g.label)}</span>
                <TrajectoryLabel trajectory={trajectories[g.tag]} />
                <strong>{g.frequency} of {countNoun(latestBatch.game_count, 'game')}</strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="report-actions">
        <Link href={`/workbench/batch/${latestBatch.id}`} className="editorial-action">Open the report</Link>
        <Link href={trainReportHref(latestBatch.id)} className="report-link">Train positions from this report</Link>
      </div>
    </ReportStage>
  )
}
