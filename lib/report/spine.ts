import type { Finding, InstanceFacts } from '../diagnosis/finding'
import { suddenBlunderFinding, withSuddenFinding } from '../diagnosis/out-of-nowhere'
import type { Verdict } from '../diagnosis/verdict'

export function reportFindings(input: {
  verdict: Verdict | null
  findings: readonly Finding[]
  sudden: readonly InstanceFacts[]
  gameCount: number
}): Finding[] {
  return withSuddenFinding(input.findings, suddenBlunderFinding(input.sudden, input.gameCount), !!input.verdict?.suddenLeads)
}
