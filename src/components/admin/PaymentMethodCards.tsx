// Cartões separados por meio de pagamento na aba "Credenciais e Pix" do painel.
// Cada card (Pix, Mercado Pago, InfinitePay) tem o seu próprio interruptor de
// ativação, os seus campos e o seu botão de salvar — salvar em um card não
// afeta os dados dos outros. Os toggles e o Pix vão pela rota
// /backend/v1/angelo/payment-methods; as credenciais de gateway continuam nas
// rotas server-side de credentials (campos ocultos no banco, sempre mascarados).

import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  QrCode,
  Save,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import type { InfinitePayCredentials, MpCredentials, StoreSettings } from '@/lib/types'
import { credentialsService, infinitePayService, paymentMethodsService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'

export interface PaymentCardsProps {
  settings: StoreSettings
  mpCredentials: MpCredentials | null
  ipInfo: InfinitePayCredentials | null
  onPatch: (patch: Partial<StoreSettings>) => void
  onMpCredentialsSaved: (creds: MpCredentials) => void
  onIpCredentialsSaved: (creds: InfinitePayCredentials) => void
}

function StatusPill({
  tone,
  children,
}: {
  tone: 'ok' | 'warn' | 'off'
  children: React.ReactNode
}) {
  const styles =
    tone === 'ok'
      ? 'bg-emerald-100 text-emerald-700'
      : tone === 'warn'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-muted text-muted-foreground'
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${styles}`}>{children}</span>
}

function CardShell({
  icon,
  title,
  description,
  status,
  credential,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  status: React.ReactNode
  credential: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl border border-border/70 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
            {icon}
          </span>
          <div>
            <h2 className="font-display text-lg font-bold">{title}</h2>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status}
          {credential}
        </div>
      </div>
      {children}
    </section>
  )
}

function WarningAlert({ message }: { message: string }) {
  return (
    <Alert className="mt-4 border-amber-300 bg-amber-50 text-amber-950">
      <AlertTriangle className="h-4 w-4 text-amber-600" />
      <AlertTitle>Atenção</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

// ── Card 1: Pix (chave particular da loja) ──────────────────────────────────
function PixCard({ settings, onPatch }: Pick<PaymentCardsProps, 'settings' | 'onPatch'>) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const enabled = settings.payment_pix_enabled
  const hasKey = settings.payment_pix_key.trim() !== ''

  const save = async () => {
    setSaving(true)
    try {
      const config = await paymentMethodsService.save({
        pixEnabled: enabled,
        pixKey: settings.payment_pix_key.trim(),
        pixReceiverName: settings.payment_pix_receiver_name.trim(),
        pixCity: settings.payment_pix_city.trim(),
      })
      onPatch({
        payment_pix_enabled: config.pix.enabled,
        payment_pix_key: config.pix.key,
        payment_pix_receiver_name: config.pix.receiverName,
        payment_pix_city: config.pix.city,
      })
      toast({
        title: 'Pix salvo',
        description: 'A chave Pix e a ativação foram gravadas na loja.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar o Pix',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <CardShell
      icon={<QrCode className="h-4 w-4" />}
      title="Pix"
      description="Pix direto do sistema: QR Code e copia e cola com a chave particular da loja."
      status={
        <StatusPill tone={enabled ? 'ok' : 'off'}>{enabled ? 'Ativo' : 'Inativo'}</StatusPill>
      }
      credential={
        <StatusPill tone={hasKey ? 'ok' : 'warn'}>
          {hasKey ? 'Chave cadastrada' : 'Sem chave Pix'}
        </StatusPill>
      }
    >
      <div className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
        <span>
          <span className="block text-sm font-semibold">Ativar Pix no checkout</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Pago no app do banco do cliente. Confirmação manual do pedido.
          </span>
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => onPatch({ payment_pix_enabled: checked })}
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="pix-key">Chave Pix particular</Label>
          <Input
            id="pix-key"
            value={settings.payment_pix_key}
            onChange={(event) => onPatch({ payment_pix_key: event.target.value })}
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
            onChange={(event) => onPatch({ payment_pix_receiver_name: event.target.value })}
            placeholder="Ex.: Angelo Design LTDA"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pix-city">Cidade do recebedor (opcional)</Label>
          <Input
            id="pix-city"
            value={settings.payment_pix_city}
            onChange={(event) => onPatch({ payment_pix_city: event.target.value })}
            placeholder="Ex.: JATAI"
          />
        </div>
      </div>
      {enabled && !hasKey && (
        <WarningAlert message="Pix está ativo, mas nenhuma chave Pix foi cadastrada — o cliente não conseguirá pagar." />
      )}
      <div className="mt-5">
        <Button type="button" onClick={save} disabled={saving}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Pix'}
        </Button>
      </div>
    </CardShell>
  )
}

// ── Card 2: Mercado Pago ─────────────────────────────────────────────────────
function MercadoPagoCard({
  settings,
  mpCredentials,
  onPatch,
  onMpCredentialsSaved,
}: Pick<PaymentCardsProps, 'settings' | 'mpCredentials' | 'onPatch' | 'onMpCredentialsSaved'>) {
  const { toast } = useToast()
  const configured = mpCredentials?.paymentConfigured ?? false
  const [draft, setDraft] = useState({
    publicKey: '',
    accessToken: '',
    clientId: '',
    clientSecret: '',
  })
  const [showField, setShowField] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const enabled = settings.payment_mercadopago_enabled

  const save = async () => {
    setSaving(true)
    try {
      const config = await paymentMethodsService.save({ mercadopagoEnabled: enabled })
      onPatch({ payment_mercadopago_enabled: config.mercadopago.enabled })
      const filled = {
        accessToken: draft.accessToken.trim(),
        publicKey: draft.publicKey.trim(),
        clientId: draft.clientId.trim(),
        clientSecret: draft.clientSecret.trim(),
      }
      if (Object.values(filled).some(Boolean)) {
        const creds = await credentialsService.save({
          ...(filled.accessToken ? { accessToken: filled.accessToken } : {}),
          ...(filled.publicKey ? { publicKey: filled.publicKey } : {}),
          ...(filled.clientId ? { clientId: filled.clientId } : {}),
          ...(filled.clientSecret ? { clientSecret: filled.clientSecret } : {}),
        })
        onMpCredentialsSaved(creds)
        setDraft({ publicKey: '', accessToken: '', clientId: '', clientSecret: '' })
        setShowField(null)
        toast({
          title: 'Credencial do Mercado Pago salva',
          description: creds.validated
            ? 'A credencial foi validada junto ao Mercado Pago e os pagamentos reais estão ativos.'
            : creds.warning || 'A credencial foi salva. Use "Testar conexão" para validar.',
        })
      } else {
        toast({
          title: 'Mercado Pago salvo',
          description: 'A ativação do meio foi gravada na loja.',
        })
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar o Mercado Pago',
        description: errorMessage(error),
      })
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

  return (
    <CardShell
      icon={<CreditCard className="h-4 w-4" />}
      title="Mercado Pago"
      description="Pix e cartão via Checkout Pro do Mercado Pago."
      status={
        <StatusPill tone={enabled ? 'ok' : 'off'}>{enabled ? 'Ativo' : 'Inativo'}</StatusPill>
      }
      credential={
        <StatusPill tone={configured ? 'ok' : 'warn'}>
          {configured ? 'Credencial salva' : 'Sem credencial'}
        </StatusPill>
      }
    >
      <div className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
        <span>
          <span className="block text-sm font-semibold">Ativar Mercado Pago no checkout</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Sem credencial salva, o checkout cairá em modo demonstração.
          </span>
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => onPatch({ payment_mercadopago_enabled: checked })}
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(
          [
            {
              key: 'publicKey',
              label: 'Public Key',
              placeholder: 'APP_USR-...',
              hint: 'Chave pública da sua aplicação (começa com APP_USR- ou TEST-).',
              savedMask: mpCredentials?.maskedPublicKey ?? '',
            },
            {
              key: 'accessToken',
              label: 'Access Token',
              placeholder: 'APP_USR-...',
              hint: 'Token privado de produção — usado para gerar as cobranças de Pix e cartão.',
              savedMask: mpCredentials?.maskedToken ?? '',
            },
            {
              key: 'clientId',
              label: 'Client ID',
              placeholder: '1234567890123456',
              hint: 'Identificador da sua aplicação OAuth no Mercado Pago.',
              savedMask: mpCredentials?.maskedClientId ?? '',
            },
            {
              key: 'clientSecret',
              label: 'Client Secret',
              placeholder: '••••••••',
              hint: 'Segredo OAuth da sua aplicação — mantido apenas no servidor.',
              savedMask: mpCredentials?.maskedClientSecret ?? '',
            },
          ] as const
        ).map((item) => {
          const visible = showField === item.key
          return (
            <div key={item.key} className="space-y-2">
              <Label>{item.label}</Label>
              <div className="relative">
                <Input
                  type={visible ? 'text' : 'password'}
                  value={draft[item.key]}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, [item.key]: event.target.value }))
                  }
                  placeholder={item.savedMask || item.placeholder}
                  autoComplete="off"
                  className="pr-10"
                />
                <button
                  onClick={() => setShowField(visible ? null : item.key)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  type="button"
                  aria-label={visible ? 'Ocultar valor' : 'Mostrar valor'}
                >
                  {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                {item.savedMask
                  ? `Salvo (${item.savedMask}). Cole um novo apenas para substituir.`
                  : item.hint}
              </p>
            </div>
          )
        })}
      </div>
      {enabled && !configured && (
        <WarningAlert message="Mercado Pago está ativo, mas sem credencial salva — o checkout cairá em modo demonstração." />
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={saving}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Mercado Pago'}
        </Button>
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
          As credenciais ficam em campos ocultos no banco, gravados apenas por rotas server-side. O
          Access Token é validado junto ao Mercado Pago no momento de salvar e nenhum valor é
          exibido por completo na interface — só a máscara com o final da chave.
        </AlertDescription>
      </Alert>
    </CardShell>
  )
}

// ── Card 3: InfinitePay ──────────────────────────────────────────────────────
function InfinitePayCard({
  settings,
  ipInfo,
  onPatch,
  onIpCredentialsSaved,
}: Pick<PaymentCardsProps, 'settings' | 'ipInfo' | 'onPatch' | 'onIpCredentialsSaved'>) {
  const { toast } = useToast()
  const configured = ipInfo?.configured ?? false
  const [draft, setDraft] = useState({ apiKey: '', handle: '' })
  const [showField, setShowField] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const enabled = settings.payment_infinitepay_enabled

  const save = async () => {
    setSaving(true)
    try {
      const config = await paymentMethodsService.save({ infinitepayEnabled: enabled })
      onPatch({ payment_infinitepay_enabled: config.infinitepay.enabled })
      const filled = { apiKey: draft.apiKey.trim(), handle: draft.handle.trim() }
      if (filled.apiKey || filled.handle) {
        const ipCreds = await infinitePayService.save({
          ...(filled.apiKey ? { apiKey: filled.apiKey } : {}),
          ...(filled.handle ? { handle: filled.handle } : {}),
        })
        onIpCredentialsSaved(ipCreds)
        setDraft({ apiKey: '', handle: '' })
        setShowField(null)
        toast({
          title: 'Credencial da InfinitePay salva',
          description: ipCreds.configured
            ? 'A opção InfinitePay já está disponível no checkout da loja.'
            : 'Salva, mas a API Key ainda não está configurada no servidor.',
        })
      } else {
        toast({
          title: 'InfinitePay salva',
          description: 'A ativação do meio foi gravada na loja.',
        })
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar a InfinitePay',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <CardShell
      icon={<Wallet className="h-4 w-4" />}
      title="InfinitePay"
      description="Pix e cartão via checkout integrado da InfinitePay; o webhook aprova o pedido, credita o cashback e esvazia o carrinho automaticamente."
      status={
        <StatusPill tone={enabled ? 'ok' : 'off'}>{enabled ? 'Ativo' : 'Inativo'}</StatusPill>
      }
      credential={
        <StatusPill tone={configured ? 'ok' : 'warn'}>
          {configured ? 'Credencial salva' : 'Aguardando API Key'}
        </StatusPill>
      }
    >
      <div className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
        <span>
          <span className="block text-sm font-semibold">Ativar InfinitePay no checkout</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Sem a API Key, a opção InfinitePay não aparece no checkout da loja.
          </span>
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => onPatch({ payment_infinitepay_enabled: checked })}
        />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {(
          [
            {
              key: 'apiKey',
              label: 'API Key (InfinitePay)',
              placeholder: 'sk_...',
              hint: 'Chave secreta da sua conta InfinitePay (Dashboard → API) ou env INFINITEPAY_API_KEY.',
              savedMask: ipInfo?.maskedApiKey || '',
            },
            {
              key: 'handle',
              label: 'InfiniteTag (handle)',
              placeholder: 'sualoja',
              hint: 'Sua InfiniteTag — o identificador da loja na InfinitePay.',
              savedMask: ipInfo?.handle || '',
            },
          ] as const
        ).map((item) => {
          const visible = showField === item.key
          return (
            <div key={item.key} className="space-y-2">
              <Label>{item.label}</Label>
              <div className="relative">
                <Input
                  type={visible ? 'text' : 'password'}
                  value={draft[item.key]}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, [item.key]: event.target.value }))
                  }
                  placeholder={item.savedMask || item.placeholder}
                  autoComplete="off"
                  className="pr-10"
                />
                <button
                  onClick={() => setShowField(visible ? null : item.key)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  type="button"
                  aria-label={visible ? 'Ocultar valor' : 'Mostrar valor'}
                >
                  {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                {item.savedMask
                  ? `Salvo (${item.savedMask}). Cole um novo apenas para substituir.`
                  : item.hint}
              </p>
            </div>
          )
        })}
      </div>
      {enabled && !configured && (
        <WarningAlert message="InfinitePay está ativa, mas a API Key não está configurada." />
      )}
      <div className="mt-5">
        <Button type="button" onClick={save} disabled={saving}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar InfinitePay'}
        </Button>
      </div>
      {configured && ipInfo && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {ipInfo.source === 'env'
            ? 'Credencial vinda do servidor (env) — os valores salvos no painel têm prioridade.'
            : `Clientes podem pagar por Pix ou cartão pela InfinitePay${ipInfo.handle ? ` (handle: ${ipInfo.handle})` : ''}.`}
        </p>
      )}
    </CardShell>
  )
}

export function PaymentMethodCards(props: PaymentCardsProps) {
  return (
    <div className="space-y-6">
      <PixCard settings={props.settings} onPatch={props.onPatch} />
      <MercadoPagoCard
        settings={props.settings}
        mpCredentials={props.mpCredentials}
        onPatch={props.onPatch}
        onMpCredentialsSaved={props.onMpCredentialsSaved}
      />
      <InfinitePayCard
        settings={props.settings}
        ipInfo={props.ipInfo}
        onPatch={props.onPatch}
        onIpCredentialsSaved={props.onIpCredentialsSaved}
      />
    </div>
  )
}
