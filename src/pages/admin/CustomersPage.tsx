import { useEffect, useMemo, useState } from 'react'
import { Gift, Mail, Phone, Search, ShoppingBag, UsersRound } from 'lucide-react'
import type { Order, UserProfile } from '@/lib/types'
import { customersService, ordersService } from '@/services/store'
import { date, errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { MetricCard } from '@/components/admin/MetricCard'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

export default function CustomersPage() {
  const { toast } = useToast()
  const [customers, setCustomers] = useState<UserProfile[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [selected, setSelected] = useState<UserProfile | null>(null)
  const [search, setSearch] = useState('')
  useEffect(() => {
    Promise.all([customersService.list(), ordersService.listAll()])
      .then(([users, ordersData]) => {
        setCustomers(users.filter((user) => user.role !== 'admin'))
        setOrders(ordersData)
      })
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar clientes',
          description: errorMessage(error),
        }),
      )
  }, [toast])
  const filtered = useMemo(
    () =>
      customers.filter((customer) =>
        `${customer.name} ${customer.email} ${customer.phone}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [customers, search],
  )
  const totalCashback = customers.reduce(
    (sum, customer) => sum + Number(customer.cashback_balance || 0),
    0,
  )
  const customerOrders = selected ? orders.filter((order) => order.customer === selected.id) : []

  return (
    <>
      <AdminPageHeader
        title="Clientes"
        description="Consulte contatos, saldo de cashback e histórico de pedidos."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Clientes cadastrados" value={customers.length} icon={UsersRound} />
        <MetricCard
          label="Cashback em circulação"
          value={money(totalCashback)}
          icon={Gift}
          color="purple"
        />
        <MetricCard
          label="Pedidos vinculados"
          value={orders.length}
          icon={ShoppingBag}
          color="green"
        />
      </div>
      <div className="relative mb-5 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar nome, e-mail ou telefone..."
          className="bg-white pl-9"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((customer) => {
          const customerOrderCount = orders.filter((order) => order.customer === customer.id).length
          return (
            <button
              key={customer.id}
              onClick={() => setSelected(customer)}
              className="rounded-2xl border border-border/70 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-gradient font-display font-bold text-white">
                  {customer.name?.[0]?.toUpperCase() || 'C'}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display font-bold">
                    {customer.name || 'Cliente sem nome'}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    Cliente desde {date(customer.created)}
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2 truncate">
                  <Mail className="h-4 w-4" />
                  {customer.email}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  {customer.phone || 'Sem telefone'}
                </p>
              </div>
              <div className="mt-5 flex justify-between border-t border-border pt-4 text-sm">
                <span>
                  {customerOrderCount} {customerOrderCount === 1 ? 'pedido' : 'pedidos'}
                </span>
                <strong className="text-primary">
                  {money(customer.cashback_balance)} cashback
                </strong>
              </div>
            </button>
          )
        })}
      </div>
      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed bg-white p-12 text-center text-muted-foreground">
          Nenhum cliente encontrado.
        </div>
      )}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{selected?.name}</DialogTitle>
            <DialogDescription>
              {selected?.email} • {selected?.phone}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-muted p-4">
                  <p className="text-xs text-muted-foreground">Cashback</p>
                  <strong className="text-primary">{money(selected.cashback_balance)}</strong>
                </div>
                <div className="rounded-xl bg-muted p-4">
                  <p className="text-xs text-muted-foreground">Pedidos</p>
                  <strong>{customerOrders.length}</strong>
                </div>
                <div className="rounded-xl bg-muted p-4">
                  <p className="text-xs text-muted-foreground">Total comprado</p>
                  <strong>
                    {money(customerOrders.reduce((sum, order) => sum + order.total, 0))}
                  </strong>
                </div>
              </div>
              <h3 className="mt-6 font-display font-bold">Histórico de pedidos</h3>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                {customerOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between rounded-xl border p-3 text-sm"
                  >
                    <div>
                      <strong>{order.order_number}</strong>
                      <p className="text-xs text-muted-foreground">{date(order.created)}</p>
                    </div>
                    <div className="text-right">
                      <strong>{money(order.total)}</strong>
                      <p className="text-xs capitalize text-muted-foreground">
                        {order.status.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                ))}
                {customerOrders.length === 0 && (
                  <p className="rounded-xl bg-muted p-5 text-center text-sm text-muted-foreground">
                    Nenhum pedido deste cliente.
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
