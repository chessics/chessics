export class PgnFile {
  private readonly batches: { blob: Blob; starts: number[]; first: number }[] = []
  private count = 0
  private readonly text = new TextEncoder()

  add(pgns: readonly string[]): void {
    const parts = pgns.map((p) => this.text.encode(p)), starts = [0]
    for (const p of parts) starts.push(starts[starts.length - 1]! + p.length)
    this.batches.push({ blob: new Blob(parts), starts, first: this.count })
    this.count += pgns.length
  }

  private stretches(ids: readonly number[]): [Blob, number, number][] {
    const out: [Blob, number, number][] = []
    let b = 0
    for (const id of ids) {
      while (id >= this.batches[b]!.first + this.batches[b]!.starts.length - 1) b++
      const { blob, starts, first } = this.batches[b]!, from = starts[id - first]!, to = starts[id - first + 1]!, last = out[out.length - 1]
      if (last && last[0] === blob && last[2] === from) last[2] = to
      else out.push([blob, from, to])
    }
    return out
  }

  bytes(ids: readonly number[]): number { return this.stretches(ids).reduce((n, [, from, to]) => n + to - from, 0) }
  make(ids: readonly number[]): Blob { return new Blob(this.stretches(ids).map(([blob, from, to]) => blob.slice(from, to)), { type: 'application/x-chess-pgn' }) }
}

export const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`)
