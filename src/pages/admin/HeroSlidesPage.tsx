import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Link2,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'
import type { HeroSlide } from '@/lib/types'
import { heroSlidesService } from '@/services/store'
import { errorMessage } from '@/lib/format'
import pb from '@/lib/pocketbase/client'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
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

export default function HeroSlidesPage() {
  const { toast } = useToast()
  const [slides, setSlides] = useState<HeroSlide[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Partial<HeroSlide> | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<HeroSlide | null>(null)

  const load = () =>
    heroSlidesService
      .list()
      .then(setSlides)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar os slides',
          description: errorMessage(error),
        }),
      )
      .finally(() => setLoading(false))
  useEffect(() => {
    void load()
  }, [])

  const field = <K extends keyof HeroSlide>(key: K, value: HeroSlide[K]) =>
    setEditing((item) => (item ? { ...item, [key]: value } : item))

  const openNew = () => {
    setEditing({ title: '', subtitle: '', sort: slides.length + 1, active: true })
    setFile(null)
    setPreview(null)
  }
  const openEdit = (slide: HeroSlide) => {
    setEditing(slide)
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
    const needsImage = !editing.id && !file
    if (needsImage) {
      return toast({ variant: 'destructive', title: 'Escolha uma imagem para o slide' })
    }
    setSaving(true)
    try {
      const data = {
        title: editing.title?.trim() ?? '',
        subtitle: editing.subtitle?.trim() ?? '',
        sort: Number(editing.sort ?? 0),
        active: Boolean(editing.active),
      }
      if (editing.id) await heroSlidesService.update(editing.id, data, file)
      else await heroSlidesService.create(data, file)
      setEditing(null)
      onPickFile(null)
      await load()
      toast({ title: 'Slide salvo' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao salvar', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await heroSlidesService.remove(deleting.id)
      setSlides((items) => items.filter((item) => item.id !== deleting.id))
      toast({ title: 'Slide removido' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao excluir', description: errorMessage(error) })
    } finally {
      setDeleting(null)
    }
  }

  const move = async (slide: HeroSlide, direction: 'up' | 'down') => {
    try {
      await heroSlidesService.move(slide.id, direction)
      await load()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao reordenar',
        description: errorMessage(error),
      })
    }
  }

  const toggleActive = async (slide: HeroSlide, value: boolean) => {
    setSlides((items) =>
      items.map((item) => (item.id === slide.id ? { ...item, active: value } : item)),
    )
    try {
      await heroSlidesService.update(slide.id, { active: value })
      toast({ title: value ? 'Slide ativado' : 'Slide ocultado' })
    } catch (error) {
      setSlides((items) =>
        items.map((item) => (item.id === slide.id ? { ...item, active: !value } : item)),
      )
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: errorMessage(error),
      })
    }
  }

  const slidesUrl = (slide: HeroSlide) =>
    slide.image ? pb.files.getURL(slide as never, slide.image) : ''

  return (
    <>
      <AdminPageHeader
        title="Slides do Hero"
        description="Imagens do carrossel da página inicial: ordem, texto por slide e ativo/inativo."
        action={
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            Novo slide
          </Button>
        }
      />
      {loading ? (
        <LoadingState />
      ) : slides.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <ImageIcon className="mx-auto h-10 w-10 text-muted-foreground/50" />
          <p className="mt-3 font-display text-lg font-bold">Nenhum slide cadastrado</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            O hero da home continua com o visual atual até você cadastrar o primeiro slide ativo.
          </p>
          <Button className="mt-5" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            Cadastrar slide
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {slides.map((slide, index) => (
            <article
              key={slide.id}
              className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
                slide.active ? 'border-primary/20' : 'border-border opacity-65'
              }`}
            >
              <div className="relative aspect-[16/9] bg-muted">
                {slide.image && (
                  <img
                    src={slidesUrl(slide)}
                    alt={slide.title || 'Slide do hero'}
                    className="h-full w-full object-cover"
                  />
                )}
                <span
                  className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    slide.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {slide.active ? 'Ativo' : 'Inativo'}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white">
                  #{index + 1}
                </span>
              </div>
              <div className="p-5">
                <h2 className="font-display text-lg font-bold">
                  {slide.title || 'Sem título (texto fixo da home)'}
                </h2>
                {slide.subtitle && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {slide.subtitle}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button variant="outline" size="sm" onClick={() => openEdit(slide)}>
                    Editar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => void move(slide, 'up')}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Subir
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={index === slides.length - 1}
                    onClick={() => void move(slide, 'down')}
                  >
                    Descer
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => setDeleting(slide)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-xs font-semibold">
                    <Checkbox
                      checked={slide.active}
                      onCheckedChange={(value) => void toggleActive(slide, Boolean(value))}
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
              {editing?.id ? 'Editar slide' : 'Novo slide'}
            </DialogTitle>
            <DialogDescription>
              A imagem troca automaticamente no carrossel do hero. Título e subtítulo são opcionais
              — sem eles, o hero mantém o texto fixo atual.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label>Imagem *</Label>
                <Input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => onPickFile(event.target.files?.[0] ?? null)}
                />
                {(preview || (editing.id && slidesUrl(editing as HeroSlide))) && (
                  <img
                    src={preview ?? slidesUrl(editing as HeroSlide)}
                    alt="Prévia do slide"
                    className="mt-2 aspect-[16/9] w-full rounded-xl border border-border object-cover"
                  />
                )}
                <p className="text-[11px] text-muted-foreground">
                  JPG, PNG ou WebP de até 10&nbsp;MB. Ideal: imagem larga (1600×900 ou maior).
                </p>
              </div>
              <div className="space-y-2">
                <Label>Título (opcional)</Label>
                <Input
                  value={editing.title ?? ''}
                  onChange={(event) => field('title', event.target.value)}
                  placeholder="Ex.: Sua marca merece ser vista."
                />
              </div>
              <div className="space-y-2">
                <Label>Subtítulo (opcional)</Label>
                <Input
                  value={editing.subtitle ?? ''}
                  onChange={(event) => field('subtitle', event.target.value)}
                  placeholder="Ex.: Soluções gráficas sob medida..."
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
                <label className="flex items-center gap-2 text-sm font-semibold pb-2">
                  <Checkbox
                    checked={editing.active}
                    onCheckedChange={(value) => field('active', Boolean(value))}
                  />
                  Slide ativo
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar slide'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este slide?</AlertDialogTitle>
            <AlertDialogDescription>
              A imagem deixa de aparecer no carrossel da home e não é possível desfazer.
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
