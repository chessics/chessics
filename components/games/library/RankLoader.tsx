export default function RankLoader() {
  return (
    <span className="lib-rank" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 90}ms` }} />)}
    </span>
  )
}
