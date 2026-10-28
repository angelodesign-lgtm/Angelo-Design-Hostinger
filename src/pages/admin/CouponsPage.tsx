import { useEffect, useState } from 'react'
import { Copy, Plus, TicketPercent, Trash2 } from 'lucide-react'
import type { Coupon } from '@/lib/types'
import { couponsService } from '@/services/store'
import { date, errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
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

const future = () => {
  const value = new Date()
  value.setFullYear(value.getFullYear() + 1)
  return value.toISOString().slice(0, 10)
}
const blank = (): Partial<Coupon> => ({
  code: '',
  type: 'percent',
  value: 10,
  min_order: 0,
  expires_at: future(),
  active: true,
  usage_limit: 100,
  used_count: 0,
})

export default function CouponsPage() {
  const { toast } = useToast()
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [editing, setEditing] = useState<Partial<Coupon> | null>(null)
  const load = () => couponsService.list().then(setCoupons)
  useEffect(() => {
    void load()
  }, [])
  const field = <K extends keyof Coupon>(key: K, value: Coupon[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))
  const save = async () => {
    if (!editing?.code || !editing.value)
      return toast({ variant: 'destructive', title: 'Informe código e valor' })
    const data = { ...editing, code: editing.code.toUpperCase().trim() }
    try {
      if (editing.id) await couponsService.update(editing.id, data)
      else await couponsService.create(data)
      setEditing(null)
      await load()
      toast({ title: 'Cupom salvo' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    }
  }
  const remove = async (coupon: Coupon) => {
    if (!window.confirm(`Excluir o cupom ${coupon.code}?`)) return
    try {
      await couponsService.remove(coupon.id)
      setCoupons((items) => items.filter((item) => item.id !== coupon.id))
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Cupons de desconto"
        description="Crie descontos percentuais ou fixos, com validade e limite de usos."
        action={
          <Button onClick={() => setEditing(blank())}>
            <Plus className="mr-2 h-4 w-4" />
            Novo cupom
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {coupons.map((coupon) => (
          <article
            key={coupon.id}
            className={`relative overflow-hidden rounded-2xl border bg-white p-5 shadow-sm ${coupon.active ? 'border-primary/20' : 'border-border opacity-65'}`}
          >
            <div className="absolute -right-4 -top-4 h-20 w-20 rounded-full bg-primary/5" />
            <div className="flex items-start justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
                <TicketPercent className="h-5 w-5" />
              </span>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${coupon.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}
              >
                {coupon.active ? 'Ativo' : 'Inativo'}
              </span>
            </div>
            <button
              className="mt-5 flex items-center gap-2 font-mono text-xl font-black text-primary"
              onClick={() => {
                void navigator.clipboard.writeText(coupon.code)
                toast({ title: 'Código copiado' })
              }}
            >
              {coupon.code}
              <Copy className="h-4 w-4" />
            </button>
            <p className="mt-2 font-display text-2xl font-black">
              {coupon.type === 'percent' ? `${coupon.value}% OFF` : `${money(coupon.value)} OFF`}
            </p>
            <div className="mt-4 space-y-1 text-xs text-muted-foreground">
              <p>Pedido mínimo: {money(coupon.min_order)}</p>
              <p>Válido até: {date(coupon.expires_at)}</p>
              <p>
                Usos: {coupon.used_count}
                {coupon.usage_limit > 0 ? ` / ${coupon.usage_limit}` : ' (ilimitado)'}
              </p>
            </div>
            <div className="mt-5 flex gap-2 border-t border-border pt-4">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => setEditing(coupon)}
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => void remove(coupon)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </article>
        ))}
      </div>
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Editar cupom' : 'Novo cupom'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Código</Label>
                <Input
                  value={editing.code ?? ''}
                  onChange={(event) => field('code', event.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  value={editing.type}
                  onValueChange={(value: 'percent' | 'fixed') => field('type', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percentual</SelectItem>
                    <SelectItem value="fixed">Valor fixo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{editing.type === 'percent' ? 'Percentual (%)' : 'Valor (R$)'}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.value ?? 0}
                  onChange={(event) => field('value', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Pedido mínimo</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.min_order ?? 0}
                  onChange={(event) => field('min_order', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Validade</Label>
                <Input
                  type="date"
                  value={editing.expires_at?.slice(0, 10) ?? future()}
                  onChange={(event) => field('expires_at', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Limite de usos (0 = ilimitado)</Label>
                <Input
                  type="number"
                  value={editing.usage_limit ?? 0}
                  onChange={(event) => field('usage_limit', Number(event.target.value))}
                />
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
                <Checkbox
                  checked={editing.active}
                  onCheckedChange={(value) => field('active', Boolean(value))}
                />
                Cupom ativo
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save}>Salvar cupom</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
