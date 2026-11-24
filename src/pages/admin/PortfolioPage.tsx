import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ImageIcon, Plus, Trash2 } from 'lucide-react'
import type { PortfolioItem } from '@/lib/types'
import { portfolioService } from '@/services/portfolio'
import { errorMessage } from '@/lib/format'
import pb from '@/lib/pocketbase/client'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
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

export default function PortfolioPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<PortfolioItem[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Partial<PortfolioItem> | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null)

  const load = () =>
    portfolioService
      .list()
      .then(setItems)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar o portfólio',
          description: errorMessage(error),
        }),
      )
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
  }, [])

  const field = <K extends keyof PortfolioItem>(key: K, value: PortfolioItem[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))

  const openNew = () => {
    setEditing({ title: '', description: '', category: '', sort: items.length + 1, active: true })
    setFile(null)
    setPreview(null)
  }
  const openEdit = (item: PortfolioItem) => {
    setEditing(item)
    setFile(null)
    setPreview(null)
  }

  const onPickFile = (picked: File | null) => {
    setFile(picked)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(picked ? URL.createObjectURL(picked) : null)
  }

  const save = async () => {
    if (!editing) return
    if (!editing.id && !file) {
      return toast({ variant: 'destructive', title: 'Escolha uma foto do trabalho' })
    }
    setSaving(true)
    try {
      const data = {
        title: editing.title?.trim() ?? '',
        description: editing.description?.trim() ?? '',
        category: editing.category?.trim() ?? '',
        sort: Number(editing.sort ?? 0),
        active: Boolean(editing.active),
      }
      if (editing.id) await portfolioService.update(editing.id, data, file)
      else await portfolioService.create(data, file)
      setEditing(null)
      onPickFile(null)
      await load()
      toast({ title: 'Item do portfólio salvo' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await portfolioService.remove(deleting.id)
      setItems((list) => list.filter((item) => item.id !== deleting.id))
      toast({ title: 'Item removido do portfólio' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    } finally {
      setDeleting(null)
    }
  }

  const move = async (item: PortfolioItem, direction: 'up' | 'down') => {
    try {
      await portfolioService.move(item.id, direction)
      await load()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao reordenar',
        description: errorMessage(error),
      })
    }
  }

  const toggleActive = async (item: PortfolioItem, value: boolean) => {
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, active: value } : i)))
    try {
      await portfolioService.update(item.id, { active: value })
      toast({ title: value ? 'Item ativado' : 'Item ocultado' })
    } catch (error) {
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, active: !value } : i)))
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: errorMessage(error),
      })
    }
  }

  const imageUrl = (item: PortfolioItem) =>
    item.image ? pb.files.getURL(item as never, item.image) : ''

  return (
    <>
      <AdminPageHeader
        title="Portfólio"
        description="Fotos dos trabalhos realizados que aparecem na seção Portfólio da home, na ordem definida aqui."
        action={
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            Novo item
          </Button>
        }
      />
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-muted-foreground/50" />
          <p className="mt-3 font-display text-lg font-bold">Nenhum trabalho cadastrado</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            A seção Portfólio só aparece na home quando há pelo menos um item ativo.
          </p>
          <Button className="mt-5" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            Cadastrar trabalho
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => (
            <article
              key={item.id}
              className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
                item.active ? 'border-primary/20' : 'border-border opacity-65'
              }`}
            >
              <div className="relative aspect-[4/3] bg-muted">
                {item.image && (
                  <img
                    src={imageUrl(item)}
                    alt={item.title || 'Trabalho do portfólio'}
                    className="h-full w-full object-cover"
                  />
                )}
                <span
                  className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    item.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {item.active ? 'Ativo' : 'Inativo'}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white">
                  #{index + 1}
                </span>
              </div>
              <div className="p-5">
                <h2 className="font-display text-lg font-bold">{item.title || 'Sem título'}</h2>
                {item.category && (
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {item.category}
                  </p>
                )}
                {item.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                    Editar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => void move(item, 'up')}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Subir
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={index === items.length - 1}
                    onClick={() => void move(item, 'down')}
                  >
                    Descer
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => setDeleting(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-xs font-semibold">
                    <Checkbox
                      checked={item.active}
                      onCheckedChange={(value) => void toggleActive(item, Boolean(value))}
                    />
                    Ativo
                  </label>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editing?.id ? 'Editar trabalho' : 'Novo trabalho'}
            </DialogTitle>
            <DialogDescription>
              A foto aparece na home dentro da seção Portfólio. Itens inativos ficam ocultos.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label>Foto *</Label>
                <Input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => onPickFile(event.target.files?.[0] ?? null)}
                />
                {(preview || (editing.id && imageUrl(editing as PortfolioItem))) && (
                  <img
                    src={preview ?? imageUrl(editing as PortfolioItem)}
                    alt="Prévia do trabalho"
                    className="mt-2 aspect-[4/3] w-full rounded-xl border border-border object-cover"
                  />
                )}
                <p className="text-[11px] text-muted-foreground">
                  JPG, PNG ou WebP de até 10&nbsp;MB.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Título</Label>
                <Input
                  value={editing.title ?? ''}
                  onChange={(event) => field('title', event.target.value)}
                  placeholder="Ex.: Fachada de loja em ACM"
                />
              </div>
              <div className="space-y-2">
                <Label>Categoria (opcional)</Label>
                <Input
                  value={editing.category ?? ''}
                  onChange={(event) => field('category', event.target.value)}
                  placeholder="Ex.: Fachadas, Cartões, Banners"
                />
              </div>
              <div className="space-y-2">
                <Label>Descrição (opcional)</Label>
                <Textarea
                  value={editing.description ?? ''}
                  onChange={(event) => field('description', event.target.value)}
                  placeholder="Detalhes do trabalho, material e acabamento."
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
                  Ativo na home
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar item'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este trabalho?</AlertDialogTitle>
            <AlertDialogDescription>
              A foto deixa de aparecer no portfólio da home e não é possível desfazer.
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
