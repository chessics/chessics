import { CONTACT_EMAIL } from '@/lib/site'

export default function ContactLink() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: 3, overflowWrap: 'anywhere' }}>
      {CONTACT_EMAIL}
    </a>
  )
}
