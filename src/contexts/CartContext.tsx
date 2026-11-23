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
import type { CartItem, ChosenVariantOption, Product, ProductVariant } from '@/lib/types'
import { useAuth } from './AuthContext'

interface CartContextValue {
  items: CartItem[]
  loading: boolean
  count: number
  subtotal: number
  addItem: (
    product: Product,
    variant: ProductVariant,
    quantity: number,
    measurementDetails?: {
      measurement?: number
      width?: number
      height?: number
    },
    options?: ChosenVariantOption[],
  ) => Promise<void>
  setQuantity: (productId: string, variantId: string, quantity: number) => Promise<void>
  removeItem: (productId: string, variantId: string) => Promise<void>
  clearCart: () => Promise<void>
  reloadCart: () => Promise<void>
}

const CartContext = createContext<CartContextValue | undefined>(undefined)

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
      variant: ProductVariant,
      quantity: number,
      measurementDetails?: {
        measurement?: number
        width?: number
        height?: number
      },
      options?: ChosenVariantOption[],
    ) => {
      const isMeter = product.unit_type === 'metro'
      // Quantidade fracionada só existe para produtos vendidos por m²; nas
      // demais unidades a quantidade é forçada a inteiro (defesa extra além da
      // validação da página do produto).
      const allowDecimal = product.pricing_type === 'metro_quadrado'
      const safeQuantity = allowDecimal
        ? Math.max(0, Math.round(quantity * 1000) / 1000)
        : Math.max(0, Math.round(quantity))
      const measurement = isMeter ? Number(measurementDetails?.measurement || 1) : undefined
      const width = isMeter ? measurementDetails?.width : undefined
      const height = isMeter ? measurementDetails?.height : undefined
      const unitLabel = isMeter
        ? product.pricing_type === 'metro_quadrado'
          ? 'm²'
          : 'm'
        : product.unit || 'un.'

      // For meter items, match existing if same product, variant and measurement
      const existing = items.find(
        (item) =>
          item.productId === product.id &&
          item.variantId === variant.id &&
          (!isMeter || Math.abs(Number(item.measurement || 0) - Number(measurement || 0)) < 0.001),
      )

      const baseUnitRate = product.base_price + Number(variant.price_delta || 0)
      // When meter, unitPrice stored can be per unit or the computed rate.
      // If we store unitPrice as the base rate per meter/m², or the item effective price:
      // Note: In CartItem, subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).
      // So if item has measurement: effective single item price = baseUnitRate * measurement.
      const effectivePricePerUnit =
        isMeter && measurement ? baseUnitRate * measurement : baseUnitRate

      // Produtos com estoque ilimitado ignoram o limite do estoque da variação.
      const stockLimit = product.unlimited_stock ? Infinity : variant.stock
      const nextItems = existing
        ? items.map((item) =>
            item === existing
              ? { ...item, quantity: Math.min(item.quantity + safeQuantity, stockLimit) }
              : item,
          )
        : [
            ...items,
            {
              productId: product.id,
              variantId: variant.id,
              name: product.name,
              slug: product.slug,
              imageUrl: product.image_url,
              size: variant.size,
              material: variant.material,
              finish: variant.finish,
              unitPrice: effectivePricePerUnit,
              quantity: Math.min(safeQuantity, stockLimit),
              stock: variant.stock,
              unlimitedStock: Boolean(product.unlimited_stock),
              options,
              unitType: product.unit_type ?? 'unidade',
              pricingType: product.pricing_type ?? 'unitario',
              measurement: isMeter ? measurement : undefined,
              unitLabel: unitLabel,
              width: width,
              height: height,
            },
          ]
      await persist(nextItems)
    },
    [items, persist],
  )

  const setQuantity = useCallback(
    async (productId: string, variantId: string, quantity: number) => {
      const nextItems = items
        .map((item) => {
          if (item.productId !== productId || item.variantId !== variantId) return item
          const limit = item.unlimitedStock ? Infinity : item.stock
          return { ...item, quantity: Math.max(0, Math.min(quantity, limit)) }
        })
        .filter((item) => item.quantity > 0)
      await persist(nextItems)
    },
    [items, persist],
  )

  const removeItem = useCallback(
    (productId: string, variantId: string) =>
      persist(
        items.filter((item) => !(item.productId === productId && item.variantId === variantId)),
      ),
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
