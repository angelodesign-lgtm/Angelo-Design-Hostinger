import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  ImageIcon,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  Trash2,
  Upload,
} from 'lucide-react'
import { AppWindow } from 'lucide-react'
import type { InfinitePayCredentials, MpCredentials, StoreSettings } from '@/lib/types'
import { credentialsService, infinitePayService, settingsService } from '@/services/store'
import { setSiteLogoCache, storeSettingsFileUrl } from '@/services/siteLogo'
import { bootstrapFavicon } from '@/services/siteFavicon'
import { errorMessage } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import { PaymentMethodCards } from '@/components/admin/PaymentMethodCards'
import { SaveCompanyButton } from '@/components/admin/SaveCompanyButton'
import { ShippingSettingsCard } from '@/components/admin/ShippingSettingsCard'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'

export default function SettingsPage() {
  const { toast } = useToast()
  const { user, changePassword, changeEmail } = useAuth()
  const [settings, setSettings] = useState<StoreSettings | null>(null)
  // Credenciais do Mercado Pago: os valores salvos ficam sempre mascarados
  // (vêm das rotas server-side) e os inputs guardam apenas o que o admin
  // digitou agora — vazio significa "manter o valor já salvo".
  const [credentials, setCredentials] = useState<MpCredentials | null>(null)
  // Credenciais da InfinitePay: mesmo padrão do Mercado Pago — o valor salvo
  // volta sempre mascarado pela rota server-side.
  const [ipInfo, setIpInfo] = useState<InfinitePayCredentials | null>(null)

  // Alteração de e-mail do administrador
  const [adminEmail, setAdminEmail] = useState({
    newEmail: '',
    confirmEmail: '',
    currentPassword: '',
  })
  const [showEmailCurrentAdminPw, setShowEmailCurrentAdminPw] = useState(false)
  const [savingAdminEmail, setSavingAdminEmail] = useState(false)

  // Alteração de senha do administrador
  const [adminPassword, setAdminPassword] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [showCurrentAdminPw, setShowCurrentAdminPw] = useState(false)
  const [showNewAdminPw, setShowNewAdminPw] = useState(false)
  const [savingAdminPw, setSavingAdminPw] = useState(false)

  // Logomarca do site: arquivo selecionado (ainda não salvo), estado de salvamento
  // e preview. Ao salvar, envia via settingsService.uploadLogo; ao remover, limpa.
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string>('')
  const [savingLogo, setSavingLogo] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)

  // Favicon do site: mesmo padrão da logo — arquivo selecionado, preview,
  // salvar (settingsService.uploadFavicon) e remover.
  const [faviconFile, setFaviconFile] = useState<File | null>(null)
  const [faviconPreview, setFaviconPreview] = useState<string>('')
  const [savingFavicon, setSavingFavicon] = useState(false)
  const faviconInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const store = await settingsService.get()
        setSettings(store)
        setLogoPreview(settingsService.getLogoUrl(store))
        setFaviconPreview(settingsService.getFaviconUrl(store))
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar',
          description: errorMessage(error),
        })
      }
    }
    void load()
  }, [])

  useEffect(
    () => () => {
      if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview)
      if (faviconPreview.startsWith('blob:')) URL.revokeObjectURL(faviconPreview)
    },
    [logoPreview, faviconPreview],
  )

  const handleLogoSelect = (file: File | null) => {
    if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview)
    setLogoFile(file)
    setLogoPreview(
      file ? URL.createObjectURL(file) : settings ? settingsService.getLogoUrl(settings) : '',
    )
  }

  const handleLogoSave = async () => {
    if (!settings || !logoFile) return
    setSavingLogo(true)
    try {
      const updated = await settingsService.uploadLogo(settings.id, logoFile)
      setSettings(updated)
      setSiteLogoCache(storeSettingsFileUrl('', updated.id, updated.site_logo ?? ''))
      setLogoFile(null)
      if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview)
      setLogoPreview(settingsService.getLogoUrl(updated))
      toast({
        title: 'Logomarca salva!',
        description: 'A nova logo já aparece no site e no login.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar a logomarca',
        description: errorMessage(error),
      })
    } finally {
      setSavingLogo(false)
    }
  }

  const handleFaviconSelect = (file: File | null) => {
    if (faviconPreview.startsWith('blob:')) URL.revokeObjectURL(faviconPreview)
    setFaviconFile(file)
    setFaviconPreview(
      file ? URL.createObjectURL(file) : settings ? settingsService.getFaviconUrl(settings) : '',
    )
  }

  const handleFaviconSave = async () => {
    if (!settings || !faviconFile) return
    setSavingFavicon(true)
    try {
      const updated = await settingsService.uploadFavicon(settings.id, faviconFile)
      setSettings(updated)
      setFaviconFile(null)
      if (faviconPreview.startsWith('blob:')) URL.revokeObjectURL(faviconPreview)
      const url = settingsService.getFaviconUrl(updated)
      setFaviconPreview(url)
      // Atualiza o ícone da aba imediatamente (sem esperar recarregar).
      void bootstrapFavicon()
      // Logo e favicon compartilham o evento global de identidade do site:
      // o cache da logo é invalidado junto (uploadFavicon não toca nela).
      setSiteLogoCache('')
      window.dispatchEvent(new CustomEvent('angelo:site-logo-changed'))
      toast({
        title: 'Favicon salvo!',
        description: 'O ícone da aba do navegador foi atualizado.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar o favicon',
        description: errorMessage(error),
      })
    } finally {
      setSavingFavicon(false)
    }
  }

  const handleFaviconRemove = async () => {
    if (!settings) return
    setSavingFavicon(true)
    try {
      const updated = await settingsService.removeFavicon(settings.id)
      setSettings(updated)
      setFaviconFile(null)
      if (faviconPreview.startsWith('blob:')) URL.revokeObjectURL(faviconPreview)
      setFaviconPreview('')
      void bootstrapFavicon()
      toast({ title: 'Favicon removido', description: 'O site volta a usar o ícone padrão.' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao remover o favicon',
        description: errorMessage(error),
      })
    } finally {
      setSavingFavicon(false)
    }
  }

  const handleLogoRemove = async () => {
    if (!settings) return
    setSavingLogo(true)
    try {
      const updated = await settingsService.removeLogo(settings.id)
      setSettings(updated)
      setLogoFile(null)
      if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview)
      setLogoPreview('')
      toast({ title: 'Logomarca removida', description: 'O site volta a usar a logo padrão.' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao remover a logomarca',
        description: errorMessage(error),
      })
    } finally {
      setSavingLogo(false)
    }
  }

  useEffect(() => {
    Promise.all([settingsService.get(), credentialsService.get(), infinitePayService.get()])
      .then(([store, creds, ipCreds]) => {
        setSettings(store)
        setCredentials(creds)
        setIpInfo(ipCreds)
      })
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar',
          description: errorMessage(error),
        }),
      )
  }, [])

  // Atualização local de qualquer campo de store_settings (usada pelos cards de
  // meios de pagamento); a gravação em si é feita por cada card, pela rota
  // /backend/v1/angelo/payment-methods.
  const patchSettings = (patch: Partial<StoreSettings>) =>
    setSettings((item) => (item ? { ...item, ...patch } : item))

  const handleAdminPasswordChange = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!adminPassword.currentPassword) {
      toast({
        variant: 'destructive',
        title: 'Informe a senha atual',
        description: 'Digite a senha atual do painel.',
      })
      return
    }
    if (adminPassword.newPassword.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Nova senha muito curta',
        description: 'A nova senha precisa ter no mínimo 8 caracteres.',
      })
      return
    }
    if (adminPassword.newPassword !== adminPassword.confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Senhas não coincidem',
        description: 'A confirmação não confere com a nova senha.',
      })
      return
    }
    if (adminPassword.currentPassword === adminPassword.newPassword) {
      toast({
        variant: 'destructive',
        title: 'Senha idêntica',
        description: 'A nova senha deve ser diferente da senha atual.',
      })
      return
    }

    setSavingAdminPw(true)
    try {
      await changePassword(
        adminPassword.currentPassword,
        adminPassword.newPassword,
        adminPassword.confirmPassword,
      )
      setAdminPassword({ currentPassword: '', newPassword: '', confirmPassword: '' })
      toast({
        title: 'Senha do painel atualizada!',
        description: 'A senha de acesso do administrador foi alterada com sucesso.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao alterar senha',
        description: errorMessage(
          error,
          'Verifique se a senha atual está correta (ex: Skip@Pass caso ainda seja a inicial).',
        ),
      })
    } finally {
      setSavingAdminPw(false)
    }
  }

  const handleAdminEmailChange = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedNew = adminEmail.newEmail.trim().toLowerCase()
    const trimmedConfirm = adminEmail.confirmEmail.trim().toLowerCase()

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!trimmedNew || !emailRegex.test(trimmedNew)) {
      toast({
        variant: 'destructive',
        title: 'E-mail inválido',
        description: 'Por favor, informe um endereço de e-mail válido.',
      })
      return
    }

    if (trimmedNew !== trimmedConfirm) {
      toast({
        variant: 'destructive',
        title: 'E-mails não coincidem',
        description: 'A confirmação do e-mail não confere com o novo e-mail.',
      })
      return
    }

    if (user?.email && trimmedNew === user.email.toLowerCase()) {
      toast({
        variant: 'destructive',
        title: 'E-mail idêntico',
        description: 'O novo e-mail deve ser diferente do e-mail atual do administrador.',
      })
      return
    }

    if (!adminEmail.currentPassword) {
      toast({
        variant: 'destructive',
        title: 'Informe a senha atual',
        description: 'Digite a senha atual do painel para autorizar a troca de e-mail.',
      })
      return
    }

    setSavingAdminEmail(true)
    try {
      await changeEmail(trimmedNew, trimmedConfirm, adminEmail.currentPassword)
      setAdminEmail({ newEmail: '', confirmEmail: '', currentPassword: '' })
      toast({
        title: 'Confirme a alteração do e-mail',
        description: `Enviamos instruções de confirmação para concluir a troca para ${trimmedNew}. O e-mail de acesso só será atualizado após a confirmação exigida pelo Supabase.`,
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao alterar e-mail',
        description: errorMessage(
          error,
          'Verifique se a senha atual está correta e se o novo e-mail já não pertence a outro usuário.',
        ),
      })
    } finally {
      setSavingAdminEmail(false)
    }
  }

  if (!settings) return <LoadingState />
  return (
    <>
      <AdminPageHeader
        title="Configurações da loja"
        description="Defina regras comerciais e conecte os meios de pagamento da loja."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold">Logomarca do site</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Aparece no topo do site e na tela de login. PNG, JPG ou SVG de até 5 MB.
            </p>
            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="grid h-20 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/30">
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Logomarca do site"
                    className="max-h-16 max-w-full object-contain"
                  />
                ) : (
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
                    <ImageIcon className="h-5 w-5" />
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    handleLogoSelect(e.target.files?.[0] ?? null)
                    e.target.value = ''
                  }}
                />
                <input
                  ref={faviconInputRef}
                  type="file"
                  accept=".png,.ico,.svg,.jpg,.jpeg,image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    handleFaviconSelect(e.target.files?.[0] ?? null)
                    e.target.value = ''
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={savingLogo}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  {logoPreview ? 'Trocar imagem' : 'Enviar imagem'}
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleLogoSave()}
                  disabled={savingLogo || !logoFile}
                >
                  {savingLogo ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                  )}
                  Salvar logomarca
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void handleLogoRemove()}
                  disabled={savingLogo || (!settings?.site_logo && !logoPreview)}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remover
                </Button>
              </div>
            </div>
            <div className="mt-6 border-t border-border/70 pt-6">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <AppWindow className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-display font-bold">Favicon do site</h3>
                  <p className="text-xs text-muted-foreground">
                    Ícone exibido na aba do navegador. PNG (32×32 ou 180×180), ICO, SVG ou JPG de
                    até 2 MB.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="grid h-20 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/30">
                  {faviconPreview ? (
                    <img
                      src={faviconPreview}
                      alt="Favicon do site"
                      className="max-h-16 max-w-full object-contain"
                    />
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
                      <AppWindow className="h-5 w-5" />
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => faviconInputRef.current?.click()}
                    disabled={savingFavicon}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    {faviconPreview ? 'Trocar imagem' : 'Enviar imagem'}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleFaviconSave()}
                    disabled={savingFavicon || !faviconFile}
                  >
                    {savingFavicon ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                    )}
                    Salvar favicon
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void handleFaviconRemove()}
                    disabled={savingFavicon || (!settings?.site_favicon && !faviconPreview)}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remover
                  </Button>
                </div>
              </div>
            </div>
          </section>
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold">Dados da empresa</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Informações usadas no atendimento e na loja.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nome da empresa</Label>
                <Input
                  value={settings.company_name}
                  onChange={(event) => patchSettings({ company_name: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>WhatsApp (com DDI)</Label>
                <Input
                  value={settings.whatsapp}
                  onChange={(event) => patchSettings({ whatsapp: event.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Endereço</Label>
                <Input
                  value={settings.company_address ?? ''}
                  onChange={(event) => patchSettings({ company_address: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Site</Label>
                <Input
                  placeholder="www.seusite.com.br"
                  value={settings.company_site ?? ''}
                  onChange={(event) => patchSettings({ company_site: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input
                  type="email"
                  value={settings.company_email ?? ''}
                  onChange={(event) => patchSettings({ company_email: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>CNPJ</Label>
                <Input
                  placeholder="00.000.000/0000-00"
                  value={settings.company_cnpj ?? ''}
                  onChange={(event) => patchSettings({ company_cnpj: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Instagram</Label>
                <Input
                  placeholder="@seuperfil"
                  value={settings.company_instagram ?? ''}
                  onChange={(event) => patchSettings({ company_instagram: event.target.value })}
                />
              </div>
            </div>
            {/* Botão de salvar dentro do próprio bloco "Dados da empresa" */}
            <div className="mt-5">
              <SaveCompanyButton
                settings={settings}
                onSaved={(updated) => setSettings(updated)}
                label="Salvar dados da empresa"
                toastTitle="Dados salvos"
                toastDescription="Os dados da empresa foram atualizados com sucesso."
              />
            </div>
          </section>
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold">Cashback e pedido mínimo</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              As porcentagens são calculadas sobre o total final do pedido.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Cashback gerado (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={settings.cashback_percent}
                  onChange={(event) =>
                    patchSettings({ cashback_percent: Number(event.target.value) })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Máximo de uso (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={settings.cashback_max_use_percent}
                  onChange={(event) =>
                    patchSettings({ cashback_max_use_percent: Number(event.target.value) })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Pedido mínimo (R$)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.minimum_order}
                  onChange={(event) => patchSettings({ minimum_order: Number(event.target.value) })}
                />
              </div>
            </div>
            {/* Os campos desta seção também são gravados pelo botão dentro de
                "Dados da empresa"; os meios de pagamento ficam em cards separados. */}
          </section>
          {/* Frete e entrega: opções de entrega, valor local e regras de frete grátis */}
          <ShippingSettingsCard settings={settings} onSaved={setSettings} />
          {/* Meios de pagamento: um card por meio (Pix, Mercado Pago, InfinitePay) */}
          <PaymentMethodCards
            settings={settings}
            mpCredentials={credentials}
            ipInfo={ipInfo}
            onPatch={patchSettings}
            onMpCredentialsSaved={setCredentials}
            onIpCredentialsSaved={setIpInfo}
          />

          {/* Seção de Segurança: Alteração de e-mail do administrador */}
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <Mail className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold">E-mail de login do administrador</h2>
                <p className="text-xs text-muted-foreground">
                  E-mail atual:{' '}
                  <strong className="text-foreground">{user?.email || 'admin'}</strong>
                </p>
              </div>
            </div>

            <form onSubmit={handleAdminEmailChange} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="admin-new-email">Novo e-mail</Label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="admin-new-email"
                      type="email"
                      required
                      placeholder="novo-email@admin.com"
                      value={adminEmail.newEmail}
                      onChange={(e) => setAdminEmail({ ...adminEmail, newEmail: e.target.value })}
                      className="pl-10"
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="admin-confirm-email">Confirmar novo e-mail</Label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="admin-confirm-email"
                      type="email"
                      required
                      placeholder="Repita o novo e-mail"
                      value={adminEmail.confirmEmail}
                      onChange={(e) =>
                        setAdminEmail({ ...adminEmail, confirmEmail: e.target.value })
                      }
                      className="pl-10"
                      autoComplete="email"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="admin-email-current-pw">Senha atual para confirmar</Label>
                <div className="relative">
                  <Input
                    id="admin-email-current-pw"
                    type={showEmailCurrentAdminPw ? 'text' : 'password'}
                    required
                    placeholder="Sua senha atual de administrador"
                    value={adminEmail.currentPassword}
                    onChange={(e) =>
                      setAdminEmail({ ...adminEmail, currentPassword: e.target.value })
                    }
                    className="pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmailCurrentAdminPw(!showEmailCurrentAdminPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Mostrar ou ocultar senha atual"
                  >
                    {showEmailCurrentAdminPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-xs text-muted-foreground flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                <span>
                  O novo e-mail passará a ser exigido no próximo login e atualiza a identificação do
                  painel imediatamente.
                </span>
              </div>

              <div className="pt-1">
                <Button type="submit" disabled={savingAdminEmail} variant="secondary">
                  <Mail className="mr-2 h-4 w-4" />
                  {savingAdminEmail ? 'Salvando e-mail...' : 'Atualizar e-mail do administrador'}
                </Button>
              </div>
            </form>
          </section>

          {/* Seção de Segurança: Alteração de senha do administrador */}
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold">
                  Segurança da conta de administrador
                </h2>
                <p className="text-xs text-muted-foreground">
                  Altere a senha de acesso ao painel ({user?.email || 'admin'}).
                </p>
              </div>
            </div>

            <form onSubmit={handleAdminPasswordChange} className="mt-5 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-current-pw">Senha atual</Label>
                <div className="relative">
                  <Input
                    id="admin-current-pw"
                    type={showCurrentAdminPw ? 'text' : 'password'}
                    required
                    placeholder="Senha atual (ex: Skip@Pass se nunca alterada)"
                    value={adminPassword.currentPassword}
                    onChange={(e) =>
                      setAdminPassword({ ...adminPassword, currentPassword: e.target.value })
                    }
                    className="pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentAdminPw(!showCurrentAdminPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Mostrar ou ocultar senha atual"
                  >
                    {showCurrentAdminPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="admin-new-pw">Nova senha</Label>
                  <div className="relative">
                    <Input
                      id="admin-new-pw"
                      type={showNewAdminPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Mínimo 8 caracteres"
                      value={adminPassword.newPassword}
                      onChange={(e) =>
                        setAdminPassword({ ...adminPassword, newPassword: e.target.value })
                      }
                      className="pr-10"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewAdminPw(!showNewAdminPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Mostrar ou ocultar nova senha"
                    >
                      {showNewAdminPw ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="admin-confirm-pw">Confirmar nova senha</Label>
                  <div className="relative">
                    <Input
                      id="admin-confirm-pw"
                      type={showNewAdminPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Repita a nova senha"
                      value={adminPassword.confirmPassword}
                      onChange={(e) =>
                        setAdminPassword({ ...adminPassword, confirmPassword: e.target.value })
                      }
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <Button type="submit" disabled={savingAdminPw} variant="secondary">
                  <LockKeyhole className="mr-2 h-4 w-4" />
                  {savingAdminPw ? 'Atualizando senha...' : 'Atualizar senha do administrador'}
                </Button>
              </div>
            </form>
          </section>
        </div>
        <aside className="space-y-4">
          <div
            className={`rounded-2xl border p-6 ${ipInfo?.configured ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}
          >
            {ipInfo?.configured ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-7 w-7 text-amber-700" />
            )}
            <h3 className="mt-4 font-display text-lg font-bold">
              InfinitePay: {ipInfo?.configured ? 'pagamento real ativado' : 'aguardando API Key'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {ipInfo?.configured
                ? `Clientes podem pagar por Pix ou cartão pela InfinitePay${ipInfo?.handle ? ` (handle: ${ipInfo.handle})` : ''}. O webhook aprova o pedido, credita o cashback e esvazia o carrinho automaticamente.`
                : 'Sem a API Key, a opção InfinitePay não aparece no checkout da loja. Salve a chave (ou configure o env INFINITEPAY_API_KEY) para ativar.'}
            </p>
          </div>
          <div
            className={`rounded-2xl border p-6 ${credentials?.paymentConfigured ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}
          >
            {credentials?.paymentConfigured ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-7 w-7 text-amber-700" />
            )}
            <h3 className="mt-4 font-display text-lg font-bold">
              {credentials?.paymentConfigured
                ? 'Pagamento real ativado'
                : 'Modo de demonstração ativo'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {credentials?.paymentConfigured
                ? 'O checkout encaminha clientes ao ambiente seguro do Mercado Pago e recebe atualizações pelo webhook.'
                : 'Pedidos são registrados normalmente, mas nenhuma cobrança é criada até o Access Token ser salvo.'}
            </p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-white p-6">
            <h3 className="font-display font-bold">Como configurar</h3>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">1.</strong> Acesse o painel de desenvolvedores
                do Mercado Pago.
              </li>
              <li>
                <strong className="text-foreground">2.</strong> Crie ou selecione uma aplicação de
                produção.
              </li>
              <li>
                <strong className="text-foreground">3.</strong> Copie a Public Key e o Access Token
                de produção.
              </li>
              <li>
                <strong className="text-foreground">4.</strong> Cole no card do Mercado Pago e
                salve.
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  )
}
