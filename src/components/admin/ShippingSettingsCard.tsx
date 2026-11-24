import { useEffect, useMemo, useState } from 'react'
import {
  Bike,
  CheckCircle2,
  Eye,
  EyeOff,
  MapPin,
  Package,
  Pencil,
  Plus,
  Save,
  Trash2,
  Truck,
} from 'lucide-react'
import type { ShippingZone, StoreSettings } from '@/lib/types'
import { shippingService } from '@/services/store'
import { errorMessage, money } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

type ZoneDraft = {
  id: string | null
  name: string
  cep_start: string
  cep_end: string
  district: string
  city: string
  price: string
  free_from: string
  active: boolean
}

const emptyZone = (): ZoneDraft => ({
  id: null,
  name: '',
  cep_start: '',
  cep_end: '',
  district: '',
  city: '',
  price: '0',
  free_from: '0',
  active: true,
})

const moneyToText = (value: number | undefined | null) =>
  value == null || value === 0 ? '0' : String(Math.round(value * 100) / 100)

const formatCep = (raw: string) => {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

// Card "Frete e Entrega" do painel (Configurações). Reúne os 3 meios de
// entrega (Retirada / Melhor Envio / Entrega Local), o preço fixo da entrega
// local, o endereço de retirada e as regras de frete grátis por localidade.
// As regras moram na coleção shipping_zones; o restante vai em store_settings.
export function ShippingSettingsCard({
  settings,
  onSaved,
}: {
  settings: StoreSettings
  onSaved: (updated: StoreSettings) => void
}) {
  const { toast } = useToast()

  const [form, setForm] = useState({
    shipping_pickup_enabled: settings.shipping_pickup_enabled ?? false,
    shipping_melhor_envio_enabled: settings.shipping_melhor_envio_enabled ?? false,
    shipping_local_enabled: settings.shipping_local_enabled ?? false,
    shipping_pickup_address: settings.shipping_pickup_address ?? '',
    shipping_local_price: moneyToText(settings.shipping_local_price),
    melhor_envio_token: settings.melhor_envio_token ?? '',
  })
  const [saving, setSaving] = useState(false)
  // Token do Melhor Envio vem mascarado por padrão (input de senha) com
  // alternância para visualizar o valor colado antes de salvar.
  const [showToken, setShowToken] = useState(false)

  const [zones, setZones] = useState<ShippingZone[]>([])
  const [zonesLoading, setZonesLoading] = useState(true)
  const [editing, setEditing] = useState<ZoneDraft | null>(null)
  const [savingZone, setSavingZone] = useState(false)

  useEffect(() => {
    let cancelled = false
    shippingService.zones
      .list()
      .then((rows) => {
        if (!cancelled) setZones(rows)
      })
      .catch((error) => {
        if (!cancelled)
          toast({
            variant: 'destructive',
            title: 'Erro ao carregar as regras de frete grátis',
            description: errorMessage(error),
          })
      })
      .finally(() => {
        if (!cancelled) setZonesLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))

  const handleSave = async () => {
    setSaving(true)
    try {
      const updated = await shippingService.saveSettings(settings.id, {
        shipping_pickup_enabled: form.shipping_pickup_enabled,
        shipping_melhor_envio_enabled: form.shipping_melhor_envio_enabled,
        shipping_local_enabled: form.shipping_local_enabled,
        shipping_pickup_address: form.shipping_pickup_address.trim(),
        shipping_local_price: Number(form.shipping_local_price) || 0,
        melhor_envio_token: form.melhor_envio_token.trim(),
      })
      onSaved(updated)
      toast({
        title: 'Frete e entrega salvos!',
        description: 'As opções de entrega e o valor local foram atualizados.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar o frete',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  const startNewZone = () => setEditing(emptyZone())

  const startEditZone = (zone: ShippingZone) =>
    setEditing({
      id: zone.id,
      name: zone.name,
      cep_start: formatCep(zone.cep_start ?? ''),
      cep_end: formatCep(zone.cep_end ?? ''),
      district: zone.district ?? '',
      city: zone.city ?? '',
      price: moneyToText(zone.price),
      free_from: moneyToText(zone.free_from),
      active: zone.active ?? true,
    })

  const handleSaveZone = async () => {
    if (!editing) return
    setSavingZone(true)
    try {
      const payload = {
        name: editing.name.trim(),
        cep_start: editing.cep_start.replace(/\D/g, ''),
        cep_end: editing.cep_end.replace(/\D/g, ''),
        district: editing.district.trim(),
        city: editing.city.trim(),
        price: Number(editing.price) || 0,
        free_from: Number(editing.free_from) || 0,
        active: editing.active,
      }
      if (editing.id) {
        const updated = await shippingService.zones.update(editing.id, payload)
        setZones((rows) => rows.map((z) => (z.id === updated.id ? updated : z)))
      } else {
        const created = await shippingService.zones.create(payload)
        setZones((rows) => [...rows, created])
      }
      setEditing(null)
      toast({ title: 'Regra salva!', description: 'A regra de frete grátis foi atualizada.' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar a regra',
        description: errorMessage(error),
      })
    } finally {
      setSavingZone(false)
    }
  }

  const handleRemoveZone = async (id: string) => {
    try {
      await shippingService.zones.remove(id)
      setZones((rows) => rows.filter((z) => z.id !== id))
      if (editing?.id === id) setEditing(null)
      toast({ title: 'Regra removida' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao remover a regra',
        description: errorMessage(error),
      })
    }
  }

  const zoneSummary = useMemo(() => {
    const parts: string[] = []
    if (editing?.cep_start || editing?.cep_end) parts.push('CEP')
    if (editing?.district.trim()) parts.push('bairro')
    if (editing?.city.trim()) parts.push('cidade')
    return parts.length ? parts.join(' + ') : ''
  }, [editing])

  const zoneCriterionOk = useMemo(() => {
    if (!editing) return false
    return Boolean(
      (editing.cep_start && editing.cep_end) || editing.district.trim() || editing.city.trim(),
    )
  }, [editing])

  return (
    <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Truck className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold">Frete e entrega</h2>
          <p className="text-xs text-muted-foreground">
            Escolha as opções que aparecem no checkout e defina o valor da entrega local e as regras
            de frete grátis.
          </p>
        </div>
      </div>

      {/* ===== Opções de entrega (toggles) ===== */}
      <div className="mt-5 space-y-3">
        {[
          {
            key: 'shipping_pickup_enabled' as const,
            icon: Package,
            title: 'Retirada na loja',
            desc: 'O cliente escolhe retirar o pedido no endereço da loja (frete zero).',
          },
          {
            key: 'shipping_melhor_envio_enabled' as const,
            icon: Bike,
            title: 'Melhor Envio',
            desc: 'Cotação real de transportadoras (Jadlog, Correios, etc.) direto no checkout.',
          },
          {
            key: 'shipping_local_enabled' as const,
            icon: MapPin,
            title: 'Entrega local',
            desc: 'Entrega própria na região, com regras de frete grátis por localidade.',
          },
        ].map((option) => {
          const Icon = option.icon
          return (
            <div
              key={option.key}
              className="flex items-start justify-between gap-4 rounded-xl border border-border/60 bg-muted/20 p-4"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground shadow-sm">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-medium leading-tight">{option.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{option.desc}</p>
                </div>
              </div>
              <Switch
                checked={form[option.key]}
                onCheckedChange={(checked) => patch({ [option.key]: checked })}
                aria-label={`Ativar ${option.title}`}
              />
            </div>
          )
        })}
      </div>

      {/* ===== Token do Melhor Envio (obrigatório p/ cotação real) ===== */}
      {form.shipping_melhor_envio_enabled && (
        <div className="mt-5 space-y-2 rounded-xl border border-border/60 bg-muted/20 p-4">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="melhor-envio-token">Token do Melhor Envio</Label>
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary"
              aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
            >
              {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showToken ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          <div className="relative">
            <Input
              id="melhor-envio-token"
              type={showToken ? 'text' : 'password'}
              autoComplete="off"
              placeholder="Cole aqui o token de API do Melhor Envio"
              value={form.melhor_envio_token}
              onChange={(event) => patch({ melhor_envio_token: event.target.value })}
              className="pr-10"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Gere o token em{' '}
            <span className="font-semibold">melhorenvio.com.br → Configurações → Aplicações</span> e
            cole aqui. Sem ele, a cotação de transportadoras fica indisponível no checkout.
          </p>
        </div>
      )}

      {/* ===== Endereço de retirada + valor da entrega local ===== */}
      <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_180px]">
        <div className="space-y-2">
          <Label htmlFor="shipping-pickup-address">Endereço de retirada</Label>
          <Textarea
            id="shipping-pickup-address"
            placeholder="Rua, número, bairro, cidade — e o CEP da loja (usado como origem do Melhor Envio)"
            value={form.shipping_pickup_address}
            onChange={(event) => patch({ shipping_pickup_address: event.target.value })}
            rows={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="shipping-local-price">Valor da entrega local (R$)</Label>
          <Input
            id="shipping-local-price"
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            value={form.shipping_local_price}
            onChange={(event) => patch({ shipping_local_price: event.target.value })}
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Se o CEP do cliente não cair em nenhuma regra de frete grátis abaixo, a entrega local cobra
        este valor fixo. Com o valor em zero, a entrega local fica sempre grátis fora das regras.
      </p>

      <div className="mt-5">
        <Button type="button" onClick={() => void handleSave()} disabled={saving}>
          {saving ? (
            <Save className="mr-2 h-4 w-4 animate-pulse" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {saving ? 'Salvando...' : 'Salvar frete e entrega'}
        </Button>
      </div>

      {/* ===== Regras de frete grátis por localidade (shipping_zones) ===== */}
      <div className="mt-6 border-t border-border/70 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold">Frete grátis por localidade</h3>
            <p className="text-xs text-muted-foreground">
              Cada regra atende uma região (CEP, bairro ou cidade) com valor próprio de entrega e
              pedido mínimo para ficar grátis.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={startNewZone}
            disabled={savingZone}
          >
            <Plus className="mr-2 h-4 w-4" />
            Nova regra
          </Button>
        </div>

        {editing && (
          <div className="mt-4 space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Nome da regra *</Label>
                <Input
                  placeholder="Ex.: Centro e região"
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>CEP inicial</Label>
                <Input
                  inputMode="numeric"
                  placeholder="00000-000 (opcional)"
                  value={editing.cep_start}
                  onChange={(event) =>
                    setEditing({ ...editing, cep_start: formatCep(event.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>CEP final</Label>
                <Input
                  inputMode="numeric"
                  placeholder="00000-000 (opcional)"
                  value={editing.cep_end}
                  onChange={(event) =>
                    setEditing({ ...editing, cep_end: formatCep(event.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bairro</Label>
                <Input
                  placeholder="Ex.: Centro (opcional)"
                  value={editing.district}
                  onChange={(event) => setEditing({ ...editing, district: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Cidade</Label>
                <Input
                  placeholder="Ex.: São Paulo (opcional)"
                  value={editing.city}
                  onChange={(event) => setEditing({ ...editing, city: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Valor da entrega (R$)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.price}
                  onChange={(event) => setEditing({ ...editing, price: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Pedido mínimo p/ frete grátis (R$)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.free_from}
                  onChange={(event) => setEditing({ ...editing, free_from: event.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Switch
                  checked={editing.active}
                  onCheckedChange={(checked) => setEditing({ ...editing, active: checked })}
                  aria-label="Regra ativa"
                />
                <span className="text-sm text-muted-foreground">Regra ativa</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditing(null)}
                  disabled={savingZone}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveZone()}
                  disabled={savingZone || !editing.name.trim() || !zoneCriterionOk}
                >
                  {savingZone ? 'Salvando...' : 'Salvar regra'}
                </Button>
              </div>
            </div>
            <p
              className={cn(
                'text-xs',
                zoneCriterionOk ? 'text-muted-foreground' : 'text-amber-700',
              )}
            >
              Critérios detectados:{' '}
              {zoneSummary || 'nenhum — informe CEP (início e fim), bairro ou cidade'}. Preço 0 na
              regra = frete sempre grátis nela.
            </p>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {zonesLoading ? (
            <p className="text-sm text-muted-foreground">Carregando regras...</p>
          ) : zones.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
              Nenhuma regra cadastrada. Sem regras, a entrega local cobra o valor fixo acima (ou
              fica grátis, se ele for zero) em qualquer localidade.
            </p>
          ) : (
            zones.map((zone) => (
              <div
                key={zone.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium">{zone.name}</p>
                    {zone.price <= 0 ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Sempre grátis
                      </span>
                    ) : zone.free_from > 0 ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        Grátis acima de {money(zone.free_from)}
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {money(zone.price)}
                      </span>
                    )}
                    {!zone.active && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Inativa
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {[
                      zone.cep_start && zone.cep_end
                        ? `CEP ${zone.cep_start}–${zone.cep_end}`
                        : null,
                      zone.district ? `Bairro: ${zone.district}` : null,
                      zone.city ? `Cidade: ${zone.city}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Sem critérios — atende qualquer localidade'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => startEditZone(zone)}
                    aria-label={`Editar regra ${zone.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => void handleRemoveZone(zone.id)}
                    aria-label={`Remover regra ${zone.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          As regras são aplicadas no servidor no cálculo do frete do checkout — o valor cobrado
          nunca vem do navegador do cliente.
        </span>
      </div>
    </section>
  )
}
