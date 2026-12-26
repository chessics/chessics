import Link from 'next/link'
import { SOURCE_REPO_URL, sourceUrl } from '@/components/layout/SourceLink'
import { CONTACT_EMAIL } from '@/lib/site'
import { Group, Row } from './controls'

const NewTab = () => <span className="sr-only"> (opens in a new tab)</span>

export default function HelpSection() {
  return (
    <Group>
      <Row id="how" label="How Chessics works" hint="Where the moves and the numbers come from.">
        <Link href="/about" className="set-button">Read<span className="sr-only"> how Chessics works</span></Link>
      </Row>
      <Row id="contact" label="Ask a question" hint={`Opens an email to ${CONTACT_EMAIL}.`}>
        <a href={`mailto:${CONTACT_EMAIL}`} className="set-button">Write an email</a>
      </Row>
      <Row id="report-problem" label="Report a problem" hint="Opens a form on GitHub. You need a free account there, and anyone can read it.">
        <a href={`${SOURCE_REPO_URL}/issues/new`} target="_blank" rel="noopener noreferrer" className="set-button">Open GitHub<NewTab /></a>
      </Row>
      <Row id="privacy" label="Privacy policy" hint="What Chessics keeps, why, and who handles it.">
        <Link href="/privacy" className="set-button">Read<span className="sr-only"> the privacy policy</span></Link>
      </Row>
      <Row id="source" label="Source code" hint="Chessics is open source.">
        <a href={sourceUrl()} target="_blank" rel="noopener noreferrer" className="set-button">View<span className="sr-only"> the source code</span><NewTab /></a>
      </Row>
    </Group>
  )
}
