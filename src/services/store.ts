import pb from '@/lib/pocketbase/client'
import { setSiteLogoCache, storeSettingsFileUrl } from '@/services/siteLogo'
import type {
  CartRecord,
  ChosenVariantOption,
  CheckoutResult,
  HeroSlide,
  InfinitePayCredentials,
  MpCredentials,
  MpTestResult,
  CostCalculation,
  Coupon,
  CouponValidation,
  FinancialEntry,
  InventoryItem,
  Order,
  OrderItem,
  Payable,
  Product,
  ProductCategory,
  PaymentMethodsConfig,
  PublicStoreConfig,
  StoreSettings,
  UserProfile,
} from '@/lib/types'

// URL pública de uma foto enviada ao campo file `photos` do produto (padrão
// PocketBase files — o SDK não devolve collectionId, então usamos o nome).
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

export const productsService = {
  list: () => pb.collection('products').getFullList<Product>({ sort: '-featured,name' }),
  getById: (id: string) => pb.collection('products').getOne<Product>(id),
  getBySlugOrId: async (slugOrId: string): Promise<Product | null> => {
    const trimmed = slugOrId.trim()
    if (!trimmed) return null
    // Try by slug first
    try {
      const records = await pb.collection('products').getList<Product>(1, 1, {
        filter: pb.filter('slug = {:val}', { val: trimmed }),
      })
      if (records.items.length > 0) return records.items[0]
    } catch (_) {
      // fallback
    }
    // Try by id
    try {
      return await pb.collection('products').getOne<Product>(trimmed)
    } catch (_) {
      return null
    }
  },
  create: (data: Partial<Product>) => pb.collection('products').create<Product>(data),
  update: (id: string, data: Partial<Product>) =>
    pb.collection('products').update<Product>(id, data),
  // Salva o produto enviando fotos junto (FormData): `photos` recebe os
  // arquivos novos e `images` guarda as URLs na ordem escolhida, com a
  // principal primeiro. Fotos antigas (novas = []) são removidas do campo file.
  saveWithPhotos: async (
    id: string | null,
    data: Record<string, unknown>,
    newPhotos: File[],
    photosToKeep: string[],
  ) => {
    const form = new FormData()
    // images (JSON) e demais campos texto; images só entra quando definido.
    // image_url ('') é omitido: o campo url do PocketBase rejeita string vazia
    // ("Must be a valid url."). Omitir a chave preserva o valor antigo em
    // update — produtos antigos continuam com o fallback de imagem.
    // `photos` também sai do spread: é campo file e o formulário o espalha como
    // array ([] / nomes) — no FormData viraria um value part com o texto "[]",
    // que o PocketBase trata como "manter arquivo chamado []" e recusa o PATCH
    // ("Failed to update record").
    const { images, image_url, photos, ...rest } = data
    const imageUrl = typeof image_url === 'string' ? image_url.trim() : ''
    Object.entries(rest).forEach(([key, value]) => {
      if (value === undefined || value === null) return
      form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value))
    })
    if (imageUrl) form.append('image_url', imageUrl)
    if (Array.isArray(images)) {
      form.append('images', JSON.stringify(images))
    }
    if (newPhotos.length > 0) {
      // Arquivos novos primeiro; a lista de "arquivos a manter" (nomes de fotos
      // já salvas) preserva as antigas junto das novas. Nomes que ainda não
      // existem no storage (novas) NÃO entram na lista.
      newPhotos.forEach((file) => form.append('photos', file))
      photosToKeep.forEach((name) => form.append('photos', name))
    } else if (photosToKeep.length === 0) {
      // sem fotos novas e nenhuma para manter: limpa o campo de arquivos
      form.append('photos', '')
    } else {
      // só as fotos já salvas: lista de nomes a manter
      photosToKeep.forEach((name) => form.append('photos', name))
    }
    if (id) return pb.collection('products').update<Product>(id, form)
    return pb.collection('products').create<Product>(form)
  },
  remove: (id: string) => pb.collection('products').delete(id),
}

export const productCategoriesService = {
  // Categorias de produto cadastradas no painel. `listActive` é usado pela
  // loja pública (filtros); o painel lista todas.
  list: () =>
    pb.collection('product_categories').getFullList<ProductCategory>({ sort: 'sort,name' }),
  listActive: () =>
    pb.collection('product_categories').getFullList<ProductCategory>({
      sort: 'sort,name',
      filter: pb.filter('active = {:active}', { active: true }),
    }),
  create: (data: Partial<ProductCategory>) =>
    pb.collection('product_categories').create<ProductCategory>(data),
  update: (id: string, data: Partial<ProductCategory>) =>
    pb.collection('product_categories').update<ProductCategory>(id, data),
  remove: (id: string) => pb.collection('product_categories').delete(id),
}

export const cartService = {
  getCurrent: async () => {
    const records = await pb.collection('carts').getFullList<CartRecord>({ sort: '-updated' })
    return records[0] ?? null
  },
  create: (customer: string, items: CartRecord['items']) =>
    pb.collection('carts').create<CartRecord>({ customer, items }),
  update: (id: string, items: CartRecord['items']) =>
    pb.collection('carts').update<CartRecord>(id, { items }),
  remove: (id: string) => pb.collection('carts').delete(id),
}

export const ordersService = {
  list: () => pb.collection('orders').getFullList<Order>({ sort: '-created' }),
  update: (id: string, data: Partial<Order>) => pb.collection('orders').update<Order>(id, data),
  // Arquivar/desarquivar é só organização visual do painel: muda o campo
  // `archived`, nunca o status de pagamento/produção nem o financeiro.
  setArchived: (id: string, archived: boolean) =>
    pb.collection('orders').update<Order>(id, { archived }),
  remove: (id: string) => pb.collection('orders').delete(id),
}

export const couponsService = {
  list: () => pb.collection('coupons').getFullList<Coupon>({ sort: '-active,code' }),
  create: (data: Partial<Coupon>) => pb.collection('coupons').create<Coupon>(data),
  update: (id: string, data: Partial<Coupon>) => pb.collection('coupons').update<Coupon>(id, data),
  remove: (id: string) => pb.collection('coupons').delete(id),
}

export const inventoryService = {
  list: () => pb.collection('inventory').getFullList<InventoryItem>({ sort: 'name' }),
  create: (data: Partial<InventoryItem>) => pb.collection('inventory').create<InventoryItem>(data),
  update: (id: string, data: Partial<InventoryItem>) =>
    pb.collection('inventory').update<InventoryItem>(id, data),
  remove: (id: string) => pb.collection('inventory').delete(id),
}

export const payablesService = {
  list: () => pb.collection('payables').getFullList<Payable>({ sort: 'due_date' }),
  create: (data: Partial<Payable>) => pb.collection('payables').create<Payable>(data),
  update: (id: string, data: Partial<Payable>) =>
    pb.collection('payables').update<Payable>(id, data),
  remove: (id: string) => pb.collection('payables').delete(id),
}

export const financeService = {
  list: () =>
    pb.collection('financial_entries').getFullList<FinancialEntry>({ sort: '-entry_date' }),
  create: (data: Partial<FinancialEntry>) =>
    pb.collection('financial_entries').create<FinancialEntry>(data),
  update: (id: string, data: Partial<FinancialEntry>) =>
    pb.collection('financial_entries').update<FinancialEntry>(id, data),
  remove: (id: string) => pb.collection('financial_entries').delete(id),
}

export const costService = {
  list: () => pb.collection('cost_calculations').getFullList<CostCalculation>({ sort: '-created' }),
  create: (data: Partial<CostCalculation>) =>
    pb.collection('cost_calculations').create<CostCalculation>(data),
  remove: (id: string) => pb.collection('cost_calculations').delete(id),
}

export const customersService = {
  list: () => pb.collection('users').getFullList<UserProfile>({ sort: 'name' }),
  update: (id: string, data: Partial<UserProfile>) =>
    pb.collection('users').update<UserProfile>(id, data),
}

export const heroSlidesService = {
  // Slides do carrossel do hero da home. `activeOnly` é usado pela página
  // pública; o painel lista todos. Imagens são arquivos do PocketBase: a URL
  // pública do arquivo vem de pb.files.getURL.
  list: () => pb.collection('hero_slides').getFullList<HeroSlide>({ sort: 'sort,created' }),
  listActive: () =>
    pb.collection('hero_slides').getFullList<HeroSlide>({
      sort: 'sort,created',
      filter: pb.filter('active = {:active}', { active: true }),
    }),
  create: (data: Partial<HeroSlide>, image?: File | null) => {
    const form = new FormData()
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, String(value))
    })
    if (image) form.append('image', image)
    return pb.collection('hero_slides').create<HeroSlide>(form)
  },
  update: (id: string, data: Partial<HeroSlide>, image?: File | null) => {
    const form = new FormData()
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null) form.append(key, String(value))
    })
    if (image) form.append('image', image)
    return pb.collection('hero_slides').update<HeroSlide>(id, form)
  },
  move: async (id: string, direction: 'up' | 'down') => {
    const records = await pb.collection('hero_slides').getFullList<HeroSlide>({
      sort: 'sort,created',
    })
    const index = records.findIndex((slide) => slide.id === id)
    const swapWith = direction === 'up' ? index - 1 : index + 1
    if (index === -1 || swapWith < 0 || swapWith >= records.length) return
    // Troca os dois e regrava sort = posição + 1 para TODOS: dois slides com
    // sort igual (ou 0) não trocariam de lugar se só trocássemos os valores.
    const reordered = [...records]
    ;[reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]]
    const batch = pb.createBatch()
    reordered.forEach((slide, position) => {
      batch.collection('hero_slides').update(slide.id, { sort: position + 1 })
    })
    await batch.send()
  },
  remove: (id: string) => pb.collection('hero_slides').delete(id),
}

export const settingsService = {
  get: async () => {
    const records = await pb.collection('store_settings').getFullList<StoreSettings>()
    return records[0]
  },
  update: (id: string, data: Partial<StoreSettings>) =>
    pb.collection('store_settings').update<StoreSettings>(id, data),
  // Logomarca do site: upload (FormData com o file) e remoção (campo vazio).
  // A URL pública fica em settingsService.getLogoUrl().
  uploadLogo: (id: string, file: File) => {
    const form = new FormData()
    form.append('site_logo', file)
    return pb
      .collection('store_settings')
      .update<StoreSettings>(id, form)
      .then((updated) => {
        // O SDK pode não devolver collectionId — storeSettingsFileUrl faz o
        // fallback para o nome da coleção.
        setSiteLogoCache(storeSettingsFileUrl('', updated.id, updated.site_logo))
        return updated
      })
  },
  removeLogo: async (id: string) => {
    const form = new FormData()
    form.append('site_logo', '')
    const updated = await pb.collection('store_settings').update<StoreSettings>(id, form)
    setSiteLogoCache('')
    return updated
  },
  // URL pública da logo salva (padrão PocketBase files). Sem logo, ''.
  getLogoUrl: (settings: StoreSettings | null) =>
    settings && settings.site_logo ? storeSettingsFileUrl('', settings.id, settings.site_logo) : '',
  // Favicon do site: mesmo mecanismo da logo (upload FormData + remoção por
  // campo vazio). A URL pública fica em settingsService.getFaviconUrl().
  uploadFavicon: (id: string, file: File) => {
    const form = new FormData()
    form.append('site_favicon', file)
    return pb.collection('store_settings').update<StoreSettings>(id, form)
  },
  removeFavicon: async (id: string) => {
    const form = new FormData()
    form.append('site_favicon', '')
    return pb.collection('store_settings').update<StoreSettings>(id, form)
  },
  // URL pública do favicon salvo. Sem favicon, ''.
  getFaviconUrl: (settings: StoreSettings | null) =>
    settings && settings.site_favicon
      ? storeSettingsFileUrl('', settings.id, settings.site_favicon)
      : '',
}

export const credentialsService = {
  // As credenciais do Mercado Pago (access token, public key, client id e
  // client secret) são campos ocultos no banco: só rotas server-side podem
  // gravá-las. O PocketBase descarta silenciosamente esses campos em updates
  // vindos da API de records, então são salvos por aqui — e devolvidos sempre
  // mascarados, nunca completos.
  get: () => pb.send<MpCredentials>('/backend/v1/angelo/credentials', { method: 'GET' }),
  save: (data: {
    accessToken?: string
    publicKey?: string
    clientId?: string
    clientSecret?: string
  }) => pb.send<MpCredentials>('/backend/v1/angelo/credentials', { method: 'POST', body: data }),
  test: () => pb.send<MpTestResult>('/backend/v1/angelo/credentials/test', { method: 'POST' }),
}

export const infinitePayService = {
  // A API Key da InfinitePay é um campo oculto no banco (ou env no servidor):
  // só rotas server-side a leem e ela volta sempre mascarada.
  get: () =>
    pb.send<InfinitePayCredentials>('/backend/v1/angelo/infinitepay/credentials', {
      method: 'GET',
    }),
  save: (data: { apiKey?: string; handle?: string }) =>
    pb.send<InfinitePayCredentials>('/backend/v1/angelo/infinitepay/credentials', {
      method: 'POST',
      body: data,
    }),
  // Checkout pela InfinitePay: cria o pedido e o link de pagamento; o retorno
  // traz paymentUrl para o cliente concluir o pagamento no site da InfinitePay.
  // O servidor SEMPRE recalcula os preços (base + adicionais das opções) — os
  // valores enviados pelo cliente nunca são confiáveis.
  checkout: (data: {
    items: Array<{
      productId: string
      quantity: number
      measurement?: number
      width?: number
      height?: number
      options?: ChosenVariantOption[]
    }>
    couponCode?: string
    useCashback: boolean
    cashbackAmount?: number
    paymentMethod: 'infinitepay'
    customerName: string
    customerPhone: string
    notes?: string
  }) =>
    pb.send<CheckoutResult>('/backend/v1/angelo/infinitepay/checkout', {
      method: 'POST',
      body: data,
    }),
  // Fallback manual: consulta o status do pagamento na InfinitePay e, se já
  // estiver pago, aplica no pedido os mesmos efeitos do webhook (aprovar,
  // cashback, carrinho, estoque, financeiro).
  checkPayment: (data: { orderId: string; slug?: string; transactionNsu?: string }) =>
    pb.send<{ ok: boolean; message: string }>('/backend/v1/angelo/infinitepay/payment_check', {
      method: 'POST',
      body: data,
    }),
}

export const paymentMethodsService = {
  // Meios de pagamento e seus estados. GET é público (o checkout usa para
  // exibir só os meios ativos); POST é admin (painel salva toggles e o Pix
  // particular). Nada sensível volta por aqui — credenciais de gateway só
  // `configured`.
  get: () => pb.send<PaymentMethodsConfig>('/backend/v1/angelo/payment-methods', { method: 'GET' }),
  save: (data: {
    pixEnabled?: boolean
    mercadopagoEnabled?: boolean
    infinitepayEnabled?: boolean
    pixKey?: string
    pixReceiverName?: string
    pixCity?: string
  }) =>
    pb.send<PaymentMethodsConfig>('/backend/v1/angelo/payment-methods', {
      method: 'POST',
      body: data,
    }),
}

export const publicApi = {
  config: () => pb.send<PublicStoreConfig>('/backend/v1/angelo/config', { method: 'GET' }),
  validateCoupon: (code: string, subtotal: number) =>
    pb.send<CouponValidation>('/backend/v1/angelo/coupon', {
      method: 'POST',
      body: { code, subtotal },
    }),
  checkout: (data: {
    items: Array<{
      productId: string
      quantity: number
      measurement?: number
      width?: number
      height?: number
      options?: ChosenVariantOption[]
    }>
    couponCode?: string
    useCashback: boolean
    cashbackAmount?: number
    paymentMethod: 'pix' | 'card' | 'infinitepay'
    customerName: string
    customerPhone: string
    notes?: string
  }) => pb.send<CheckoutResult>('/backend/v1/angelo/checkout', { method: 'POST', body: data }),
}
