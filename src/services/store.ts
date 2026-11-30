import pb from '@/lib/pocketbase/client'
import { supabase } from '@/lib/supabase/client'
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
  CheckoutShippingPayload,
  ShippingMethod,
  ShippingOptionsConfig,
  ShippingQuoteResult,
  ShippingQuotesListResult,
  ShippingZone,
  StoreSettings,
  UserProfile,
} from '@/lib/types'

// productFileUrl mudou para src/lib/productFileUrl.ts (types.ts também usa —
// evita ciclo de módulos); reexportado aqui para os importadores antigos.
import { productFileUrl } from '@/lib/productFileUrl'
import { mediaFileUrl, removeMediaFile, uploadMediaFile } from '@/lib/supabase/media'
export { productFileUrl }

// Produtos e categorias migrados para o Supabase.
// O restante dos serviços deste arquivo continua temporariamente no PocketBase.
const mapProductRow = (row: any): Product => ({
  ...row,
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
  photos: Array.isArray(row.photos) ? row.photos : [],
  images: Array.isArray(row.images) ? row.images : [],
})

const mapCategoryRow = (row: any): ProductCategory => ({
  ...row,
  parent: row.parent ?? '',
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
})

const throwSupabaseError = (error: { message?: string } | null) => {
  if (error) throw new Error(error.message || 'Erro ao acessar o Supabase.')
}

const productStorage = supabase.storage.from('angelo-assets')

const safeFileExtension = (file: File) => {
  const fromName = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (fromName && fromName.length <= 8) return fromName
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  return 'jpg'
}

export const productsService = {
  list: async (): Promise<Product[]> => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('featured', { ascending: false })
      .order('name', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map(mapProductRow)
  },

  getById: async (id: string): Promise<Product> => {
    const { data, error } = await supabase.from('products').select('*').eq('id', id).single()
    throwSupabaseError(error)
    return mapProductRow(data)
  },

  getBySlugOrId: async (slugOrId: string): Promise<Product | null> => {
    const value = slugOrId.trim()
    if (!value) return null
    const bySlug = await supabase.from('products').select('*').eq('slug', value).maybeSingle()
    if (bySlug.error) throw new Error(bySlug.error.message)
    if (bySlug.data) return mapProductRow(bySlug.data)

    // O ID do Supabase é UUID. Evita disparar consulta inválida para slugs.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      return null
    }
    const byId = await supabase.from('products').select('*').eq('id', value).maybeSingle()
    if (byId.error) throw new Error(byId.error.message)
    return byId.data ? mapProductRow(byId.data) : null
  },

  create: async (data: Partial<Product>): Promise<Product> => {
    const { created, updated, ...payload } = data
    const { data: row, error } = await supabase
      .from('products')
      .insert(payload)
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapProductRow(row)
  },

  update: async (id: string, data: Partial<Product>): Promise<Product> => {
    const { created, updated, ...payload } = data
    const { data: row, error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapProductRow(row)
  },

  // Cria/atualiza o registro e armazena as imagens no bucket público angelo-assets.
  // `photos` e `images` guardam os caminhos no Storage; a primeira foto é a principal.
  saveWithPhotos: async (
    id: string | null,
    data: Record<string, unknown>,
    newPhotos: File[],
    photosToKeep: string[],
  ): Promise<Product> => {
    const { id: _id, images: requestedImages, photos: _photos, created: _created, updated: _updated, created_at: _createdAt, updated_at: _updatedAt, ...raw } = data
    const payload: Record<string, unknown> = { ...raw }
    const existing = id ? await productsService.getById(id) : null
    let productId = id
    let createdHere = false

    if (!productId) {
      const { data: inserted, error } = await supabase
        .from('products')
        .insert(payload)
        .select('id')
        .single()
      throwSupabaseError(error)
      productId = inserted.id
      createdHere = true
    }

    const uploadedPaths: string[] = []
    try {
      for (const file of newPhotos) {
        const path = `products/${productId}/${crypto.randomUUID()}.${safeFileExtension(file)}`
        const { error } = await productStorage.upload(path, file, {
          cacheControl: '31536000',
          contentType: file.type || 'image/jpeg',
          upsert: false,
        })
        throwSupabaseError(error)
        uploadedPaths.push(path)
      }

      const keptPaths = photosToKeep.filter((path) => typeof path === 'string' && path.trim())
      // `requestedImages` mantém a ordem visual do formulário, inclusive quando
      // fotos novas e já salvas estão intercaladas.
      const requestedOrder = Array.isArray(requestedImages)
        ? requestedImages.map(String)
        : [...keptPaths]
      const newLabels = requestedOrder.filter((name) => !keptPaths.includes(name))
      const uploadedByLabel = new Map<string, string>()
      newLabels.forEach((label, index) => {
        if (uploadedPaths[index]) uploadedByLabel.set(label, uploadedPaths[index])
      })
      const orderedPaths = requestedOrder
        .map((name) => (keptPaths.includes(name) ? name : uploadedByLabel.get(name)))
        .filter((path): path is string => Boolean(path))
      const imageUrls = orderedPaths.map((path) =>
        productStorage.getPublicUrl(path).data.publicUrl,
      )
      const { data: savedRow, error: saveError } = await supabase
        .from('products')
        .update({
          ...payload,
          photos: orderedPaths,
          images: orderedPaths,
          image_url: imageUrls[0] ?? (typeof payload.image_url === 'string' ? payload.image_url : null),
          updated_at: new Date().toISOString(),
        })
        .eq('id', productId)
        .select('*')
        .single()
      throwSupabaseError(saveError)

      const oldPaths = Array.isArray(existing?.photos)
        ? (existing!.photos as unknown[]).filter((p): p is string => typeof p === 'string' && p.startsWith('products/'))
        : []
      const removedPaths = oldPaths.filter((path) => !orderedPaths.includes(path))
      if (removedPaths.length) {
        const { error: removeError } = await productStorage.remove(removedPaths)
        // A falha de limpeza não invalida o produto já salvo; evita perder o registro.
        if (removeError) console.warn('Não foi possível remover fotos antigas do Storage:', removeError.message)
      }
      return mapProductRow(savedRow)
    } catch (error) {
      if (uploadedPaths.length) await productStorage.remove(uploadedPaths)
      if (createdHere && productId) {
        await supabase.from('products').delete().eq('id', productId)
      }
      throw error
    }
  },

  remove: async (id: string): Promise<void> => {
    const product = await productsService.getById(id)
    const paths = Array.isArray(product.photos)
      ? (product.photos as unknown[]).filter((p): p is string => typeof p === 'string' && p.startsWith('products/'))
      : []
    const { error } = await supabase.from('products').delete().eq('id', id)
    throwSupabaseError(error)
    if (paths.length) {
      const { error: storageError } = await productStorage.remove(paths)
      if (storageError) console.warn('Produto excluído, mas houve falha ao remover fotos:', storageError.message)
    }
  },
}

export const productCategoriesService = {
  list: async (): Promise<ProductCategory[]> => {
    const { data, error } = await supabase
      .from('product_categories')
      .select('*')
      .order('sort', { ascending: true })
      .order('name', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map(mapCategoryRow)
  },

  listActive: async (): Promise<ProductCategory[]> => {
    const { data, error } = await supabase
      .from('product_categories')
      .select('*')
      .eq('active', true)
      .order('sort', { ascending: true })
      .order('name', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map(mapCategoryRow)
  },

  create: async (data: Partial<ProductCategory>): Promise<ProductCategory> => {
    const { created, updated, ...payload } = data
    const { data: row, error } = await supabase
      .from('product_categories')
      .insert({ ...payload, parent: payload.parent || null })
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapCategoryRow(row)
  },

  update: async (id: string, data: Partial<ProductCategory>): Promise<ProductCategory> => {
    const { created, updated, ...payload } = data
    const { data: row, error } = await supabase
      .from('product_categories')
      .update({ ...payload, ...(payload.parent !== undefined ? { parent: payload.parent || null } : {}) })
      .eq('id', id)
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapCategoryRow(row)
  },

  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('product_categories').delete().eq('id', id)
    throwSupabaseError(error)
  },
}


const mapCartRow = (row: any): CartRecord => ({
  id: row.id,
  customer: row.customer_id ?? row.customer ?? '',
  items: Array.isArray(row.items) ? row.items : [],
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
})

export const cartService = {
  getCurrent: async (): Promise<CartRecord | null> => {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    throwSupabaseError(authError)

    if (!authData.user) return null

    const { data, error } = await supabase
      .from('carts')
      .select('*')
      .eq('customer_id', authData.user.id)
      .maybeSingle()

    throwSupabaseError(error)
    return data ? mapCartRow(data) : null
  },

  create: async (customer: string, items: CartRecord['items']): Promise<CartRecord> => {
    const { data, error } = await supabase
      .from('carts')
      .upsert(
        { customer_id: customer, items },
        { onConflict: 'customer_id' },
      )
      .select('*')
      .single()

    throwSupabaseError(error)
    return mapCartRow(data)
  },

  update: async (id: string, items: CartRecord['items']): Promise<CartRecord> => {
    const { data, error } = await supabase
      .from('carts')
      .update({ items, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single()

    throwSupabaseError(error)
    return mapCartRow(data)
  },

  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('carts').delete().eq('id', id)
    throwSupabaseError(error)
  },
}


const mapOrderRow = (row: any): Order => ({
  ...row,
  customer: row.customer_id ?? row.customer ?? '',
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
  items: Array.isArray(row.items) ? row.items : [],
})

const mapOrderPayload = (data: Partial<Order>): Record<string, unknown> => {
  const { customer, created, updated, ...payload } = data
  return {
    ...payload,
    ...(customer !== undefined ? { customer_id: customer } : {}),
    ...(created !== undefined ? { created_at: created } : {}),
    ...(updated !== undefined ? { updated_at: updated } : {}),
  }
}

export const ordersService = {
  // Pedidos não arquivados.
  list: async (): Promise<Order[]> => {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('archived', false)
      .order('created_at', { ascending: false })

    throwSupabaseError(error)
    return (data ?? []).map(mapOrderRow)
  },

  // Todos os pedidos visíveis ao usuário conforme as políticas RLS.
  listAll: async (): Promise<Order[]> => {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })

    throwSupabaseError(error)
    return (data ?? []).map(mapOrderRow)
  },

  // Pedidos arquivados.
  listArchived: async (): Promise<Order[]> => {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('archived', true)
      .order('created_at', { ascending: false })

    throwSupabaseError(error)
    return (data ?? []).map(mapOrderRow)
  },

  // Atualização administrativa do pedido.
  update: async (id: string, data: Partial<Order>): Promise<Order> => {
    const { data: row, error } = await supabase
      .from('orders')
      .update(mapOrderPayload(data))
      .eq('id', id)
      .select('*')
      .single()

    throwSupabaseError(error)
    return mapOrderRow(row)
  },

  // Arquivar ou desarquivar sem alterar status ou informações financeiras.
  setArchived: async (id: string, archived: boolean): Promise<Order> => {
    const { data: row, error } = await supabase
      .from('orders')
      .update({ archived })
      .eq('id', id)
      .select('*')
      .single()

    throwSupabaseError(error)
    return mapOrderRow(row)
  },

  // A exclusão respeita as políticas RLS já existentes no Supabase.
  remove: async (id: string): Promise<void> => {
    const { error } = await supabase
      .from('orders')
      .delete()
      .eq('id', id)

    throwSupabaseError(error)
  },
}


export const couponsService = {
  list: () => pb.collection('coupons').getFullList<Coupon>({ sort: '-active,code' }),
  create: (data: Partial<Coupon>) => pb.collection('coupons').create<Coupon>(data),
  update: (id: string, data: Partial<Coupon>) => pb.collection('coupons').update<Coupon>(id, data),
  remove: (id: string) => pb.collection('coupons').delete(id),
}

const mapInventoryRow = (row: any): InventoryItem => ({
  ...row,
  supplier: row.supplier ?? '',
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
})

const mapPayableRow = (row: any): Payable => ({
  ...row,
  category: row.category ?? '',
  notes: row.notes ?? '',
  created: row.created_at ?? row.created ?? '',
  updated: row.updated_at ?? row.updated ?? '',
})

const mapCostCalculationRow = (row: any): CostCalculation => ({
  ...row,
  width: row.width ?? 0,
  height: row.height ?? 0,
  material_cost_sqm: row.material_cost_sqm ?? 0,
  finish_cost_unit: row.finish_cost_unit ?? 0,
  labor_cost: row.labor_cost ?? 0,
  waste_percent: row.waste_percent ?? 0,
  margin_percent: row.margin_percent ?? 0,
  total_cost: row.total_cost ?? 0,
  unit_cost: row.unit_cost ?? 0,
  suggested_price: row.suggested_price ?? 0,
  created: row.created_at ?? row.created ?? '',
})

const withoutTimestamps = <T extends { created?: string; updated?: string }>(data: T) => {
  const { created: _created, updated: _updated, ...payload } = data
  return payload
}

export const inventoryService = {
  list: async (): Promise<InventoryItem[]> => {
    const { data, error } = await supabase
      .from('inventory')
      .select('*')
      .order('name', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map(mapInventoryRow)
  },

  create: async (data: Partial<InventoryItem>): Promise<InventoryItem> => {
    const { data: row, error } = await supabase
      .from('inventory')
      .insert(withoutTimestamps(data))
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapInventoryRow(row)
  },

  update: async (id: string, data: Partial<InventoryItem>): Promise<InventoryItem> => {
    const { data: row, error } = await supabase
      .from('inventory')
      .update(withoutTimestamps(data))
      .eq('id', id)
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapInventoryRow(row)
  },

  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('inventory').delete().eq('id', id)
    throwSupabaseError(error)
  },
}

export const payablesService = {
  list: async (): Promise<Payable[]> => {
    const { data, error } = await supabase
      .from('payables')
      .select('*')
      .order('due_date', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map(mapPayableRow)
  },

  create: async (data: Partial<Payable>): Promise<Payable> => {
    const { data: row, error } = await supabase
      .from('payables')
      .insert(withoutTimestamps(data))
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapPayableRow(row)
  },

  update: async (id: string, data: Partial<Payable>): Promise<Payable> => {
    const { data: row, error } = await supabase
      .from('payables')
      .update(withoutTimestamps(data))
      .eq('id', id)
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapPayableRow(row)
  },

  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('payables').delete().eq('id', id)
    throwSupabaseError(error)
  },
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
  list: async (): Promise<CostCalculation[]> => {
    const { data, error } = await supabase
      .from('cost_calculations')
      .select('*')
      .order('created_at', { ascending: false })
    throwSupabaseError(error)
    return (data ?? []).map(mapCostCalculationRow)
  },

  create: async (data: Partial<CostCalculation>): Promise<CostCalculation> => {
    const { data: row, error } = await supabase
      .from('cost_calculations')
      .insert(withoutTimestamps(data))
      .select('*')
      .single()
    throwSupabaseError(error)
    return mapCostCalculationRow(row)
  },

  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('cost_calculations').delete().eq('id', id)
    throwSupabaseError(error)
  },
}

export const customersService = {
  list: () => pb.collection('users').getFullList<UserProfile>({ sort: 'name' }),
  update: (id: string, data: Partial<UserProfile>) =>
    pb.collection('users').update<UserProfile>(id, data),
}

export const heroSlidesService = {
  list: async (): Promise<HeroSlide[]> => {
    const { data, error } = await supabase.from('hero_slides').select('*')
      .order('sort', { ascending: true }).order('created_at', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map((row: any) => ({
      ...row, image: row.image ?? '', created: row.created_at ?? row.created ?? '',
      updated: row.updated_at ?? row.updated ?? '',
    }))
  },
  listActive: async (): Promise<HeroSlide[]> => {
    const { data, error } = await supabase.from('hero_slides').select('*').eq('active', true)
      .order('sort', { ascending: true }).order('created_at', { ascending: true })
    throwSupabaseError(error)
    return (data ?? []).map((row: any) => ({
      ...row, image: row.image ?? '', created: row.created_at ?? row.created ?? '',
      updated: row.updated_at ?? row.updated ?? '',
    }))
  },
  create: async (data: Partial<HeroSlide>, image?: File | null): Promise<HeroSlide> => {
    if (!image) throw new Error('Escolha uma imagem para o slide.')
    const id = crypto.randomUUID()
    const uploadedPath = await uploadMediaFile('hero-slides', id, image)
    const payload = { id, image: uploadedPath, title: data.title ?? '', subtitle: data.subtitle ?? '',
      sort: Number(data.sort ?? 0), active: data.active ?? true }
    const { data: inserted, error } = await supabase.from('hero_slides').insert(payload).select('*').single()
    if (error) {
      await removeMediaFile(uploadedPath).catch(() => undefined)
      throwSupabaseError(error)
    }
    return { ...inserted, created: inserted.created_at ?? '', updated: inserted.updated_at ?? '' } as HeroSlide
  },
  update: async (id: string, data: Partial<HeroSlide>, image?: File | null): Promise<HeroSlide> => {
    const { data: current, error: readError } = await supabase.from('hero_slides').select('*').eq('id', id).single()
    throwSupabaseError(readError)
    const uploadedPath = image ? await uploadMediaFile('hero-slides', id, image) : ''
    const payload: Record<string, unknown> = {
      title: data.title ?? current.title ?? '', subtitle: data.subtitle ?? current.subtitle ?? '',
      sort: data.sort ?? current.sort ?? 0, active: data.active ?? current.active ?? true,
      updated_at: new Date().toISOString(),
    }
    if (uploadedPath) payload.image = uploadedPath
    const { data: saved, error } = await supabase.from('hero_slides').update(payload).eq('id', id).select('*').single()
    if (error) {
      if (uploadedPath) await removeMediaFile(uploadedPath).catch(() => undefined)
      throwSupabaseError(error)
    }
    if (uploadedPath && current.image) await removeMediaFile(current.image).catch((e) => console.warn('Falha ao limpar imagem anterior do slide:', e))
    return { ...saved, created: saved.created_at ?? '', updated: saved.updated_at ?? '' } as HeroSlide
  },
  move: async (id: string, direction: 'up' | 'down'): Promise<void> => {
    const records = await heroSlidesService.list()
    const index = records.findIndex((slide) => slide.id === id)
    const target = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || target < 0 || target >= records.length) return
    const reordered = [...records]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    for (const [position, slide] of reordered.entries()) {
      const { error } = await supabase.from('hero_slides')
        .update({ sort: position + 1, updated_at: new Date().toISOString() }).eq('id', slide.id)
      throwSupabaseError(error)
    }
  },
  remove: async (id: string): Promise<void> => {
    const { data: current, error: readError } = await supabase.from('hero_slides').select('image').eq('id', id).single()
    throwSupabaseError(readError)
    const { error } = await supabase.from('hero_slides').delete().eq('id', id)
    throwSupabaseError(error)
    if (current?.image) await removeMediaFile(current.image).catch((e) => console.warn('Falha ao limpar imagem do slide:', e))
  },
  imageUrl: (slide: Pick<HeroSlide, 'id' | 'image'>) => mediaFileUrl(slide.image, 'hero-slides', slide.id),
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
    shipping?: CheckoutShippingPayload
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

export const shippingService = {
  // Frete e entrega. settings.saveSettings grava os toggles das 3 opções, o
  // endereço de retirada e o preço da entrega local em store_settings (painel).
  // A rota pública GET /angelo/shipping (leitura pelo checkout) e a de cálculo
  // server-side ficam em angelo_shipping.pb.js — não duplicar aqui.
  saveSettings: (
    id: string,
    data: {
      shipping_pickup_enabled?: boolean
      shipping_melhor_envio_enabled?: boolean
      shipping_local_enabled?: boolean
      shipping_pickup_address?: string
      shipping_local_price?: number
      melhor_envio_token?: string
    },
  ) => pb.collection('store_settings').update<StoreSettings>(id, data),
  // Opções ATIVAS de frete (rota pública GET /angelo/shipping): o checkout usa
  // para exibir somente o que está ligado no painel.
  options: () => pb.send<ShippingOptionsConfig>('/backend/v1/angelo/shipping', { method: 'GET' }),
  // Cálculo server-side do frete para uma opção (fonte única de verdade —
  // os gateways recalculem de novo no POST do pedido).
  calculate: (data: {
    method: ShippingMethod
    cep?: string
    district?: string
    city?: string
    address?: string
    quoteId?: string
    subtotal: number
    products?: Array<{
      price: number
      quantity: number
      width?: number
      height?: number
    }>
  }) =>
    pb.send<ShippingQuoteResult>('/backend/v1/angelo/shipping/calculate', {
      method: 'POST',
      body: data,
    }),
  // Lista de cotações do Melhor Envio (rota POST /angelo/shipping/quote, em
  // angelo_checkout.pb.js): consulta a API server-side; sem token responde
  // { ok: false, configured: false, quotes: [], message }. Requer login.
  melhorEnvioQuotes: (data: {
    cep: string
    subtotal: number
    products?: Array<{
      price: number
      quantity: number
      width?: number
      height?: number
    }>
  }) =>
    pb.send<ShippingQuotesListResult>('/backend/v1/angelo/shipping/quote', {
      method: 'POST',
      body: data,
    }),
  // Regras de frete grátis por localidade (coleção shipping_zones): escrita
  // admin pela própria coleção; leitura pública pela API de records (regra
  // list pública da migração).
  zones: {
    list: () => pb.collection('shipping_zones').getFullList<ShippingZone>({ sort: 'created' }),
    create: (data: Partial<ShippingZone>) =>
      pb.collection('shipping_zones').create<ShippingZone>(data),
    update: (id: string, data: Partial<ShippingZone>) =>
      pb.collection('shipping_zones').update<ShippingZone>(id, data),
    remove: (id: string) => pb.collection('shipping_zones').delete(id),
  },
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
    shipping?: CheckoutShippingPayload
  }) => pb.send<CheckoutResult>('/backend/v1/angelo/checkout', { method: 'POST', body: data }),
}
