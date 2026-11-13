import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Save,
  ShieldCheck,
} from 'lucide-react'
import type { InfinitePayCredentials, MpCredentials, StoreSettings } from '@/lib/types'
import { credentialsService, infinitePayService, settingsService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'

export default function SettingsPage() {
  const { toast } = useToast()
  const { user, changePassword, changeEmail } = useAuth()
  const [settings, setSettings] = useState<StoreSettings | null>(null)
  // Credenciais do Mercado Pago: os valores salvos ficam sempre mascarados
  // (vêm das rotas server-side) e os inputs guardam apenas o que o admin
  // digitou agora — vazio significa "manter o valor já salvo".
  const [mpCredentials, setMpCredentials] = useState({
    publicKey: '',
    accessToken: '',
    clientId: '',
    clientSecret: '',
  })
  const [credentials, setCredentials] = useState<MpCredentials | null>(null)
  const [showMpField, setShowMpField] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  // Credenciais da InfinitePay (API Key + InfiniteTag): mesmo padrão do Mercado
  // Pago — o que o admin digitou fica no estado (vazio = manter o salvo) e o
  // valor salvo volta sempre mascarado pela rota server-side.
  const [ipCredentials, setIpCredentials] = useState({ apiKey: '', handle: '' })
  const [ipInfo, setIpInfo] = useState<InfinitePayCredentials | null>(null)
  const [showIpField, setShowIpField] = useState<string | null>(null)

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

  const configured = credentials?.paymentConfigured ?? false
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
  // Avisos de coerência (não bloqueiam o toggle): meio ativo sem credencial
  // salva, ou Pix ativo sem chave cadastrada.
  const warnings: string[] = []
  if (settings?.payment_pix_enabled && !settings.payment_pix_key.trim()) {
    warnings.push(
      'Pix está ativo, mas nenhuma chave Pix foi cadastrada — o cliente não conseguirá pagar.',
    )
  }
  if (settings?.payment_mercadopago_enabled && !configured) {
    warnings.push(
      'Mercado Pago está ativo, mas sem credencial salva — o checkout cairá em modo demonstração.',
    )
  }
  if (settings?.payment_infinitepay_enabled && ipInfo && !ipInfo.configured) {
    warnings.push('InfinitePay está ativa, mas a API Key não está configurada.')
  }
  const field = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) =>
    setSettings((item) => (item ? { ...item, [key]: value } : item))
  const mpField = (key: keyof typeof mpCredentials, value: string) =>
    setMpCredentials((item) => ({ ...item, [key]: value }))
  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      // Regras da loja (incluindo meios de pagamento e a chave Pix) vão pela API
      // de records; as credenciais do Mercado Pago (campos ocultos no banco) só
      // podem ser gravadas pela rota server-side.
      const updated = await settingsService.update(settings.id, {
        company_name: settings.company_name,
        whatsapp: settings.whatsapp,
        cashback_percent: settings.cashback_percent,
        cashback_max_use_percent: settings.cashback_max_use_percent,
        minimum_order: settings.minimum_order,
        payment_pix_enabled: settings.payment_pix_enabled,
        payment_pix_key: settings.payment_pix_key.trim(),
        payment_pix_receiver_name: settings.payment_pix_receiver_name.trim(),
        payment_pix_city: settings.payment_pix_city.trim(),
        payment_mercadopago_enabled: settings.payment_mercadopago_enabled,
        payment_infinitepay_enabled: settings.payment_infinitepay_enabled,
      })
      setSettings(updated)

      const filled = {
        accessToken: mpCredentials.accessToken.trim(),
        publicKey: mpCredentials.publicKey.trim(),
        clientId: mpCredentials.clientId.trim(),
        clientSecret: mpCredentials.clientSecret.trim(),
      }
      const ipFilled = {
        apiKey: ipCredentials.apiKey.trim(),
        handle: ipCredentials.handle.trim(),
      }
      if (Object.values(filled).some(Boolean)) {
        const creds = await credentialsService.save({
          ...(filled.accessToken ? { accessToken: filled.accessToken } : {}),
          ...(filled.publicKey ? { publicKey: filled.publicKey } : {}),
          ...(filled.clientId ? { clientId: filled.clientId } : {}),
          ...(filled.clientSecret ? { clientSecret: filled.clientSecret } : {}),
        })
        setCredentials(creds)
        setMpCredentials({ publicKey: '', accessToken: '', clientId: '', clientSecret: '' })
        setShowMpField(null)
        toast({
          title: 'Credencial salva',
          description: creds.validated
            ? 'A credencial foi validada junto ao Mercado Pago e os pagamentos reais estão ativos.'
            : creds.warning || 'A credencial foi salva. Use "Testar conexão" para validar.',
        })
      } else {
        toast({
          title: 'Configurações salvas',
          description: 'As novas regras já estão valendo na loja.',
        })
      }
      // Credenciais da InfinitePay: só chama a rota server-side quando o admin
      // digitou algo — vazio significa "manter o valor já salvo".
      if (ipFilled.apiKey || ipFilled.handle) {
        const ipCreds = await infinitePayService.save({
          ...(ipFilled.apiKey ? { apiKey: ipFilled.apiKey } : {}),
          ...(ipFilled.handle ? { handle: ipFilled.handle } : {}),
        })
        setIpInfo(ipCreds)
        setIpCredentials({ apiKey: '', handle: '' })
        setShowIpField(null)
        toast({
          title: 'Credencial da InfinitePay salva',
          description: ipCreds.configured
            ? 'A opção InfinitePay já está disponível no checkout da loja.'
            : 'Salva, mas a API Key ainda não está configurada no servidor.',
        })
      }
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const testConnection = async () => {
    setTesting(true)
    try {
      const result = await credentialsService.test()
      toast({
        variant: result.ok ? 'default' : 'destructive',
        title: result.ok ? 'Conexão OK' : 'Falha na conexão',
        description: result.message,
      })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro no teste', description: errorMessage(error) })
    } finally {
      setTesting(false)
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
        title: 'E-mail do administrador atualizado!',
        description: `O e-mail de acesso ao painel agora é ${trimmedNew}.`,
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
                <h2 className="font-display text-lg font-bold">Mercado Pago e InfinitePay</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Credenciais para receber por Pix e cartão (Mercado Pago) e pela InfinitePay.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${configured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}
              >
                {configured ? 'Conectado' : 'Demonstração'}
              </span>
            </div>
            {/* Meios de pagamento: liga/desliga cada um */}
            <div className="mt-6 space-y-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
              <p className="text-sm font-bold">Meios de pagamento ativos no checkout</p>
              {[
                {
                  field: 'payment_pix_enabled' as const,
                  label: 'Pix (chave particular da loja)',
                  hint: 'QR Code e copia e cola, pago no app do banco. Confirmação manual.',
                },
                {
                  field: 'payment_mercadopago_enabled' as const,
                  label: 'Mercado Pago',
                  hint: 'Pix e cartão via Checkout Pro do Mercado Pago.',
                },
                {
                  field: 'payment_infinitepay_enabled' as const,
                  label: 'InfinitePay',
                  hint: 'Pix e cartão via checkout integrado da InfinitePay.',
                },
              ].map((item) => (
                <label
                  key={item.field}
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-white p-4"
                >
                  <span>
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{item.hint}</span>
                  </span>
                  <Switch
                    checked={settings[item.field]}
                    onCheckedChange={(checked) => field(item.field, checked)}
                  />
                </label>
              ))}
              {/* Avisos de coerência: meio ativo sem credencial/chave */}
              {warnings.length > 0 && (
                <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertTitle>Atenção</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc space-y-1 pl-4">
                      {warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </div>
            {/* Pix direto: chave particular */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="pix-key">Chave Pix particular</Label>
                <Input
                  id="pix-key"
                  value={settings.payment_pix_key}
                  onChange={(event) => field('payment_pix_key', event.target.value)}
                  placeholder="Telefone, e-mail, CPF/CNPJ ou chave aleatória"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  Usada para gerar o QR Code e o código "Pix copia e cola" no checkout.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pix-name">Nome do recebedor (opcional)</Label>
                <Input
                  id="pix-name"
                  value={settings.payment_pix_receiver_name}
                  onChange={(event) => field('payment_pix_receiver_name', event.target.value)}
                  placeholder="Ex.: Angelo Design LTDA"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pix-city">Cidade do recebedor (opcional)</Label>
                <Input
                  id="pix-city"
                  value={settings.payment_pix_city}
                  onChange={(event) => field('payment_pix_city', event.target.value)}
                  placeholder="Ex.: JATAI"
                />
              </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {(
                [
                  {
                    key: 'publicKey',
                    label: 'Public Key',
                    placeholder: 'APP_USR-...',
                    hint: 'Chave pública da sua aplicação (começa com APP_USR- ou TEST-).',
                  },
                  {
                    key: 'accessToken',
                    label: 'Access Token',
                    placeholder: 'APP_USR-...',
                    hint: 'Token privado de produção — usado para gerar as cobranças de Pix e cartão.',
                  },
                  {
                    key: 'clientId',
                    label: 'Client ID',
                    placeholder: '1234567890123456',
                    hint: 'Identificador da sua aplicação OAuth no Mercado Pago.',
                  },
                  {
                    key: 'clientSecret',
                    label: 'Client Secret',
                    placeholder: '••••••••',
                    hint: 'Segredo OAuth da sua aplicação — mantido apenas no servidor.',
                  },
                ] as const
              ).map((item) => {
                const visible = showMpField === item.key
                const maskedKey =
                  item.key === 'publicKey'
                    ? 'maskedPublicKey'
                    : item.key === 'accessToken'
                      ? 'maskedToken'
                      : item.key === 'clientId'
                        ? 'maskedClientId'
                        : 'maskedClientSecret'
                const savedMask = credentials?.[maskedKey] ?? ''
                return (
                  <div key={item.key} className="space-y-2">
                    <Label>{item.label}</Label>
                    <div className="relative">
                      <Input
                        type={visible ? 'text' : 'password'}
                        value={mpCredentials[item.key]}
                        onChange={(event) => mpField(item.key, event.target.value)}
                        placeholder={savedMask || item.placeholder}
                        autoComplete="off"
                        className="pr-10"
                      />
                      <button
                        onClick={() => setShowMpField(visible ? null : item.key)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        type="button"
                        aria-label={visible ? 'Ocultar valor' : 'Mostrar valor'}
                      >
                        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {savedMask
                        ? `Salvo (${savedMask}). Cole um novo apenas para substituir.`
                        : item.hint}
                    </p>
                  </div>
                )
              })}
              {(
                [
                  {
                    key: 'apiKey',
                    label: 'API Key (InfinitePay)',
                    placeholder: 'sk_...',
                    hint: 'Chave secreta da sua conta InfinitePay (Dashboard → API).',
                  },
                  {
                    key: 'handle',
                    label: 'InfiniteTag (handle)',
                    placeholder: 'sualoja',
                    hint: 'Sua InfiniteTag — o identificador da loja na InfinitePay.',
                  },
                ] as const
              ).map((item) => {
                const visible = showIpField === item.key
                const savedMask =
                  item.key === 'apiKey' ? ipInfo?.maskedApiKey || '' : ipInfo?.handle || ''
                return (
                  <div key={item.key} className="space-y-2">
                    <Label>{item.label}</Label>
                    <div className="relative">
                      <Input
                        type={visible ? 'text' : 'password'}
                        value={ipCredentials[item.key]}
                        onChange={(event) =>
                          setIpCredentials((prev) => ({ ...prev, [item.key]: event.target.value }))
                        }
                        placeholder={savedMask || item.placeholder}
                        autoComplete="off"
                        className="pr-10"
                      />
                      <button
                        onClick={() => setShowIpField(visible ? null : item.key)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        type="button"
                        aria-label={visible ? 'Ocultar valor' : 'Mostrar valor'}
                      >
                        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {savedMask
                        ? `Salvo (${savedMask}). Cole um novo apenas para substituir.`
                        : item.hint}
                    </p>
                  </div>
                )
              })}
            </div>
            <div className="mt-5 flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={testConnection}
                disabled={testing || !configured}
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                {testing ? 'Testando...' : 'Testar conexão'}
              </Button>
              {!configured && (
                <span className="text-xs text-muted-foreground">
                  Salve uma credencial para habilitar o teste.
                </span>
              )}
            </div>
            <Alert className="mt-4 bg-muted/60">
              <ShieldCheck className="h-4 w-4" />
              <AlertTitle>Credencial protegida</AlertTitle>
              <AlertDescription>
                Todas as credenciais (Mercado Pago e InfinitePay) ficam em campos ocultos no banco,
                gravados apenas por rotas server-side. O Access Token é validado junto ao Mercado
                Pago no momento de salvar e nenhum valor é exibido por completo na interface — só a
                máscara com o final da chave.
              </AlertDescription>
            </Alert>
          </section>
          <Button size="lg" onClick={save} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </Button>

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
