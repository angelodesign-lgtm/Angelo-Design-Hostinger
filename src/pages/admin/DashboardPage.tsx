import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  PackageCheck,
  ShoppingBag,
  UsersRound,
} from 'lucide-react'
import type { InventoryItem, Order, Payable, UserProfile } from '@/lib/types'
import {
  customersService,
  inventoryService,
  ordersService,
  payablesService,
} from '@/services/store'
import { date, money, orderStatusLabel, paymentStatusLabel } from '@/lib/format'
import { MetricCard } from '@/components/admin/MetricCard'
import { DataCard } from '@/components/admin/DataCard'
import { StatusBadge } from '@/components/StatusBadge'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [payables, setPayables] = useState<Payable[]>([])
  const [customers, setCustomers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      ordersService.listAll(),
      inventoryService.list(),
      payablesService.list(),
      customersService.list(),
    ])
      .then(([ordersData, inventoryData, payablesData, customerData]) => {
        setOrders(ordersData)
        setInventory(inventoryData)
        setPayables(payablesData)
        setCustomers(customerData.filter((customer) => customer.role !== 'admin'))
      })
      .finally(() => setLoading(false))
  }, [])

  const metrics = useMemo(() => {
    const approved = orders.filter((order) => order.payment_status === 'aprovado')
    return {
      revenue: approved.reduce((sum, order) => sum + order.total, 0),
      openOrders: orders.filter((order) => !['concluido', 'cancelado'].includes(order.status))
        .length,
      lowStock: inventory.filter((item) => item.current_quantity <= item.min_quantity).length,
      due: payables
        .filter((item) => item.status !== 'pago')
        .reduce((sum, item) => sum + item.amount, 0),
    }
  }, [orders, inventory, payables])

  if (loading) return <LoadingState label="Preparando seu painel..." />

  return (
    <>
      <div className="mb-7">
        <p className="text-sm font-semibold text-primary">Bom trabalho!</p>
        <h1 className="mt-1 font-display text-3xl font-black">A operação em um só lugar.</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Acompanhe pedidos, produção e saúde financeira da Angelo Design.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Receita aprovada"
          value={money(metrics.revenue)}
          detail="Pagamentos confirmados"
          icon={CircleDollarSign}
          color="green"
        />
        <MetricCard
          label="Pedidos em aberto"
          value={metrics.openOrders}
          detail={`${orders.length} pedidos no total`}
          icon={ClipboardList}
        />
        <MetricCard
          label="Itens com estoque baixo"
          value={metrics.lowStock}
          detail="Precisam de atenção"
          icon={Boxes}
          color="orange"
        />
        <MetricCard
          label="Contas em aberto"
          value={money(metrics.due)}
          detail="Pendentes e atrasadas"
          icon={CreditCard}
          color="purple"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <DataCard
          title="Pedidos recentes"
          description="Últimos pedidos recebidos pela loja"
          action={
            <Button asChild size="sm" variant="ghost" className="text-primary">
              <Link to="/painel/pedidos">
                Ver todos <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Status</th>
                  <th>Pagamento</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 6).map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.order_number}</strong>
                      <span>{date(order.created)}</span>
                    </td>
                    <td>{order.customer_name}</td>
                    <td>
                      <StatusBadge status={order.status} label={orderStatusLabel[order.status]} />
                    </td>
                    <td>
                      <StatusBadge
                        status={order.payment_status}
                        label={paymentStatusLabel[order.payment_status]}
                      />
                    </td>
                    <td className="text-right font-semibold">{money(order.total)}</td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted-foreground">
                      Nenhum pedido recebido ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DataCard>

        <div className="space-y-6">
          <DataCard title="Estoque crítico" description="Materiais abaixo do mínimo">
            <div className="space-y-5 p-5">
              {inventory
                .filter((item) => item.current_quantity <= item.min_quantity)
                .slice(0, 4)
                .map((item) => {
                  const percentage = item.min_quantity
                    ? Math.min(100, (item.current_quantity / item.min_quantity) * 100)
                    : 0
                  return (
                    <div key={item.id}>
                      <div className="mb-2 flex justify-between gap-3 text-sm">
                        <span className="truncate font-semibold">{item.name}</span>
                        <span className="shrink-0 text-destructive">
                          {item.current_quantity} {item.unit}
                        </span>
                      </div>
                      <Progress value={percentage} className="h-2" />
                    </div>
                  )
                })}
              {metrics.lowStock === 0 && (
                <p className="py-5 text-center text-sm text-muted-foreground">
                  Tudo abastecido por aqui.
                </p>
              )}
            </div>
          </DataCard>
          <div className="rounded-2xl bg-brand-gradient p-6 text-white shadow-lg shadow-primary/15">
            <UsersRound className="h-7 w-7 text-white/80" />
            <p className="mt-4 text-sm text-white/70">Base de clientes</p>
            <p className="font-display text-3xl font-black">{customers.length}</p>
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="mt-4 rounded-full bg-white text-primary hover:bg-white/90"
            >
              <Link to="/painel/clientes">Ver clientes</Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Button asChild variant="outline" className="h-auto justify-start rounded-2xl bg-white p-5">
          <Link to="/painel/pedidos">
            <span className="mr-4 grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <span className="text-left">
              <strong className="block">Gerenciar pedidos</strong>
              <small className="font-normal text-muted-foreground">
                Atualizar produção e pagamento
              </small>
            </span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start rounded-2xl bg-white p-5">
          <Link to="/painel/custos">
            <span className="mr-4 grid h-10 w-10 place-items-center rounded-xl bg-secondary/10 text-secondary">
              <PackageCheck className="h-5 w-5" />
            </span>
            <span className="text-left">
              <strong className="block">Calcular produção</strong>
              <small className="font-normal text-muted-foreground">Custos, perdas e margem</small>
            </span>
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-auto justify-start rounded-2xl bg-white p-5">
          <Link to="/painel/estoque">
            <span className="mr-4 grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-orange-600">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <span className="text-left">
              <strong className="block">Revisar estoque</strong>
              <small className="font-normal text-muted-foreground">
                Entradas e alertas mínimos
              </small>
            </span>
          </Link>
        </Button>
      </div>
    </>
  )
}
