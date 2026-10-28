import { useEffect, useMemo, useState } from 'react'
import { Calculator, History, Save, Trash2 } from 'lucide-react'
import type { CostCalculation } from '@/lib/types'
import { costService } from '@/services/store'
import { date, errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { DataCard } from '@/components/admin/DataCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'

const initial = {
  name: 'Banner personalizado',
  width: 1,
  height: 1,
  quantity: 1,
  material: 'Lona 440g',
  material_cost_sqm: 12.8,
  finish: 'Ilhós',
  finish_cost_unit: 3,
  labor_cost: 15,
  waste_percent: 10,
  margin_percent: 45,
}

export default function CostCalculatorPage() {
  const { toast } = useToast()
  const [form, setForm] = useState(initial)
  const [history, setHistory] = useState<CostCalculation[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    costService.list().then(setHistory)
  }, [])
  const result = useMemo(() => {
    const materialBase = form.width * form.height * form.quantity * form.material_cost_sqm
    const materialWithWaste = materialBase * (1 + form.waste_percent / 100)
    const finish = form.finish_cost_unit * form.quantity
    const totalCost = materialWithWaste + finish + form.labor_cost
    const unitCost = form.quantity > 0 ? totalCost / form.quantity : 0
    const suggestedPrice = totalCost * (1 + form.margin_percent / 100)
    return {
      area: form.width * form.height * form.quantity,
      materialBase,
      finish,
      totalCost,
      unitCost,
      suggestedPrice,
    }
  }, [form])
  const field = (key: keyof typeof form, value: string | number) =>
    setForm((item) => ({ ...item, [key]: value }))

  const save = async () => {
    if (!form.name || form.quantity < 1 || form.width <= 0 || form.height <= 0)
      return toast({ variant: 'destructive', title: 'Revise medidas e quantidade' })
    setSaving(true)
    try {
      const record = await costService.create({
        ...form,
        total_cost: result.totalCost,
        unit_cost: result.unitCost,
        suggested_price: result.suggestedPrice,
      })
      setHistory((items) => [record, ...items])
      toast({ title: 'Cálculo salvo', description: 'Você pode consultá-lo no histórico.' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: string) => {
    try {
      await costService.remove(id)
      setHistory((items) => items.filter((item) => item.id !== id))
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao remover', description: errorMessage(error) })
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Custo de produção"
        description="Calcule material, acabamento, perdas, mão de obra e preço de venda sugerido."
      />
      <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
        <div className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Nome do orçamento</Label>
              <Input value={form.name} onChange={(event) => field('name', event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Largura (m)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.width}
                onChange={(event) => field('width', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Altura (m)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.height}
                onChange={(event) => field('height', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Quantidade</Label>
              <Input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(event) => field('quantity', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Material</Label>
              <Input
                value={form.material}
                onChange={(event) => field('material', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Custo do material por m²</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.material_cost_sqm}
                onChange={(event) => field('material_cost_sqm', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Perda de material (%)</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={form.waste_percent}
                onChange={(event) => field('waste_percent', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Acabamento</Label>
              <Input
                value={form.finish}
                onChange={(event) => field('finish', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Custo acabamento por unidade</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.finish_cost_unit}
                onChange={(event) => field('finish_cost_unit', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Mão de obra total</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.labor_cost}
                onChange={(event) => field('labor_cost', Number(event.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>Margem desejada (%)</Label>
              <Input
                type="number"
                min="0"
                value={form.margin_percent}
                onChange={(event) => field('margin_percent', Number(event.target.value))}
              />
            </div>
          </div>
          <Button className="mt-6" onClick={save} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? 'Salvando...' : 'Salvar cálculo'}
          </Button>
        </div>
        <aside className="h-fit rounded-2xl bg-[#170b30] p-6 text-white shadow-xl">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10">
            <Calculator className="h-6 w-6 text-[#ff4dac]" />
          </span>
          <p className="mt-5 text-sm text-white/60">Preço de venda sugerido</p>
          <strong className="mt-1 block font-display text-4xl font-black text-white">
            {money(result.suggestedPrice)}
          </strong>
          <p className="mt-1 text-xs text-white/45">
            {money(result.suggestedPrice / Math.max(1, form.quantity))} por unidade
          </p>
          <div className="mt-7 space-y-3 border-t border-white/10 pt-5 text-sm">
            <div className="flex justify-between text-white/65">
              <span>Área total</span>
              <span>{result.area.toFixed(2)} m²</span>
            </div>
            <div className="flex justify-between text-white/65">
              <span>Material</span>
              <span>{money(result.materialBase)}</span>
            </div>
            <div className="flex justify-between text-white/65">
              <span>Acabamento</span>
              <span>{money(result.finish)}</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-3">
              <strong>Custo total</strong>
              <strong>{money(result.totalCost)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Custo unitário</span>
              <strong>{money(result.unitCost)}</strong>
            </div>
          </div>
        </aside>
      </div>
      <div className="mt-6">
        <DataCard title="Histórico de cálculos" description="Últimos orçamentos salvos">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Orçamento</th>
                  <th>Material</th>
                  <th>Quantidade</th>
                  <th>Custo total</th>
                  <th>Sugestão</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      <span>{date(item.created)}</span>
                    </td>
                    <td>
                      {item.material}
                      <span>
                        {item.width} × {item.height} m
                      </span>
                    </td>
                    <td>{item.quantity}</td>
                    <td>{money(item.total_cost)}</td>
                    <td className="font-semibold text-primary">{money(item.suggested_price)}</td>
                    <td className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => void remove(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      Nenhum cálculo salvo ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DataCard>
      </div>
    </>
  )
}
