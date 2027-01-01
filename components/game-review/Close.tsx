export default function Close({ id, title, ready, children }: { id: string; title: string; ready?: boolean; children: React.ReactNode }) {
  return (
    <section className="gr-close" aria-labelledby={id}>
      <picture>
        <source media="(max-width: 760px)" srcSet="/auth/fresh-phone.webp" width={1290} height={1060} />
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
        <img src="/auth/fresh-1440.webp" srcSet="/auth/fresh-1440.webp 1440w, /auth/fresh-2880.webp 2880w" sizes="100vw" width={1440} height={900} alt="" loading={ready ? 'eager' : 'lazy'} />
      </picture>
      <div>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </section>
  )
}
