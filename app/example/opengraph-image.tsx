import { ImageResponse } from 'next/og'
import { SOCIAL_CARD_SIZE } from '@/lib/public-page-metadata'
import { boardCardElement } from '@/components/share/share-card'
import { exampleBoard, type ExampleReport } from '@/lib/diagnosis/example'
import { socialCard } from '@/components/layout/social-card'
import data from './example-report.json'

export const size = SOCIAL_CARD_SIZE
export const contentType = 'image/png'

export default function ExampleImage() {
  const report = data as unknown as ExampleReport
  const board = exampleBoard(report)
  if (!board) return socialCard()
  return new ImageResponse(boardCardElement({
    ...board,
    headline: report.blunders.headline.text,
    headlineSize: 44,
  }), size)
}
