import pb from '@/lib/pocketbase/client'

// URL pública de uma foto enviada ao campo file `photos` do produto (padrão
// PocketBase files — o SDK não devolve collectionId, então usamos o nome).
// Vive em módulo próprio para types.ts poder usá-la sem importar services/
// store.ts (que importaria types.ts de volta — ciclo de módulos).
export const productFileUrl = (recordId: string, filename: string) => {
  const url = pb.buildURL(`/api/files/products/${recordId}/${filename}`)
  // O campo url do PocketBase (products.image_url) exige URL absoluta: quando
  // o base do cliente é relativo (VITE_POCKETBASE_URL vazio), o buildURL
  // devolve um caminho "/api/files/..." e o save falha com
  // "Must be a valid url." — completa com a origem da página nesses casos.
  if (!/^https?:\/\//i.test(url) && typeof window !== 'undefined') {
    try {
      return new URL(url, window.location.origin).toString()
    } catch {
      return url
    }
  }
  return url
}

// Lista de nomes de arquivos de um campo file/array do PocketBase (photos,
// images json etc.): aceita string ("a,b") ou array, sempre devolvendo nomes.
export const fileNamesOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter(Boolean).map(String)
  if (typeof value === 'string' && value.trim() !== '') {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
  }
  return []
}
