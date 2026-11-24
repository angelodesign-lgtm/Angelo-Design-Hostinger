import { Link } from 'react-router-dom'
import { ArrowUpRight, ShoppingBag, Sparkles } from 'lucide-react'
import type { Product } from '@/lib/types'
import { lowestDisplayPrice, normalizeProductImages } from '@/lib/types'
import { money } from '@/lib/format'
import { Badge } from '@/components/ui/badge'

export function ProductCard({ product }: { product: Product }) {
  // Menor preço cadastrado não-zero entre base + variações (regra central em
  // lib/types): base 0/vazio cai para o menor preço de variação.
  const lowest = lowestDisplayPrice(product)
  // Foto principal vem de `photos` (campo file, fonte de verdade) com
  // fallback para image_url dos produtos antigos.
  const cover = normalizeProductImages(product)[0] ?? ''
  return (
    <article className="product-card group overflow-hidden rounded-[1.75rem] border border-border/70 bg-white shadow-sm transition duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-primary/10">
      <Link
        to={`/produto/${product.slug}`}
        className="relative block aspect-[4/5] overflow-hidden bg-muted"
      >
        {cover ? (
          <img
            src={cover}
            alt={product.name}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-xs text-muted-foreground">
            Sem foto
          </span>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#120826]/45 via-transparent to-transparent" />
        <div className="absolute left-4 top-4 flex flex-col items-start gap-1.5">
          {product.featured && (
            <Badge className="border-0 bg-white text-primary shadow-md">Destaque</Badge>
          )}
          {product.novelty && (
            <Badge className="border-0 bg-[#16092f] text-white shadow-md">
              <Sparkles className="mr-1 h-3 w-3 text-[#ff8a3d]" />
              Novidade
            </Badge>
          )}
        </div>
        <span className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full bg-white text-primary shadow-lg transition group-hover:bg-primary group-hover:text-white">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </Link>
      <div className="p-5">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-secondary">
          {product.category}
        </p>
        <Link to={`/produto/${product.slug}`}>
          <h3 className="mt-2 font-display text-lg font-bold leading-snug text-foreground transition hover:text-primary">
            {product.name}
          </h3>
        </Link>
        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
          {product.short_description}
        </p>
        <div className="mt-5 flex items-end justify-between gap-4 border-t border-border/60 pt-4">
          <div>
            <span className="block text-xs text-muted-foreground">
              {product.unit_type === 'metro'
                ? product.pricing_type === 'metro_quadrado'
                  ? 'preço por m²'
                  : 'preço por metro'
                : 'a partir de'}
            </span>
            <strong className="font-display text-xl text-foreground">
              {money(lowest)}
              {product.unit_type === 'metro' && (
                <span className="text-xs font-normal text-muted-foreground">
                  /{product.pricing_type === 'metro_quadrado' ? 'm²' : 'm'}
                </span>
              )}
            </strong>
          </div>
          <Link
            to={`/produto/${product.slug}`}
            className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary transition hover:bg-primary hover:text-white"
            aria-label={`Ver ${product.name}`}
          >
            <ShoppingBag className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  )
}
