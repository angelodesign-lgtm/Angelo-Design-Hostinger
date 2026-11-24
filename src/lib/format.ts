import type { OrderStatus, PaymentStatus, ShippingMethod } from './types'

export const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0))

// Quantidade em formato brasileiro: "2,5" em vez de "2.5". Sem casas decimais
// quando o valor é inteiro (3 -> "3").
export const qty = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(Number(value || 0))

export const date = (value: string | null | undefined, withTime = false) => {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(parsed)
}

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  demonstracao: 'Demonstração',
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
  reembolsado: 'Reembolsado',
  cancelado: 'Cancelado',
}

export const orderStatusLabel: Record<OrderStatus, string> = {
  novo: 'Novo',
  em_producao: 'Em produção',
  pronto: 'Pronto',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

// Cor do badge por TIPO de status de pagamento (área do cliente): pendente =
// âmbar, aprovado = verde, recusado/cancelado = vermelho, reembolsado = azul e
// demonstração = violeta. Mantido separado do statusClass para não mudar o
// painel do dono (reembolsado lá continua vermelho).
export const paymentStatusClass = (status: PaymentStatus | string) => {
  if (status === 'aprovado') return 'status-success'
  if (['recusado', 'cancelado'].includes(status)) return 'status-danger'
  if (status === 'reembolsado') return 'status-info'
  if (status === 'demonstracao') return 'status-demo'
  return 'status-warning'
}

export const statusClass = (status: string) => {
  if (['aprovado', 'concluido', 'pago', 'realizado'].includes(status)) return 'status-success'
  if (['recusado', 'cancelado', 'atrasado', 'reembolsado'].includes(status)) return 'status-danger'
  if (['novo', 'pronto'].includes(status)) return 'status-info'
  if (status === 'demonstracao') return 'status-demo'
  return 'status-warning'
}

export const errorMessage = (error: unknown, fallback = 'Não foi possível concluir a ação.') => {
  if (error && typeof error === 'object') {
    const response =
      'response' in error
        ? (
            error as {
              response?: { message?: string; data?: Record<string, { message?: string }> }
            }
          ).response
        : undefined
    if (response?.data) {
      if (response.data.email?.message) {
        const emailMsg = response.data.email.message.toLowerCase()
        if (
          emailMsg.includes('unique') ||
          emailMsg.includes('already exists') ||
          emailMsg.includes('exist')
        ) {
          return 'Este e-mail já está em uso por outra conta.'
        }
        return response.data.email.message
      }
      const first = Object.values(response.data).find((item) => item?.message)
      if (first?.message) return first.message
    }
    if (response?.message) {
      const msg = response.message.toLowerCase()
      if (msg.includes('email') && (msg.includes('unique') || msg.includes('exist'))) {
        return 'Este e-mail já está em uso por outra conta.'
      }
      return response.message
    }
    if ('message' in error && typeof (error as { message?: unknown }).message === 'string') {
      return (error as { message: string }).message
    }
  }
  return fallback
}

export const normalizeWhatsApp = (phone: string) => {
  const digits = phone.replace(/\D/g, '')
  return digits.startsWith('55') ? digits : `55${digits}`
}

// Rótulo curto da opção de entrega escolhida no pedido (painel e comprovantes).
export const shippingMethodLabel = (method: ShippingMethod | string | null | undefined) => {
  switch (method) {
    case 'pickup':
      return 'Retirada na loja'
    case 'local':
      return 'Entrega local'
    case 'melhor_envio':
      return 'Melhor Envio'
    default:
      return '—'
  }
}
