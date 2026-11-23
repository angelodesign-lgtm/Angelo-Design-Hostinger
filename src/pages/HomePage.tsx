import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Clock3,
  MessageCircle,
  Palette,
  ShieldCheck,
  Sparkles,
  Truck,
  WalletCards,
} from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import type { Product } from '@/lib/types'
import { heroSlidesService, productsService } from '@/services/store'
import { ProductCard } from '@/components/ProductCard'
import { LoadingState } from '@/components/LoadingState'
import { HeroCarousel, type HeroCarouselSlide } from '@/components/home/HeroCarousel'
import { Button } from '@/components/ui/button'

const categories = [
  {
    name: 'Cartões',
    image: 'https://img.usecurling.com/p/900/700?q=business-card&color=pink',
    accent: 'from-pink-600/85 to-fuchsia-950/70',
  },
  {
    name: 'Comunicação visual',
    image: 'https://img.usecurling.com/p/900/700?q=store-signage&color=purple',
    accent: 'from-violet-600/85 to-indigo-950/70',
  },
  {
    name: 'Adesivos',
    image: 'https://img.usecurling.com/p/900/700?q=colorful-stickers&color=blue',
    accent: 'from-blue-600/85 to-cyan-950/70',
  },
  {
    name: 'Papelaria',
    image: 'https://img.usecurling.com/p/900/700?q=brand-stationery&color=orange',
    accent: 'from-orange-500/85 to-rose-950/70',
  },
]

// Embaralhamento Fisher-Yates: o preview de anúncios da home muda a cada visita.
function shuffled<T>(list: T[]): T[] {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const PREVIEW_LIMIT = 8

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState<Product[]>([])
  const [slides, setSlides] = useState<HeroCarouselSlide[]>([])
  const hasSlides = slides.length > 0

  useEffect(() => {
    productsService
      .list()
      .then((records) => {
        setProducts(records)
        // Amostra aleatória de produtos da loja (muda a cada visita);
        // sem produtos cadastrados o preview simplesmente não renderiza.
        setPreview(shuffled(records.filter((p) => p.active)).slice(0, PREVIEW_LIMIT))
      })
      .finally(() => setLoading(false))
    // Slides ativos do carrossel; sem nenhum, o hero mantém o visual atual.
    heroSlidesService
      .listActive()
      .then((records) =>
        setSlides(
          records.map((slide) => ({
            ...slide,
            imageUrl: pb.files.getURL(slide, slide.image),
          })),
        ),
      )
      .catch(() => setSlides([]))
  }, [])

  return (
    <>
      <section className="relative overflow-hidden bg-[#16092f] text-white">
        <HeroCarousel slides={slides} />
        {/* Blobs e grid decorativos só sem carrossel: sobre as fotos eles mancham a imagem */}
        {!hasSlides && (
          <>
            <div className="absolute inset-0 opacity-70 [background:radial-gradient(circle_at_20%_20%,rgba(238,13,152,.35),transparent_32%),radial-gradient(circle_at_76%_35%,rgba(73,67,225,.35),transparent_35%),radial-gradient(circle_at_50%_100%,rgba(255,111,60,.18),transparent_35%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.035)_1px,transparent_1px)] bg-[size:42px_42px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          </>
        )}
        <div className="container-page relative grid min-h-[650px] items-center gap-12 py-20 lg:grid-cols-[1.08fr_.92fr] lg:py-24">
          <div className="pt-[0px] mt-[0px]">
            <h1 className="mt-7 max-w-3xl font-display text-5xl font-black leading-[.98] tracking-[-.045em] sm:text-6xl lg:text-7xl pt-[0px]">
              Sua marca merece <span className="text-gradient-bright">ser vista.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/68">
              Soluções gráficas sob medida, da papelaria à comunicação visual. Escolha seu produto,
              personalize e faça seu pedido online.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="h-13 rounded-full bg-white px-7 font-bold text-primary hover:bg-white/90"
              >
                <Link to="/loja">
                  Loja Online
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-13 rounded-full border-white/25 bg-white/5 px-7 text-white hover:bg-white/15 hover:text-white"
              >
                <a
                  href="https://wa.me/5564992642950?text=Ol%C3%A1%21%20Gostaria%20de%20um%20or%C3%A7amento."
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="mr-2 h-5 w-5" />
                  Pedir orçamento
                </a>
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/60">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#ff4dac]" />
                Produção personalizada
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#ff4dac]" />
                Pagamento seguro
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#ff4dac]" />
                Cashback em pedidos
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[540px]">
            <div className="absolute -inset-8 rounded-full bg-primary/20 blur-3xl" />
            <div className="relative rotate-2 overflow-hidden rounded-[2.5rem] border border-white/15 bg-white/10 p-3 shadow-2xl shadow-black/40 backdrop-blur">
              <img
                src="https://img.usecurling.com/p/1000/1100?q=graphic-printing&color=purple"
                alt="Materiais gráficos coloridos produzidos pela Angelo Design"
                className="aspect-[.92] w-full rounded-[2rem] object-cover"
              />
              <div className="absolute bottom-7 left-7 right-7 rounded-2xl border border-white/20 bg-[#16092f]/80 p-4 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[.16em] text-white/50">
                      Do arquivo ao acabamento
                    </p>
                    <p className="mt-1 font-display text-lg font-bold">
                      Cores vivas. Resultado profissional.
                    </p>
                  </div>
                  <Palette className="h-8 w-8 text-[#ff4dac]" />
                </div>
              </div>
            </div>
            <div className="absolute -left-7 top-12 hidden rounded-2xl border border-white/15 bg-white/95 p-4 text-foreground shadow-xl sm:block">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-orange-600">
                  <Clock3 className="h-5 w-5" />
                </span>
                <div>
                  <strong className="block text-sm">Atendimento ágil</strong>
                  <span className="text-xs text-muted-foreground">Acompanhamento real</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-white">
        <div className="container-page grid divide-y divide-border py-1 md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            { icon: ShieldCheck, title: 'Compra segura', text: 'Pix e cartão pelo Mercado Pago' },
            { icon: BadgePercent, title: 'Cashback de volta', text: 'Economize no próximo pedido' },
            { icon: MessageCircle, title: 'Suporte próximo', text: 'Fale direto com nossa equipe' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-4 px-4 py-7 md:justify-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display font-bold">{title}</p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-20">
        <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Encontre o que precisa</p>
            <h2 className="section-title">Soluções para cada ideia</h2>
          </div>
          <Button variant="ghost" asChild className="self-start text-primary">
            <Link to="/loja">
              Ver todo o catálogo <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <Link
              key={category.name}
              to={`/loja?categoria=${encodeURIComponent(category.name)}`}
              className="group relative aspect-[1.15] overflow-hidden rounded-[1.75rem]"
            >
              <img
                src={category.image}
                alt={category.name}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-110"
              />
              <div className={`absolute inset-0 bg-gradient-to-t ${category.accent}`} />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <p className="font-display text-xl font-bold text-white">{category.name}</p>
                <span className="mt-2 inline-flex items-center text-xs font-semibold text-white/70">
                  Ver produtos{' '}
                  <ArrowRight className="ml-1 h-3 w-3 transition group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-muted/45 py-20">
        <div className="container-page">
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Mais pedidos</p>
              <h2 className="section-title">Produtos em destaque</h2>
              <p className="mt-3 text-muted-foreground">
                Qualidade profissional, personalização e acabamento impecável.
              </p>
            </div>
            <Button asChild variant="outline" className="self-start rounded-full">
              <Link to="/loja">
                Ver todos <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
          {loading ? (
            <LoadingState label="Preparando nossos destaques..." />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {products
                .filter((product) => product.featured)
                .slice(0, 4)
                .map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
            </div>
          )}
        </div>
      </section>

      {preview.length > 0 && (
        <section className="container-page py-20">
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Do catálogo da loja</p>
              <h2 className="section-title">Uma amostra do que temos</h2>
              <p className="mt-3 text-muted-foreground">
                Uma seleção diferente a cada visita — passe pelo catálogo e encontre o seu produto.
              </p>
            </div>
            <Button asChild variant="outline" className="self-start rounded-full">
              <Link to="/loja">
                Ver loja completa <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
          {/* Mobile: carrossel com scroll horizontal; desktop: grid com os cards da loja */}
          <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {preview.map((product) => (
              <div
                key={product.id}
                className="w-[74%] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none"
              >
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="container-page py-20">
        <div className="overflow-hidden rounded-[2.25rem] bg-brand-gradient p-8 text-white shadow-2xl shadow-primary/20 sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-white/70">
              Projeto especial?
            </p>
            <h2 className="mt-3 font-display text-3xl font-black sm:text-4xl">
              A gente transforma sua ideia em uma impressão incrível.
            </h2>
            <p className="mt-4 text-white/75">
              Converse com nossa equipe para medidas, materiais e acabamentos personalizados.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="mt-7 h-13 shrink-0 rounded-full bg-white px-7 text-primary hover:bg-white/90 lg:mt-0"
          >
            <a
              href="https://wa.me/5564992642950?text=Ol%C3%A1%21%20Tenho%20um%20projeto%20especial%20e%20gostaria%20de%20um%20or%C3%A7amento."
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="mr-2 h-5 w-5" />
              Conversar agora
            </a>
          </Button>
        </div>
      </section>
    </>
  )
}
