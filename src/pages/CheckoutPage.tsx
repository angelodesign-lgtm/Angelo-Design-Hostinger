import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Gift,
  LockKeyhole,
  MessageCircle,
  QrCode,
  Wallet,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { itemKey, useCart } from '@/contexts/CartContext'
import { Store, MapPin, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { money, qty, errorMessage, shippingMethodLabel } from '@/lib/format'
import {
  infinitePayService,
  paymentMethodsService,
  publicApi,
  shippingService,
} from '@/services/store'
import type {
  CheckoutResult,
  CouponValidation,
  CheckoutMethod,
  PaymentMethodsConfig,
  PublicStoreConfig,
  ShippingMethod,
  ShippingOptionsConfig,
  ShippingQuoteResult,
} from '@/lib/types'
import { PixPaymentPanel } from '@/components/checkout/PixPaymentPanel'
import { PageIntro } from '@/components/PageIntro'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

export default function CheckoutPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, refreshUser } = useAuth()
  const { items, subtotal, clearCart } = useCart()
  const coupon = (location.state as { coupon?: CouponValidation } | null)?.coupon ?? null
  const [config, setConfig] = useState<PublicStoreConfig | null>(null)
  // Meios de pagamento ativos: cada card do passo de pagamento só aparece se
  // estiver habilitado no painel; se nenhum estiver, mostramos aviso e o
  // contato pelo WhatsApp da loja.
  const [methods, setMethods] = useState<PaymentMethodsConfig | null>(null)
  const [method, setMethod] = useState<CheckoutMethod>('pix')
  const [useCashback, setUseCashback] = useState(false)
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<CheckoutResult | null>(null)

  // ===== Passo de Entrega ================================================
  // Mostra SOMENTE as opções ativas no painel (rota pública GET /angelo/shipping)
  // com o preço de cada uma já calculado pela rota de cálculo do servidor. O
  // frete escolhido é REENVIADO no POST do pedido e o gateway RECALCULA de novo
  // server-side — o valor exibido aqui é só o que o cliente vê.
  const [shippingOptions, setShippingOptions] = useState<ShippingOptionsConfig | null>(null)
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('')
  const [shippingAddress, setShippingAddress] = useState('')
  const [shippingDistrict, setShippingDistrict] = useState('')
  const [shippingCity, setShippingCity] = useState('')
  const [shippingCep, setShippingCep] = useState('')
  const [shippingQuotes, setShippingQuotes] = useState<ShippingQuoteResult[]>([])
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResult | null>(null)
  const [loadingShipping, setLoadingShipping] = useState(false)
  const [shippingError, setShippingError] = useState('')

  useEffect(() => {
    publicApi
      .config()
      .then(setConfig)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar checkout',
          description: errorMessage(error),
        }),
      )
    paymentMethodsService
      .get()
      .then(setMethods)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar meios de pagamento',
          description: errorMessage(error),
        }),
      )
    shippingService
      .options()
      .then(setShippingOptions)
      .catch((error) => console.error('Falha ao carregar opções de frete', error))
  }, [toast])

  // Cards visíveis no passo de pagamento: apenas os meios ativos no painel.
  const availableMethods = useMemo(() => {
    if (!methods) return []
    const list: { value: CheckoutMethod; icon: typeof QrCode; title: string; text: string }[] = []
    if (methods.pix.enabled)
      list.push({ value: 'pix', icon: QrCode, title: 'Pix', text: 'QR Code e copia e cola' })
    if (methods.mercadopago.enabled)
      list.push({ value: 'pix_mp', icon: CreditCard, title: 'Mercado Pago', text: 'Pix ou cartão' })
    if (methods.infinitepay.enabled)
      list.push({
        value: 'infinitepay',
        icon: Wallet,
        title: 'InfinitePay',
        text: 'Pix ou cartão pela InfinitePay',
      })
    return list
  }, [methods])

  // Quando os meios carregam, se o selecionado não está mais disponível,
  // volta para o primeiro ativo (ou fica em branco se nenhum estiver).
  useEffect(() => {
    if (availableMethods.length === 0) return
    if (!availableMethods.some((item) => item.value === method)) {
      setMethod(availableMethods[0].value)
    }
  }, [availableMethods, method])

  const noMethodsAvailable = Boolean(methods) && availableMethods.length === 0

  // Retorno do Mercado Pago: /finalizar-pedido?pagamento=aprovado. Se o cliente
  // aprovou o pagamento, o carrinho é esvaziado AQUI (e não mais na criação do
  // pedido). Qualquer outro retorno (pendente, falhou, sem parâmetro) mantém
  // os itens, para o cliente tentar pagar de novo mais tarde.
  const searchParams = new URLSearchParams(location.search)
  const paymentReturn = searchParams.get('pagamento')
  useEffect(() => {
    if (paymentReturn === 'aprovado') {
      clearCart()
        .then(() =>
          toast({
            title: 'Pagamento aprovado',
            description: 'Seu carrinho foi esvaziado. Acompanhe o pedido em Minha conta.',
          }),
        )
        .catch((error) =>
          console.error('Falha ao limpar o carrinho após a confirmação do pagamento', error),
        )
    } else if (paymentReturn === 'infinitepay') {
      // Retorno da InfinitePay: o webhook confirma o pagamento em segundos e
      // esvazia o carrinho no servidor; aqui apenas avisamos o cliente.
      toast({
        title: 'Pedido registrado',
        description:
          'Assim que a InfinitePay confirmar o pagamento, seu carrinho é esvaziado e o pedido aparece em Minha conta.',
      })
    } else if (paymentReturn === 'pendente' || paymentReturn === 'falhou') {
      // Pagamento não concluído: o carrinho continua com os itens para o
      // cliente tentar pagar de novo mais tarde — apenas avisamos.
      toast({
        variant: paymentReturn === 'falhou' ? 'destructive' : 'default',
        title: paymentReturn === 'falhou' ? 'Pagamento não concluído' : 'Pagamento pendente',
        description:
          'Os itens continuam no seu carrinho. Você pode tentar pagar novamente quando quiser.',
      })
    }
  }, [paymentReturn, clearCart, toast])

  const afterCoupon = Math.max(0, subtotal - (coupon?.discount ?? 0))
  const cashback = useMemo(
    () =>
      Math.min(
        Number(user?.cashback_balance || 0),
        (afterCoupon * Number(config?.cashbackMaxUsePercent || 0)) / 100,
      ),
    [user, afterCoupon, config],
  )
  const total = Math.max(0, afterCoupon - (useCashback ? cashback : 0))
  const earned = (total * Number(config?.cashbackPercent || 0)) / 100

  // Carrinho no formato que a rota de cotação do Melhor Envio espera (dimensões
  // e peso aproximados por item).
  const cartProductsForQuote = useMemo(
    () =>
      items.map((item) => ({
        price: item.unitPrice * item.quantity,
        quantity: item.quantity,
        width: item.width && item.width > 0 ? item.width * 100 : 10,
        height: item.height && item.height > 0 ? item.height * 100 : 10,
        length: 15,
        weight: 0.3,
      })),
    [items],
  )

  const cepDigits = shippingCep.replace(/\D/g, '')

  // Cartões da etapa de Entrega: apenas as opções ativas no painel.
  const hasShippingOptions = Boolean(
    shippingOptions &&
    (shippingOptions.pickupEnabled ||
      shippingOptions.localEnabled ||
      shippingOptions.melhorEnvioEnabled),
  )
  const shippingMethodCards = useMemo(() => {
    if (!shippingOptions) return []
    const cards: Array<{ method: ShippingMethod; title: string; text: string; icon: LucideIcon }> =
      []
    if (shippingOptions.pickupEnabled)
      cards.push({
        method: 'pickup',
        title: 'Retirada na loja',
        text: 'Retire seu pedido no endereço abaixo, sem custo de frete.',
        icon: Store,
      })
    if (shippingOptions.localEnabled)
      cards.push({
        method: 'local',
        title: 'Entrega local',
        text: 'Entregamos no seu endereço. Informe CEP e endereço para o preço.',
        icon: MapPin,
      })
    if (shippingOptions.melhorEnvioEnabled)
      cards.push({
        method: 'melhor_envio',
        title: 'Melhor Envio',
        text: 'Cotação real de transportadoras pelo seu CEP.',
        icon: Truck,
      })
    return cards
  }, [shippingOptions])

  // Recalcula o frete na rota do SERVIDOR sempre que a opção/CEP/endereço muda
  // (ou o subtotal, para acertar o frete grátis). A rota devolve o preço real
  // de CADA opção; guardamos a última resposta da opção escolhida.
  useEffect(() => {
    if (!shippingOptions || !shippingMethod) return
    if (shippingMethod !== 'pickup' && cepDigits.length !== 8) {
      setShippingQuotes([])
      setShippingQuote(null)
      return
    }
    let alive = true
    setLoadingShipping(true)
    setShippingError('')
    const run = async () => {
      try {
        const result = await shippingService.calculate({
          method: shippingMethod,
          cep: cepDigits,
          district: shippingDistrict,
          city: shippingCity,
          address: shippingAddress,
          quoteId: shippingQuote?.quote?.id,
          subtotal: afterCoupon,
          products: cartProductsForQuote,
        })
        if (!alive) return
        if (!result.ok) {
          setShippingError(result.message || 'Não foi possível calcular o frete.')
          setShippingQuote(null)
          return
        }
        setShippingError('')
        setShippingQuotes((previous) => {
          const others = previous.filter((item) => item.method !== result.method)
          return [...others, result]
        })
        setShippingQuote(result)
      } catch (error) {
        if (!alive) return
        setShippingError(errorMessage(error))
        setShippingQuote(null)
      } finally {
        if (alive) setLoadingShipping(false)
      }
    }
    void run()
    return () => {
      alive = false
    }
  }, [
    shippingOptions,
    shippingMethod,
    cepDigits,
    shippingDistrict,
    shippingCity,
    shippingAddress,
    afterCoupon,
    cartProductsForQuote,
  ])

  // Escolhe uma cotação do Melhor Envio (recalcula com quoteId escolhido).
  const chooseMelhorEnvioQuote = (quoteId: string) => {
    const chosen = shippingQuotes.find((item) => item.quote?.id === quoteId)
    if (chosen) setShippingQuote(chosen)
  }

  // Frete do resumo: o valor DEVOLVIDO pelo servidor para a opção escolhida.
  const shippingTotal = shippingQuote ? shippingQuote.price : 0
  const shippingFree = Boolean(shippingQuote?.free)
  const grandTotal = Math.max(0, total + shippingTotal)

  const submit = async () => {
    if (!name.trim() || phone.replace(/\D/g, '').length < 10) {
      toast({
        variant: 'destructive',
        title: 'Revise seus dados',
        description: 'Informe seu nome e um telefone válido.',
      })
      return
    }
    // A entrega é obrigatória quando há qualquer opção ativa: sem escolha, não
    // sai o pedido (o gateway recusa método vazio).
    const shippingActive =
      Boolean(
        shippingOptions &&
        (shippingOptions.pickupEnabled ||
          shippingOptions.localEnabled ||
          shippingOptions.melhorEnvioEnabled),
      ) && shippingMethod !== ''
    if (shippingActive && !shippingQuote) {
      toast({
        variant: 'destructive',
        title: 'Escolha a entrega',
        description:
          'Selecione uma opção de entrega (ou informe o CEP quando a opção pedir) antes de pagar.',
      })
      return
    }
    setSubmitting(true)
    try {
      const payload = {
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          measurement: item.measurement,
          width: item.width,
          height: item.height,
          options: item.options,
        })),
        couponCode: coupon?.code,
        useCashback,
        cashbackAmount: cashback,
        customerName: name,
        customerPhone: phone,
        notes,
        // O gateway RECALCULA o frete no servidor — aqui vai só a ESCOLHA.
        shipping: shippingQuote
          ? {
              method: shippingQuote.method,
              cep: cepDigits,
              address:
                shippingMethod === 'local'
                  ? [shippingAddress, shippingDistrict, shippingCity].filter(Boolean).join(', ')
                  : shippingMethod === 'pickup'
                    ? shippingOptions?.pickupAddress || ''
                    : shippingAddress,
              district: shippingDistrict,
              city: shippingCity,
              quoteId: shippingQuote.quote?.id || '',
            }
          : undefined,
      }
      // Roteamento por meio escolhido: InfinitePay tem rota própria (cria o
      // pedido e o link de pagamento na InfinitePay); 'pix' é o Pix DIRETO do
      // sistema (chave particular, sem gateway — o pedido fica pendente até a
      // confirmação manual); 'pix_mp' e 'card' seguem pelo checkout do
      // Mercado Pago.
      const checkout =
        method === 'infinitepay'
          ? await infinitePayService.checkout({
              ...payload,
              paymentMethod: 'infinitepay' as const,
            })
          : await publicApi.checkout({
              ...payload,
              paymentMethod: method === 'pix_mp' ? 'pix' : method,
            })
      setResult(checkout)
      // Pix direto: não há cobrança externa a confirmar — o pedido fica
      // aguardando a conferência manual do recebimento. Mantemos o carrinho
      // para o caso de o cliente não pagar (mesma regra do pendente).
      // O pedido já foi criado: nada abaixo pode mascarar o sucesso. Se falhar
      // ao atualizar o cashback, apenas registramos.
      try {
        await refreshUser()
      } catch (refreshError) {
        console.error('Falha ao atualizar o perfil após o pedido', refreshError)
      }
      // O carrinho NÃO é esvaziado aqui: ele permanece com os itens até a
      // CONFIRMAÇÃO do pagamento — o webhook do Mercado Pago remove o carrinho
      // no servidor ao aprovar o pagamento, e o retorno para /minha-conta
      // (?pagamento=aprovado) sincroniza o estado local. Se o cliente não
      // pagar, os itens continuam no carrinho para pagar depois.
      if (checkout.demo) {
        // Modo demonstração: não há cobrança nem confirmação posterior — o
        // carrinho é esvaziado aqui para o cliente não pagar duas vezes o
        // mesmo pedido.
        try {
          await clearCart()
        } catch (clearError) {
          console.error('Falha ao limpar o carrinho após o pedido', clearError)
        }
      } else if (checkout.paymentUrl) {
        // O Checkout Pro do Mercado Pago depende dos cookies do próprio
        // mercadopago.com: quando é aberto DENTRO de um iframe (ex.
        // pré-visualização do painel), a sessão não se estabelece e os botões
        // "Pagar" e "Gerar código Pix" ficam desabilitados. Nesse caso abrimos
        // o checkout em uma aba própria; no site publicado a navegação segue
        // na mesma aba, como antes.
        if (window.top !== window.self) {
          const popup = window.open(checkout.paymentUrl, '_blank')
          if (!popup) window.location.assign(checkout.paymentUrl)
        } else {
          window.location.assign(checkout.paymentUrl)
        }
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível finalizar',
        description: errorMessage(error),
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (!config) return <LoadingState label="Preparando pagamento seguro..." />
  if (!result && items.length === 0)
    return (
      <div className="container-page py-24 text-center">
        <h1 className="font-display text-3xl font-bold">Seu carrinho está vazio</h1>
        <Button asChild className="mt-6">
          <Link to="/loja">Escolher produtos</Link>
        </Button>
      </div>
    )

  return (
    <>
      <PageIntro
        eyebrow="Última etapa"
        title="Finalizar pedido"
        description="Confira seus dados e escolha como deseja pagar."
      />
      <section className="container-page py-10 sm:py-14">
        <Link
          to="/carrinho"
          className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao carrinho
        </Link>
        {!config.paymentConfigured && (method === 'pix_mp' || method === 'card') && (
          <Alert className="mb-7 border-amber-300 bg-amber-50 text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <AlertTitle>Checkout em modo de demonstração</AlertTitle>
            <AlertDescription>
              As credenciais do Mercado Pago ainda não foram cadastradas pelo administrador. Seu
              pedido será salvo, mas nenhuma cobrança real será feita.
            </AlertDescription>
          </Alert>
        )}
        <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-7">
              <div className="mb-6 flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-bold text-white">
                  1
                </span>
                <h2 className="font-display text-xl font-bold">Seus dados</h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Nome completo</Label>
                  <Input id="name" value={name} onChange={(event) => setName(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">WhatsApp</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="(64) 9 9999-9999"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" value={user?.email ?? ''} disabled />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="notes">Observações do pedido</Label>
                  <Textarea
                    id="notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Ex.: enviarei a arte pelo WhatsApp; preciso para determinada data..."
                    rows={4}
                  />
                </div>
              </div>
            </div>

            {Number(user?.cashback_balance || 0) > 0 && (
              <div className="rounded-3xl border border-primary/20 bg-primary/[.035] p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <Gift className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <h2 className="font-display text-lg font-bold">Usar meu cashback</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Você tem{' '}
                      <strong className="text-primary">{money(user?.cashback_balance)}</strong>. É
                      possível usar até {config.cashbackMaxUsePercent}% do valor desta compra.
                    </p>
                    <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm font-semibold">
                      <Checkbox
                        checked={useCashback}
                        onCheckedChange={(value) => setUseCashback(Boolean(value))}
                      />
                      Aplicar {money(cashback)} neste pedido
                    </label>
                  </div>
                </div>
              </div>
            )}

            {hasShippingOptions && (
              <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-7">
                <div className="mb-6 flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-bold text-white">
                    2
                  </span>
                  <h2 className="font-display text-xl font-bold">Entrega</h2>
                </div>
                <div className="grid gap-3">
                  {shippingMethodCards.map((option) => {
                    const result = shippingQuotes.find((item) => item.method === option.method)
                    const price = result ? result.price : null
                    const active = shippingMethod === option.method
                    return (
                      <button
                        key={option.method}
                        onClick={() => {
                          setShippingMethod(option.method)
                          setShippingQuote(null)
                          setShippingQuotes([])
                        }}
                        className={cn(
                          'flex items-center gap-4 rounded-2xl border p-5 text-left transition',
                          active
                            ? 'border-primary bg-primary/[.045] ring-2 ring-primary/15'
                            : 'border-border hover:border-primary/40',
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-11 w-11 place-items-center rounded-xl',
                            active ? 'bg-primary text-white' : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <option.icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold">{option.title}</p>
                          <p className="text-xs text-muted-foreground">{option.text}</p>
                          {option.method === 'pickup' &&
                            shippingOptions?.pickupAddress &&
                            active && (
                              <p className="mt-1 text-xs font-medium text-muted-foreground">
                                Retirar em: {shippingOptions.pickupAddress}
                              </p>
                            )}
                        </div>
                        <div className="text-right">
                          {loadingShipping && active ? (
                            <p className="text-xs font-semibold text-muted-foreground">
                              Calculando...
                            </p>
                          ) : price != null ? (
                            price === 0 ? (
                              <span className="text-sm font-bold text-emerald-700">Grátis</span>
                            ) : (
                              <span className="text-sm font-bold text-primary">{money(price)}</span>
                            )
                          ) : null}
                        </div>
                        {active && <CheckCircle2 className="ml-1 h-5 w-5 shrink-0 text-primary" />}
                      </button>
                    )
                  })}
                </div>
                {shippingMethod !== '' && shippingMethod !== 'pickup' && (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="shipping-cep">CEP de entrega</Label>
                      <Input
                        id="shipping-cep"
                        value={shippingCep}
                        onChange={(event) => setShippingCep(event.target.value)}
                        placeholder="00000-000"
                        inputMode="numeric"
                      />
                    </div>
                    {shippingMethod === 'local' && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="shipping-address">Endereço de entrega</Label>
                          <Input
                            id="shipping-address"
                            value={shippingAddress}
                            onChange={(event) => setShippingAddress(event.target.value)}
                            placeholder="Rua, número, complemento"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="shipping-district">Bairro</Label>
                          <Input
                            id="shipping-district"
                            value={shippingDistrict}
                            onChange={(event) => setShippingDistrict(event.target.value)}
                            placeholder="Bairro"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="shipping-city">Cidade</Label>
                          <Input
                            id="shipping-city"
                            value={shippingCity}
                            onChange={(event) => setShippingCity(event.target.value)}
                            placeholder="Cidade"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
                {shippingError && (
                  <Alert className="mt-4 border-amber-300 bg-amber-50 text-amber-950">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <AlertDescription>{shippingError}</AlertDescription>
                  </Alert>
                )}
              </div>
            )}

            <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-7">
              <div className="mb-6 flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-bold text-white">
                  3
                </span>
                <h2 className="font-display text-xl font-bold">Pagamento</h2>
              </div>
              {noMethodsAvailable && (
                <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertTitle>Nenhum meio de pagamento disponível no momento</AlertTitle>
                  <AlertDescription>
                    Fale com a gente pelo WhatsApp e concluímos seu pedido manualmente.{' '}
                    {methods?.whatsapp && (
                      <a
                        className="font-semibold underline"
                        href={`https://wa.me/${methods.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir WhatsApp
                      </a>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {availableMethods.map(({ value, icon: Icon, title, text }) => (
                  <button
                    key={value}
                    onClick={() => setMethod(value)}
                    className={cn(
                      'flex items-center gap-4 rounded-2xl border p-5 text-left transition',
                      method === value
                        ? 'border-primary bg-primary/[.045] ring-2 ring-primary/15'
                        : 'border-border hover:border-primary/40',
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-11 w-11 place-items-center rounded-xl',
                        method === value
                          ? 'bg-primary text-white'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-bold">{title}</p>
                      <p className="text-xs text-muted-foreground">{text}</p>
                    </div>
                    {method === value && <CheckCircle2 className="ml-auto h-5 w-5 text-primary" />}
                  </button>
                ))}
              </div>
              {method === 'pix' && <PixPaymentPanel total={total} />}
              <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                <LockKeyhole className="h-4 w-4 text-emerald-600" />
                {method === 'pix'
                  ? 'Você paga direto pela chave Pix da loja, no app do seu banco.'
                  : method === 'infinitepay'
                    ? 'Pagamento processado com segurança pela InfinitePay (Pix ou cartão).'
                    : 'Pagamento processado com segurança pelo Mercado Pago.'}
              </div>
            </div>
          </div>

          <aside className="h-fit rounded-[1.75rem] border border-border/70 bg-white p-6 shadow-lg shadow-primary/5 lg:sticky lg:top-28">
            <h2 className="font-display text-xl font-bold">Resumo</h2>
            <div className="mt-5 max-h-60 space-y-4 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={`${itemKey(item)}:${item.measurement || 0}`} className="flex gap-3">
                  <img src={item.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {qty(item.quantity)}x {item.name}
                    </p>
                    {item.unitType === 'metro' && item.measurement ? (
                      <p className="truncate text-xs font-medium text-primary">
                        Metragem: {item.measurement} {item.unitLabel || 'm'}
                        {item.width && item.height ? ` (${item.width}m × ${item.height}m)` : ''}
                      </p>
                    ) : null}
                    {item.options?.length ? (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {item.options.map((option) => (
                          <span
                            key={`${option.label}-${option.value}`}
                            className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold"
                          >
                            {option.label}: {option.value}
                            {option.price ? ` (+${money(option.price)})` : ''}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <span className="text-sm font-semibold">
                    {money(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 space-y-3 border-t border-border pt-5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>
              {coupon && (
                <div className="flex justify-between text-emerald-700">
                  <span>Cupom {coupon.code}</span>
                  <span>− {money(coupon.discount)}</span>
                </div>
              )}
              {useCashback && (
                <div className="flex justify-between text-primary">
                  <span>Cashback usado</span>
                  <span>− {money(cashback)}</span>
                </div>
              )}
              {hasShippingOptions && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Frete
                    {shippingMethod !== '' && (
                      <span className="block text-xs">
                        {shippingMethodLabel(shippingMethod)}
                        {loadingShipping && ' (calculando...)'}
                      </span>
                    )}
                  </span>
                  {shippingFree ? (
                    <span className="font-semibold text-emerald-700">Grátis</span>
                  ) : (
                    <span className="font-semibold">{money(shippingTotal)}</span>
                  )}
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-4">
                <strong>Total</strong>
                <strong className="font-display text-2xl text-primary">{money(grandTotal)}</strong>
              </div>
            </div>
            <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-900">
              <Gift className="mb-2 h-4 w-4" />
              Você ganhará aproximadamente <strong>{money(earned)}</strong> de cashback quando o
              pagamento for aprovado.
            </div>
            <Button
              size="lg"
              className="mt-6 h-13 w-full rounded-full font-bold"
              onClick={submit}
              disabled={submitting}
            >
              {submitting
                ? 'Registrando pedido...'
                : method === 'pix'
                  ? `Gerar Pix de ${money(grandTotal)}`
                  : config.paymentConfigured
                    ? `Pagar ${money(grandTotal)}`
                    : 'Registrar pedido demonstrativo'}
            </Button>
          </aside>
        </div>
      </section>

      <Dialog
        open={Boolean(result?.demo)}
        onOpenChange={(open) => {
          if (!open) navigate('/minha-conta')
        }}
      >
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader className="items-center text-center">
            <span className="mb-2 grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <DialogTitle className="font-display text-2xl">Pedido registrado!</DialogTitle>
            <DialogDescription>
              O pedido <strong>{result?.orderNumber}</strong> foi salvo em modo de demonstração.
              Nenhuma cobrança foi realizada.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-muted p-4 text-center">
            <span className="text-xs text-muted-foreground">Total do pedido</span>
            <strong className="mt-1 block font-display text-2xl text-primary">
              {money(result?.total)}
            </strong>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button asChild className="w-full rounded-full bg-[#25D366] hover:bg-[#20bd5a]">
              <a href={result?.whatsappUrl} target="_blank" rel="noreferrer">
                <MessageCircle className="mr-2 h-5 w-5" />
                Encaminhar no WhatsApp
              </a>
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-full"
              onClick={() => navigate('/minha-conta')}
            >
              Ver meus pedidos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
