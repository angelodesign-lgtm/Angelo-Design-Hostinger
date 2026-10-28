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
import type { CartItem, Product, ProductVariant } from '@/lib/types'
import { useAuth } from './AuthContext'

interface CartContextValue {
  items: CartItem[]
  loading: boolean
  count: number
  subtotal: number
  addItem: (product: Product, variant: ProductVariant, quantity: number) => Promise<void>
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
      const cart = await cartService.getCurrent()
      setItems(Array.isArray(cart?.items) ? cart.items : [])
      setRecordId(cart?.id ?? null)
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
        if (recordId) {
          await cartService.update(recordId, nextItems)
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
    async (product: Product, variant: ProductVariant, quantity: number) => {
      const existing = items.find(
        (item) => item.productId === product.id && item.variantId === variant.id,
      )
      const nextItems = existing
        ? items.map((item) =>
            item === existing
              ? { ...item, quantity: Math.min(item.quantity + quantity, variant.stock) }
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
              unitPrice: product.base_price + Number(variant.price_delta || 0),
              quantity: Math.min(quantity, variant.stock),
              stock: variant.stock,
            },
          ]
      await persist(nextItems)
    },
    [items, persist],
  )

  const setQuantity = useCallback(
    async (productId: string, variantId: string, quantity: number) => {
      const nextItems = items
        .map((item) =>
          item.productId === productId && item.variantId === variantId
            ? { ...item, quantity: Math.max(0, Math.min(quantity, item.stock)) }
            : item,
        )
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
