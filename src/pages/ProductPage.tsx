import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  Minus,
  Plus,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  WalletCards,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { ChosenVariantOption, Product } from '@/lib/types'
import {
  chargeBasePrice,
  lowestDisplayPrice,
  normalizeVariantOptions,
  sumOptionExtras,
} from '@/lib/types'
import { productsService } from '@/services/store'
import { CategorySidebar, useCategoryTree } from '@/components/shop/CategorySidebar'
import { useCart } from '@/contexts/CartContext'
import { useAuth } from '@/contexts/AuthContext'
import { money, errorMessage } from '@/lib/format'
import { normalizeProductImages } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ProductGallery } from '@/components/shop/ProductGallery'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'

// Aceita vírgula OU ponto como separador decimal ("2,5" === "2.5").
// Vazio/inválido vira 0 — quem valida é a interface (botão desabilitado e aviso),
// sem quebrar o cálculo do total nem a adição ao carrinho.
// Apenas produtos vendidos por m² aceitam casas decimais; nos demais o valor é
// arredondado para inteiro (a digitação fracionada nem chega a ser aceita).
const parseQuantityText = (raw: string, allowDecimal: boolean): number => {
  const normalized = String(raw || '')
    .trim()
    .replace(',', '.')
  const value = Number.parseFloat(normalized)
  if (!Number.isFinite(value)) return 0
  if (!allowDecimal) return Math.max(0, Math.round(value))
  return Math.round(value * 1000) / 1000
}

// Exibe a quantidade no padrão brasileiro (2.5 -> "2,5", 3 -> "3").
export const fmtQty = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export default function ProductPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { isAuthenticated } = useAuth()
  const { addItem } = useCart()
  const [product, setProduct] = useState<Product | null>(null)
  // Quantidade digitada livremente (texto): começa em 1 e aceita casas
  // decimais com vírgula ou ponto. `quantity` é o número derivado (0 = inválido).
  // É resetada para 1 a cada produto carregado (ver effect de `slug`).
  const [quantityText, setQuantityText] = useState('1')
  // Quantidade fracionada (ex.: 2,5) só é aceita em produtos vendidos por m²;
  // nas demais unidades o campo aceita apenas número inteiro.
  // Escolhas nas variações personalizadas do produto (ex.: Acabamento).
  // OPCIONAL e MULTI-SELEÇÃO: cada tipo guarda um ARRAY de opções marcadas —
  // o cliente pode marcar várias opções do MESMO tipo, e os adicionais de
  // todas são somados. Desmarcar remove a opção da soma.
  const [chosenOptions, setChosenOptions] = useState<Record<string, string[]>>({})
  // Largura/altura/metros lineares digitados livremente (texto), no mesmo
  // padrão do campo de quantidade: dá para apagar tudo e redigir, com vírgula
  // ou ponto como separador decimal. O número derivado (0 = vazio/inválido)
  // alimenta o cálculo do m², que aplica o mínimo faturado do produto.
  const [widthText, setWidthText] = useState('1')
  const [heightText, setHeightText] = useState('1')
  const [linearMetersText, setLinearMetersText] = useState('1')
  const width = parseQuantityText(widthText, true)
  const height = parseQuantityText(heightText, true)
  const linearMeters = parseQuantityText(linearMetersText, true)
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [copied, setCopied] = useState(false)
  // Mesma sidebar de categorias da loja: clicar leva à loja já filtrada.
  const categoryTree = useCategoryTree()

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
        setChosenOptions({})
        setQuantityText('1')
        if (item?.unit_type === 'metro') {
          if (item.pricing_type === 'metragem_linear') {
            setLinearMetersText(
              String(Math.max(1, Number(item.min_measurement || 1))).replace('.', ','),
            )
          } else {
            setWidthText('1')
            setHeightText('1')
          }
        }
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
    // Imagem principal para o preview de compartilhamento: a primeira da
    // galeria (== a marcada como principal), em URL absoluta.
    const gallery = normalizeProductImages(product)
    const ogImage = gallery[0] ? new URL(gallery[0], window.location.origin).toString() : ''
    setMeta('property', 'og:title', product.name)
    setMeta('property', 'og:description', product.short_description || '')
    setMeta('property', 'og:image', ogImage)
    setMeta('property', 'og:url', shareUrl)
    setMeta('property', 'og:type', 'product')
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:title', product.name)
    setMeta('name', 'twitter:description', product.short_description || '')
    setMeta('name', 'twitter:image', ogImage)

    return () => {
      document.title = originalTitle
    }
  }, [product])

  const unlimitedStock = Boolean(product?.unlimited_stock)

  // Variações personalizadas cadastradas no painel + a escolha atual de cada uma.
  const customOptions = useMemo(() => normalizeVariantOptions(product?.variant_options), [product])
  const chosenList: ChosenVariantOption[] = customOptions.flatMap((type) =>
    (chosenOptions[type.label] ?? []).map((value) => ({ label: type.label, value })),
  )
  // A unidade de cobrança vem da opção selecionada. Produtos antigos continuam
  // usando a configuração legada do próprio produto.
  const selectedBillingOptions = chosenList.flatMap((pick) => {
    const type = customOptions.find((item) => item.label.toLowerCase() === pick.label.toLowerCase())
    const option = type?.options.find(
      (item) => item.label.toLowerCase() === pick.value.toLowerCase(),
    )
    return option ? [option] : []
  })
  const selectedBillingOption = selectedBillingOptions.find((option) => Boolean(option.unit_type))
  const isMeterProduct = selectedBillingOption
    ? selectedBillingOption.unit_type === 'metro'
    : product?.unit_type === 'metro'
  const effectivePricingType = selectedBillingOption?.pricing_type ?? product?.pricing_type
  const isSqm =
    isMeterProduct && (effectivePricingType === 'metro_quadrado' || !effectivePricingType)
  const allowsFractionalQty = isSqm
  const quantity = parseQuantityText(quantityText, allowsFractionalQty)
  const selectedMinMeasurement = Number(
    selectedBillingOption?.min_measurement || product?.min_measurement || 0.1,
  )

  // Marca/desmarca a opção de um tipo de variação (checkbox): marcar várias
  // opções do MESMO tipo é permitido — cada uma entra como escolha própria e
  // os adicionais são somados. Clicar de novo desmarca (remove da soma).
  // Escolha única: selecionar uma opção substitui a anterior do mesmo tipo.
  const toggleOption = (typeLabel: string, optionLabel: string, multiple = true) =>
    setChosenOptions((current) => {
      const next = { ...current }
      const list = next[typeLabel] ?? []
      const updated = !multiple
        ? list.includes(optionLabel)
          ? []
          : [optionLabel]
        : list.includes(optionLabel)
          ? list.filter((value) => value !== optionLabel)
          : [...list, optionLabel]
      if (updated.length > 0) next[typeLabel] = updated
      else delete next[typeLabel]
      return next
    })

  // Limpa a escolha de um tipo de variação (botão "limpar").
  const clearOption = (typeLabel: string) =>
    setChosenOptions((current) => {
      const next = { ...current }
      delete next[typeLabel]
      return next
    })

  // Soma dos adicionais (R$) das opções escolhidas, sobre o preço base.
  const optionExtras = useMemo(
    () => sumOptionExtras(customOptions, chosenList),
    [customOptions, chosenList],
  )

  // Metragem calculada
  const currentMeasurement = useMemo(() => {
    if (!isMeterProduct) return 1
    if (isSqm) {
      const w = Math.max(0.01, Number(width || 0))
      const h = Math.max(0.01, Number(height || 0))
      const calculated = Math.round((w * h + Number.EPSILON) * 1000) / 1000
      const min = selectedMinMeasurement
      return Math.max(min, calculated)
    }
    const m = Math.max(0.01, Number(linearMeters || 0))
    const min = selectedMinMeasurement
    return Math.max(min, Math.round((m + Number.EPSILON) * 1000) / 1000)
  }, [isMeterProduct, isSqm, width, height, linearMeters, selectedMinMeasurement])

  // Preço ANUNCIADO no topo da página: o menor valor cadastrado não-zero entre
  // preço base e preços das opções — o MESMO valor do card da loja. Nunca é
  // soma: quando o base é 0/vazio, vale apenas o menor preço de variação.
  const announcedPrice = product ? lowestDisplayPrice(product) : 0

  // Preço REAL da peça (mesma fórmula da cobrança do carrinho): preço de
  // partida + adicionais das opções escolhidas (× metragem, quando for o caso).
  // O preço de partida é chargeBasePrice: com variação precificada o base_price
  // não entra (é a variação escolhida que É o preço do item, uma vez só, via
  // optionExtras); produto antigo só com base continua cobrando o base_price.
  const basePrice = product ? chargeBasePrice(product) : 0
  const itemPrice = useMemo(() => {
    if (!product) return 0
    if (!isMeterProduct) return Math.round((basePrice + optionExtras) * 100) / 100
    return (
      Math.round(((basePrice + optionExtras) * currentMeasurement + Number.EPSILON) * 100) / 100
    )
  }, [product, isMeterProduct, basePrice, currentMeasurement, optionExtras])

  // Preço do título (produto por unidade): enquanto nada foi escolhido (ou o
  // item sai a zero), mostra o menor preço de variação — nunca "R$ 0,00".
  // Só exibição: a cobrança continua sendo a fórmula real acima.
  const headlinePrice = itemPrice > 0 ? itemPrice : announcedPrice

  // Preço total da seleção atual (preço da peça × quantidade de peças)
  const totalPrice = useMemo(() => {
    if (quantity <= 0) return 0
    return Math.round((itemPrice * quantity + Number.EPSILON) * 100) / 100
  }, [itemPrice, quantity])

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

  // Tipos de variação marcados como obrigatórios no cadastro e ainda sem nenhuma
  // opção escolhida — a adição ao carrinho é bloqueada até o cliente escolher.
  const missingRequired = customOptions
    .filter((type) => type.required === true && (chosenOptions[type.label] ?? []).length === 0)
    .map((type) => type.label)

  const add = async () => {
    if (!product) return
    if (missingRequired.length > 0) {
      toast({
        variant: 'destructive',
        title: 'Escolha a variação obrigatória',
        description:
          missingRequired.length === 1
            ? `Selecione ao menos uma opção de "${missingRequired[0]}" antes de adicionar ao carrinho.`
            : `Selecione ao menos uma opção de: ${missingRequired
                .map((label) => `"${label}"`)
                .join(', ')}.`,
      })
      return
    }
    if (quantity <= 0) {
      toast({
        variant: 'destructive',
        title: 'Informe a quantidade',
        description: allowsFractionalQty
          ? 'Digite a quantidade desejada (aceita valores quebrados, ex.: 2,5).'
          : 'Digite a quantidade desejada (apenas número inteiro).',
      })
      return
    }
    if (!isAuthenticated) {
      navigate('/entrar', { state: { from: `/produto/${product.slug}` } })
      return
    }
    setAdding(true)
    try {
      if (isMeterProduct) {
        await addItem(
          product,
          quantity,
          {
            measurement: currentMeasurement,
            width: isSqm ? width : undefined,
            height: isSqm ? height : undefined,
            unitType: 'metro',
            pricingType: isMeterProduct
              ? isSqm
                ? 'metro_quadrado'
                : 'metragem_linear'
              : 'unitario',
            minMeasurement: selectedMinMeasurement,
          },
          chosenList,
        )
        const unitSymbol = isSqm ? 'm²' : 'm'
        toast({
          title: 'Adicionado ao carrinho',
          description: `${fmtQty(quantity)}x ${product.name} (${currentMeasurement} ${unitSymbol})`,
        })
      } else {
        await addItem(
          product,
          quantity,
          { unitType: 'unidade', pricingType: 'unitario' },
          chosenList,
        )
        toast({
          title: 'Adicionado ao carrinho',
          description: `${fmtQty(quantity)}x ${product.name}`,
        })
      }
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

      <div className="flex flex-col gap-10 lg:flex-row lg:gap-12">
        {/* Atalho de navegação: categorias/subcategorias levam à loja filtrada. */}
        <CategorySidebar
          tree={categoryTree}
          selected={product.category}
          triggerClassName="mb-2 lg:hidden"
          onSelect={(value) => {
            const next = new URLSearchParams()
            if (value) next.set('categoria', value)
            navigate(`/loja?${next.toString()}`)
          }}
        />

        <div className="min-w-0 flex-1">
          <div className="grid gap-10 lg:grid-cols-[1.03fr_.97fr] lg:gap-14">
            <ProductGallery
              images={normalizeProductImages(product)}
              alt={product.name}
              category={product.category}
            />

            <div>
              <p className="eyebrow">Feito para sua marca</p>
              <h1 className="mt-3 font-display text-4xl font-black tracking-tight sm:text-5xl">
                {product.name}
              </h1>
              <p className="mt-5 text-base leading-relaxed text-muted-foreground">
                {product.short_description}
              </p>
              <div className="mt-7 flex items-end gap-3">
                <span className="text-sm text-muted-foreground">
                  {isMeterProduct ? `Valor por ${isSqm ? 'm²' : 'metro'}:` : 'Preço'}
                </span>
                <strong className="font-display text-3xl font-black text-primary">
                  {money(
                    isMeterProduct ? basePrice + optionExtras || announcedPrice : headlinePrice,
                  )}
                </strong>
                {isMeterProduct && (
                  <span className="text-xs font-semibold text-muted-foreground">
                    / {isSqm ? 'm²' : 'metro linear'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isMeterProduct
                  ? 'O valor final do item é calculado pela metragem informada abaixo'
                  : optionExtras > 0
                    ? 'Preço das variações escolhidas'
                    : 'Adicionais das variações entram no valor final'}
              </p>

              {/* Seção de cálculo de metragem quando produto for por metro.
                  Para produtos por m²/metro vem PRIMEIRO (antes das variações). */}
              {isMeterProduct && (
                <div className="mt-7 rounded-3xl border-2 border-primary/25 bg-gradient-to-br from-primary/[.04] to-purple-500/[.03] p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-white">
                        <Ruler className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="font-display text-base font-bold text-foreground">
                          {isSqm ? 'Informe as dimensões (m²)' : 'Informe a metragem (m)'}
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                          Cálculo automático do valor por metro
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                      {currentMeasurement} {isSqm ? 'm²' : 'm'}
                    </span>
                  </div>

                  {isSqm ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="width" className="text-xs font-semibold">
                          Largura em metros (m)
                        </Label>
                        <div className="relative">
                          <Input
                            id="width"
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex.: 1,5"
                            value={widthText}
                            onChange={(e) => setWidthText(e.target.value.replace(/[^\d.,]/g, ''))}
                            className="bg-white pr-9 font-semibold"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                            m
                          </span>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="height" className="text-xs font-semibold">
                          Altura em metros (m)
                        </Label>
                        <div className="relative">
                          <Input
                            id="height"
                            type="text"
                            inputMode="decimal"
                            placeholder="Ex.: 2"
                            value={heightText}
                            onChange={(e) => setHeightText(e.target.value.replace(/[^\d.,]/g, ''))}
                            className="bg-white pr-9 font-semibold"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                            m
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-1.5">
                      <Label htmlFor="linearMeters" className="text-xs font-semibold">
                        Comprimento / metros lineares desejados
                      </Label>
                      <div className="relative max-w-xs">
                        <Input
                          id="linearMeters"
                          type="text"
                          inputMode="decimal"
                          placeholder="Ex.: 1,5"
                          value={linearMetersText}
                          onChange={(e) =>
                            setLinearMetersText(e.target.value.replace(/[^\d.,]/g, ''))
                          }
                          className="bg-white pr-9 font-semibold"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                          m
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Prévia do cálculo do metro em tempo real */}
                  <div className="mt-4 rounded-2xl bg-white p-3.5 border border-border/80">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">
                        Cálculo: {currentMeasurement} {isSqm ? 'm²' : 'm'} ×{' '}
                        {money(basePrice + optionExtras)}
                      </span>
                      <span className="font-semibold text-foreground">
                        Valor da peça:{' '}
                        <strong className="text-primary text-sm">{money(itemPrice)}</strong>
                      </span>
                    </div>
                    {Number(product?.min_measurement || 0) > 0 &&
                      currentMeasurement === product?.min_measurement && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          * Metragem mínima faturada para este produto: {product.min_measurement}{' '}
                          {isSqm ? 'm²' : 'm'}.
                        </p>
                      )}
                  </div>
                </div>
              )}

              {/* Seleção das variações personalizadas cadastradas no produto.
                  Opcionais e reversíveis: clicar de novo desmarca; o adicional
                  (R$) de cada opção entra no total sem ser exibido na opção.
                  Em produtos por unidade (sem card de medidas) fica logo antes do total. */}
              {customOptions.length > 0 && (
                <div className="mt-7 space-y-4 rounded-3xl border border-border/70 bg-muted/40 p-5">
                  {customOptions.map((type) => {
                    const chosen = chosenOptions[type.label] ?? []
                    return (
                      <div key={type.label} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-semibold">
                            {type.label}
                            {type.required === true && (
                              <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide text-destructive">
                                obrigatória
                              </span>
                            )}
                            <span className="ml-1.5 text-[10px] font-medium text-muted-foreground">
                              {type.type === 'multiple' ? '(várias opções)' : '(uma opção)'}
                            </span>
                          </Label>
                          {chosen.length > 0 && (
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                              onClick={() => clearOption(type.label)}
                            >
                              Limpar seleção
                            </button>
                          )}
                        </div>
                        {type.type === 'multiple' ? (
                          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
                            {type.options.map((option) => {
                              const isSelected = chosen.includes(option.label)
                              return (
                                <label
                                  key={option.label}
                                  className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground"
                                >
                                  <Checkbox
                                    checked={isSelected}
                                    onCheckedChange={() => toggleOption(type.label, option.label)}
                                    aria-label={`${type.label}: ${option.label}`}
                                  />
                                  {option.label}
                                </label>
                              )
                            })}
                          </div>
                        ) : (
                          <RadioGroup
                            value={chosen[0] ?? ''}
                            onValueChange={(value) => toggleOption(type.label, value, false)}
                            className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-5"
                          >
                            {type.options.map((option) => (
                              <label
                                key={option.label}
                                className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground"
                              >
                                <RadioGroupItem
                                  value={option.label}
                                  aria-label={`${type.label}: ${option.label}`}
                                />
                                {option.label}
                              </label>
                            ))}
                          </RadioGroup>
                        )}
                      </div>
                    )
                  })}
                  <p className="text-[11px] text-muted-foreground">
                    {missingRequired.length > 0
                      ? `Atenção: você precisa escolher ao menos uma opção de ${missingRequired
                          .map((label) => `"${label}"`)
                          .join(', ')} antes de adicionar ao carrinho.`
                      : 'Opcional — variações de uma opção aceitam só uma escolha; as de várias opções aceitam marcar quantas quiser. Os adicionais de todas as escolhidas entram no total.'}
                  </p>
                </div>
              )}

              {/* Resumo do total antes de adicionar */}
              <div className="mt-6 flex items-center justify-between rounded-2xl bg-muted/60 px-4 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Total{' '}
                  {quantity > 1
                    ? `(${fmtQty(quantity)} ${isMeterProduct ? (isSqm ? 'm²' : 'm') : 'unidades'})`
                    : ''}
                  :
                </span>
                <strong className="font-display text-2xl font-black text-primary">
                  {money(totalPrice)}
                </strong>
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <div className="flex h-13 items-center justify-between rounded-full border border-border bg-white px-2 sm:w-44">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-full sm:h-9 sm:w-9"
                    aria-label="Diminuir quantidade"
                    onClick={() =>
                      setQuantityText(
                        allowsFractionalQty
                          ? String(Math.max(0.1, quantity > 0 ? quantity - 1 : 1)).replace('.', ',')
                          : String(Math.max(0, Math.round(quantity > 0 ? quantity - 1 : 1))),
                      )
                    }
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <Input
                    type="text"
                    inputMode="decimal"
                    aria-label="Quantidade"
                    placeholder="0"
                    value={quantityText}
                    onChange={(event) => {
                      // Deixa digitar livre (apagar tudo, vírgula etc.) e apenas
                      // bloqueia caracteres que não fazem parte de um número.
                      const raw = event.target.value.replace(/[^\d.,]/g, '')
                      if (allowsFractionalQty || /^\d+$/.test(raw)) {
                        setQuantityText(raw)
                      } else {
                        // Fora do m², vírgula/ponto vira inteiro imediatamente
                        // (2,5 -> "3"): produtos que não são vendidos por m² só
                        // aceitam quantidade inteira.
                        const rounded = parseQuantityText(raw, false)
                        setQuantityText(rounded > 0 ? String(rounded) : '')
                      }
                    }}
                    className="h-9 w-12 border-0 bg-transparent p-0 text-center font-bold shadow-none focus-visible:ring-0"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 rounded-full sm:h-9 sm:w-9"
                    aria-label="Aumentar quantidade"
                    onClick={() => {
                      const target = quantity > 0 ? quantity + 1 : 1
                      const capped = Math.min(
                        unlimitedStock ? Number.MAX_SAFE_INTEGER : (product.stock_quantity ?? 1),
                        target,
                      )
                      setQuantityText(
                        allowsFractionalQty
                          ? String(capped).replace('.', ',')
                          : String(Math.max(0, Math.round(capped))),
                      )
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <Button
                  size="lg"
                  className="h-13 flex-1 rounded-full font-bold"
                  disabled={
                    adding ||
                    quantity <= 0 ||
                    (!unlimitedStock && (product.stock_quantity ?? 0) < 1)
                  }
                  onClick={add}
                >
                  <ShoppingBag className="mr-2 h-5 w-5" />
                  {adding ? 'Adicionando...' : 'Adicionar ao carrinho'}
                </Button>
              </div>
              {quantityText.trim() !== '' && quantity <= 0 && (
                <p className="mt-2 text-xs font-medium text-destructive">
                  {allowsFractionalQty
                    ? 'Digite uma quantidade válida — você pode usar valores quebrados (ex.: 2,5).'
                    : 'Digite uma quantidade válida — apenas número inteiro.'}
                </p>
              )}
              {!unlimitedStock && quantity > 0 && quantity > (product.stock_quantity ?? 0) && (
                <p className="mt-2 text-xs font-medium text-amber-600">
                  Temos apenas {fmtQty(product.stock_quantity ?? 0)} em estoque — o carrinho
                  ajustará a quantidade.
                </p>
              )}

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

          {/* Detalhes do produto + medidas personalizadas */}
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
        </div>
      </div>
    </section>
  )
}
