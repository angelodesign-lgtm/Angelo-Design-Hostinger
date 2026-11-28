import { supabase } from '@/lib/supabase/client'
import { mediaFileUrl, removeMediaFile, uploadMediaFile } from '@/lib/supabase/media'
import type { PortfolioItem } from '@/lib/types'

const throwError = (error: { message?: string } | null) => {
  if (error) throw new Error(error.message || 'Erro ao acessar o Supabase.')
}
const mapPortfolioRow = (row: any): PortfolioItem => ({
  ...row,
  image: row.image ?? '',
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
})

export const portfolioService = {
  list: async (): Promise<PortfolioItem[]> => {
    const { data, error } = await supabase.from('portfolio_items').select('*')
      .order('sort', { ascending: true }).order('created_at', { ascending: true })
    throwError(error)
    return (data ?? []).map(mapPortfolioRow)
  },
  listActive: async (): Promise<PortfolioItem[]> => {
    const { data, error } = await supabase.from('portfolio_items').select('*')
      .eq('active', true).order('sort', { ascending: true }).order('created_at', { ascending: true })
    throwError(error)
    return (data ?? []).map(mapPortfolioRow)
  },
  create: async (data: Partial<PortfolioItem>, image?: File | null): Promise<PortfolioItem> => {
    if (!image) throw new Error('Escolha uma imagem para o trabalho.')
    const id = crypto.randomUUID()
    const uploadedPath = await uploadMediaFile('portfolio', id, image)
    const payload = {
      id, image: uploadedPath, title: data.title ?? '', description: data.description ?? '',
      category: data.category ?? '', sort: Number(data.sort ?? 0), active: data.active ?? true,
    }
    const { data: inserted, error } = await supabase.from('portfolio_items').insert(payload).select('*').single()
    if (error) {
      await removeMediaFile(uploadedPath).catch(() => undefined)
      throwError(error)
    }
    return mapPortfolioRow(inserted)
  },
  update: async (id: string, data: Partial<PortfolioItem>, image?: File | null): Promise<PortfolioItem> => {
    const { data: current, error: readError } = await supabase.from('portfolio_items').select('*').eq('id', id).single()
    throwError(readError)
    const uploadedPath = image ? await uploadMediaFile('portfolio', id, image) : ''
    const payload: Record<string, unknown> = {
      title: data.title ?? current.title ?? '', description: data.description ?? current.description ?? '',
      category: data.category ?? current.category ?? '', sort: data.sort ?? current.sort ?? 0,
      active: data.active ?? current.active ?? true, updated_at: new Date().toISOString(),
    }
    if (uploadedPath) payload.image = uploadedPath
    const { data: saved, error } = await supabase.from('portfolio_items').update(payload).eq('id', id).select('*').single()
    if (error) {
      if (uploadedPath) await removeMediaFile(uploadedPath).catch(() => undefined)
      throwError(error)
    }
    if (uploadedPath && current.image) await removeMediaFile(current.image).catch((e) => console.warn('Falha ao limpar imagem anterior:', e))
    return mapPortfolioRow(saved)
  },
  move: async (id: string, direction: 'up' | 'down'): Promise<void> => {
    const records = await portfolioService.list()
    const index = records.findIndex((item) => item.id === id)
    const target = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || target < 0 || target >= records.length) return
    const reordered = [...records]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    for (const [position, item] of reordered.entries()) {
      const { error } = await supabase.from('portfolio_items')
        .update({ sort: position + 1, updated_at: new Date().toISOString() }).eq('id', item.id)
      throwError(error)
    }
  },
  remove: async (id: string): Promise<void> => {
    const { data: current, error: readError } = await supabase.from('portfolio_items').select('image').eq('id', id).single()
    throwError(readError)
    const { error } = await supabase.from('portfolio_items').delete().eq('id', id)
    throwError(error)
    if (current?.image) await removeMediaFile(current.image).catch((e) => console.warn('Falha ao limpar imagem do portfólio:', e))
  },
  imageUrl: (item: Pick<PortfolioItem, 'id' | 'image'>) => mediaFileUrl(item.image, 'portfolio', item.id),
}
