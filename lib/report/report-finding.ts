import type { Finding } from '../diagnosis/finding'

export type ReportFinding = Finding & {
  link?: { href: string; text: string }
}
