import { supabase } from '@/lib/supabase/client'

// Fotos de produtos agora ficam no bucket público `angelo-assets` do Supabase.
// Os valores em `photos`/`images` são caminhos como products/<id>/<arquivo>.
export const productFileUrl = (_recordId: string, filename: string) => {
  const value = String(filename || '').trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value
  const path = value.startsWith('products/') ? value : `products/${_recordId}/${value}`
  return supabase.storage.from('angelo-assets').getPublicUrl(path).data.publicUrl
}

// Compatibilidade com o formato legado (string "a,b") e com arrays JSON.
export const fileNamesOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter(Boolean).map(String)
  if (typeof value === 'string' && value.trim() !== '') {
    return value.split(',').map((part) => part.trim()).filter(Boolean)
  }
  return []
}
