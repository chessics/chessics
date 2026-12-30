import { REPORT_COLUMN_WIDE } from '@/components/report/column'
import '@/components/report/sheet/sheet.css'

export default function Loading() {
  return (
    <div className={REPORT_COLUMN_WIDE}>
      <div className="sheet sheet-loading">
        <div className="sheet-head"><p role="status">Loading the report</p></div>
        <div className="sheet-stage"><div className="stage"><div className="stage-top" /><div className="stage-wood" /></div></div>
      </div>
    </div>
  )
}
