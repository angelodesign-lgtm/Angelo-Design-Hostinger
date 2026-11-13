import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import {
  Banknote,
  Building2,
  Check,
  Copy,
  FileType2,
  Link2,
  Mail,
  MessageCircle,
  Phone,
  QrCode as QrCodeIcon,
  Smartphone,
  Wifi,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ColorPicker } from '@/components/qr/ColorPicker'
import { BackToToolsButton } from '@/components/tools/BackToToolsButton'
import { DownloadButtons } from '@/components/qr/DownloadButtons'
import { PixFormFields } from '@/components/qr/PixFormFields'
import { buildPixPayload } from '@/lib/pixPayload'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

function triggerDownload(href: string, filename: string) {
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  if (href.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
}

type QrFormat = 'link' | 'texto' | 'whatsapp' | 'wifi' | 'email' | 'telefone' | 'vcard' | 'pix'

const FORMATS: { id: QrFormat; label: string; icon: typeof Link2; hint: string }[] = [
  {
    id: 'link',
    label: 'Link',
    icon: Link2,
    hint: 'Site, loja online ou qualquer endereço da web.',
  },
  {
    id: 'texto',
    label: 'Texto',
    icon: FileType2,
    hint: 'Uma mensagem, código de cupom ou anotação.',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    icon: MessageCircle,
    hint: 'Abre uma conversa com sua mensagem pronta.',
  },
  {
    id: 'pix',
    label: 'Pix',
    icon: Banknote,
    hint: 'Cole a chave Pix para receber pagamentos.',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: Wifi,
    hint: 'Conecta visitantes à sua rede sem senha escrita.',
  },
  {
    id: 'email',
    label: 'E-mail',
    icon: Mail,
    hint: 'Abre o app de e-mail com destinatário pronto.',
  },
  { id: 'telefone', label: 'Telefone', icon: Phone, hint: 'Inicia uma ligação para o número.' },
  {
    id: 'vcard',
    label: 'Contato',
    icon: Building2,
    hint: 'Cartão de contato salvo na agenda do celular.',
  },
]

const COMPANY_WHATSAPP = '64992642950'
const COLOR_SWATCHES = ['#000000', '#ee0d98', '#7c3aed', '#4943e1', '#ff6f3c', '#0ea5e9']
const BG_SWATCHES = ['#ffffff', '#fdf2f8', '#16092f', '#ecfdf5', '#fff7ed']
const SIZES = [256, 512, 1024]
const EC_LEVELS: { value: 'L' | 'M' | 'Q' | 'H'; label: string; hint: string }[] = [
  { value: 'L', label: 'Baixo (L)', hint: 'mais espaço para dados' },
  { value: 'M', label: 'Médio (M)', hint: 'equilíbrio recomendado' },
  { value: 'Q', label: 'Alto (Q)', hint: 'resiste a mais danos' },
  { value: 'H', label: 'Máximo (H)', hint: 'ideal para impressão' },
]

function toE164(digits: string) {
  const clean = digits.replace(/\D/g, '')
  if (!clean) return ''
  if (clean.startsWith('55')) return clean
  return `55${clean}`
}

function buildPayload(values: Record<string, string>, format: QrFormat): string {
  switch (format) {
    case 'link':
      return values.url.trim()
    case 'texto':
      return values.texto
    case 'whatsapp': {
      const phone = toE164(values.phone)
      const message = values.message.trim()
      return phone
        ? `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ''}`
        : ''
    }
    case 'wifi': {
      const ssid = values.ssid.trim()
      if (!ssid) return ''
      const passPart = values.security === 'nopass' ? '' : `,P:${values.password}`
      return `WIFI:T:${values.security};S:${ssid}${passPart};;`
    }
    case 'email': {
      const address = values.email.trim()
      if (!address) return ''
      const params: string[] = []
      if (values.subject.trim()) params.push(`subject=${encodeURIComponent(values.subject.trim())}`)
      if (values.body.trim()) params.push(`body=${encodeURIComponent(values.body.trim())}`)
      return `mailto:${address}${params.length ? `?${params.join('&')}` : ''}`
    }
    case 'telefone':
      return values.phone ? `tel:+${toE164(values.phone)}` : ''
    case 'pix':
      return buildPixPayload({
        key: values.pixKey ?? '',
        name: values.pixName ?? '',
        city: values.pixCity ?? '',
        amount: values.pixAmount,
        txid: values.pixTxid,
      })
    case 'vcard': {
      const name = values.vname.trim()
      if (!name) return ''
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`]
      if (values.vorg.trim()) lines.push(`ORG:${values.vorg.trim()}`)
      if (values.vtitle.trim()) lines.push(`TITLE:${values.vtitle.trim()}`)
      if (values.vphone.trim()) lines.push(`TEL;TYPE=CELL:${toE164(values.vphone)}`)
      if (values.vemail.trim()) lines.push(`EMAIL:${values.vemail.trim()}`)
      if (values.vurl.trim()) lines.push(`URL:${values.vurl.trim()}`)
      lines.push('END:VCARD')
      return lines.join('\n')
    }
  }
}
const INITIAL_VALUES: Record<QrFormat, Record<string, string>> = {
  link: { url: 'https://' },
  texto: { texto: '' },
  whatsapp: { phone: COMPANY_WHATSAPP, message: 'Olá! Vim pelo site da Angelo Design.' },
  wifi: { ssid: '', password: '', security: 'WPA' },
  email: { email: '', subject: '', body: '' },
  telefone: { phone: '' },
  pix: { pixKey: '', pixName: '', pixCity: '', pixAmount: '', pixTxid: '' },
  vcard: { vname: '', vorg: '', vtitle: '', vphone: '', vemail: '', vurl: '' },
}

export function QrCodeGenerator() {
  const [format, setFormat] = useState<QrFormat>('link')
  const [values, setValues] = useState<Record<string, string>>(INITIAL_VALUES.link)
  const [fgColor, setFgColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [ecLevel, setEcLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M')
  const [downloadSize, setDownloadSize] = useState(512)
  const [error, setError] = useState('')
  const [svgMarkup, setSvgMarkup] = useState('')
  const [copied, setCopied] = useState(false)
  const { toast } = useToast()

  const setField = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }))

  const payload = useMemo(() => buildPayload(values, format), [values, format])

  useEffect(() => {
    let cancelled = false
    if (!payload) {
      setSvgMarkup('')
      setError('')
      return
    }
    QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: ecLevel,
      color: { dark: fgColor, light: bgColor },
      margin: 2,
      width: 256,
    })
      .then((svg) => {
        if (!cancelled) {
          setSvgMarkup(svg)
          setError('')
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setSvgMarkup('')
          setError(e instanceof Error ? e.message : 'Não foi possível gerar o QR Code.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [payload, fgColor, bgColor, ecLevel])

  const currentFormat = FORMATS.find((f) => f.id === format)!

  const switchFormat = (next: QrFormat) => {
    setFormat(next)
    setValues(INITIAL_VALUES[next])
    setError('')
  }

  const download = async (kind: 'png' | 'svg') => {
    if (!payload) return
    try {
      if (kind === 'svg') {
        const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
        triggerDownload(URL.createObjectURL(blob), `qr-code-angelo-${format}.svg`)
        return
      }
      const dataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: ecLevel,
        color: { dark: fgColor, light: bgColor },
        margin: 2,
        width: downloadSize,
      })
      triggerDownload(dataUrl, `qr-code-angelo-${format}-${downloadSize}px.png`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o download.')
    }
  }

  const copyPix = async () => {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
      toast({
        title: 'Pix copiado!',
        description: 'Cole no app do banco para receber o pagamento.',
      })
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast({
        title: 'Não foi possível copiar',
        description: 'Selecione e copie o código mostrado no preview.',
        variant: 'destructive',
      })
    }
  }

  return (
    <section
      id="gerador-qr-code"
      className="relative overflow-hidden border-y border-border bg-[#16092f] py-20 text-white"
    >
      <div className="absolute inset-0 opacity-60 [background:radial-gradient(circle_at_15%_25%,rgba(238,13,152,.3),transparent_30%),radial-gradient(circle_at_85%_70%,rgba(73,67,225,.3),transparent_35%)]" />
      <div className="container-page relative">
        <div className="mb-6">
          <BackToToolsButton className="text-white/70 hover:bg-white/10 hover:text-white" />
        </div>
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-white/90">
            <QrCodeIcon className="h-4 w-4 text-[#ff8a3d]" />
            Ferramenta grátis
          </span>
          <h2 className="mt-5 font-display text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
            Gerador de <span className="text-gradient-bright">QR Code</span>
          </h2>
          <p className="mt-4 text-white/70">
            Crie QR Codes para site, WhatsApp, Wi-Fi, contato e muito mais — escolha o formato,
            preencha, personalize as cores e baixe em alta resolução.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          {/* Formato + campos + personalização */}
          <div className="rounded-[1.75rem] border border-white/12 bg-white/95 p-6 text-foreground shadow-2xl shadow-black/30 sm:p-8">
            <p className="text-sm font-semibold text-muted-foreground">1. Escolha o formato</p>
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
              {FORMATS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchFormat(id)}
                  aria-pressed={format === id}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-xl border-2 px-1 py-3 text-[11px] font-semibold transition',
                    format === id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-white text-muted-foreground hover:border-primary/40 hover:text-primary',
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{currentFormat.hint}</p>

            <div className="mt-6 space-y-4">
              <p className="text-sm font-semibold text-muted-foreground">2. Preencha os dados</p>
              {format === 'link' && (
                <div className="space-y-2">
                  <Label htmlFor="qr-url">Endereço (URL)</Label>
                  <Input
                    id="qr-url"
                    placeholder="https://seusite.com.br"
                    value={values.url}
                    onChange={(e) => setField('url', e.target.value)}
                  />
                </div>
              )}

              {format === 'texto' && (
                <div className="space-y-2">
                  <Label htmlFor="qr-texto">Texto</Label>
                  <Textarea
                    id="qr-texto"
                    rows={3}
                    placeholder="Digite o texto que aparecerá ao escanear..."
                    value={values.texto}
                    onChange={(e) => setField('texto', e.target.value)}
                  />
                </div>
              )}

              {format === 'whatsapp' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="qr-wa-phone">Número com DDD</Label>
                    <Input
                      id="qr-wa-phone"
                      inputMode="tel"
                      placeholder="64 9 9264-2950"
                      value={values.phone}
                      onChange={(e) => setField('phone', e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Preenchemos com o WhatsApp da Angelo Design como sugestão — troque se
                      precisar.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-wa-msg">Mensagem (opcional)</Label>
                    <Input
                      id="qr-wa-msg"
                      placeholder="Olá! Gostaria de um orçamento."
                      value={values.message}
                      onChange={(e) => setField('message', e.target.value)}
                    />
                  </div>
                </>
              )}

              {format === 'wifi' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="qr-wifi-ssid">Nome da rede (SSID)</Label>
                    <Input
                      id="qr-wifi-ssid"
                      value={values.ssid}
                      onChange={(e) => setField('ssid', e.target.value)}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="qr-wifi-pass">Senha</Label>
                      <Input
                        id="qr-wifi-pass"
                        value={values.password}
                        onChange={(e) => setField('password', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Segurança</Label>
                      <Select
                        value={values.security}
                        onValueChange={(v) => setField('security', v)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
                          <SelectItem value="WEP">WEP</SelectItem>
                          <SelectItem value="nopass">Rede aberta</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </>
              )}

              {format === 'email' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="qr-email">E-mail</Label>
                    <Input
                      id="qr-email"
                      type="email"
                      placeholder="contato@angelodesign.com.br"
                      value={values.email}
                      onChange={(e) => setField('email', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-email-subject">Assunto (opcional)</Label>
                    <Input
                      id="qr-email-subject"
                      value={values.subject}
                      onChange={(e) => setField('subject', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-email-body">Mensagem (opcional)</Label>
                    <Textarea
                      id="qr-email-body"
                      rows={2}
                      value={values.body}
                      onChange={(e) => setField('body', e.target.value)}
                    />
                  </div>
                </>
              )}

              {format === 'telefone' && (
                <div className="space-y-2">
                  <Label htmlFor="qr-tel">Número com DDD</Label>
                  <Input
                    id="qr-tel"
                    inputMode="tel"
                    placeholder="64 3333-0000"
                    value={values.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                  />
                </div>
              )}

              {format === 'pix' && <PixFormFields values={values} setField={setField} />}

              {format === 'vcard' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-name">Nome completo *</Label>
                    <Input
                      id="qr-v-name"
                      value={values.vname}
                      onChange={(e) => setField('vname', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-org">Empresa</Label>
                    <Input
                      id="qr-v-org"
                      value={values.vorg}
                      onChange={(e) => setField('vorg', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-title">Cargo</Label>
                    <Input
                      id="qr-v-title"
                      value={values.vtitle}
                      onChange={(e) => setField('vtitle', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-phone">Telefone</Label>
                    <Input
                      id="qr-v-phone"
                      inputMode="tel"
                      value={values.vphone}
                      onChange={(e) => setField('vphone', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-email">E-mail</Label>
                    <Input
                      id="qr-v-email"
                      type="email"
                      value={values.vemail}
                      onChange={(e) => setField('vemail', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="qr-v-url">Site</Label>
                    <Input
                      id="qr-v-url"
                      placeholder="https://"
                      value={values.vurl}
                      onChange={(e) => setField('vurl', e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-4 border-t border-border pt-6">
              <p className="text-sm font-semibold text-muted-foreground">3. Personalize</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorPicker
                  label="Cor do QR Code"
                  value={fgColor}
                  onChange={setFgColor}
                  swatches={COLOR_SWATCHES}
                />
                <ColorPicker
                  label="Cor de fundo"
                  value={bgColor}
                  onChange={setBgColor}
                  swatches={BG_SWATCHES}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Correção de erro</Label>
                  <Select
                    value={ecLevel}
                    onValueChange={(v) => setEcLevel(v as 'L' | 'M' | 'Q' | 'H')}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EC_LEVELS.map(({ value, label, hint }) => (
                        <SelectItem key={value} value={value}>
                          {label} — {hint}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tamanho do download</Label>
                  <Select
                    value={String(downloadSize)}
                    onValueChange={(v) => setDownloadSize(Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SIZES.map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size} × {size} px
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          {/* Preview + downloads */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-1 flex-col items-center justify-center rounded-[1.75rem] border border-white/12 bg-white p-8 text-foreground shadow-2xl shadow-black/30">
              {svgMarkup ? (
                <div
                  className="w-full max-w-[260px] [&>svg]:h-auto [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
              ) : (
                <div className="flex aspect-square w-full max-w-[260px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border p-6 text-center">
                  <QrCodeIcon className="h-10 w-10 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">
                    {error || 'Preencha os campos ao lado para ver o QR Code aqui.'}
                  </p>
                </div>
              )}
              {payload && (
                <p className="mt-4 max-w-full truncate rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {format === 'wifi' || format === 'vcard'
                    ? `${currentFormat.label} • ${payload.length} caracteres`
                    : payload}
                </p>
              )}
              {format === 'pix' && payload && (
                <div className="mt-4 w-full max-w-full space-y-1.5">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                    <span>
                      {values.pixAmount?.trim()
                        ? `Valor fixo: R$ ${Number(values.pixAmount.replace(',', '.')).toFixed(2).replace('.', ',')}`
                        : 'Sem valor fixo — o banco pergunta quanto pagar'}
                    </span>
                    <span className="hidden sm:inline">{payload.length} caracteres</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={copyPix}
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-green-600" /> Código copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" /> Copiar Pix copia e cola
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="rounded-[1.75rem] border border-white/12 bg-white/10 p-6 backdrop-blur">
              <DownloadButtons disabled={!payload || Boolean(error)} onDownload={download} />
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60">
                <span className="flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" /> Funciona em qualquer celular
                </span>
                <span className="flex items-center gap-1.5">
                  <QrCodeIcon className="h-3.5 w-3.5" /> Ideal para cartões e adesivos
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
