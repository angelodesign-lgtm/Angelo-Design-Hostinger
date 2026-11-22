import { useEffect, useState } from 'react'
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import type { ProductCategory } from '@/lib/types'
import { productCategoriesService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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

// Sub-aba "Categorias" dentro da página de Produtos: mesmo CRUD da antiga
// página /painel/categorias (criar, editar, ativar/desativar e excluir com
// aviso sobre produtos vinculados), sem o cabeçalho de página próprio.
export default function ProductCategoriesTab({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast()
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Partial<ProductCategory> | null>(null)
  const [deleting, setDeleting] = useState<ProductCategory | null>(null)
  const [saving, setSaving] = useState(false)

  const load = () =>
    productCategoriesService
      .list()
      .then(setCategories)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar as categorias',
          description: errorMessage(error),
        }),
      )
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const field = <K extends keyof ProductCategory>(key: K, value: ProductCategory[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))

  const openNew = () => setEditing({ name: '', sort: categories.length + 1, active: true })

  const save = async () => {
    if (!editing) return
    const name = editing.name?.trim() ?? ''
    if (!name) return toast({ variant: 'destructive', title: 'Informe o nome da categoria' })
    setSaving(true)
    try {
      const data = {
        name,
        sort: Number(editing.sort ?? 0),
        active: Boolean(editing.active),
      }
      if (editing.id) await productCategoriesService.update(editing.id, data)
      else await productCategoriesService.create(data)
      setEditing(null)
      await load()
      onChanged?.()
      toast({ title: editing.id ? 'Categoria atualizada' : 'Categoria cadastrada' })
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
      await productCategoriesService.remove(deleting.id)
      setCategories((items) => items.filter((item) => item.id !== deleting.id))
      onChanged?.()
      toast({ title: 'Categoria excluída' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    } finally {
      setDeleting(null)
    }
  }

  const toggleActive = async (category: ProductCategory, value: boolean) => {
    setCategories((items) =>
      items.map((item) => (item.id === category.id ? { ...item, active: value } : item)),
    )
    try {
      await productCategoriesService.update(category.id, { active: value })
      onChanged?.()
      toast({ title: value ? 'Categoria ativada' : 'Categoria ocultada da loja' })
    } catch (error) {
      setCategories((items) =>
        items.map((item) => (item.id === category.id ? { ...item, active: !value } : item)),
      )
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: errorMessage(error),
      })
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Categorias usadas no cadastro de produtos e nos filtros da loja. Inativas somem da loja.
        </p>
        <Button onClick={openNew}>
          <Plus className="mr-2 h-4 w-4" />
          Nova categoria
        </Button>
      </div>
      {loading ? (
        <LoadingState />
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <Tags className="mx-auto h-10 w-10 text-muted-foreground/50" />
          <p className="mt-3 font-display text-lg font-bold">Nenhuma categoria cadastrada</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Enquanto não houver categorias, a loja usa as categorias já presentes nos produtos.
          </p>
          <Button className="mt-5" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            Cadastrar categoria
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-sm">
          {categories.map((category) => (
            <div
              key={category.id}
              className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4 last:border-b-0"
            >
              <span className="w-10 text-xs font-bold text-muted-foreground">#{category.sort}</span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-bold">{category.name}</p>
                <p className="text-xs text-muted-foreground">
                  {category.active ? 'Visível na loja' : 'Oculta na loja'}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <Checkbox
                  checked={category.active}
                  onCheckedChange={(value) => void toggleActive(category, Boolean(value))}
                />
                Ativa
              </label>
              <Button variant="outline" size="sm" onClick={() => setEditing(category)}>
                <Pencil className="mr-1 h-4 w-4" />
                Editar
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => setDeleting(category)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editing?.id ? 'Editar categoria' : 'Nova categoria'}
            </DialogTitle>
            <DialogDescription>
              O nome aparece no cadastro de produtos e nos filtros da loja.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label>Nome *</Label>
                <Input
                  value={editing.name ?? ''}
                  onChange={(event) => field('name', event.target.value)}
                  placeholder="Ex.: Comunicação visual"
                />
              </div>
              <div className="flex items-end gap-4">
                <div className="w-32 space-y-2">
                  <Label>Ordem</Label>
                  <Input
                    type="number"
                    value={editing.sort ?? 0}
                    onChange={(event) => field('sort', Number(event.target.value))}
                  />
                </div>
                <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
                  <Checkbox
                    checked={editing.active}
                    onCheckedChange={(value) => field('active', Boolean(value))}
                  />
                  Categoria ativa
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar categoria'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a categoria "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Produtos que já usam esta categoria mantêm o nome antigo e precisam ser
              reclassificados. Esta ação não pode ser desfeita.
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
