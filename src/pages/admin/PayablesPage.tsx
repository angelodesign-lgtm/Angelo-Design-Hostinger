import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import type { Payable } from '@/lib/types'
import { payablesService } from '@/services/store'
import { date, errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { MetricCard } from '@/components/admin/MetricCard'
import { StatusBadge } from '@/components/StatusBadge'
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
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

const today = () => new Date().toISOString().slice(0, 10)
const blank = (): Partial<Payable> => ({
  description: '',
  amount: 0,
  due_date: today(),
  status: 'pendente',
  category: '',
  notes: '',
})
const label = { pendente: 'Pendente', pago: 'Pago', atrasado: 'Atrasado' }

export default function PayablesPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<Payable[]>([])
  const [editing, setEditing] = useState<Partial<Payable> | null>(null)
  const load = () => payablesService.list().then(setItems)
  useEffect(() => {
    void load()
  }, [])
  const metrics = useMemo(
    () => ({
      open: items
        .filter((item) => item.status !== 'pago')
        .reduce((sum, item) => sum + item.amount, 0),
      overdue: items
        .filter((item) => item.status === 'atrasado')
        .reduce((sum, item) => sum + item.amount, 0),
      paid: items
        .filter((item) => item.status === 'pago')
        .reduce((sum, item) => sum + item.amount, 0),
    }),
    [items],
  )
  const field = <K extends keyof Payable>(key: K, value: Payable[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))
  const save = async () => {
    if (!editing?.description || !editing.amount || !editing.due_date)
      return toast({ variant: 'destructive', title: 'Preencha os campos obrigatórios' })
    try {
      if (editing.id) await payablesService.update(editing.id, editing)
      else await payablesService.create(editing)
      setEditing(null)
      await load()
      toast({ title: 'Conta salva' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    }
  }
  const markPaid = async (item: Payable) => {
    try {
      const updated = await payablesService.update(item.id, { status: 'pago' })
      setItems((rows) => rows.map((row) => (row.id === item.id ? updated : row)))
      toast({ title: 'Conta marcada como paga' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: errorMessage(error),
      })
    }
  }
  const remove = async (item: Payable) => {
    if (!window.confirm('Excluir esta conta?')) return
    try {
      await payablesService.remove(item.id)
      setItems((rows) => rows.filter((row) => row.id !== item.id))
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Contas a pagar"
        description="Organize vencimentos e mantenha as obrigações da empresa em dia."
        action={
          <Button onClick={() => setEditing(blank())}>
            <Plus className="mr-2 h-4 w-4" />
            Nova conta
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Em aberto"
          value={money(metrics.open)}
          icon={CalendarClock}
          color="purple"
        />
        <MetricCard
          label="Em atraso"
          value={money(metrics.overdue)}
          icon={AlertTriangle}
          color="orange"
        />
        <MetricCard
          label="Total pago"
          value={money(metrics.paid)}
          icon={CheckCircle2}
          color="green"
        />
      </div>
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Vencimento</th>
                <th>Situação</th>
                <th>Valor</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <button
                      className="text-left font-semibold hover:text-primary"
                      onClick={() => setEditing(item)}
                    >
                      {item.description}
                    </button>
                    {item.notes && <span>{item.notes}</span>}
                  </td>
                  <td>{item.category || '—'}</td>
                  <td>{date(item.due_date)}</td>
                  <td>
                    <StatusBadge status={item.status} label={label[item.status]} />
                  </td>
                  <td className="font-semibold">{money(item.amount)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      {item.status !== 'pago' && (
                        <Button size="sm" variant="outline" onClick={() => void markPaid(item)}>
                          Marcar paga
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => void remove(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted-foreground">
                    Nenhuma conta cadastrada.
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
            <DialogTitle>{editing?.id ? 'Editar conta' : 'Nova conta a pagar'}</DialogTitle>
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
                <Label>Valor</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.amount ?? 0}
                  onChange={(event) => field('amount', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Vencimento</Label>
                <Input
                  type="date"
                  value={editing.due_date?.slice(0, 10) ?? today()}
                  onChange={(event) => field('due_date', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Input
                  value={editing.category ?? ''}
                  onChange={(event) => field('category', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Situação</Label>
                <Select
                  value={editing.status}
                  onValueChange={(value: Payable['status']) => field('status', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="pago">Pago</SelectItem>
                    <SelectItem value="atrasado">Atrasado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Observações</Label>
                <Textarea
                  value={editing.notes ?? ''}
                  onChange={(event) => field('notes', event.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save}>Salvar conta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
