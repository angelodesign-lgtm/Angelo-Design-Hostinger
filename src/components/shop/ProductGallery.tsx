import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Heart } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface ProductGalleryProps {
  images: string[]
  alt: string
  category: string
}

// Galeria de fotos do produto: imagem grande em proporção fixa (4/5,
// object-cover) + miniaturas clicáveis e navegação por setas.
export function ProductGallery({ images, alt, category }: ProductGalleryProps) {
  const gallery = useMemo(() => images.filter(Boolean), [images])
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (index >= gallery.length) setIndex(0)
  }, [gallery.length, index])

  if (gallery.length === 0) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center rounded-[2rem] bg-muted text-sm text-muted-foreground">
        Sem foto
      </div>
    )
  }

  const main = gallery[index]
  const go = (delta: number) =>
    setIndex((current) => (current + delta + gallery.length) % gallery.length)

  return (
    <div className="space-y-3">
      <div className="group relative overflow-hidden rounded-[2rem] bg-muted">
        <img
          src={main}
          alt={alt}
          className="aspect-[4/5] h-full w-full object-cover transition duration-500"
        />
        <Badge className="absolute left-5 top-5 border-0 bg-white text-primary shadow-md">
          {category}
        </Badge>
        <button
          className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white text-muted-foreground shadow-md transition hover:text-primary"
          aria-label="Adicionar aos favoritos"
        >
          <Heart className="h-5 w-5" />
        </button>
        {gallery.length > 1 && (
          <>
            <button
              onClick={() => go(-1)}
              aria-label="Foto anterior"
              className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-foreground opacity-0 shadow-md transition group-hover:opacity-100 focus:opacity-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={() => go(1)}
              aria-label="Próxima foto"
              className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-foreground opacity-0 shadow-md transition group-hover:opacity-100 focus:opacity-100"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
      {gallery.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {gallery.map((src, i) => (
            <button
              key={`${src}-${i}`}
              onClick={() => setIndex(i)}
              aria-label={`Ver foto ${i + 1}`}
              className={cn(
                'h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition',
                i === index ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
