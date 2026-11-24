import { MessageCircle, Trash2 } from 'lucide-react'
import type { Order } from '@/lib/types'
import {
  date,
  money,
  orderStatusLabel,
  paymentStatusClass,
  paymentStatusLabel,
  normalizeWhatsApp,
  qty,
} from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

interface OrderAccordionListProps {
  orders: Order[]
  /** Exibido no item: botão "Excluir pedido" (só status cancelado, aba normal). */
  allowDelete?: boolean
  onRequestDelete?: (order: Order) => void
}

// Lista de pedidos da área do cliente (aba "Meus pedidos" e aba "Arquivados"
// de Minha conta): mesmo visual, badge de PAGAMENTO colorido por tipo
// (paymentStatusClass) e status do pedido como texto simples. Na aba
// Arquivados (allowDelete=false) não existe exclusão manual.
export function OrderAccordionList({
  orders,
  allowDelete = false,
  onRequestDelete,
}: OrderAccordionListProps) {
  const whatsappOrder = (order: Order) => {
    const lines = [
      `Olá, Angelo Design! Gostaria de falar sobre o pedido ${order.order_number}.`,
      `Total: ${money(order.total)}`,
      `Status: ${orderStatusLabel[order.status]}`,
    ]
    return `https://wa.me/${normalizeWhatsApp('(64) 9 9264-2950')}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  return (
    <Accordion type="single" collapsible className="space-y-4">
      {orders.map((order) => (
        <AccordionItem
          key={order.id}
          value={order.id}
          className="overflow-hidden rounded-3xl border border-border/70 bg-white px-5 shadow-sm"
        >
          <AccordionTrigger className="hover:no-underline">
            <div className="flex flex-1 flex-col gap-3 text-left sm:flex-row sm:items-center sm:justify-between sm:pr-5">
              <div>
                <p className="font-display font-bold">{order.order_number}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pedido feito em {date(order.created, true)} •{' '}
                  {order.items.reduce((sum, item) => sum + item.quantity, 0)} itens
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Destaque colorido do status de PAGAMENTO (cor por
                    tipo); o status do pedido vira só um texto simples. */}
                <Badge
                  className={cn('border-0 font-semibold', paymentStatusClass(order.payment_status))}
                >
                  {paymentStatusLabel[order.payment_status]}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Pedido: {orderStatusLabel[order.status]}
                </span>
                <strong className="ml-2">{money(order.total)}</strong>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="border-t border-border py-5">
              <div className="space-y-3">
                {order.items.map((item) => (
                  <div
                    key={`${item.product_id}:${item.options?.map((option) => option.value).join('-') ?? ''}`}
                    className="flex items-center gap-3"
                  >
                    <img
                      src={item.image_url}
                      alt=""
                      className="h-14 w-14 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {qty(item.quantity)}x {item.name}
                        {item.unit_type === 'metro' && item.measurement && (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold text-primary">
                            {item.measurement} {item.unit_label || 'm'}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {(item.options ?? [])
                          .filter((option) => option.label && option.value)
                          .map((option) =>
                            option.price
                              ? `${option.label}: ${option.value} (+${money(option.price)})`
                              : `${option.label}: ${option.value}`,
                          )
                          .join(' • ')}
                      </p>
                    </div>
                    <span className="text-sm">{money(item.line_total)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-muted-foreground">
                  Cashback desta compra:{' '}
                  <strong className="text-primary">{money(order.cashback_earned)}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" variant="outline" className="rounded-full">
                    <a href={whatsappOrder(order)} target="_blank" rel="noreferrer">
                      <MessageCircle className="mr-2 h-4 w-4" />
                      Falar sobre o pedido
                    </a>
                  </Button>
                  {allowDelete && order.status === 'cancelado' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => onRequestDelete?.(order)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Excluir pedido
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
