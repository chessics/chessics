export default function Piece({ name, color = 'white' }: { name: string; color?: 'white' | 'black' }) {
  return <span className="cg-wrap sheet-piece" aria-hidden="true" dangerouslySetInnerHTML={{ __html: `<piece class="${name} ${color}"></piece>` }} />
}
