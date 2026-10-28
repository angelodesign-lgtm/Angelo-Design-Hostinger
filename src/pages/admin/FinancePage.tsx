import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CircleDollarSign, Plus, Trash2 } from 'lucide-react'
import type { FinancialEntry } from '@/lib/types'
import { financeService } from '@/services/store'
import { date, errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { MetricCard } from '@/components/admin/MetricCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

const today = () => new Date().toISOString().slice(0, 10)
const blank = (): Partial<FinancialEntry> => ({
  description: '',
  type: 'entrada',
  category: 'Vendas',
  amount: 0,
  entry_date: today(),
  status: 'realizado',
})

export default function FinancePage() {
  const { toast } = useToast()
  const [entries, setEntries] = useState<FinancialEntry[]>([])
  const [editing, setEditing] = useState<Partial<FinancialEntry> | null>(null)
  const load = () => financeService.list().then(setEntries)
  useEffect(() => {
    void load()
  }, [])
  const metrics = useMemo(() => {
    const realized = entries.filter((entry) => entry.status === 'realizado')
    const income = realized
      .filter((entry) => entry.type === 'entrada')
      .reduce((sum, entry) => sum + entry.amount, 0)
    const expense = realized
      .filter((entry) => entry.type === 'saida')
      .reduce((sum, entry) => sum + entry.amount, 0)
    return {
      income,
      expense,
      balance: income - expense,
      forecast: entries
        .filter((entry) => entry.status === 'previsto')
        .reduce((sum, entry) => sum + (entry.type === 'entrada' ? entry.amount : -entry.amount), 0),
    }
  }, [entries])
  const field = <K extends keyof FinancialEntry>(key: K, value: FinancialEntry[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))
  const save = async () => {
    if (!editing?.description || !editing.category || !editing.amount)
      return toast({ variant: 'destructive', title: 'Preencha descrição, categoria e valor' })
    try {
      if (editing.id) await financeService.update(editing.id, editing)
      else await financeService.create(editing)
      setEditing(null)
      await load()
      toast({ title: 'Lançamento salvo' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    }
  }
  const remove = async (entry: FinancialEntry) => {
    if (!window.confirm('Excluir este lançamento?')) return
    try {
      await financeService.remove(entry.id)
      setEntries((items) => items.filter((item) => item.id !== entry.id))
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Financeiro"
        description="Registre entradas e saídas e acompanhe o saldo realizado sem relatórios avançados."
        action={
          <Button onClick={() => setEditing(blank())}>
            <Plus className="mr-2 h-4 w-4" />
            Novo lançamento
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Entradas realizadas"
          value={money(metrics.income)}
          icon={ArrowUpRight}
          color="green"
        />
        <MetricCard
          label="Saídas realizadas"
          value={money(metrics.expense)}
          icon={ArrowDownRight}
          color="orange"
        />
        <MetricCard
          label="Saldo realizado"
          value={money(metrics.balance)}
          icon={CircleDollarSign}
          color={metrics.balance >= 0 ? 'blue' : 'orange'}
        />
        <MetricCard
          label="Saldo previsto"
          value={money(metrics.forecast)}
          icon={CircleDollarSign}
          color="purple"
        />
      </div>
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Status</th>
                <th>Tipo</th>
                <th className="text-right">Valor</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{date(entry.entry_date)}</td>
                  <td className="font-semibold">{entry.description}</td>
                  <td>{entry.category}</td>
                  <td>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${entry.status === 'realizado' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}
                    >
                      {entry.status === 'realizado' ? 'Realizado' : 'Previsto'}
                    </span>
                  </td>
                  <td>
                    <span
                      className={entry.type === 'entrada' ? 'text-emerald-700' : 'text-red-600'}
                    >
                      {entry.type === 'entrada' ? 'Entrada' : 'Saída'}
                    </span>
                  </td>
                  <td
                    className={`text-right font-bold ${entry.type === 'entrada' ? 'text-emerald-700' : 'text-red-600'}`}
                  >
                    {entry.type === 'entrada' ? '+' : '−'} {money(entry.amount)}
                  </td>
                  <td>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => void remove(entry)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    Nenhum lançamento cadastrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo lançamento financeiro</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Descrição</Label>
                <Input
                  value={editing.description ?? ''}
                  onChange={(event) => field('description', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  value={editing.type}
                  onValueChange={(value: 'entrada' | 'saida') => field('type', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrada">Entrada</SelectItem>
                    <SelectItem value="saida">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Input
                  value={editing.category ?? ''}
                  onChange={(event) => field('category', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Valor</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.amount ?? 0}
                  onChange={(event) => field('amount', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input
                  type="date"
                  value={editing.entry_date?.slice(0, 10) ?? today()}
                  onChange={(event) => field('entry_date', event.target.value)}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Status</Label>
                <Select
                  value={editing.status}
                  onValueChange={(value: 'previsto' | 'realizado') => field('status', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="realizado">Realizado</SelectItem>
                    <SelectItem value="previsto">Previsto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save}>Salvar lançamento</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
