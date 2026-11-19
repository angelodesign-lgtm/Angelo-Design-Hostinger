// Botão de salvar dos campos gerais (empresa + cashback + pedido mínimo).
// Fica separado dos cards de meios de pagamento: cada card salva os seus
// próprios dados; este só grava os campos de store_settings que não são
// de meios de pagamento.

import { useState } from 'react'
import { Save } from 'lucide-react'
import type { StoreSettings } from '@/lib/types'
import { settingsService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'

export function SaveCompanyButton({
  settings,
  onSaved,
  label = 'Salvar configurações',
  toastTitle = 'Configurações salvas',
  toastDescription = 'As novas regras já estão valendo na loja.',
}: {
  settings: StoreSettings
  onSaved: (updated: StoreSettings) => void
  label?: string
  toastTitle?: string
  toastDescription?: string
}) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const updated = await settingsService.update(settings.id, {
        company_name: settings.company_name,
        whatsapp: settings.whatsapp,
        company_address: settings.company_address ?? '',
        company_site: settings.company_site ?? '',
        company_email: settings.company_email ?? '',
        company_cnpj: settings.company_cnpj ?? '',
        company_instagram: settings.company_instagram ?? '',
        cashback_percent: settings.cashback_percent,
        cashback_max_use_percent: settings.cashback_max_use_percent,
        minimum_order: settings.minimum_order,
      })
      onSaved(updated)
      toast({
        title: toastTitle,
        description: toastDescription,
      })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button type="button" onClick={save} disabled={saving}>
      <Save className="mr-2 h-4 w-4" />
      {saving ? 'Salvando...' : label}
    </Button>
  )
}
