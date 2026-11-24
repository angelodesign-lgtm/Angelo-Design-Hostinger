import pb from '@/lib/pocketbase/client'
import type { PortfolioItem } from '@/lib/types'

// Itens do portfólio (fotos de trabalhos realizados). A página pública lista
// só os ativos; o painel lista todos. Imagens são arquivos do PocketBase: a URL
// pública vem de pb.files.getURL.
export const portfolioService = {
  list: () => pb.collection('portfolio_items').getFullList<PortfolioItem>({ sort: 'sort,created' }),
  listActive: () =>
    pb.collection('portfolio_items').getFullList<PortfolioItem>({
      sort: 'sort,created',
      filter: pb.filter('active = {:active}', { active: true }),
    }),
  create: (data: Partial<PortfolioItem>, image?: File | null) => {
    const form = new FormData()
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, String(value))
    })
    if (image) form.append('image', image)
    return pb.collection('portfolio_items').create<PortfolioItem>(form)
  },
  update: (id: string, data: Partial<PortfolioItem>, image?: File | null) => {
    const form = new FormData()
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, String(value))
    })
    if (image) form.append('image', image)
    return pb.collection('portfolio_items').update<PortfolioItem>(id, form)
  },
  move: async (id: string, direction: 'up' | 'down') => {
    const records = await pb.collection('portfolio_items').getFullList<PortfolioItem>({
      sort: 'sort,created',
    })
    const index = records.findIndex((item) => item.id === id)
    const swapWith = direction === 'up' ? index - 1 : index + 1
    if (index === -1 || swapWith < 0 || swapWith >= records.length) return
    // Regrava sort = posição + 1 para TODOS: sorts iguais não trocariam de lugar.
    const reordered = [...records]
    ;[reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]]
    const batch = pb.createBatch()
    reordered.forEach((item, position) => {
      batch.collection('portfolio_items').update(item.id, { sort: position + 1 })
    })
    await batch.send()
  },
  remove: (id: string) => pb.collection('portfolio_items').delete(id),
}
