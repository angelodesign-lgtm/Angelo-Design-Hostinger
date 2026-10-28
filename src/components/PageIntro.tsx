import type { ReactNode } from 'react'

export function PageIntro({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <section className="relative overflow-hidden border-b border-border/60 bg-soft-gradient">
      <div className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full bg-secondary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 left-1/3 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      <div className="container-page relative flex flex-col gap-6 py-12 sm:py-16 md:flex-row md:items-end md:justify-between">
        <div className="max-w-3xl">
          {eyebrow && (
            <p className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-primary">
              {eyebrow}
            </p>
          )}
          <h1 className="font-display text-3xl font-black tracking-tight text-foreground sm:text-5xl">
            {title}
          </h1>
          {description && (
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
    </section>
  )
}
