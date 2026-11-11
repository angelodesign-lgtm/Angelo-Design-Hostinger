/**
 * Gerador de payload Pix "BR Code" (EMV) — Pix estático, copia e cola.
 * Implementado conforme o padrão EMV QRCPS-MPM do Banco Central do Brasil.
 */

/** CRC16-CCITT-FALSE (polinômio 0x1021, valor inicial 0xFFFF). */
export function crc16(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Remove acentos e mantém apenas caracteres permitidos no padrão BR Code. */
function sanitizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .,\-@_*#%&=+?/:;]/g, '')
    .trim()
}

/** Monta um campo EMV: ID (2) + tamanho (2) + valor. */
function emv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`
}

/** Normaliza a chave Pix para o formato esperado pelo BR Code. */
export function normalizePixKey(raw: string): string {
  const value = raw.trim()
  if (/^[\d.\-\s]+$/.test(value)) {
    // CPF (11) ou CNPJ (14): enviado como dígitos.
    const digits = value.replace(/\D/g, '')
    if (digits.length === 11 || digits.length === 14) return digits
    return ''
  }
  if (value.includes('@')) return value.toLowerCase()
  if (/\+?\d[\d\s().-]{7,}$/.test(value)) {
    // Telefone: precisa do padrão +55DDDNNNNNNNNN.
    const digits = value.replace(/\D/g, '')
    if (digits.length === 10 || digits.length === 11) {
      return `+55${digits}`
    }
    if (digits.length === 12 || digits.length === 13) {
      return `+${digits}`
    }
    return ''
  }
  // Chave aleatória (UUID): enviada minúscula, como nos exemplos do BACEN.
  if (/^[0-9a-fA-F-]{36}$/.test(value)) return value.toLowerCase()
  return value
}

const ALLOWED_TXID = /^[a-zA-Z0-9]{0,25}$/

/**
 * Monta o payload Pix copia e cola (EMV BR Code).
 * Retorna string vazia quando os dados mínimos (chave) não estão preenchidos.
 */
export function buildPixPayload(input: {
  key: string
  name: string
  city: string
  amount?: string
  txid?: string
}): string {
  const key = normalizePixKey(input.key)
  const name = sanitizeText(input.name).slice(0, 25)
  const city = sanitizeText(input.city).slice(0, 15)
  if (!key || !name || !city) return ''

  // Valor: se preenchido, formata com 2 casas decimais (padrão BR Code).
  let amount = ''
  const rawAmount = input.amount?.trim().replace(/\s/g, '').replace(',', '.')
  if (rawAmount) {
    const parsed = Number(rawAmount)
    if (Number.isFinite(parsed) && parsed > 0) {
      amount = parsed.toFixed(2)
    }
  }

  // TXID: alfanumérico, máx. 25 caracteres; vazio vira "***".
  let txid = (input.txid ?? '').trim().toUpperCase()
  if (!ALLOWED_TXID.test(txid)) txid = ''
  if (!txid) txid = '***'

  const merchantAccount = emv('00', 'br.gov.bcb.pix') + emv('01', key)

  const payloadParts = [
    emv('00', '01'), // Payload Format Indicator
    emv('01', '11'), // Point of Initiation Method: 11 = QR reutilizável (estático)
    emv('26', merchantAccount),
    emv('52', '0000'), // Merchant Category Code
    emv('53', '986'), // Moeda: Real brasileiro
    ...(amount ? [emv('54', amount)] : []),
    emv('58', 'BR'),
    emv('59', name),
    emv('60', city),
    emv('62', emv('05', txid)),
  ].join('')

  const withCrcId = `${payloadParts}6304`
  return `${withCrcId}${crc16(withCrcId)}`
}
