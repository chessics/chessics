const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function reportParam(value: string | string[] | null | undefined): string | null {
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null
}

export const trainReportHref = (reportId: string): string => `/train?report=${encodeURIComponent(reportId)}`
export const reportHref = (reportId: string): string => `/workbench/batch/${encodeURIComponent(reportId)}`

export function inReport<T extends { game_id: string }>(rows: T[], gameIds: readonly string[]): T[] {
  const games = new Set(gameIds)
  return rows.filter(row => games.has(row.game_id))
}
