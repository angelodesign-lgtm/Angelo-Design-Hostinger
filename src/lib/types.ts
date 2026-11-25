import { fileNamesOf, productFileUrl } from '@/lib/productFileUrl'

export type UserRole = 'cliente' | 'admin'

export interface HeroSlide {
  id: string
  image: string
  title?: string
  subtitle?: string
  sort: number
  active: boolean
  created: string
  updated: string
}

// Trabalho realizado exibido no portfólio da home (gerenciado em /painel/portfolio).
export interface PortfolioItem {
  id: string
  image: string
  title?: string
  description?: string
  category?: string
  sort: number
  active: boolean
  created: string
  updated: string
}

export interface ProductCategory {
  id: string
  name: string
  // Nome da categoria-pai (subcategoria de 1 nível); vazio = principal.
  parent?: string
  active: boolean
  sort: number
  created: string
  updated: string
}

export interface Address {
  street?: string
  number?: string
  complement?: string
  district?: string
  city?: string
  state?: string
  zip?: string
}

export interface UserProfile {
  id: string
  email: string
  name: string
  phone: string
  role: UserRole
  cashback_balance: number
  address?: Address
  avatar?: string
  created: string
  updated: string
}

// Opção dentro de um tipo de variação personalizada: rótulo exibido na loja e
// preço (R$) da escolha — em produtos com variação precificada é ele que é
// cobrado, sem somar o base_price (0 quando sem adicional).
export interface ProductVariantOption {
  label: string
  price?: number
  // Marcado no painel ("Grátis"): a opção não custa nada — exibida como
  // "Grátis" (nunca R$ 0,00) e cobrada a R$ 0,00.
  free?: boolean
  unit_type?: ProductUnitType
  pricing_type?: ProductPricingType
  min_measurement?: number
}

// Tipo de variação personalizado do produto (ex.: Quantidade, Acabamento,
// Tamanho, Material, Cor) e a opção escolhida pelo cliente na loja.
export interface ProductVariantOptionType {
  label: string
  options: ProductVariantOption[]
  // Quando true, a loja exige ao menos uma opção deste tipo escolhida antes de
  // adicionar ao carrinho (validação no cliente; sem migrar dados).
  required?: boolean
  // 'single' (escolha única, padrão — inclui variações salvas sem o campo) ou
  // 'multiple' (o cliente marca várias opções desta variação).
  type?: ProductVariantOptionMode
}

export type ProductVariantOptionMode = 'single' | 'multiple'

// Aceita o formato legado (array de strings, v0.0.60) e normaliza para o atual
// com preço por opção — produtos salvos antes da feature continuam funcionando.
export function normalizeVariantOptions(value: unknown): ProductVariantOptionType[] {
  if (!Array.isArray(value)) return []
  return value.map((type) => {
    const raw = (type ?? {}) as {
      label?: unknown
      options?: unknown
      required?: unknown
      type?: unknown
    }
    const rawOptions = Array.isArray(raw.options) ? raw.options : []
    return {
      label: String(raw.label ?? ''),
      required: raw.required === true,
      type: raw.type === 'multiple' ? 'multiple' : 'single',
      options: rawOptions.map((option) => {
        if (typeof option === 'string') return { label: option, price: 0, free: false }
        const obj = (option ?? {}) as {
          label?: unknown
          price?: unknown
          free?: unknown
          unit_type?: unknown
          pricing_type?: unknown
          min_measurement?: unknown
        }
        return {
          label: String(obj.label ?? ''),
          price: Number(obj.price ?? 0) || 0,
          free: obj.free === true,
          unit_type:
            obj.unit_type === 'metro'
              ? 'metro'
              : obj.unit_type === 'unidade'
                ? 'unidade'
                : undefined,
          pricing_type:
            obj.pricing_type === 'metro_quadrado'
              ? 'metro_quadrado'
              : obj.pricing_type === 'metragem_linear'
                ? 'metragem_linear'
                : obj.pricing_type === 'unitario'
                  ? 'unitario'
                  : undefined,
          min_measurement: Number(obj.min_measurement ?? 0) || undefined,
        }
      }),
    }
  })
}

export interface ChosenVariantOption {
  label: string
  value: string
  price?: number
}

// Soma os preços das opções escolhidas na loja: para cada escolha, localiza a
// opção no cadastro do produto e soma seu price. Em produtos com variação
// precificada, é a variação escolhida que É o preço do item (o base_price não
// entra — ver chargeBasePrice). O valor do cliente é sempre revalidado no
// servidor contra esse mesmo cadastro.
export function sumOptionExtras(
  variantOptions: ProductVariantOptionType[] | undefined,
  chosen: ChosenVariantOption[] | undefined,
): number {
  const catalog = normalizeVariantOptions(variantOptions)
  if (catalog.length === 0) return 0
  let extras = 0
  for (const pick of chosen ?? []) {
    if (!pick?.label || !pick.value) continue
    const type = catalog.find(
      (item) => item.label.trim().toLowerCase() === pick.label.toLowerCase(),
    )
    if (!type) continue
    const option = type.options.find(
      (item) => item.label.trim().toLowerCase() === pick.value.toLowerCase(),
    )
    if (option && option.price) extras += Number(option.price)
  }
  return Math.round(extras * 100) / 100
}

// Alguma variação do produto tem preço > 0? Define a regra de preço do produto:
// com variação precificada, o base_price é ignorado na exibição e na cobrança.
export function hasPricedVariantOption(product: {
  base_price?: number
  variant_options?: ProductVariantOptionType[] | unknown
}): boolean {
  return normalizeVariantOptions(product?.variant_options).some((type) =>
    type.options.some((option) => (Number(option.price ?? 0) || 0) > 0),
  )
}

// Alguma opção do produto está marcada como Grátis? Quando sim, o menor preço
// do produto é 0 — a exibição mostra "Grátis" (badge verde) em vez de R$ 0,00.
export function hasFreeVariantOption(product: {
  variant_options?: ProductVariantOptionType[] | unknown
}): boolean {
  return normalizeVariantOptions(product?.variant_options).some((type) =>
    type.options.some((option) => option.free === true),
  )
}

// Preço de partida da COBRANÇA do item (antes dos preços das opções escolhidas):
// se o produto tem QUALQUER variação com preço, cobra-se SOMENTE a variação +
// adicionais (base_price ignorado — produtos novos são gravados com base 0).
// Produto antigo sem nenhuma variação com preço continua cobrando o base_price.
export function chargeBasePrice(product: {
  base_price?: number
  variant_options?: ProductVariantOptionType[] | unknown
}): number {
  if (hasPricedVariantOption(product)) return 0
  return Number(product?.base_price ?? 0) || 0
}

// Menor preço exibido ao cliente (card da loja, home, página do produto e
// ordenação da loja): SOMENTE o menor preço entre as variações com preço > 0 —
// o base_price é ignorado por completo na exibição. Sem nenhuma variação com
// preço (produto antigo só com base), cai para o base_price (mesmo que 0 — não
// há o que mostrar). Nunca é soma de valores.
export function lowestDisplayPrice(product: {
  base_price?: number
  variant_options?: ProductVariantOptionType[] | unknown
}): number {
  // Opção Grátis é o menor preço possível (0): participa como tal.
  if (hasFreeVariantOption(product)) return 0
  const base = Number(product?.base_price ?? 0) || 0
  const prices: number[] = []
  for (const type of normalizeVariantOptions(product?.variant_options)) {
    for (const option of type.options) {
      const price = Number(option.price ?? 0) || 0
      if (price > 0) prices.push(price)
    }
  }
  if (prices.length === 0) return base
  return Math.round(Math.min(...prices) * 100) / 100
}

export type ProductUnitType = 'unidade' | 'metro'
export type ProductPricingType = 'unitario' | 'metragem_linear' | 'metro_quadrado'

// Fotos do produto (até 10): `photos` é o campo FILE real — os nomes que o
// PocketBase devolve nele são os arquivos que existem no storage, e é a fonte
// de verdade das fotos (card da loja, galeria e preview de compartilhamento).
// `images` é um campo json legado de nomes; só vale como fallback quando um
// nome tem correspondência em `photos`. Produtos antigos sem fotos continuam
// funcionando via image_url (último fallback).
export interface ProductPhotosSource {
  id: string
  photos?: unknown
  images?: unknown
  image_url?: string
}

// Lista normalizada de fotos do produto, em URLs prontas para <img>:
// 1. `photos` (campo file): cada nome vira URL /api/files/products/<id>/<nome>;
// 2. `images` (json legado): só usada se NENHUMA foto existir em `photos` e os
//    nomes dela tiverem correspondência (nunca monta URL de nome órfão —
//    era isso que dava 404 e galeria vazia);
// 3. `image_url` (legado): último fallback, para os produtos antigos.
export function normalizeProductImages(product: ProductPhotosSource | null | undefined): string[] {
  if (!product?.id) return []
  const storageNames = productPhotoNames(product)
  if (storageNames.length > 0) return storageNames.map((name) => productFileUrl(product.id, name))

  const jsonNames = productImageNames(product)
  const usable = jsonNames.filter((name) => !name.startsWith('http'))
  if (usable.length > 0) return usable.map((name) => productFileUrl(product.id, name))

  return product.image_url ? [product.image_url] : []
}

// Nomes das fotos gravadas no campo file `photos` — a fonte de verdade. Ordem:
// json `images` reordena os nomes quando TODOS existirem em `photos`
// (mantém a ordem escolhida no painel); nomes que não existem são ignorados.
export function productPhotoNames(product: Partial<ProductPhotosSource>): string[] {
  const stored = fileNamesOf(product.photos)
  if (stored.length === 0) return []
  const jsonNames = productImageNames(product)
  const ordered =
    jsonNames.length > 0 && jsonNames.every((name) => stored.includes(name))
      ? jsonNames.filter((name) => stored.includes(name))
      : []
  const extras = stored.filter((name) => !ordered.includes(name))
  return [...ordered, ...extras]
}

// Nomes gravados no json legado `images` (string "a,b" ou array).
export function productImageNames(product: Partial<ProductPhotosSource>): string[] {
  return fileNamesOf(product.images)
}

// Produto da loja. Fotos: `photos` (file) é a fonte de verdade; `images` (json)
// e `image_url` são legados (ver normalizeProductImages).
export interface Product {
  id: string
  name: string
  slug: string
  short_description: string
  description: string
  category: string
  image_url: string
  images?: unknown
  photos?: unknown
  base_price: number
  cost_price: number
  featured: boolean
  novelty: boolean
  active: boolean
  stock_quantity: number
  min_stock: number
  unlimited_stock: boolean
  variant_options?: ProductVariantOptionType[]
  unit: string
  unit_type?: ProductUnitType
  pricing_type?: ProductPricingType
  min_measurement?: number
  created: string
  updated: string
}

export interface CartItem {
  productId: string
  name: string
  slug: string
  imageUrl: string
  unitPrice: number
  quantity: number
  stock: number
  unlimitedStock?: boolean
  options?: ChosenVariantOption[]
  unitType?: ProductUnitType
  pricingType?: ProductPricingType
  measurement?: number
  unitLabel?: string
  width?: number
  height?: number
}

export interface CartRecord {
  id: string
  customer: string
  items: CartItem[]
}

export type PaymentMethod = 'pix' | 'card' | 'infinitepay'

// Opção de entrega escolhida no checkout (etapa de Entrega): 'pickup' = retirada
// na loja (frete zero); 'local' = entrega local (preço fixo ou faixa de CEP/
// bairro/cidade); 'melhor_envio' = cotação real pelo CEP (serviço escolhido).
export type ShippingMethod = '' | 'pickup' | 'local' | 'melhor_envio'

// Payload de frete enviado pelos serviços de checkout ao servidor: o servidor
// RECALCULA o frete (fonte única) e grava no pedido — o valor do navegador
// nunca é confiado.
export interface CheckoutShippingPayload {
  method: ShippingMethod
  cep?: string
  address?: string
  district?: string
  city?: string
  quoteId?: string
}

// Resposta da rota de cálculo de frete do servidor (POST
// /backend/v1/angelo/shipping/calculate): o checkout usa para exibir o preço de
// cada opção; os gateways recalculem de novo no POST do pedido (fonte única).
export interface ShippingQuoteResult {
  ok: boolean
  method: ShippingMethod
  label: string
  price: number
  free: boolean
  zone: string
  cep?: string
  quote: { id: string; label: string; price: number; days: number } | null
  message?: string
  configured?: boolean
}

// Resposta da rota de LISTA de cotações do Melhor Envio (POST
// /backend/v1/angelo/shipping/quote): o checkout usa para oferecer as
// transportadoras disponíveis para o CEP; sem token no servidor vem
// { ok: false, configured: false, quotes: [], message }.
export interface ShippingQuotesListResult {
  ok: boolean
  configured: boolean
  quotes: Array<{
    id: string
    label: string
    company: string
    service: string
    price: number
    days: number
    deliveryTime: number
  }>
  message: string
}

// Opções ATIVAS de frete da loja (rota pública GET /backend/v1/angelo/shipping):
// o checkout usa para exibir SOMENTE o que está ligado no painel.
export interface ShippingOptionsConfig {
  pickupEnabled: boolean
  localEnabled: boolean
  melhorEnvioEnabled: boolean
  melhorEnvioConfigured: boolean
  pickupAddress: string
  localPrice: number
  zones: Array<{
    id: string
    name: string
    cepStart: string
    cepEnd: string
    district: string
    city: string
    price: number
    freeFrom: number
  }>
}

export type PaymentStatus =
  | 'demonstracao'
  | 'pendente'
  | 'aprovado'
  | 'recusado'
  | 'reembolsado'
  | 'cancelado'
export type OrderStatus = 'novo' | 'em_producao' | 'pronto' | 'concluido' | 'cancelado'

export interface OrderItem {
  product_id: string
  name: string
  image_url: string
  quantity: number
  options?: ChosenVariantOption[]
  unit_price: number
  line_total: number
  unit_type?: ProductUnitType
  pricing_type?: ProductPricingType
  measurement?: number
  unit_label?: string
  width?: number
  height?: number
}

export interface Order {
  id: string
  order_number: string
  // Frete e entrega escolhidos no checkout (gravados pelo gateway server-side)
  shipping_method?: ShippingMethod
  shipping_label?: string
  shipping_price?: number
  shipping_address?: string
  shipping_cep?: string
  shipping_zone?: string
  shipping_quote?: { id: string; label: string; price: number; days: number } | null
  customer: string
  customer_name: string
  customer_email: string
  customer_phone: string
  items: OrderItem[]
  subtotal: number
  discount_amount: number
  cashback_used: number
  total: number
  cashback_earned: number
  coupon_code: string
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  status: OrderStatus
  notes: string
  mp_preference_id: string
  mp_payment_id: string
  payment_url: string
  created: string
  updated: string
  archived: boolean
  // Data em que o pedido foi arquivado (rotina automática de 30 dias ou
  // arquivamento manual do dono); base da exclusão automática de 3 meses.
  archived_at?: string
}

export interface Coupon {
  id: string
  code: string
  type: 'percent' | 'fixed'
  value: number
  min_order: number
  expires_at: string
  active: boolean
  usage_limit: number
  used_count: number
  created: string
  updated: string
}

export interface InventoryItem {
  id: string
  name: string
  category: string
  unit: string
  current_quantity: number
  min_quantity: number
  unit_cost: number
  supplier: string
  active: boolean
  created: string
  updated: string
}

export interface Payable {
  id: string
  description: string
  amount: number
  due_date: string
  status: 'pendente' | 'pago' | 'atrasado'
  category: string
  notes: string
  created: string
  updated: string
}

export interface FinancialEntry {
  id: string
  description: string
  type: 'entrada' | 'saida'
  category: string
  amount: number
  entry_date: string
  status: 'previsto' | 'realizado'
  order?: string
  created: string
  updated: string
}

export interface CostCalculation {
  id: string
  name: string
  width: number
  height: number
  quantity: number
  material: string
  material_cost_sqm: number
  finish: string
  finish_cost_unit: number
  labor_cost: number
  waste_percent: number
  margin_percent: number
  total_cost: number
  unit_cost: number
  suggested_price: number
  created: string
}

export interface StoreSettings {
  id: string
  collectionId?: string
  site_logo?: string
  company_name: string
  whatsapp: string
  company_address?: string
  company_site?: string
  company_email?: string
  company_cnpj?: string
  company_instagram?: string
  cashback_percent: number
  cashback_max_use_percent: number
  minimum_order: number
  payment_pix_enabled: boolean
  payment_pix_key: string
  payment_pix_receiver_name: string
  payment_pix_city: string
  payment_mercadopago_enabled: boolean
  payment_infinitepay_enabled: boolean
  site_favicon?: string
  // Frete e entrega (Configurações → Frete e Entrega)
  shipping_pickup_enabled?: boolean
  shipping_melhor_envio_enabled?: boolean
  shipping_local_enabled?: boolean
  shipping_pickup_address?: string
  shipping_local_price?: number
  // Token de API do Melhor Envio, colado no painel (Configurações → Frete e
  // Entrega). O servidor o usa antes do secret MELHOR_ENVIO_TOKEN.
  melhor_envio_token?: string
  created: string
  updated: string
}

// Regra de frete grátis por localidade (coleção shipping_zones): atende uma
// região por CEP (faixa início/fim), bairro e/ou cidade, com preço próprio
// (0 = sempre grátis) e pedido mínimo para o frete ficar grátis nela.
export interface ShippingZone {
  id: string
  name: string
  cep_start?: string
  cep_end?: string
  district?: string
  city?: string
  price: number
  free_from?: number
  active?: boolean
  created?: string
  updated?: string
}

// Credenciais do Mercado Pago conforme devolvidas pelas rotas server-side
// /backend/v1/angelo/credentials — todos os valores sensíveis vêm sempre
// mascarados (ex.: APP_USR-1••••••••a1b2), nunca completos.
export interface MpCredentials {
  paymentConfigured: boolean
  maskedToken: string
  maskedPublicKey: string
  maskedClientId: string
  maskedClientSecret: string
  validated?: boolean
  warning?: string
}

export interface MpTestResult {
  ok: boolean
  message: string
  accountName?: string
}

// Credenciais da InfinitePay conforme devolvidas pela rota server-side
// /backend/v1/angelo/infinitepay/credentials — a API Key vem sempre mascarada.
export interface InfinitePayCredentials {
  configured: boolean
  maskedApiKey: string
  handle: string
  source: 'env' | 'painel' | 'nenhuma'
}

export interface PublicStoreConfig {
  cashbackPercent: number
  cashbackMaxUsePercent: number
  minimumOrder: number
  paymentConfigured: boolean
  whatsapp: string
  siteFavicon?: string
}

// Meios de pagamento da loja conforme devolvidos pelas rotas server-side
// /backend/v1/angelo/payment-methods (GET público / POST admin). A chave Pix é
// pública por natureza (o cliente precisa vê-la para pagar); credenciais do
// Mercado Pago e da InfinitePay nunca vêm completas — só `configured`.
export interface PixMethodConfig {
  enabled: boolean
  hasKey: boolean
  key: string
  receiverName: string
  city: string
}

export interface PaymentMethodsConfig {
  pix: PixMethodConfig
  mercadopago: { enabled: boolean; configured: boolean }
  infinitepay: { enabled: boolean; configured: boolean }
  whatsapp: string
}

// Meio de pagamento escolhido no checkout: 'pix' é o Pix direto do sistema
// (chave particular, sem gateway); 'card'/'pix_mp' vão pelo Mercado Pago;
// 'infinitepay' pelo checkout integrado da InfinitePay.
export type CheckoutMethod = 'pix' | 'pix_mp' | 'card' | 'infinitepay'

export interface CouponValidation {
  code: string
  discount: number
  type: 'percent' | 'fixed'
  value: number
}

export interface CheckoutResult {
  demo: boolean
  orderId: string
  orderNumber: string
  total: number
  paymentUrl?: string
  whatsappUrl: string
  message?: string
}
