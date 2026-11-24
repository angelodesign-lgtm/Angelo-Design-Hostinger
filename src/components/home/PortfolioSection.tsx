import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PortfolioItem } from '@/lib/types'
import { portfolioService } from '@/services/portfolio'
import pb from '@/lib/pocketbase/client'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

// Seção "Portfólio" da home: fotos dos trabalhos realizados (itens ativos do
// painel, na ordem definida). Sem itens ativos, a seção não renderiza.
export function PortfolioSection() {
  const [items, setItems] = useState<PortfolioItem[]>([])
  // Índice do item aberto no lightbox; null = fechado.
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  useEffect(() => {
    portfolioService
      .listActive()
      .then(setItems)
      .catch(() => setItems([]))
  }, [])

  // Setas do teclado navegam entre as fotos enquanto o lightbox está aberto.
  useEffect(() => {
    if (openIndex === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') setOpenIndex((i) => (i === null ? i : (i + 1) % items.length))
      if (event.key === 'ArrowLeft')
        setOpenIndex((i) => (i === null ? i : (i - 1 + items.length) % items.length))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openIndex, items.length])

  if (items.length === 0) return null

  const current = openIndex !== null ? items[openIndex] : null
  const fullUrl = (item: PortfolioItem) => pb.files.getURL(item as never, item.image)
  const thumbUrl = (item: PortfolioItem) =>
    pb.files.getURL(item as never, item.image, { thumb: '800x600' })

  return (
    <section className="container-page py-12 lg:py-14">
      <div className="mb-8">
        <p className="eyebrow">Nossos trabalhos</p>
        <h2 className="section-title">Portfólio</h2>
        <p className="mt-3 text-muted-foreground">
          Alguns dos trabalhos que já produzimos — toque em uma foto para ampliar.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setOpenIndex(index)}
            className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted text-left shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Ampliar ${item.title || 'trabalho'}`}
          >
            <img
              src={thumbUrl(item)}
              alt={item.title || 'Trabalho do portfólio'}
              loading="lazy"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
            <span className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/20 to-transparent p-4 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
              {item.category && (
                <span className="text-[10px] font-bold uppercase tracking-[.18em] text-white/75">
                  {item.category}
                </span>
              )}
              {item.title && (
                <span className="font-display text-base font-bold leading-tight">{item.title}</span>
              )}
            </span>
          </button>
        ))}
      </div>

      <Dialog open={current !== null} onOpenChange={(open) => !open && setOpenIndex(null)}>
        <DialogContent className="max-w-4xl p-4 sm:p-6">
          {current && openIndex !== null && (
            <>
              <DialogTitle className="sr-only">
                {current.title || 'Trabalho do portfólio'}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Foto ampliada do portfólio. Use as setas para ver as demais.
              </DialogDescription>
              <div className="relative">
                <img
                  src={fullUrl(current)}
                  alt={current.title || 'Trabalho do portfólio'}
                  className="max-h-[70vh] w-full rounded-xl bg-muted object-contain"
                />
                {items.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto anterior"
                      onClick={() => setOpenIndex((openIndex - 1 + items.length) % items.length)}
                      className="absolute left-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Próxima foto"
                      onClick={() => setOpenIndex((openIndex + 1) % items.length)}
                      className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
              <div className="mt-4 space-y-1">
                {current.category && (
                  <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">
                    {current.category}
                  </p>
                )}
                {current.title && (
                  <p className="font-display text-xl font-black">{current.title}</p>
                )}
                {current.description && (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {current.description}
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
