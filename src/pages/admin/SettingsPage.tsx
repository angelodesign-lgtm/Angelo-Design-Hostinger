import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Save,
  ShieldCheck,
} from 'lucide-react'
import type { StoreSettings } from '@/lib/types'
import { publicApi, settingsService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'

export default function SettingsPage() {
  const { toast } = useToast()
  const { user, changePassword } = useAuth()
  const [settings, setSettings] = useState<StoreSettings | null>(null)
  const [accessToken, setAccessToken] = useState('')
  const [configured, setConfigured] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [saving, setSaving] = useState(false)

  // Alteração de senha do administrador
  const [adminPassword, setAdminPassword] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [showCurrentAdminPw, setShowCurrentAdminPw] = useState(false)
  const [showNewAdminPw, setShowNewAdminPw] = useState(false)
  const [savingAdminPw, setSavingAdminPw] = useState(false)

  useEffect(() => {
    Promise.all([settingsService.get(), publicApi.config()]).then(([store, publicConfig]) => {
      setSettings(store)
      setConfigured(publicConfig.paymentConfigured)
    })
  }, [])
  const field = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) =>
    setSettings((item) => (item ? { ...item, [key]: value } : item))
  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      const data: Partial<StoreSettings> & { mercadopago_access_token?: string } = {
        company_name: settings.company_name,
        whatsapp: settings.whatsapp,
        cashback_percent: settings.cashback_percent,
        cashback_max_use_percent: settings.cashback_max_use_percent,
        minimum_order: settings.minimum_order,
        mercadopago_public_key: settings.mercadopago_public_key,
      }
      if (accessToken.trim()) data.mercadopago_access_token = accessToken.trim()
      const updated = await settingsService.update(settings.id, data)
      setSettings(updated)
      if (accessToken.trim()) setConfigured(true)
      setAccessToken('')
      toast({
        title: 'Configurações salvas',
        description: 'As novas regras já estão valendo na loja.',
      })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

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

  if (!settings) return <LoadingState />
  return (
    <>
      <AdminPageHeader
        title="Configurações da loja"
        description="Defina regras comerciais e conecte sua conta do Mercado Pago."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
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
                  onChange={(event) => field('company_name', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>WhatsApp (com DDI)</Label>
                <Input
                  value={settings.whatsapp}
                  onChange={(event) => field('whatsapp', event.target.value)}
                />
              </div>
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
                  onChange={(event) => field('cashback_percent', Number(event.target.value))}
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
                    field('cashback_max_use_percent', Number(event.target.value))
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
                  onChange={(event) => field('minimum_order', Number(event.target.value))}
                />
              </div>
            </div>
          </section>
          <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold">Mercado Pago</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Credenciais da sua aplicação para receber por Pix e cartão.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${configured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}
              >
                {configured ? 'Conectado' : 'Demonstração'}
              </span>
            </div>
            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <Label>Public Key</Label>
                <Input
                  value={settings.mercadopago_public_key ?? ''}
                  onChange={(event) => field('mercadopago_public_key', event.target.value)}
                  placeholder="APP_USR-..."
                />
              </div>
              <div className="space-y-2">
                <Label>Access Token {configured && '(deixe vazio para manter o atual)'}</Label>
                <div className="relative">
                  <Input
                    type={showToken ? 'text' : 'password'}
                    value={accessToken}
                    onChange={(event) => setAccessToken(event.target.value)}
                    placeholder={configured ? '••••••••••••••••' : 'APP_USR-...'}
                    className="pr-10"
                  />
                  <button
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    type="button"
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Alert className="bg-muted/60">
                <ShieldCheck className="h-4 w-4" />
                <AlertTitle>Credencial protegida</AlertTitle>
                <AlertDescription>
                  O token fica armazenado em campo oculto no banco e nunca é exibido para clientes.
                  A integração cria preferências diretamente na API oficial do Mercado Pago.
                </AlertDescription>
              </Alert>
            </div>
          </section>
          <Button size="lg" onClick={save} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </Button>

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
            className={`rounded-2xl border p-6 ${configured ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}
          >
            {configured ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-7 w-7 text-amber-700" />
            )}
            <h3 className="mt-4 font-display text-lg font-bold">
              {configured ? 'Pagamento real ativado' : 'Modo de demonstração ativo'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {configured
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
                <strong className="text-foreground">4.</strong> Cole nos campos e salve.
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  )
}
