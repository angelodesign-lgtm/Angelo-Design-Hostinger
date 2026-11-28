
import { supabase } from '@/lib/supabase/client'
import type { Order } from '@/lib/types'

// Documentos gerados no painel:
// Ordem de Serviço, Recibo e Orçamento.
// A numeração é gerada com segurança pela função SQL create_document.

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

interface DatabaseDocument {
  id: string
  doc_type: DocType
  doc_number: number | string
  order: string | null
  customer_name: string
  customer_phone: string | null
  customer_email: string | null
  customer_address: string | null
  items: DocumentItem[]
  subtotal: number | string
  discount_amount: number | string
  total: number | string
  notes: string | null
  created_at: string
  updated_at: string
}

// Converte os campos do banco para o formato utilizado pelo frontend.
function mapDocument(row: DatabaseDocument): StoreDocument {
  return {
    id: row.id,
    doc_type: row.doc_type,
    doc_number: Number(row.doc_number),
    order: row.order || undefined,
    customer_name: row.customer_name || '',
    customer_phone: row.customer_phone || '',
    customer_email: row.customer_email || '',
    customer_address: row.customer_address || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discount_amount: Number(row.discount_amount ?? 0),
    total: Number(row.total ?? 0),
    notes: row.notes || '',
    created: row.created_at,
    updated: row.updated_at,
  }
}

export const documentsService = {
  // Lista os documentos cadastrados.
  list: async (): Promise<StoreDocument[]> => {
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error

    return (data || []).map((row) =>
      mapDocument(row as DatabaseDocument),
    )
  },

  // Cria o documento pela função SQL, que controla a numeração sequencial.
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
    const { data: result, error } = await supabase.rpc('create_document', {
      p_data: {
        doc_type: data.doc_type,
        order: data.order || null,
        customer_name: data.customer_name,
        customer_phone: data.customer_phone || null,
        customer_email: data.customer_email || null,
        customer_address: data.customer_address || null,
        items: data.items,
        subtotal: data.subtotal,
        discount_amount: data.discount_amount ?? 0,
        total: data.total,
        notes: data.notes || null,
      },
    })

    if (error) throw error

    const row = Array.isArray(result) ? result[0] : result

    if (!row) {
      throw new Error('O Supabase não retornou o documento criado.')
    }

    return mapDocument(row as DatabaseDocument)
  },

  // Exclui um documento pelo identificador.
  remove: async (id: string): Promise<void> => {
    const { error } = await supabase
      .from('documents')
      .delete()
      .eq('id', id)

    if (error) throw error
  },
}

// Converte um pedido da loja nos dados iniciais de um documento.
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
      unit_price: metered
        ? lineTotal / Math.max(1, item.quantity)
        : item.unit_price,
      line_total: Number(
        (lineTotal * (metered ? 1 : item.quantity)).toFixed(2),
      ),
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
      (
        Number(order.discount_amount ?? 0) +
        Number(order.cashback_used ?? 0)
      ).toFixed(2),
    ),
    total: Number(order.total ?? 0),
  }
}
