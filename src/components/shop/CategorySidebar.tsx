import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ListFilter } from 'lucide-react'
import type { Product, ProductCategory } from '@/lib/types'
import { productCategoriesService } from '@/services/store'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface CategoryTreeNode {
  id: string
  name: string
  children: Array<{ id: string; name: string }>
}

// Busca as categorias ativas do painel e monta a árvore pai -> subcategorias
// (o campo `parent` da subcategoria guarda o id da categoria-pai). Sem internet
// ou sem categorias cadastradas, cai para as categorias presentes nos produtos.
export function useCategoryTree(fallbackProducts?: Product[]) {
  const [dbCategories, setDbCategories] = useState<ProductCategory[]>([])

  useEffect(() => {
    productCategoriesService
      .listActive()
      .then(setDbCategories)
      .catch(() => setDbCategories([]))
  }, [])

  return useMemo(() => {
    const fallbackNames = Array.from(
      new Set((fallbackProducts ?? []).map((product) => product.category).filter(Boolean)),
    )
    const items =
      dbCategories.length > 0
        ? dbCategories.map((item) => ({ id: item.id, name: item.name, parent: item.parent }))
        : fallbackNames.map((name, index) => ({
            id: `fallback-${index}`,
            name,
            parent: undefined as string | undefined,
          }))
    const tree: CategoryTreeNode[] = []
    for (const item of items) {
      if (item.parent) continue
      tree.push({
        id: item.id,
        name: item.name,
        children: items
          .filter((child) => child.parent === item.id)
          .map((child) => ({ id: child.id, name: child.name })),
      })
    }
    return tree
  }, [dbCategories, fallbackProducts])
}

interface SidebarProps {
  tree: CategoryTreeNode[]
  selected?: string
  onSelect: (category?: string, dismissed?: boolean) => void
}

// Conteúdo da navegação (árvore de categorias), compartilhado entre a loja e a
// página do produto. `selected` é o NOME da categoria ativa ("Todos" = nenhuma).
export function CategorySidebarContent({ tree, selected, onSelect }: SidebarProps) {
  return (
    <nav aria-label="Categorias" className="space-y-1">
      <button
        onClick={() => onSelect()}
        className={cn(
          'flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition',
          !selected || selected === 'Todos'
            ? 'bg-primary text-white hover:bg-primary/90'
            : 'text-foreground hover:bg-muted',
        )}
      >
        Todas as categorias
      </button>
      {tree.map((item) => (
        <div key={item.id}>
          <button
            onClick={() => onSelect(item.name)}
            className={cn(
              'flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition',
              selected === item.name
                ? 'bg-primary text-white hover:bg-primary/90'
                : 'text-foreground hover:bg-muted',
            )}
          >
            {item.name}
            {item.children.length > 0 && (
              <span
                className={cn(
                  'text-[10px] font-bold',
                  selected === item.name ? 'text-white/70' : 'text-muted-foreground',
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
                  onClick={() => onSelect(child.name)}
                  className={cn(
                    'block w-full rounded-xl px-3 py-2 text-left text-sm transition',
                    selected === child.name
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
}

// Desktop: barra lateral fixa (sticky) à esquerda do conteúdo.
export function CategorySidebarDesktop(props: SidebarProps) {
  return (
    <aside className="hidden w-60 shrink-0 lg:block">
      <div className="sticky top-24 rounded-3xl border border-border/70 bg-white p-3 shadow-sm">
        <p className="px-4 pb-2 pt-2 font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Categorias
        </p>
        <CategorySidebarContent {...props} />
      </div>
    </aside>
  )
}

// Mobile: drawer lateral (Sheet) aberto pelo botão "Categorias".
export function CategorySidebarDrawer({
  open,
  onOpenChange,
  ...props
}: SidebarProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
        <div className="px-4 pb-6">
          <CategorySidebarContent {...props} />
        </div>
      </SheetContent>
    </Sheet>
  )
}

// Bloco pronto para páginas que só precisam da sidebar (ex.: página do produto):
// renderiza o aside fixo no desktop e o botão + drawer no mobile.
export function CategorySidebar({
  triggerClassName,
  onSelect,
  ...props
}: SidebarProps & { triggerClassName?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <CategorySidebarDesktop {...props} onSelect={onSelect} />
      <div className={triggerClassName}>
        <CategorySidebarDrawer
          {...props}
          open={open}
          onOpenChange={setOpen}
          onSelect={(value, dismissed) => {
            if (dismissed) return
            setOpen(false)
            onSelect(value)
          }}
        />
      </div>
    </>
  )
}
