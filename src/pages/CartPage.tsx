import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Gift, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react'
import { itemKey, useCart } from '@/contexts/CartContext'
import { money, qty, errorMessage } from '@/lib/format'
import { publicApi } from '@/services/store'
import type { CouponValidation } from '@/lib/types'
import { PageIntro } from '@/components/PageIntro'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'

export default function CartPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  const { items, subtotal, setQuantity, removeItem, loading } = useCart()
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState<CouponValidation | null>(null)
  const [applying, setApplying] = useState(false)

  // Retorno do Mercado Pago (/carrinho?pagamento=falhou): o pagamento não foi
  // concluído — os itens PERMANECEM no carrinho para o cliente tentar pagar
  // de novo quando quiser.
  const paymentReturn = new URLSearchParams(location.search).get('pagamento')
  useEffect(() => {
    if (paymentReturn === 'falhou') {
      toast({
        variant: 'destructive',
        title: 'Pagamento não concluído',
        description:
          'Os itens continuam no seu carrinho. Você pode tentar pagar novamente quando quiser.',
      })
    } else if (paymentReturn === 'pendente') {
      toast({
        title: 'Pagamento pendente',
        description:
          'O pagamento ainda não foi confirmado. Os itens continuam no seu carrinho para você tentar pagar novamente.',
      })
    }
  }, [paymentReturn, toast])

  const applyCoupon = async () => {
    if (!code.trim()) return
    setApplying(true)
    try {
      const result = await publicApi.validateCoupon(code, subtotal)
      setCoupon(result)
      toast({ title: 'Cupom aplicado!', description: `Você economizou ${money(result.discount)}.` })
    } catch (error) {
      setCoupon(null)
      toast({
        variant: 'destructive',
        title: 'Cupom não aplicado',
        description: errorMessage(error),
      })
    } finally {
      setApplying(false)
    }
  }

  const goCheckout = () => navigate('/finalizar-pedido', { state: { coupon } })
  const total = Math.max(0, subtotal - (coupon?.discount ?? 0))

  return (
    <>
      <PageIntro
        eyebrow="Seu pedido"
        title="Carrinho"
        description="Revise produtos, quantidades e descontos antes de finalizar."
      />
      <section className="container-page py-10 sm:py-14">
        {!loading && items.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="Seu carrinho está vazio"
            description="Explore nosso catálogo e escolha os produtos ideais para sua marca."
            actionLabel="Ir para a loja"
            onAction={() => navigate('/loja')}
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
            <div className="space-y-4">
              {items.map((item) => (
                <article
                  key={`${itemKey(item)}:${item.measurement || 0}`}
                  className="flex flex-col gap-4 rounded-3xl border border-border/70 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                >
                  <Link
                    to={`/produto/${item.slug}`}
                    className="h-28 w-full shrink-0 overflow-hidden rounded-2xl bg-muted sm:w-32"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/produto/${item.slug}`}
                      className="font-display text-lg font-bold hover:text-primary"
                    >
                      {item.name}
                    </Link>
                    {item.unitType === 'metro' && item.measurement ? (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-bold text-primary">
                          {item.measurement} {item.unitLabel || 'm'}
                          {item.width && item.height ? ` (${item.width}m × ${item.height}m)` : ''}
                        </span>
                        <span className="text-muted-foreground">
                          {item.pricingType === 'metro_quadrado'
                            ? 'Cálculo por m²'
                            : 'Cálculo por metro'}
                        </span>
                      </div>
                    ) : null}

                    {item.options && item.options.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {/* Opções agrupadas por tipo de variação: várias opções
                            marcadas no MESMO tipo aparecem juntas, ex.
                            "Acabamento: Verniz + Corte especial (+R$ 10,00)". */}
                        {Object.entries(
                          item.options.reduce<Record<string, { values: string[]; total: number }>>(
                            (groups, option) => {
                              const group = groups[option.label] ?? { values: [], total: 0 }
                              group.values.push(option.value)
                              group.total += Number(option.price || 0)
                              groups[option.label] = group
                              return groups
                            },
                            {},
                          ),
                        ).map(([label, group]) => (
                          <span
                            key={label}
                            className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground"
                          >
                            {label}: {group.values.join(' + ')}
                            {group.total ? ` (+${money(group.total)})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-2 flex items-baseline gap-2">
                      <strong className="block text-primary">{money(item.unitPrice)}</strong>
                      {item.unitType === 'metro' && (
                        <span className="text-xs text-muted-foreground">
                          / item ({item.measurement}
                          {item.unitLabel || 'm'})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <button
                      onClick={() => void removeItem(item.productId, itemKey(item))}
                      className="order-2 flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-destructive sm:order-none"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remover
                    </button>
                    <div className="flex h-10 items-center rounded-full border border-border">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-full"
                        onClick={() => void setQuantity(item.productId,
  itemKey(item),
  item.pricingType === 'metro_quadrado'
    ? item.quantity + 1
    : Math.round(item.quantity + 1),
)
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-14 text-center text-sm font-bold">
                        {qty(item.quantity)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-full"
                        onClick={() => {
                          // Para m² o item pode estar em 2,5 — somar 1 mantém a
                          // fração; para as demais unidades força inteiro.
                          void setQuantity(
                            itemKey(item),
                            '',
                            item.pricingType === 'metro_quadrado'
                              ? item.quantity + 1
                              : Math.round(item.quantity + 1),
                          )
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <strong className="hidden sm:block">
                      {money(item.unitPrice * item.quantity)}
                    </strong>
                  </div>
                </article>
              ))}
              <Button variant="ghost" asChild className="text-primary">
                <Link to="/loja">← Continuar comprando</Link>
              </Button>
            </div>

            <aside className="h-fit rounded-[1.75rem] border border-border/70 bg-white p-6 shadow-lg shadow-primary/5 lg:sticky lg:top-28">
              <h2 className="font-display text-xl font-bold">Resumo do pedido</h2>
              <div className="mt-5 rounded-2xl bg-muted/60 p-4">
                <label htmlFor="coupon" className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <Tag className="h-4 w-4 text-primary" />
                  Cupom de desconto
                </label>
                <div className="flex gap-2">
                  <Input
                    id="coupon"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="Digite o código"
                    className="uppercase"
                  />
                  <Button
                    variant="outline"
                    onClick={applyCoupon}
                    disabled={applying || !code.trim()}
                  >
                    {applying ? '...' : 'Aplicar'}
                  </Button>
                </div>
                {coupon && (
                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-emerald-700">
                    <span>{coupon.code} aplicado</span>
                    <button
                      onClick={() => {
                        setCoupon(null)
                        setCode('')
                      }}
                    >
                      Remover
                    </button>
                  </div>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  Experimente <strong>BEMVINDO10</strong> no seu primeiro pedido.
                </p>
              </div>
              <div className="mt-6 space-y-3 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>
                {coupon && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Desconto</span>
                    <span>− {money(coupon.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-4">
                  <strong>Total</strong>
                  <strong className="font-display text-2xl text-primary">{money(total)}</strong>
                </div>
              </div>
              <div className="mt-5 flex gap-3 rounded-2xl bg-primary/[.055] p-4">
                <Gift className="h-5 w-5 shrink-0 text-primary" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Você poderá usar seu saldo de cashback na próxima etapa. Esta compra também gera
                  novo crédito.
                </p>
              </div>
              <Button
                size="lg"
                className="mt-6 h-13 w-full rounded-full font-bold"
                onClick={goCheckout}
              >
                Finalizar pedido <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
                O prazo de produção e a retirada/entrega serão combinados após a confirmação.
              </p>
            </aside>
          </div>
        )}
      </section>
    </>
  )
}
