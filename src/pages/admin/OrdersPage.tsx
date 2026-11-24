import { useEffect, useMemo, useState } from 'react'
import { Archive, ArchiveRestore, MessageCircle, Search, Trash2 } from 'lucide-react'
import type { Order, OrderStatus, PaymentStatus } from '@/lib/types'
import { ordersService } from '@/services/store'
import {
  date,
  errorMessage,
  money,
  normalizeWhatsApp,
  orderStatusLabel,
  paymentStatusLabel,
  qty,
  shippingMethodLabel,
} from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { LoadingState } from '@/components/LoadingState'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

const orderStatuses = Object.entries(orderStatusLabel) as Array<[OrderStatus, string]>
const paymentStatuses = Object.entries(paymentStatusLabel) as Array<[PaymentStatus, string]>

type OrdersTab = 'ativos' | 'arquivados'

export default function OrdersPage() {
  const { toast } = useToast()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<OrdersTab>('ativos')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<Order | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Order | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    // O painel lê orders COMPLETO (com e sem arquivados): as abas internas
    // "Pedidos" e "Arquivados" filtram por order.archived; Dashboard,
    // Financeiro, Clientes e Documentos também continuam lendo tudo.
    ordersService
      .listAll()
      .then(setOrders)
      .finally(() => setLoading(false))
  }, [])

  const archivedCount = orders.filter((order) => order.archived).length

  const filtered = useMemo(
    () =>
      orders.filter(
        (order) =>
          (tab === 'arquivados') === Boolean(order.archived) &&
          (status === 'all' || order.status === status) &&
          (!search ||
            `${order.order_number} ${order.customer_name} ${order.customer_phone}`
              .toLowerCase()
              .includes(search.toLowerCase())),
      ),
    [orders, tab, status, search],
  )

  const update = async (order: Order, data: Partial<Order>) => {
    try {
      const updated = await ordersService.update(order.id, data)
      setOrders((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      setSelected((item) => (item?.id === updated.id ? updated : item))
      toast({ title: 'Pedido atualizado' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: errorMessage(error),
      })
    }
  }

  const setArchived = async (order: Order, archived: boolean) => {
    try {
      const updated = await ordersService.setArchived(order.id, archived)
      setOrders((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      setSelected((item) => (item?.id === updated.id ? updated : item))
      toast({
        title: archived ? 'Pedido arquivado' : 'Pedido desarquivado',
        description: archived
          ? 'Ele saiu da lista principal e está em Arquivados.'
          : 'Ele voltou para a lista de pedidos ativos.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao arquivar',
        description: errorMessage(error),
      })
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await ordersService.remove(pendingDelete.id)
      setOrders((items) => items.filter((item) => item.id !== pendingDelete.id))
      setSelected((item) => (item?.id === pendingDelete.id ? null : item))
      toast({ title: 'Pedido excluído', description: `${pendingDelete.order_number} removido.` })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao excluir',
        description: errorMessage(error),
      })
    } finally {
      setDeleting(false)
      setPendingDelete(null)
    }
  }

  const whatsapp = (order: Order) => {
    const lines = [
      `Novo pedido ${order.order_number}`,
      `Cliente: ${order.customer_name}`,
      `Telefone: ${order.customer_phone}`,
      '',
      'Itens:',
      ...order.items.map((item) => {
        const meterInfo =
          item.unit_type === 'metro' && item.measurement
            ? ` (${item.measurement} ${item.unit_label || 'm'})`
            : ''
        // Opções escolhidas com o adicional de cada uma (ex.: Acabamento: Verniz (+R$ 15,00)).
        const optionInfo = (item.options ?? [])
          .filter((option) => option.label && option.value)
          .map((option) =>
            option.price
              ? `${option.label}: ${option.value} (+${money(option.price)})`
              : `${option.label}: ${option.value}`,
          )
          .join(', ')
        return `• ${qty(item.quantity)}x ${item.name}${meterInfo}${optionInfo ? ` — ${optionInfo}` : ''}`
      }),
      '',
      `Total: ${money(order.total)}`,
      `Pagamento: ${paymentStatusLabel[order.payment_status]}`,
    ]
    return `https://wa.me/${normalizeWhatsApp('(64) 9 9264-2950')}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  return (
    <>
      <AdminPageHeader
        title="Pedidos"
        description="Acompanhe pagamentos, andamento da produção e encaminhe resumos pelo WhatsApp."
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as OrdersTab)} className="gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="ativos">Ativos</TabsTrigger>
            <TabsTrigger value="arquivados" className="gap-2">
              Arquivados
              {archivedCount > 0 && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">
                  {archivedCount}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar pedido ou cliente..."
                className="bg-white pl-9"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-full bg-white sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {orderStatuses.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <LoadingState />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Cliente</th>
                    <th>Pagamento</th>
                    <th>Produção</th>
                    <th>Total</th>
                    <th className="text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <button
                          className="text-left font-bold text-primary hover:underline"
                          onClick={() => setSelected(order)}
                        >
                          {order.order_number}
                        </button>
                        <span>{date(order.created, true)}</span>
                      </td>
                      <td>
                        <strong>{order.customer_name}</strong>
                        <span>{order.customer_phone}</span>
                      </td>
                      <td>
                        <StatusBadge
                          status={order.payment_status}
                          label={paymentStatusLabel[order.payment_status]}
                        />
                      </td>
                      <td>
                        <StatusBadge status={order.status} label={orderStatusLabel[order.status]} />
                      </td>
                      <td className="font-semibold">{money(order.total)}</td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => setSelected(order)}>
                            Detalhes
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={order.archived ? 'Desarquivar pedido' : 'Arquivar pedido'}
                            title={order.archived ? 'Desarquivar' : 'Arquivar'}
                            onClick={() => void setArchived(order, !order.archived)}
                          >
                            {order.archived ? (
                              <ArchiveRestore className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            aria-label="Excluir pedido"
                            title="Excluir"
                            onClick={() => setPendingDelete(order)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" asChild className="text-[#20b85a]">
                            <a
                              href={whatsapp(order)}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Encaminhar para WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        {tab === 'arquivados'
                          ? 'Nenhum pedido arquivado. Use o ícone de arquivo na lista de ativos.'
                          : 'Nenhum pedido encontrado.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Tabs>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{selected?.order_number}</DialogTitle>
            <DialogDescription>
              {selected && `${selected.customer_name} • ${date(selected.created, true)}`}
              {selected?.archived && (
                <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-bold text-muted-foreground">
                  Arquivado
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Status da produção
                  </label>
                  <Select
                    value={selected.status}
                    onValueChange={(value: OrderStatus) => void update(selected, { status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {orderStatuses.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Status do pagamento
                  </label>
                  <Select
                    value={selected.payment_status}
                    onValueChange={(value: PaymentStatus) =>
                      void update(selected, { payment_status: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentStatuses.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="rounded-2xl bg-muted/60 p-4">
                <p className="font-bold">Itens</p>
                <div className="mt-3 space-y-3">
                  {selected.items.map((item) => (
                    <div
                      key={`${item.product_id}:${item.options?.map((option) => option.value).join('-') ?? ''}`}
                      className="flex gap-3 border-t border-border pt-3 first:border-0 first:pt-0"
                    >
                      <img
                        src={item.image_url}
                        alt=""
                        className="h-12 w-12 rounded-lg object-cover"
                      />
                      <div className="flex-1">
                        <p className="text-sm font-semibold">
                          {qty(item.quantity)}x {item.name}
                          {item.unit_type === 'metro' && item.measurement && (
                            <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold text-primary">
                              {item.measurement} {item.unit_label || 'm'}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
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
                      <span className="text-sm font-semibold">{money(item.line_total)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  Subtotal: <strong>{money(selected.subtotal)}</strong>
                </p>
                <p>
                  Desconto:{' '}
                  <strong>{money(selected.discount_amount + selected.cashback_used)}</strong>
                </p>
                <p>
                  Cashback gerado: <strong>{money(selected.cashback_earned)}</strong>
                </p>
                <p>
                  Total: <strong className="text-primary">{money(selected.total)}</strong>
                </p>
              </div>
              {selected.shipping_method ? (
                <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-sm">
                  <p className="text-xs font-bold uppercase text-muted-foreground">Entrega</p>
                  <p className="mt-1 font-semibold">
                    {selected.shipping_label || shippingMethodLabel(selected.shipping_method)}
                    {selected.shipping_price != null && selected.shipping_price > 0 && (
                      <span className="ml-2 text-primary">{money(selected.shipping_price)}</span>
                    )}
                    {selected.shipping_price === 0 && (
                      <span className="ml-2 text-emerald-700">Grátis</span>
                    )}
                  </p>
                  {(selected.shipping_address || selected.shipping_cep) && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[selected.shipping_address, selected.shipping_cep]
                        .filter(Boolean)
                        .join(' — CEP ')}
                    </p>
                  )}
                  {selected.shipping_zone && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Faixa: {selected.shipping_zone}
                    </p>
                  )}
                </div>
              ) : null}
              {selected.notes && (
                <div>
                  <p className="text-xs font-bold uppercase text-muted-foreground">Observações</p>
                  <p className="mt-2 text-sm">{selected.notes}</p>
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="flex-1 bg-[#25D366] hover:bg-[#20bd5a]">
                  <a href={whatsapp(selected)} target="_blank" rel="noreferrer">
                    <MessageCircle className="mr-2 h-4 w-4" />
                    Encaminhar resumo no WhatsApp
                  </a>
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => void setArchived(selected, !selected.archived)}
                >
                  {selected.archived ? (
                    <>
                      <ArchiveRestore className="mr-2 h-4 w-4" />
                      Desarquivar
                    </>
                  ) : (
                    <>
                      <Archive className="mr-2 h-4 w-4" />
                      Arquivar
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pedido {pendingDelete?.order_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é definitiva: o pedido sai do painel, some do financeiro/dashboard e não
              pode ser recuperado. Para apenas organizar a lista, prefira arquivar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
            >
              {deleting ? 'Excluindo...' : 'Excluir definitivamente'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
