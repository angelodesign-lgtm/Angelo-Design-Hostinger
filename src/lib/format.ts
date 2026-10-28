import type { OrderStatus, PaymentStatus } from './types'

export const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0))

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
      const first = Object.values(response.data).find((item) => item?.message)
      if (first?.message) return first.message
    }
    if (response?.message) return response.message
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
