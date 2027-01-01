export default function Close({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="gr-close" aria-labelledby={id}>
      <picture>
        <source media="(max-width: 760px)" srcSet="/auth/fresh-phone.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
        <img src="/auth/fresh-1440.webp" srcSet="/auth/fresh-1440.webp 1440w, /auth/fresh-2880.webp 2880w" sizes="100vw" alt="" loading="lazy" />
      </picture>
      <div>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </section>
  )
}
