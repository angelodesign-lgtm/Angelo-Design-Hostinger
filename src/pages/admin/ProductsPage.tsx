import { useEffect, useMemo, useState } from 'react'
import {
  Info,
  MoreHorizontal,
  PackagePlus,
  Pencil,
  Plus,
  Ruler,
  Search,
  Tags,
  Trash2,
} from 'lucide-react'
import type {
  Product,
  ProductCategory,
  ProductPricingType,
  ProductUnitType,
  ProductVariant,
  ProductVariantOptionType,
} from '@/lib/types'
import { productCategoriesService, productsService } from '@/services/store'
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
import ProductCategoriesTab from '@/components/admin/ProductCategoriesTab'
import { VariantOptionsManager } from '@/components/admin/VariantOptionsManager'
import { useToast } from '@/hooks/use-toast'

const blankVariant = (): ProductVariant => ({
  id: `var-${Date.now()}`,
  size: '',
  material: '',
  finish: '',
  price_delta: 0,
  cost_delta: 0,
  stock: 0,
})
const blankProduct = (): Partial<Product> => ({
  name: '',
  slug: '',
  short_description: '',
  description: '',
  category: '',
  image_url: 'https://img.usecurling.com/p/1200/900?q=printed-material&color=purple',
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
  variants: [blankVariant()],
})

export default function ProductsPage() {
  const { toast } = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [categories, setCategories] = useState<ProductCategory[]>([])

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
  const filtered = useMemo(
    () =>
      products.filter((product) =>
        `${product.name} ${product.category}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [products, search],
  )

  const updateField = <K extends keyof Product>(key: K, value: Product[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))
  const updateVariant = (index: number, field: keyof ProductVariant, value: string | number) =>
    setEditing((item) =>
      item
        ? {
            ...item,
            variants: (item.variants ?? []).map((variant, current) =>
              current === index ? { ...variant, [field]: value } : variant,
            ),
          }
        : item,
    )

  const save = async () => {
    if (
      !editing?.name ||
      !editing.short_description ||
      !editing.category ||
      !editing.variants?.length
    )
      return toast({ variant: 'destructive', title: 'Preencha os campos obrigatórios' })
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
      variant_options: (editing.variant_options ?? [])
        .map((type) => ({
          label: (type.label ?? '').trim(),
          options: (type.options ?? []).map((option) => (option ?? '').trim()).filter(Boolean),
        }))
        .filter((type) => type.label && type.options.length > 0),
    }
    try {
      if (editing.id) await productsService.update(editing.id, payload)
      else await productsService.create(payload)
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
          <div className="relative mb-5 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar produto..."
              className="bg-white pl-9"
            />
          </div>
          {loading ? (
            <LoadingState />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((product) => (
                <article
                  key={product.id}
                  className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm"
                >
                  <div className="relative aspect-[2/1] overflow-hidden">
                    <img
                      src={product.image_url}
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
                <div className="space-y-2 sm:col-span-2">
                  <Label>URL da foto</Label>
                  <Input
                    value={editing.image_url ?? ''}
                    onChange={(event) => updateField('image_url', event.target.value)}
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
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-bold">Variações</h3>
                    <p className="text-xs text-muted-foreground">
                      Tamanho, material, acabamento e adicionais.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateField('variants', [
                        ...(editing.variants ?? []),
                        {
                          ...blankVariant(),
                          id: `var-${Date.now()}`,
                        },
                      ])
                    }
                  >
                    <PackagePlus className="mr-2 h-4 w-4" />
                    Adicionar variação
                  </Button>
                </div>
                <div className="space-y-3">
                  {editing.variants?.map((variant, index) => (
                    <div
                      key={variant.id}
                      className="grid gap-3 rounded-2xl bg-muted/60 p-4 sm:grid-cols-2 lg:grid-cols-3"
                    >
                      <div>
                        <Label className="text-xs">Tamanho / quantidade</Label>
                        <Input
                          value={variant.size}
                          onChange={(event) => updateVariant(index, 'size', event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Material</Label>
                        <Input
                          value={variant.material}
                          onChange={(event) => updateVariant(index, 'material', event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Acabamento</Label>
                        <Input
                          value={variant.finish}
                          onChange={(event) => updateVariant(index, 'finish', event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Adicional ao preço</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={variant.price_delta}
                          onChange={(event) =>
                            updateVariant(index, 'price_delta', Number(event.target.value))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Adicional ao custo</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={variant.cost_delta ?? 0}
                          onChange={(event) =>
                            updateVariant(index, 'cost_delta', Number(event.target.value))
                          }
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <Label className="text-xs">Estoque</Label>
                          <Input
                            type="number"
                            value={variant.stock}
                            onChange={(event) =>
                              updateVariant(index, 'stock', Number(event.target.value))
                            }
                          />
                        </div>
                        {(editing.variants?.length ?? 0) > 1 && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() =>
                              updateField(
                                'variants',
                                editing.variants?.filter((_, current) => current !== index) ?? [],
                              )
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-3">
                  <h3 className="font-display font-bold">Opções de personalização (opcional)</h3>
                  <p className="text-xs text-muted-foreground">
                    Tipos de escolha que o cliente seleciona na loja — ex.: Quantidade, Acabamento,
                    Tamanho, Material ou Cor. Cada tipo tem suas próprias opções.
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
