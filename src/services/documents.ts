import pb from '@/lib/pocketbase/client'
import type { Order } from '@/lib/types'

// Documentos gerados no painel (Ordem de Serviço, Recibo, Orçamento). Numeração
// sequencial por tipo: OS-0001, REC-0001, ORC-0001 — o número vem da contagem
// de registros já existentes do tipo + 1 (com fallback se duas abas criarem ao
// mesmo tempo, o índice único doc_type+doc_number rejeita e tentamos de novo).
export type DocType = 'ordem_servico' | 'recibo' | 'orcamento'

export interface DocumentItem {
  description: string
  quantity: number
  unit_price: number
  line_total: number
}

export interface StoreDocument {
  id: string
  doc_type: DocType
  doc_number: number
  order?: string
  customer_name: string
  customer_phone: string
  customer_email: string
  customer_address: string
  items: DocumentItem[]
  subtotal: number
  discount_amount: number
  total: number
  notes: string
  created: string
  updated: string
}

export const documentsService = {
  list: () => pb.collection('documents').getFullList<StoreDocument>({ sort: '-created' }),
  create: async (data: {
    doc_type: DocType
    order?: string
    customer_name: string
    customer_phone?: string
    customer_email?: string
    customer_address?: string
    items: DocumentItem[]
    subtotal: number
    discount_amount?: number
    total: number
    notes?: string
  }): Promise<StoreDocument> => {
    const prefix = data.doc_type === 'recibo' ? 'REC' : data.doc_type === 'orcamento' ? 'ORC' : 'OS'
    for (let attempt = 0; attempt < 3; attempt++) {
      const existing = await pb.collection('documents').getFullList<StoreDocument>({
        filter: pb.filter('doc_type = {:type}', { type: data.doc_type }),
      })
      const next = existing.reduce((max, doc) => Math.max(max, doc.doc_number), 0) + 1
      try {
        return await pb.collection('documents').create<StoreDocument>({
          ...data,
          doc_number: next,
        })
      } catch (error) {
        // Colisão de numeração (outra aba criou ao mesmo tempo): tenta de novo.
        const message = String(error ?? '')
        if (!message.includes('doc_number') || attempt === 2) throw error
      }
    }
    // Inalcançável (o loop lança antes), mas o TS exige um retorno.
    throw new Error('Não foi possível gerar o número do documento')
  },
  remove: (id: string) => pb.collection('documents').delete(id),
}

// Converte um pedido da loja nos dados iniciais de um documento (modo "a partir
// de um pedido existente"). Itens de metragem entram como quantidade 1 + preço
// unitário = total da linha (o documento é um resumo financeiro, não de
// produção); itens comuns mantêm quantidade e preço unitário.
export function documentFromOrder(order: Order): {
  order: string
  customer_name: string
  customer_phone: string
  customer_email: string
  customer_address: string
  items: DocumentItem[]
  subtotal: number
  discount_amount: number
  total: number
} {
  const items: DocumentItem[] = order.items.map((item) => {
    const metered = item.unit_type === 'metro' && (item.measurement ?? 0) > 0
    const lineTotal = metered
      ? Number((item.unit_price * (item.measurement ?? 0)).toFixed(2))
      : Number(item.line_total ?? 0)
    // Descrição inclui as opções escolhidas (com adicional, quando houver).
    const optionText = (item.options ?? [])
      .filter((option) => option.label && option.value)
      .map((option) =>
        option.price
          ? `${option.label}: ${option.value} (+R$ ${option.price})`
          : `${option.label}: ${option.value}`,
      )
      .join(', ')
    const description = metered
      ? `${item.name} — ${item.measurement} ${item.unit_label || 'm'}${optionText ? ` (${optionText})` : ''}`
          .replace(/\s+/g, ' ')
          .trim()
      : `${item.name}${optionText ? ` — ${optionText}` : ''}`
    return {
      description,
      quantity: metered ? 1 : item.quantity,
      unit_price: metered ? lineTotal / Math.max(1, item.quantity) : item.unit_price,
      line_total: Number((lineTotal * (metered ? 1 : item.quantity)).toFixed(2)),
    }
  })
  return {
    order: order.id,
    customer_name: order.customer_name || '',
    customer_phone: order.customer_phone || '',
    customer_email: order.customer_email || '',
    customer_address: '',
    items,
    subtotal: Number(order.subtotal ?? 0),
    discount_amount: Number(
      (Number(order.discount_amount ?? 0) + Number(order.cashback_used ?? 0)).toFixed(2),
    ),
    total: Number(order.total ?? 0),
  }
}
