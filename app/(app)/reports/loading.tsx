import ReportFrame from '@/components/reports/ReportFrame'

export default function Loading() {
  return (
    <div className="reports-page">
      <ReportFrame>
        <h1 className="report-title">Reports</h1>
        <p role="status" className="report-headline" data-quiet="">Loading your report</p>
      </ReportFrame>
    </div>
  )
}
