import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { cartService } from '@/services/store'
import type { CartItem, ChosenVariantOption, Product } from '@/lib/types'
import { chargeBasePrice, normalizeProductImages, sumOptionExtras } from '@/lib/types'
import { useAuth } from './AuthContext'

interface CartContextValue {
  items: CartItem[]
  loading: boolean
  count: number
  subtotal: number
  addItem: (
    product: Product,
    quantity: number,
    measurementDetails?: {
      measurement?: number
      width?: number
      height?: number
      unitType?: 'unidade' | 'metro'
      pricingType?: 'unitario' | 'metragem_linear' | 'metro_quadrado'
      minMeasurement?: number
    },
    options?: ChosenVariantOption[],
  ) => Promise<void>
  setQuantity: (productId: string, optionsKey: string, quantity: number) => Promise<void>
  removeItem: (productId: string, optionsKey: string) => Promise<void>
  clearCart: () => Promise<void>
  reloadCart: () => Promise<void>
}

// Chave que identifica um item dentro do carrinho: produto + conjunto de
// opções escolhidas (duas escolhas diferentes viram linhas distintas).
export const itemKey = (item: Pick<CartItem, 'productId' | 'options' | 'measurement'>): string => {
  const opts = (item.options ?? [])
    .map((option) => `${option.label}:${option.value}`)
    .sort()
    .join('|')

  return `${item.productId}::${opts}::${item.measurement ?? 0}`
}

const CartContext = createContext<CartContextValue | undefined>(undefined)

const optionsSignature = (options?: ChosenVariantOption[]): string =>
  (options ?? [])
    .map((option) => `${option.label}:${option.value}`)
    .sort()
    .join('|')

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [items, setItems] = useState<CartItem[]>([])
  const [recordId, setRecordId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const operation = useRef(Promise.resolve())

  const reloadCart = useCallback(async () => {
    if (!user) {
      setItems([])
      setRecordId(null)
      return
    }
    setLoading(true)
    try {
      try {
        const cart = await cartService.getCurrent()
        setItems(Array.isArray(cart?.items) ? cart.items : [])
        setRecordId(cart?.id ?? null)
      } catch (error) {
        // 404: o carrinho foi removido no servidor — por exemplo, o webhook do
        // Mercado Pago apaga o carrinho ao aprovar o pagamento. Estado local
        // volta a vazio, sem erro para o cliente.
        const status = (error as { status?: number })?.status
        if (status !== 404) throw error
        setItems([])
        setRecordId(null)
      }
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void reloadCart()
  }, [reloadCart])

  const persist = useCallback(
    (nextItems: CartItem[]) => {
      if (!user) return Promise.reject(new Error('Entre na sua conta para adicionar produtos.'))
      setItems(nextItems)
      operation.current = operation.current.then(async () => {
        // Lista vazia: remove o registro em vez de gravar `items: []` — o campo
        // `items` é obrigatório e o PocketBase rejeita array vazio nele (400),
        // o que quebrava a finalização do pedido logo após o checkout.
        if (nextItems.length === 0) {
          if (recordId) {
            try {
              await cartService.remove(recordId)
            } catch (error) {
              // 404: o carrinho já foi removido no servidor (por exemplo, o
              // webhook do Mercado Pago apagou o carrinho ao aprovar o
              // pagamento). Não é erro para o cliente.
              const status = (error as { status?: number })?.status
              if (status !== 404) throw error
            } finally {
              setRecordId(null)
            }
          }
          return
        }
        if (recordId) {
          try {
            await cartService.update(recordId, nextItems)
          } catch (error) {
            // 404: o registro sumiu do servidor (o webhook do Mercado Pago
            // remove o carrinho ao aprovar o pagamento). Recria o carrinho com
            // os itens atuais em vez de quebrar a adição do produto.
            const status = (error as { status?: number })?.status
            if (status !== 404) throw error
            const cart = await cartService.create(user.id, nextItems)
            setRecordId(cart.id)
          }
        } else {
          const cart = await cartService.create(user.id, nextItems)
          setRecordId(cart.id)
        }
      })
      return operation.current
    },
    [recordId, user],
  )

  const addItem = useCallback(
    async (
      product: Product,
      quantity: number,
      measurementDetails?: {
        measurement?: number
        width?: number
        height?: number
        unitType?: 'unidade' | 'metro'
        pricingType?: 'unitario' | 'metragem_linear' | 'metro_quadrado'
        minMeasurement?: number
      },
      options?: ChosenVariantOption[],
    ) => {
      const effectiveUnitType = measurementDetails?.unitType ?? product.unit_type ?? 'unidade'
      const effectivePricingType =
        measurementDetails?.pricingType ?? product.pricing_type ?? 'unitario'
      const isMeter = effectiveUnitType === 'metro'
      // Quantidade fracionada só existe para produtos vendidos por m²; nas
      // demais unidades a quantidade é forçada a inteiro (defesa extra além da
      // validação da página do produto).
      const allowDecimal = effectivePricingType === 'metro_quadrado'
      const safeQuantity = allowDecimal
        ? Math.max(0, Math.round(quantity * 1000) / 1000)
        : Math.max(0, Math.round(quantity))
      const measurement = isMeter ? Number(measurementDetails?.measurement || 1) : undefined
      const width = isMeter ? measurementDetails?.width : undefined
      const height = isMeter ? measurementDetails?.height : undefined
      const unitLabel = isMeter
        ? effectivePricingType === 'metro_quadrado'
          ? 'm²'
          : 'm'
        : measurementDetails?.unitType === 'unidade'
          ? 'un.'
          : product.unit || 'un.'

      const chosen = (options ?? []).filter((option) => option.label && option.value)
      const signature = optionsSignature(chosen)

      // Match existing if same product and same chosen options (and same
      // measurement, for meter products).
      const existing = items.find(
        (item) =>
          item.productId === product.id &&
          optionsSignature(item.options) === signature &&
          (!isMeter || Math.abs(Number(item.measurement || 0) - Number(measurement || 0)) < 0.001),
      )

      // unitPrice = preço de partida (base_price só em produtos antigos sem
      // nenhuma variação com preço) + preços das opções escolhidas (o adicional
      // entra como valor fixo por peça, mesmo em produtos por m²).
      const extras = sumOptionExtras(product.variant_options, chosen)
      const baseUnitRate = chargeBasePrice(product) + extras
      const effectivePricePerUnit =
        isMeter && measurement
          ? Math.round((baseUnitRate * measurement + Number.EPSILON) * 100) / 100
          : baseUnitRate

      // Impede adicionar produtos cujo valor total seja zero.
      if (effectivePricePerUnit <= 0 || safeQuantity <= 0) {
        throw new Error(
          'Não é possível adicionar produtos com valor total de R$ 0,00 ao carrinho, escolha alguma opção.',
        )
      }

      const nextItems = existing
        ? items.map((item) =>
            item === existing
              ? {
                  ...item,
                  quantity: item.unlimitedStock
                    ? item.quantity + safeQuantity
                    : Math.min(item.quantity + safeQuantity, item.stock),
                }
              : item,
          )
        : [
            ...items,
            {
              productId: product.id,
              name: product.name,
              slug: product.slug,
              // Foto principal vinda de `photos` (file); image_url é fallback.
              imageUrl: normalizeProductImages(product)[0] ?? product.image_url,
              unitPrice: effectivePricePerUnit,
              quantity: product.unlimited_stock
                ? safeQuantity
                : Math.min(safeQuantity, product.stock_quantity),
              stock: product.stock_quantity,
              unlimitedStock: Boolean(product.unlimited_stock),
              options: chosen,
              unitType: effectiveUnitType,
              pricingType: effectivePricingType,
              measurement: isMeter ? measurement : undefined,
              unitLabel,
              width,
              height,
            } satisfies CartItem,
          ]
      await persist(nextItems)
    },
    [items, persist],
  )

  const setQuantity = useCallback(
    async (productId: string, optionsKey: string, quantity: number) => {
      const nextItems = items
        .map((item) => {
          if (item.productId !== productId || itemKey(item) !== optionsKey) return item
          const limit = item.unlimitedStock ? Infinity : item.stock
          return { ...item, quantity: Math.max(0, Math.min(quantity, limit)) }
        })
        .filter((item) => item.quantity > 0)
      await persist(nextItems)
    },
    [items, persist],
  )

  const removeItem = useCallback(
    (productId: string, optionsKey: string) =>
      persist(items.filter((item) => item.productId !== productId || itemKey(item) !== optionsKey)),
    [items, persist],
  )

  const clearCart = useCallback(() => persist([]), [persist])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      loading,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
      addItem,
      setQuantity,
      removeItem,
      clearCart,
      reloadCart,
    }),
    [items, loading, addItem, setQuantity, removeItem, clearCart, reloadCart],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart deve ser usado dentro de CartProvider')
  return context
}
