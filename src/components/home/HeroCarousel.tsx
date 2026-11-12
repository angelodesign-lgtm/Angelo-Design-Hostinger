import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { HeroSlide } from '@/lib/types'

export interface HeroCarouselSlide extends HeroSlide {
  imageUrl: string
}

const INTERVAL_MS = 5000

/**
 * Carrossel de imagens do hero: troca automática a cada ~5s, setas,
 * bolinhas indicadoras e swipe no mobile. Sem slides ativos, o carrossel
 * nem é montado (o hero mantém o visual atual).
 */
export function HeroCarousel({ slides }: { slides: HeroCarouselSlide[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStart = useRef<number | null>(null)

  const count = slides.length
  const goTo = useCallback((next: number) => setIndex(((next % count) + count) % count), [count])

  useEffect(() => {
    if (count <= 1 || paused) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), INTERVAL_MS)
    return () => clearInterval(timer)
  }, [count, paused])

  if (count === 0) return null

  return (
    <div
      className="absolute inset-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current
        touchStart.current = null
        if (start === null || count <= 1) return
        const delta = (event.changedTouches[0]?.clientX ?? start) - start
        if (Math.abs(delta) < 48) return
        goTo(index + (delta < 0 ? 1 : -1))
      }}
    >
      {slides.map((slide, current) => (
        <img
          key={slide.id}
          src={slide.imageUrl}
          alt={slide.title || 'Slide do hero'}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${
            current === index ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={current !== index}
        />
      ))}

      {/* Overlay escuro para preservar a legibilidade do texto do hero */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#16092f]/90 via-[#16092f]/70 to-[#16092f]/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#16092f]/80 via-transparent to-[#16092f]/40" />

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Slide anterior"
            onClick={() => goTo(index - 1)}
            className="absolute left-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur transition hover:bg-white/25 sm:grid"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Próximo slide"
            onClick={() => goTo(index + 1)}
            className="absolute right-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur transition hover:bg-white/25 sm:grid"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
            {slides.map((slide, current) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Ir para o slide ${current + 1}`}
                onClick={() => goTo(current)}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  current === index ? 'w-7 bg-white' : 'w-2.5 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>

          {/* Controles de toque: visíveis apenas em telas touch (hover: none) */}
          <div className="absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-between px-3 [@media(hover:hover)]:hidden">
            <button
              type="button"
              aria-label="Slide anterior"
              onClick={() => goTo(index - 1)}
              className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Próximo slide"
              onClick={() => goTo(index + 1)}
              className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-black/30 text-white backdrop-blur"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
