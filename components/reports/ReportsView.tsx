import Link from 'next/link'
import BatchReportSummary from '@/components/workbench/BatchReportSummary'
import type { WorkbenchReport } from '@/lib/workbench/load'
import type { ReportLines } from '@/lib/workbench/reports-page'
import ReportDesk from './ReportDesk'
import ReportFrame from './ReportFrame'
import './reports.css'

export default function ReportsView({ report, lines, reportV2 }: { report: WorkbenchReport | null;  lines?: ReportLines | null; reportV2: boolean }) {
  const title = <h1 className="report-title">Reports</h1>
  if (!report) {
    return (
      <div className="reports-page">
        <ReportFrame start>
          {title}
          <h2 className="report-headline">Sign in to see your reports.</h2>
          <p className="report-meta">New here? Analyze your last games first, then sign up to keep the results.</p>
          <div className="report-actions">
            <a href="/login" className="editorial-action">Sign in</a>
            <a href="/signup" className="report-link">Sign up</a>
            <a href="/" className="report-link">Analyze my games</a>
          </div>
        </ReportFrame>
      </div>
    )
  }
  if (report.loadFailed) {
    return (
      <div className="reports-page">
        <ReportFrame>
          {title}
          <h2 className="report-headline">Your report didn’t load.</h2>
          <p className="report-meta">Nothing was lost. Reload the page to try again.</p>
          <div className="report-actions"><a href="/reports" className="editorial-action">Reload the page</a></div>
        </ReportFrame>
      </div>
    )
  }
  if (!report.latestBatch) {
    return (
      <div className="reports-page">
        <ReportFrame start>
          {title}
          <h2 className="report-headline">No report yet.</h2>
          <p className="report-meta">Analyze your last games to see where they went wrong.</p>
          <div className="report-actions"><Link href="/analyze" className="editorial-action">Analyze my games</Link></div>
        </ReportFrame>
      </div>
    )
  }
  return (
    <div className="reports-page">
      <ReportDesk earlier={report.earlier} lines={lines ?? null}>
        <BatchReportSummary
          latestBatch={report.latestBatch}
          trajectories={report.trajectories}
          results={report.results}
          recounted={report.recounted}
          outOfNowhere={report.outOfNowhere}
          chainGames={report.chainGames}
          reportV2={reportV2}
          headline={report.headline}
        />
      </ReportDesk>
    </div>
  )
}
