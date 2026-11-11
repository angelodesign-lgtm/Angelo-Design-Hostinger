import { buildPixPayload } from './pixPayload'

export type QrFormat =
  | 'link'
  | 'texto'
  | 'whatsapp'
  | 'pix'
  | 'wifi'
  | 'email'
  | 'telefone'
  | 'vcard'

export const QR_FORMATS: {
  id: QrFormat
  label: string
  icon: string
  hint: string
}[] = [
  {
    id: 'link',
    label: 'Link',
    icon: 'link',
    hint: 'Site, loja online ou qualquer endereço da web.',
  },
  {
    id: 'texto',
    label: 'Texto',
    icon: 'texto',
    hint: 'Uma mensagem, código de cupom ou anotação.',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    icon: 'whatsapp',
    hint: 'Abre uma conversa com sua mensagem pronta.',
  },
  {
    id: 'pix',
    label: 'Pix',
    icon: 'pix',
    hint: 'Cole a chave Pix para receber pagamentos.',
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: 'wifi',
    hint: 'Conecta visitantes à sua rede sem senha escrita.',
  },
  {
    id: 'email',
    label: 'E-mail',
    icon: 'email',
    hint: 'Abre o app de e-mail com destinatário pronto.',
  },
  {
    id: 'telefone',
    label: 'Telefone',
    icon: 'telefone',
    hint: 'Inicia uma ligação para o número.',
  },
  {
    id: 'vcard',
    label: 'Contato',
    icon: 'vcard',
    hint: 'Cartão de contato salvo na agenda do celular.',
  },
]

export const COMPANY_WHATSAPP = '64992642950'
export const BRAND_MAGENTA = '#ee0d98'

export const QR_COLOR_SWATCHES = [
  '#000000',
  BRAND_MAGENTA,
  '#7c3aed',
  '#4943e1',
  '#ff6f3c',
  '#0ea5e9',
]
export const QR_BG_SWATCHES = ['#ffffff', '#fdf2f8', '#16092f', '#ecfdf5', '#fff7ed']

export const QR_SIZES = [256, 512, 1024]
export const QR_EC_LEVELS: { value: 'L' | 'M' | 'Q' | 'H'; label: string; hint: string }[] = [
  { value: 'L', label: 'Baixo (L)', hint: 'Mais espaço para dados' },
  { value: 'M', label: 'Médio (M)', hint: 'Equilíbrio recomendado' },
  { value: 'Q', label: 'Alto (Q)', hint: 'Resiste a mais danos' },
  { value: 'H', label: 'Máximo (H)', hint: 'Ideal para estampar/imprimir' },
]

function onlyDigits(value: string) {
  return value.replace(/\D/g, '')
}

/** Normaliza telefone brasileiro para o padrão internacional (55 + DDD + número). */
function toE164(digits: string) {
  const clean = onlyDigits(digits)
  if (!clean) return ''
  if (clean.startsWith('55')) return clean
  return `55${clean}`
}

export function buildQrPayload(values: Record<string, string>, format: QrFormat): string {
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
    case 'pix':
      return buildPixPayload({
        key: values.pixKey ?? '',
        name: values.pixName ?? '',
        city: values.pixCity ?? '',
        amount: values.pixAmount,
        txid: values.pixTxid,
      })
    case 'wifi': {
      const ssid = values.ssid.trim()
      if (!ssid) return ''
      const security = values.security
      const passPart = security === 'nopass' ? '' : `,P:${values.password}`
      return `WIFI:T:${security};S:${ssid}${passPart};;`
    }
    case 'email': {
      const address = values.email.trim()
      if (!address) return ''
      const params: string[] = []
      const subject = values.subject.trim()
      const body = values.body.trim()
      if (subject) params.push(`subject=${encodeURIComponent(subject)}`)
      if (body) params.push(`body=${encodeURIComponent(body)}`)
      return `mailto:${address}${params.length ? `?${params.join('&')}` : ''}`
    }
    case 'telefone':
      return values.phone ? `tel:+${toE164(values.phone)}` : ''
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

export const QR_INITIAL_VALUES: Record<QrFormat, Record<string, string>> = {
  link: { url: 'https://' },
  texto: { texto: '' },
  whatsapp: { phone: COMPANY_WHATSAPP, message: 'Olá! Vim pelo site da Angelo Design.' },
  pix: { pixKey: '', pixName: '', pixCity: '', pixAmount: '', pixTxid: '' },
  wifi: { ssid: '', password: '', security: 'WPA' },
  email: { email: '', subject: '', body: '' },
  telefone: { phone: '' },
  vcard: { vname: '', vorg: '', vtitle: '', vphone: '', vemail: '', vurl: '' },
}
