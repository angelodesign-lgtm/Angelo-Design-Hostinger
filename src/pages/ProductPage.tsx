import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  WalletCards,
} from 'lucide-react'
import type { Product, ProductVariant } from '@/lib/types'
import { productsService } from '@/services/store'
import { useCart } from '@/contexts/CartContext'
import { useAuth } from '@/contexts/AuthContext'
import { money, errorMessage } from '@/lib/format'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

export default function ProductPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { isAuthenticated } = useAuth()
  const { addItem } = useCart()
  const [product, setProduct] = useState<Product | null>(null)
  const [selected, setSelected] = useState<ProductVariant | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!slug) {
      setLoading(false)
      return
    }
    setLoading(true)
    productsService
      .getBySlugOrId(slug)
      .then((item) => {
        setProduct(item)
        setSelected(item?.variants?.[0] ?? null)
      })
      .finally(() => setLoading(false))
  }, [slug])

  // Update document title and Open Graph tags on the client (head tags)
  useEffect(() => {
    if (!product) return
    const originalTitle = document.title
    document.title = `${product.name} | Angelo Design`

    const setMeta = (nameOrProp: 'name' | 'property', attr: string, value: string) => {
      let el = document.querySelector(`meta[${nameOrProp}="${attr}"]`) as HTMLMetaElement | null
      if (!el) {
        el = document.createElement('meta')
        el.setAttribute(nameOrProp, attr)
        document.head.appendChild(el)
      }
      el.setAttribute('content', value)
    }

    const shareUrl = `${window.location.origin}/produto/${product.slug || product.id}`
    setMeta('property', 'og:title', product.name)
    setMeta('property', 'og:description', product.short_description || '')
    setMeta('property', 'og:image', product.image_url)
    setMeta('property', 'og:url', shareUrl)
    setMeta('property', 'og:type', 'product')
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:title', product.name)
    setMeta('name', 'twitter:description', product.short_description || '')
    setMeta('name', 'twitter:image', product.image_url)

    return () => {
      document.title = originalTitle
    }
  }, [product])

  const price = useMemo(
    () => (product && selected ? product.base_price + Number(selected.price_delta || 0) : 0),
    [product, selected],
  )

  const shareableUrl = useMemo(() => {
    if (typeof window === 'undefined') return ''
    const identifier = product?.slug || product?.id || slug || ''
    return `${window.location.origin}/produto/${identifier}`
  }, [product, slug])

  const backendShareUrl = useMemo(() => {
    const pbUrl = import.meta.env.VITE_POCKETBASE_URL || ''
    const identifier = product?.slug || product?.id || slug || ''
    return `${pbUrl}/backend/v1/angelo/share/${encodeURIComponent(identifier)}`
  }, [product, slug])

  const handleShare = async () => {
    if (!product) return
    const title = product.name
    const text = `Confira ${product.name} na Angelo Design: ${product.short_description}`
    // Share the clean frontend product URL (which works directly)
    const url = shareableUrl

    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (err) {
        // user cancelled or share failed, fallback to copy
        if ((err as Error).name === 'AbortError') return
      }
    }

    await copyLink()
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareableUrl)
      setCopied(true)
      toast({
        title: 'Link copiado!',
        description: 'O link do produto foi copiado para a sua área de transferência.',
      })
      setTimeout(() => setCopied(false), 2500)
    } catch (_) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível copiar',
        description: 'Copie o endereço da barra do navegador.',
      })
    }
  }

  const shareViaWhatsApp = () => {
    if (!product) return
    const message = `Olá! Dá uma olhada nesse produto da Angelo Design: *${product.name}*\n\n${product.short_description}\n\nAcesse: ${shareableUrl}`
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const add = async () => {
    if (!product || !selected) return
    if (!isAuthenticated) {
      navigate('/entrar', { state: { from: `/produto/${product.slug}` } })
      return
    }
    setAdding(true)
    try {
      await addItem(product, selected, quantity)
      toast({ title: 'Adicionado ao carrinho', description: `${quantity}x ${product.name}` })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível adicionar',
        description: errorMessage(error),
      })
    } finally {
      setAdding(false)
    }
  }

  if (loading) return <LoadingState label="Carregando produto..." />
  if (!product)
    return (
      <div className="container-page py-24 text-center">
        <h1 className="font-display text-3xl font-bold">Produto não encontrado</h1>
        <Button asChild className="mt-6">
          <Link to="/loja">Voltar para a loja</Link>
        </Button>
      </div>
    )

  return (
    <section className="container-page py-8 sm:py-12">
      <Link
        to="/loja"
        className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar ao catálogo
      </Link>
      <div className="grid gap-10 lg:grid-cols-[1.03fr_.97fr] lg:gap-14">
        <div className="relative overflow-hidden rounded-[2rem] bg-muted">
          <img
            src={product.image_url}
            alt={product.name}
            className="aspect-[4/3] h-full w-full object-cover"
          />
          <Badge className="absolute left-5 top-5 border-0 bg-white text-primary shadow-md">
            {product.category}
          </Badge>
          <button
            className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white text-muted-foreground shadow-md transition hover:text-primary"
            aria-label="Adicionar aos favoritos"
          >
            <Heart className="h-5 w-5" />
          </button>
        </div>

        <div>
          <p className="eyebrow">Feito para sua marca</p>
          <h1 className="mt-3 font-display text-4xl font-black tracking-tight sm:text-5xl">
            {product.name}
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground">
            {product.short_description}
          </p>
          <div className="mt-7 flex items-end gap-3">
            <span className="text-sm text-muted-foreground">a partir de</span>
            <strong className="font-display text-3xl font-black text-primary">
              {money(price)}
            </strong>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Preço por configuração selecionada</p>

          <div className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display font-bold">Escolha uma configuração</h2>
              <span className="text-xs text-muted-foreground">
                {product.variants.length} opções
              </span>
            </div>
            <div className="space-y-3">
              {product.variants.map((variant) => {
                const active = selected?.id === variant.id
                return (
                  <button
                    key={variant.id}
                    onClick={() => {
                      setSelected(variant)
                      setQuantity(1)
                    }}
                    disabled={variant.stock < 1}
                    className={cn(
                      'flex w-full items-start justify-between gap-4 rounded-2xl border p-4 text-left transition',
                      active
                        ? 'border-primary bg-primary/[.045] ring-2 ring-primary/15'
                        : 'border-border hover:border-primary/40',
                      variant.stock < 1 && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <div className="flex gap-3">
                      <span
                        className={cn(
                          'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border',
                          active ? 'border-primary bg-primary text-white' : 'border-border',
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                      <div>
                        <p className="font-semibold text-foreground">{variant.size}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {variant.material} • {variant.finish}
                        </p>
                        <p className="mt-1 text-xs font-medium text-secondary">
                          {variant.stock > 0 ? `${variant.stock} disponíveis` : 'Indisponível'}
                        </p>
                      </div>
                    </div>
                    <strong className="shrink-0 text-sm">
                      {money(product.base_price + Number(variant.price_delta || 0))}
                    </strong>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <div className="flex h-13 items-center justify-between rounded-full border border-border bg-white px-2 sm:w-36">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <strong>{quantity}</strong>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={() => setQuantity((value) => Math.min(selected?.stock ?? 1, value + 1))}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <Button
              size="lg"
              className="h-13 flex-1 rounded-full font-bold"
              disabled={!selected || selected.stock < 1 || adding}
              onClick={add}
            >
              <ShoppingBag className="mr-2 h-5 w-5" />
              {adding ? 'Adicionando...' : 'Adicionar ao carrinho'}
            </Button>
          </div>

          {/* Compartilhar produto nas redes e WhatsApp */}
          <div className="mt-7 rounded-2xl border border-primary/20 bg-primary/[.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Compartilhar este produto
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">Link com preview</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Envie para clientes ou amigos no WhatsApp e redes sociais com foto e informações.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={shareViaWhatsApp}
                className="h-9 gap-1.5 rounded-full border-[#25D366]/40 bg-[#25D366]/10 text-xs font-semibold text-[#128C7E] hover:bg-[#25D366]/20 hover:text-[#075E54]"
              >
                <MessageCircle className="h-3.5 w-3.5 fill-current" />
                WhatsApp
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="h-9 gap-1.5 rounded-full text-xs font-semibold"
              >
                <Share2 className="h-3.5 w-3.5" />
                Compartilhar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={copyLink}
                className="h-9 gap-1.5 rounded-full text-xs text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-green-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copiado!' : 'Copiar link'}
              </Button>
            </div>
          </div>

          <div className="mt-8 grid gap-3 border-t border-border pt-7 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, title: 'Compra segura', text: 'Dados protegidos' },
              { icon: WalletCards, title: 'Pix ou cartão', text: 'Mercado Pago' },
              { icon: Sparkles, title: 'Cashback', text: 'Crédito futuro' },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold">{title}</p>
                  <p className="text-[11px] text-muted-foreground">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-6 border-t border-border pt-12 lg:grid-cols-[1fr_360px]">
        <div>
          <p className="eyebrow">Detalhes</p>
          <h2 className="mt-2 font-display text-2xl font-bold">Sobre este produto</h2>
          <div
            className="prose prose-slate mt-4 max-w-none text-muted-foreground"
            dangerouslySetInnerHTML={{ __html: product.description }}
          />
          <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            {[
              'Impressão em alta definição',
              'Conferência do arquivo antes da produção',
              'Acabamento profissional',
              'Suporte pelo WhatsApp',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-[#16092f] p-7 text-white">
          <MessageCircle className="h-7 w-7 text-[#ff4dac]" />
          <h3 className="mt-4 font-display text-xl font-bold">Precisa de outra medida?</h3>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Solicite um orçamento personalizado e conte sua ideia para nossa equipe.
          </p>
          <Button
            asChild
            className="mt-5 w-full rounded-full bg-white text-primary hover:bg-white/90"
          >
            <a
              href={`https://wa.me/5564992642950?text=${encodeURIComponent(`Olá! Gostaria de uma medida personalizada para ${product.name}.`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Falar com a equipe
            </a>
          </Button>
        </div>
      </div>
    </section>
  )
}
