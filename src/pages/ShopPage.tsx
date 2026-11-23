import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, ListFilter, Search, SlidersHorizontal, X } from 'lucide-react'
import type { Product, ProductCategory } from '@/lib/types'
import { productCategoriesService, productsService } from '@/services/store'
import { ProductCard } from '@/components/ProductCard'
import { LoadingState } from '@/components/LoadingState'
import { EmptyState } from '@/components/EmptyState'
import { PageIntro } from '@/components/PageIntro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [sort, setSort] = useState('featured')
  const [dbCategories, setDbCategories] = useState<ProductCategory[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const search = searchParams.get('busca') ?? ''
  const category = searchParams.get('categoria') ?? 'Todos'

  useEffect(() => {
    productsService
      .list()
      .then(setProducts)
      .finally(() => setLoading(false))
    // Filtros: categorias ativas cadastradas no painel. Se não houver nenhuma
    // (ou a consulta falhar), usa as categorias presentes nos produtos.
    productCategoriesService
      .listActive()
      .then(setDbCategories)
      .catch(() => setDbCategories([]))
  }, [])

  // Hierarquia pai -> subcategorias (campo `parent` guarda o NOME da pai).
  const categoryTree = useMemo(() => {
    const source: Array<{ name: string; children: ProductCategory[] }> = []
    const fallbackNames = Array.from(
      new Set(products.map((product) => product.category).filter(Boolean)),
    )
    const items =
      dbCategories.length > 0
        ? dbCategories.map((item) => ({ id: item.id, name: item.name, parent: item.parent }))
        : fallbackNames.map((name, index) => ({
            id: `fallback-${index}`,
            name,
            parent: undefined as string | undefined,
          }))
    for (const item of items) {
      if (item.parent) continue
      source.push({
        name: item.name,
        children: items
          .filter((child) => child.parent === item.id)
          .map((child) => ({
            id: child.id,
            name: child.name,
            parent: child.parent,
            active: true,
            sort: 0,
            created: '',
            updated: '',
          })),
      })
    }
    return source
  }, [products, dbCategories])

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

  const sidebarContent = (
    <nav aria-label="Categorias" className="space-y-1">
      <button
        onClick={() => pickCategory()}
        className={cn(
          'flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition',
          category === 'Todos'
            ? 'bg-primary text-white hover:bg-primary/90'
            : 'text-foreground hover:bg-muted',
        )}
      >
        Todas as categorias
      </button>
      {categoryTree.map((item) => (
        <div key={item.name}>
          <button
            onClick={() => pickCategory(item.name)}
            className={cn(
              'flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition',
              category === item.name
                ? 'bg-primary text-white hover:bg-primary/90'
                : 'text-foreground hover:bg-muted',
            )}
          >
            {item.name}
            {item.children.length > 0 && (
              <span
                className={cn(
                  'text-[10px] font-bold',
                  category === item.name ? 'text-white/70' : 'text-muted-foreground',
                )}
              >
                {item.children.length}
              </span>
            )}
          </button>
          {item.children.length > 0 && (
            <div className="ml-4 border-l border-border pl-3">
              {item.children.map((child) => (
                <button
                  key={child.id}
                  onClick={() => pickCategory(child.name)}
                  className={cn(
                    'block w-full rounded-xl px-3 py-2 text-left text-sm transition',
                    category === child.name
                      ? 'bg-primary/10 font-semibold text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {child.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </nav>
  )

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
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" className="h-12 rounded-2xl lg:hidden">
                  <ListFilter className="mr-2 h-4 w-4" />
                  Categorias
                  <ChevronDown className="ml-1 h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="font-display text-lg font-bold">Categorias</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">{sidebarContent}</div>
              </SheetContent>
            </Sheet>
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
          <aside className="hidden w-60 shrink-0 lg:block">
            <div className="sticky top-24 rounded-3xl border border-border/70 bg-white p-3 shadow-sm">
              <p className="px-4 pb-2 pt-2 font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Categorias
              </p>
              {sidebarContent}
            </div>
          </aside>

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
