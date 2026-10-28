import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { InventoryItem } from '@/lib/types'
import { inventoryService } from '@/services/store'
import { errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { MetricCard } from '@/components/admin/MetricCard'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

const blank = (): Partial<InventoryItem> => ({
  name: '',
  category: '',
  unit: 'unidade',
  current_quantity: 0,
  min_quantity: 0,
  unit_cost: 0,
  supplier: '',
  active: true,
})

export default function InventoryPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<InventoryItem[]>([])
  const [editing, setEditing] = useState<Partial<InventoryItem> | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const load = () =>
    inventoryService
      .list()
      .then(setItems)
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
  }, [])
  const filtered = useMemo(
    () =>
      items.filter((item) =>
        `${item.name} ${item.category} ${item.supplier}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [items, search],
  )
  const low = items.filter((item) => item.current_quantity <= item.min_quantity)
  const value = items.reduce((sum, item) => sum + item.current_quantity * item.unit_cost, 0)

  const save = async () => {
    if (!editing?.name || !editing.category || !editing.unit)
      return toast({ variant: 'destructive', title: 'Preencha os campos obrigatórios' })
    try {
      if (editing.id) await inventoryService.update(editing.id, editing)
      else await inventoryService.create(editing)
      setEditing(null)
      await load()
      toast({ title: 'Estoque atualizado' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    }
  }
  const remove = async (item: InventoryItem) => {
    if (!window.confirm(`Excluir ${item.name}?`)) return
    try {
      await inventoryService.remove(item.id)
      setItems((current) => current.filter((row) => row.id !== item.id))
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    }
  }
  const field = <K extends keyof InventoryItem>(key: K, value: InventoryItem[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))

  return (
    <>
      <AdminPageHeader
        title="Controle de estoque"
        description="Acompanhe materiais, suprimentos, fornecedores e níveis mínimos."
        action={
          <Button onClick={() => setEditing(blank())}>
            <Plus className="mr-2 h-4 w-4" />
            Novo item
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard label="Itens cadastrados" value={items.length} icon={Search} color="blue" />
        <MetricCard
          label="Abaixo do mínimo"
          value={low.length}
          detail="Requerem reposição"
          icon={AlertTriangle}
          color="orange"
        />
        <MetricCard label="Valor em estoque" value={money(value)} icon={Plus} color="green" />
      </div>
      <div className="relative mb-5 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar material ou fornecedor..."
          className="bg-white pl-9"
        />
      </div>
      {loading ? (
        <LoadingState />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Categoria</th>
                  <th>Quantidade</th>
                  <th>Mínimo</th>
                  <th>Custo un.</th>
                  <th>Situação</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const isLow = item.current_quantity <= item.min_quantity
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <span>{item.supplier || 'Sem fornecedor'}</span>
                      </td>
                      <td>{item.category}</td>
                      <td className="font-semibold">
                        {item.current_quantity} {item.unit}
                      </td>
                      <td>
                        {item.min_quantity} {item.unit}
                      </td>
                      <td>{money(item.unit_cost)}</td>
                      <td>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${isLow ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}
                        >
                          {isLow ? 'Estoque baixo' : 'Normal'}
                        </span>
                      </td>
                      <td>
                        <div className="flex justify-end">
                          <Button size="icon" variant="ghost" onClick={() => setEditing(item)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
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
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Editar item' : 'Novo item de estoque'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Nome *</Label>
                <Input
                  value={editing.name ?? ''}
                  onChange={(event) => field('name', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Categoria *</Label>
                <Input
                  value={editing.category ?? ''}
                  onChange={(event) => field('category', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Unidade *</Label>
                <Input
                  value={editing.unit ?? ''}
                  onChange={(event) => field('unit', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Quantidade atual</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.current_quantity ?? 0}
                  onChange={(event) => field('current_quantity', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Quantidade mínima</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.min_quantity ?? 0}
                  onChange={(event) => field('min_quantity', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Custo unitário</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.unit_cost ?? 0}
                  onChange={(event) => field('unit_cost', Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>Fornecedor</Label>
                <Input
                  value={editing.supplier ?? ''}
                  onChange={(event) => field('supplier', event.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
                <Checkbox
                  checked={editing.active}
                  onCheckedChange={(value) => field('active', Boolean(value))}
                />
                Item ativo
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save}>Salvar item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
