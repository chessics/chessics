import type { ReactNode } from 'react'
import ChessBoard from '@/components/workbench/ChessBoard'
import Lines from './Lines'
import './reports.css'

export default function ReportFrame({ start = false, children }: {  start?: boolean; children: ReactNode }) {
  return (
    <div className="report-stage" data-bare>
      <div className="report-words">{children}</div>
      <div className="report-board" aria-hidden="true"><div className="report-wood" data-drawn={start ? '' : undefined}>
        {start && <ChessBoard fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR" size="100%" coordinates={false} viewOnly />}
      </div></div>
      <div className="report-chart" aria-hidden="true">
        <Lines games={null} count={25} />
      </div>
    </div>
  )
}
