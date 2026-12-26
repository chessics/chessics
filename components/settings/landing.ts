export function controlIn(row: Pick<ParentNode, 'querySelector'>): HTMLElement | null {
  return row.querySelector<HTMLElement>('input:checked:not(:disabled)') ?? row.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled), a')
}
