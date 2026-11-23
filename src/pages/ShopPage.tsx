import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import type { Product } from '@/lib/types'
import { productsService } from '@/services/store'
import { ProductCard } from '@/components/ProductCard'
import { LoadingState } from '@/components/LoadingState'
import { EmptyState } from '@/components/EmptyState'
import { PageIntro } from '@/components/PageIntro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  CategorySidebarDesktop,
  CategorySidebarDrawer,
  useCategoryTree,
} from '@/components/shop/CategorySidebar'

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [sort, setSort] = useState('featured')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const search = searchParams.get('busca') ?? ''
  const category = searchParams.get('categoria') ?? 'Todos'

  useEffect(() => {
    productsService
      .list()
      .then(setProducts)
      .finally(() => setLoading(false))
  }, [])

  const categoryTree = useCategoryTree(products)

  // Selecionar a categoria pai na loja inclui os produtos das subcategorias.
  const matchedCategories = useMemo(() => {
    if (category === 'Todos') return null
    const parent = categoryTree.find((item) => item.name === category)
    return parent ? [parent.name, ...parent.children.map((child) => child.name)] : [category]
  }, [categoryTree, category])

  const filtered = useMemo(() => {
    const term = search.toLocaleLowerCase('pt-BR')
    const result = products.filter(
      (product) =>
        (!matchedCategories || matchedCategories.includes(product.category)) &&
        (!term ||
          `${product.name} ${product.short_description} ${product.category}`
            .toLocaleLowerCase('pt-BR')
            .includes(term)),
    )
    return [...result].sort((a, b) => {
      if (sort === 'low') return a.base_price - b.base_price
      if (sort === 'high') return b.base_price - a.base_price
      if (sort === 'name') return a.name.localeCompare(b.name, 'pt-BR')
      return Number(b.featured) - Number(a.featured)
    })
  }, [products, matchedCategories, search, sort])

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(searchParams)
    if (!value || value === 'Todos') next.delete(key)
    else next.set(key, value)
    setSearchParams(next)
  }

  const pickCategory = (value?: string) => {
    setParam('categoria', value)
    setDrawerOpen(false)
  }

  const sidebarProps = {
    tree: categoryTree,
    selected: category,
    onSelect: (value?: string, dismissed?: boolean) => {
      if (dismissed) return // fechamento do drawer não troca o filtro
      pickCategory(value)
    },
  }

  return (
    <>
      <PageIntro
        eyebrow="Catálogo online"
        title="Impressos que fazem sua marca aparecer"
        description="Escolha o produto, selecione tamanho, material e acabamento. Para medidas especiais, fale com nossa equipe."
      />
      <section className="container-page py-10 sm:py-14">
        <div className="mb-8 rounded-3xl border border-border/70 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setParam('busca', event.target.value)}
                placeholder="Buscar cartão, banner, adesivo..."
                className="h-12 rounded-2xl bg-muted/50 pl-11 pr-11"
              />
              {search && (
                <button
                  onClick={() => setParam('busca')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {/* Mobile: barra retrátil de categorias em drawer lateral. */}
            <CategorySidebarDrawer
              {...sidebarProps}
              open={drawerOpen}
              onOpenChange={setDrawerOpen}
            />
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="h-12 w-full rounded-2xl lg:w-[220px]">
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="featured">Destaques primeiro</SelectItem>
                <SelectItem value="low">Menor preço</SelectItem>
                <SelectItem value="high">Maior preço</SelectItem>
                <SelectItem value="name">Nome A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-8 lg:flex-row">
          {/* Desktop: barra lateral fixa de categorias à esquerda. */}
          <CategorySidebarDesktop {...sidebarProps} />

          <div className="min-w-0 flex-1">
            {loading ? (
              <LoadingState label="Carregando catálogo..." />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Nenhum produto encontrado"
                description="Tente outro termo ou remova os filtros para ver todo o catálogo."
                actionLabel="Limpar filtros"
                onAction={() => setSearchParams({})}
              />
            ) : (
              <>
                <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    <strong className="text-foreground">{filtered.length}</strong>{' '}
                    {filtered.length === 1 ? 'resultado' : 'resultados'}
                    {category !== 'Todos' && <span className="text-foreground"> · {category}</span>}
                  </p>
                  {(search || category !== 'Todos') && (
                    <Button variant="ghost" size="sm" onClick={() => setSearchParams({})}>
                      Limpar filtros <X className="ml-1 h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
