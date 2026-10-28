import { useEffect, useMemo, useState } from 'react'
import { MoreHorizontal, PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { Product, ProductVariant } from '@/lib/types'
import { productsService } from '@/services/store'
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
import { useToast } from '@/hooks/use-toast'

const categories = [
  'Cartões',
  'Comunicação visual',
  'Adesivos',
  'Impressos',
  'Papelaria',
  'Personalizados',
]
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
  category: 'Impressos',
  image_url: 'https://img.usecurling.com/p/1200/900?q=printed-material&color=purple',
  base_price: 0,
  cost_price: 0,
  featured: false,
  active: true,
  stock_quantity: 0,
  min_stock: 0,
  unit: 'unidade',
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

  const load = () =>
    productsService
      .list()
      .then(setProducts)
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
  }, [])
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
    if (!editing?.name || !editing.short_description || !editing.variants?.length)
      return toast({ variant: 'destructive', title: 'Preencha os campos obrigatórios' })
    setSaving(true)
    const payload = {
      ...editing,
      slug:
        editing.slug ||
        editing.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
      description: editing.description || `<p>${editing.short_description}</p>`,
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
                    <span className="block text-xs text-muted-foreground">Preço base</span>
                    <strong className="text-lg">{money(product.base_price)}</strong>
                  </div>
                  <div className="text-right">
                    <span className="block text-xs text-muted-foreground">Variações</span>
                    <strong>{product.variants.length}</strong>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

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
                    value={editing.category}
                    onValueChange={(value) => updateField('category', value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Unidade</Label>
                  <Input
                    value={editing.unit ?? ''}
                    onChange={(event) => updateField('unit', event.target.value)}
                  />
                </div>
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
                  <Label>Preço base</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editing.base_price ?? 0}
                    onChange={(event) => updateField('base_price', Number(event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Custo base</Label>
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
                    onChange={(event) => updateField('stock_quantity', Number(event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Estoque mínimo</Label>
                  <Input
                    type="number"
                    value={editing.min_stock ?? 0}
                    onChange={(event) => updateField('min_stock', Number(event.target.value))}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Checkbox
                    checked={editing.active}
                    onCheckedChange={(value) => updateField('active', Boolean(value))}
                  />
                  Ativo na loja
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Checkbox
                    checked={editing.featured}
                    onCheckedChange={(value) => updateField('featured', Boolean(value))}
                  />
                  Produto em destaque
                </label>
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
                      updateField('variants', [...(editing.variants ?? []), blankVariant()])
                    }
                  >
                    <PackagePlus className="mr-2 h-4 w-4" />
                    Adicionar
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
