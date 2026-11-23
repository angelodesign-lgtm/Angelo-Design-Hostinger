import { useEffect, useMemo, useState } from 'react'
import { Info, MoreHorizontal, Pencil, Plus, Ruler, Search, Tags, Trash2 } from 'lucide-react'
import type {
  Product,
  ProductCategory,
  ProductPricingType,
  ProductUnitType,
  ProductVariantOptionType,
} from '@/lib/types'
import { productCategoriesService, productsService } from '@/services/store'
import { productFileUrl } from '@/lib/productFileUrl'
import { normalizeProductImages, productPhotoNames } from '@/lib/types'
import { errorMessage, money } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ProductCategoriesTab } from '@/components/admin/ProductCategoriesTab'
import {
  ProductImagesManager,
  type ProductPhotoEntry,
} from '@/components/admin/ProductImagesManager'
import { VariantOptionsManager } from '@/components/admin/VariantOptionsManager'
import { safePhotoName } from '@/components/admin/ProductImagesManager'
import {
  CategorySidebarDesktop,
  CategorySidebarDrawer,
  useCategoryTree,
} from '@/components/shop/CategorySidebar'
import { useToast } from '@/hooks/use-toast'

const blankProduct = (): Partial<Product> => ({
  name: '',
  slug: '',
  short_description: '',
  description: '',
  category: '',
  base_price: 0,
  cost_price: 0,
  featured: false,
  novelty: false,
  active: true,
  stock_quantity: 0,
  min_stock: 0,
  unit: 'unidade',
  unit_type: 'unidade',
  pricing_type: 'unitario',
  min_measurement: 0.5,
})

export default function ProductsPage() {
  const { toast } = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  // Categoria selecionada na barra lateral ("Todos" = sem filtro). Só filtra a
  // listagem: não altera nada no banco.
  const [category, setCategory] = useState('Todos')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [categories, setCategories] = useState<ProductCategory[]>([])
  // Fila de fotos do formulário: fotos já salvas (novas = []) + novas (com File).
  const [photoEntries, setPhotoEntries] = useState<ProductPhotoEntry[]>([])

  const load = () =>
    productsService
      .list()
      .then(setProducts)
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
    productCategoriesService
      .list()
      .then(setCategories)
      .catch(() => setCategories([]))
  }, [])
  // Opções do select de categoria: as categorias ativas cadastradas no painel.
  // Sem nenhuma cadastrada, cai para as categorias já usadas pelos produtos; a
  // categoria atual do produto sempre aparece, para não perdê-la ao editar.
  const categoryOptions = useMemo(() => {
    const names =
      categories.length > 0
        ? categories.filter((item) => item.active).map((item) => item.name)
        : Array.from(new Set(products.map((product) => product.category).filter(Boolean)))
    if (editing?.category && !names.includes(editing.category)) names.push(editing.category)
    return names
  }, [categories, products, editing?.category])
  // Mesma árvore da loja: categoria pai -> subcategorias.
  const categoryTree = useCategoryTree(products)
  // Selecionar a categoria pai inclui os produtos das subcategorias (regra da loja).
  const matchedCategories = useMemo(() => {
    if (category === 'Todos') return null
    const parent = categoryTree.find((item) => item.name === category)
    return parent ? [parent.name, ...parent.children.map((child) => child.name)] : [category]
  }, [categoryTree, category])
  const filtered = useMemo(
    () =>
      products.filter(
        (product) =>
          (!matchedCategories || matchedCategories.includes(product.category)) &&
          `${product.name} ${product.category}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [products, matchedCategories, search],
  )
  const pickCategory = (value?: string, dismissed?: boolean) => {
    if (dismissed) return // fechar o drawer não troca o filtro
    setCategory(value ?? 'Todos')
    setDrawerOpen(false)
  }
  const sidebarProps = { tree: categoryTree, selected: category, onSelect: pickCategory }

  const updateField = <K extends keyof Product>(key: K, value: Product[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))

  // Ao abrir o formulário: carrega as fotos já salvas do produto (campo file
  // `photos` — fonte de verdade; `images` só reordena), ou zera a fila em
  // produto novo.
  useEffect(() => {
    if (!editing) {
      setPhotoEntries([])
      return
    }
    setPhotoEntries(productPhotoNames(editing).map((name) => ({ name })))
  }, [editing])

  const save = async () => {
    if (!editing?.name || !editing.short_description || !editing.category) {
      return toast({ variant: 'destructive', title: 'Preencha os campos obrigatórios' })
    }
    setSaving(true)
    const unitType: ProductUnitType = editing.unit_type === 'metro' ? 'metro' : 'unidade'
    const pricingType: ProductPricingType =
      unitType === 'metro'
        ? editing.pricing_type === 'metragem_linear'
          ? 'metragem_linear'
          : 'metro_quadrado'
        : 'unitario'
    const defaultUnitLabel =
      unitType === 'metro'
        ? pricingType === 'metro_quadrado'
          ? 'm²'
          : 'm'
        : editing.unit || 'unidade'

    const payload = {
      ...editing,
      unit_type: unitType,
      pricing_type: pricingType,
      unit: defaultUnitLabel,
      min_measurement: unitType === 'metro' ? Number(editing.min_measurement || 0.5) : 1,
      slug:
        editing.slug ||
        editing.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
      description: editing.description || `<p>${editing.short_description}</p>`,
      // Variações personalizadas: grava somente tipos com rótulo e com pelo
      // menos uma opção preenchida (array JSON no campo variant_options).
      variant_options: ((editing.variant_options ?? []) as ProductVariantOptionType[])
        .map((type) => ({
          label: (type.label ?? '').trim(),
          options: (type.options ?? [])
            .map((option) => {
              const label = typeof option === 'string' ? option : option?.label
              const price = typeof option === 'string' ? 0 : Number(option?.price ?? 0) || 0
              // Variações seguem o tipo de unidade do produto base: nada a
              // converter aqui — o rótulo da unidade é só apresentação.
              return { label: (label ?? '').trim(), price }
            })
            .filter((option) => option.label),
        }))
        .filter((type) => type.label && type.options.length > 0),
    }
    // Fotos: array `images` = ordem desejada (a principal primeiro). O
    // saveWithPhotos regrava `images` com os nomes REAIS devolvidos em `photos`
    // e atualiza `image_url` para a principal (og:image e fallback dos antigos).
    if (photoEntries.length > 0) {
      payload.images = photoEntries.map((entry) => entry.name)
    }
    // O campo url do PocketBase rejeita string vazia ("Must be a valid url."):
    // produto que só tem fotos chega aqui com image_url '' (do spread de
    // editing). Omitimos a chave — em update o PocketBase preserva o valor
    // antigo, mantendo o fallback de imagem dos produtos antigos.
    if (!payload.image_url) delete payload.image_url
    try {
      if (editing.id) {
        await productsService.saveWithPhotos(
          editing.id,
          payload,
          photoEntries.filter((entry) => entry.file).map((entry) => entry.file as File),
          // Só entram na lista de "manter" as fotos JÁ salvas no PocketBase
          // (sem File local): o nome de uma foto nova ainda não existe no
          // storage, e listá-la invalida o campo file (400 no PATCH).
          photoEntries.filter((entry) => !entry.file).map((entry) => entry.name),
        )
      } else {
        // Produto novo: cria primeiro (FormData leva os arquivos); o
        // saveWithPhotos já regrava `images` com os nomes finais de `photos`
        // e grava `image_url` apontando para a principal (og:image/fallback).
        await productsService.saveWithPhotos(
          null,
          payload,
          photoEntries.filter((entry) => entry.file).map((entry) => entry.file as File),
          [],
        )
      }
      await load()
      setEditing(null)
      toast({ title: editing.id ? 'Produto atualizado' : 'Produto cadastrado' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await productsService.remove(deleting.id)
      setProducts((items) => items.filter((item) => item.id !== deleting.id))
      toast({ title: 'Produto removido' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao remover', description: errorMessage(error) })
    } finally {
      setDeleting(null)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Produtos e serviços"
        description="Cadastre itens, preços, variações e disponibilidade na loja online."
        action={
          <Button onClick={() => setEditing(blankProduct())}>
            <Plus className="mr-2 h-4 w-4" />
            Novo produto
          </Button>
        }
      />
      <Tabs defaultValue="produtos">
        <TabsList>
          <TabsTrigger value="produtos">Produtos</TabsTrigger>
          <TabsTrigger value="categorias">Categorias</TabsTrigger>
        </TabsList>
        <TabsContent value="produtos" className="mt-4">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar produto..."
                className="bg-white pl-9"
              />
            </div>
            {/* Mobile: categorias em drawer lateral (o botão some no desktop). */}
            <CategorySidebarDrawer
              {...sidebarProps}
              open={drawerOpen}
              onOpenChange={setDrawerOpen}
            />
          </div>
          <div className="flex flex-col gap-8 lg:flex-row">
            {/* Desktop: barra lateral fixa de categorias à esquerda. */}
            <CategorySidebarDesktop {...sidebarProps} />
            <div className="min-w-0 flex-1">
              {loading ? (
                <LoadingState />
              ) : filtered.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Nenhum produto encontrado com esse filtro.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((product) => (
                    <article
                      key={product.id}
                      className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm"
                    >
                      <div className="relative aspect-[2/1] overflow-hidden">
                        <img
                          src={normalizeProductImages(product)[0] || ''}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                        <span
                          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${product.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}
                        >
                          {product.active ? 'Ativo' : 'Inativo'}
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon"
                              variant="secondary"
                              className="absolute right-3 top-3 h-8 w-8 rounded-full"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditing(product)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => setDeleting(product)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <div className="p-5">
                        <p className="text-xs font-bold uppercase tracking-wide text-primary">
                          {product.category}
                        </p>
                        <h2 className="mt-1 font-display text-lg font-bold">{product.name}</h2>
                        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                          {product.short_description}
                        </p>
                        <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
                          <div>
                            <span className="block text-xs text-muted-foreground">
                              {product.unit_type === 'metro'
                                ? product.pricing_type === 'metro_quadrado'
                                  ? 'Preço por m²'
                                  : 'Preço por metro'
                                : 'Preço base'}
                            </span>
                            <strong className="text-lg">
                              {money(product.base_price)}
                              {product.unit_type === 'metro' && (
                                <span className="text-xs font-normal text-muted-foreground">
                                  /{product.pricing_type === 'metro_quadrado' ? 'm²' : 'm'}
                                </span>
                              )}
                            </strong>
                          </div>
                          <div className="text-right">
                            <span className="block text-xs text-muted-foreground">Tipo</span>
                            <strong className="text-xs font-semibold text-primary">
                              {product.unit_type === 'metro'
                                ? product.pricing_type === 'metro_quadrado'
                                  ? 'Metragem (m²)'
                                  : 'Metragem (m)'
                                : 'Unidade'}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>
        <TabsContent value="categorias" className="mt-4">
          <ProductCategoriesTab
            onChanged={() => {
              void load()
              productCategoriesService
                .list()
                .then(setCategories)
                .catch(() => setCategories([]))
            }}
          />
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editing?.id ? 'Editar produto' : 'Novo produto'}
            </DialogTitle>
            <DialogDescription>
              Preencha os dados comerciais e pelo menos uma variação.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label>Nome *</Label>
                  <Input
                    value={editing.name ?? ''}
                    onChange={(event) => updateField('name', event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Categoria *</Label>
                  <Select
                    value={editing.category || undefined}
                    onValueChange={(value) => updateField('category', value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha uma categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryOptions.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tipo de unidade *</Label>
                  <Select
                    value={editing.unit_type ?? 'unidade'}
                    onValueChange={(val: 'unidade' | 'metro') => {
                      setEditing((item) => {
                        if (!item) return item
                        if (val === 'metro') {
                          return {
                            ...item,
                            unit_type: 'metro',
                            pricing_type:
                              item.pricing_type === 'metragem_linear'
                                ? 'metragem_linear'
                                : 'metro_quadrado',
                            unit: item.pricing_type === 'metragem_linear' ? 'm' : 'm²',
                            min_measurement: item.min_measurement || 0.5,
                          }
                        }
                        return {
                          ...item,
                          unit_type: 'unidade',
                          pricing_type: 'unitario',
                          unit:
                            item.unit && item.unit !== 'm' && item.unit !== 'm²'
                              ? item.unit
                              : 'unidade',
                        }
                      })
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unidade">Unidade (peça, kit, cento...)</SelectItem>
                      <SelectItem value="metro">Metragem (calculado por metro / m²)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {editing.unit_type === 'metro' ? (
                  <>
                    <div className="space-y-2">
                      <Label>Modo de cálculo da metragem</Label>
                      <Select
                        value={editing.pricing_type ?? 'metro_quadrado'}
                        onValueChange={(val: ProductPricingType) => {
                          setEditing((item) =>
                            item
                              ? {
                                  ...item,
                                  pricing_type: val,
                                  unit: val === 'metro_quadrado' ? 'm²' : 'm',
                                }
                              : item,
                          )
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="metro_quadrado">
                            Metro quadrado (m²: largura × altura)
                          </SelectItem>
                          <SelectItem value="metragem_linear">
                            Metro linear (m corrido / comprimento)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Metragem mínima (ex: 0.5 m² ou 1 m)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={editing.min_measurement ?? 0.5}
                        onChange={(event) =>
                          updateField('min_measurement', Number(event.target.value))
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Rótulo da unidade</Label>
                      <Input
                        value={
                          editing.unit ?? (editing.pricing_type === 'metro_quadrado' ? 'm²' : 'm')
                        }
                        onChange={(event) => updateField('unit', event.target.value)}
                        placeholder="m² ou m"
                      />
                    </div>

                    <div className="sm:col-span-2 rounded-2xl border border-primary/20 bg-primary/[.04] p-4 text-xs text-foreground">
                      <div className="flex items-center gap-2 font-bold text-primary mb-1">
                        <Ruler className="h-4 w-4" />
                        Produto por metragem configurado
                      </div>
                      <p className="text-muted-foreground leading-relaxed">
                        O <strong>Preço base</strong> abaixo passa a representar o{' '}
                        <strong>
                          valor por{' '}
                          {editing.pricing_type === 'metro_quadrado'
                            ? 'metro quadrado (m²)'
                            : 'metro linear (m)'}
                        </strong>
                        . Na loja, o cliente poderá digitar as dimensões ou metros desejados e o
                        valor total do pedido será calculado multiplicando a metragem pelo valor do
                        metro (mais possíveis variações).
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <Label>Rótulo da unidade (ex.: un, cento, kit)</Label>
                    <Input
                      value={editing.unit ?? 'unidade'}
                      onChange={(event) => updateField('unit', event.target.value)}
                      placeholder="unidade, cento, kit..."
                    />
                  </div>
                )}
                <div className="space-y-2 sm:col-span-2">
                  <Label>Descrição curta *</Label>
                  <Textarea
                    value={editing.short_description ?? ''}
                    onChange={(event) => updateField('short_description', event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    {editing.unit_type === 'metro'
                      ? `Valor por ${editing.pricing_type === 'metro_quadrado' ? 'metro quadrado (m²)' : 'metro linear (m)'} *`
                      : 'Preço base *'}
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editing.base_price ?? 0}
                    onChange={(event) => updateField('base_price', Number(event.target.value))}
                  />
                  {editing.unit_type === 'metro' && (
                    <p className="text-[11px] text-muted-foreground">
                      Cadastre o preço de 1 {editing.pricing_type === 'metro_quadrado' ? 'm²' : 'm'}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>
                    {editing.unit_type === 'metro'
                      ? `Custo por ${editing.pricing_type === 'metro_quadrado' ? 'm²' : 'm'}`
                      : 'Custo base'}
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editing.cost_price ?? 0}
                    onChange={(event) => updateField('cost_price', Number(event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Estoque geral</Label>
                  <Input
                    type="number"
                    value={editing.stock_quantity ?? 0}
                    disabled={Boolean(editing.unlimited_stock)}
                    onChange={(event) => updateField('stock_quantity', Number(event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Estoque mínimo</Label>
                  <Input
                    type="number"
                    value={editing.min_stock ?? 0}
                    disabled={Boolean(editing.unlimited_stock)}
                    onChange={(event) => updateField('min_stock', Number(event.target.value))}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
                  <Checkbox
                    checked={Boolean(editing.unlimited_stock)}
                    onCheckedChange={(value) => updateField('unlimited_stock', Boolean(value))}
                  />
                  Estoque ilimitado (serviços e impressão sob demanda)
                </label>
                {editing.unlimited_stock && (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    O produto não passa pelo controle de estoque: não gera alerta de baixo estoque e
                    pode ser vendido sem limite de quantidade.
                  </p>
                )}
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Checkbox
                    checked={editing.active}
                    onCheckedChange={(value) => updateField('active', Boolean(value))}
                  />
                  Ativo na loja
                </label>
                <div className="space-y-2 sm:col-span-2 rounded-2xl border border-primary/20 bg-primary/[.04] p-4">
                  <p className="text-xs font-bold uppercase tracking-[.14em] text-primary">
                    Marcações da página inicial
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <Checkbox
                        checked={editing.featured}
                        onCheckedChange={(value) => updateField('featured', Boolean(value))}
                      />
                      Produto em destaque
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <Checkbox
                        checked={editing.novelty}
                        onCheckedChange={(value) => updateField('novelty', Boolean(value))}
                      />
                      Novidade
                    </label>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Destaque aparece na seção "Produtos em destaque" da home; Novidade exibe um selo
                    "Novidade" no cartão do produto.
                  </p>
                </div>
              </div>
              <div className="sm:col-span-2">
                <ProductImagesManager
                  entries={photoEntries}
                  productId={editing.id}
                  onAdd={(files) =>
                    setPhotoEntries((current) => [
                      ...current,
                      // nome já sanitizado (ASCII, sem espaços): o PocketBase
                      // grava exatamente esse nome e images/image_url o
                      // referenciam sem %20/%C3%A3 na URL.
                      ...files.map((file) => ({ name: safePhotoName(file), file })),
                    ])
                  }
                  onMakeMain={(index) =>
                    setPhotoEntries((current) => {
                      if (index <= 0 || index >= current.length) return current
                      const next = [...current]
                      const [picked] = next.splice(index, 1)
                      next.unshift(picked)
                      return next
                    })
                  }
                  onRemove={(index) =>
                    setPhotoEntries((current) => current.filter((_, i) => i !== index))
                  }
                />
              </div>
              <div>
                <div className="mb-3">
                  <h3 className="font-display font-bold">Opções de personalização (opcional)</h3>
                  <p className="text-xs text-muted-foreground">
                    Tipos de escolha que o cliente seleciona na loja — ex.: Quantidade, Acabamento,
                    Tamanho, Material ou Cor. Cada tipo tem suas próprias opções. Seguem o tipo de
                    unidade do produto:{' '}
                    {editing.unit_type === 'metro' ? 'm²/m (fracionado)' : 'Un (inteiro)'}.
                  </p>
                </div>
                <VariantOptionsManager
                  value={editing.variant_options ?? []}
                  onChange={(value) => updateField('variant_options', value)}
                  product={editing}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar produto'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove o produto do catálogo e não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
