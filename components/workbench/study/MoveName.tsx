export default function MoveName({ name }: { name: string }) {
  const [, number, rest] = /^(\d+)\.( .*)$/.exec(name) ?? []
  return number ? <>{number}<span className="move-stop">.</span>{rest}</> : <>{name}</>
}
