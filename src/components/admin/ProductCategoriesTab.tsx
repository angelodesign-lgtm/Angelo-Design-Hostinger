import { FolderPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LoadingState } from '@/components/LoadingState'
import { EmptyState } from '@/components/EmptyState'
import { errorMessage } from '@/lib/format'
import { productCategoriesService } from '@/services/store'
import type { ProductCategory } from '@/lib/types'

// Categorias de produto no painel: árvore pai → subcategorias (1 nível).
// "parent" guarda o ID da categoria-pai; vazio = categoria principal.
interface CategoryNode {
  category: ProductCategory
  children: ProductCategory[]
}

function buildTree(categories: ProductCategory[]): CategoryNode[] {
  const roots = categories.filter((c) => !c.parent)
  const childrenOf = (id: string) => categories.filter((c) => c.parent === id)
  return roots.map((category) => ({ category, children: childrenOf(category.id) }))
}

export function ProductCategoriesTab({ onChanged }: { onChanged?: () => void }) {
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', parent: '', sort: 0, active: true })

  const load = async () => {
    setLoading(true)
    try {
      setCategories(await productCategoriesService.list())
    } catch (err) {
      toast({ title: 'Erro ao carregar categorias', description: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const resetForm = () => {
    setEditingId(null)
    setForm({ name: '', parent: '', sort: 0, active: true })
  }

  const startEdit = (category: ProductCategory) => {
    setEditingId(category.id)
    setForm({
      name: category.name,
      parent: category.parent ?? '',
      sort: category.sort ?? 0,
      active: category.active,
    })
  }

  // Categorias candidatas a pai: exclui a própria (não pode ser pai de si
  // mesma) e as subcategorias existentes (1 nível de hierarquia).
  const parentOptions = useMemo(
    () => categories.filter((c) => c.id !== editingId && !c.parent),
    [categories, editingId],
  )

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) {
      toast({ title: 'Informe o nome da categoria' })
      return
    }
    setSaving(true)
    try {
      const data = {
        name: form.name.trim(),
        parent: form.parent || '',
        sort: Number(form.sort) || 0,
        active: form.active,
      }
      if (editingId) {
        await productCategoriesService.update(editingId, data)
        toast({ title: 'Categoria atualizada' })
      } else {
        await productCategoriesService.create(data)
        toast({ title: 'Categoria criada' })
      }
      resetForm()
      await load()
      onChanged?.()
    } catch (err) {
      toast({ title: 'Erro ao salvar categoria', description: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (category: ProductCategory) => {
    if (
      !window.confirm(
        `Excluir a categoria "${category.name}"? As subcategorias ficam como categorias principais.`,
      )
    )
      return
    try {
      // Subcategorias perdem o pai em vez de desaparecer.
      const children = categories.filter((c) => c.parent === category.id)
      await Promise.all(
        children.map((child) => productCategoriesService.update(child.id, { parent: '' })),
      )
      await productCategoriesService.remove(category.id)
      if (editingId === category.id) resetForm()
      toast({ title: 'Categoria excluída' })
      await load()
      onChanged?.()
    } catch (err) {
      toast({ title: 'Erro ao excluir categoria', description: errorMessage(err) })
    }
  }

  const toggleActive = async (category: ProductCategory) => {
    try {
      await productCategoriesService.update(category.id, { active: !category.active })
      await load()
    } catch (err) {
      toast({ title: 'Erro ao atualizar categoria', description: errorMessage(err) })
    }
  }

  const tree = buildTree(categories)

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-card p-4 self-start">
        <h3 className="font-semibold text-sm">
          {editingId ? 'Editar categoria' : 'Nova categoria'}
        </h3>
        <div className="space-y-1.5">
          <Label htmlFor="cat-name">Nome *</Label>
          <Input
            id="cat-name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ex.: Cartões de visita"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label>Categoria pai (opcional)</Label>
          <Select
            value={form.parent || 'none'}
            onValueChange={(value) =>
              setForm((f) => ({ ...f, parent: value === 'none' ? '' : value }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="Nenhuma (categoria principal)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Nenhuma (categoria principal)</SelectItem>
              {parentOptions.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Escolha uma categoria principal para criar uma subcategoria.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cat-sort">Ordem</Label>
          <Input
            id="cat-sort"
            type="number"
            value={form.sort}
            onChange={(e) => setForm((f) => ({ ...f, sort: Number(e.target.value) }))}
          />
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <Label htmlFor="cat-active" className="cursor-pointer">
            Ativa (aparece na loja)
          </Label>
          <Switch
            id="cat-active"
            checked={form.active}
            onCheckedChange={(checked) => setForm((f) => ({ ...f, active: checked }))}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={saving} className="flex-1">
            {saving ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Criar categoria'}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
          )}
        </div>
      </form>

      <div className="rounded-lg border bg-card">
        {loading ? (
          <LoadingState />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={FolderPlus}
            title="Nenhuma categoria"
            description="Cadastre a primeira categoria ao lado — ela aparece na loja."
          />
        ) : (
          <div className="divide-y">
            {tree.map((node) => (
              <div key={node.category.id} className="p-3">
                <CategoryRow
                  category={node.category}
                  childCount={node.children.length}
                  onEdit={() => startEdit(node.category)}
                  onDelete={() => handleDelete(node.category)}
                  onToggle={() => toggleActive(node.category)}
                />
                {node.children.length > 0 && (
                  <div className="ml-6 mt-1 space-y-1 border-l pl-3">
                    {node.children.map((child) => (
                      <CategoryRow
                        key={child.id}
                        category={child}
                        onEdit={() => startEdit(child)}
                        onDelete={() => handleDelete(child)}
                        onToggle={() => toggleActive(child)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

interface CategoryRowProps {
  category: ProductCategory
  childCount?: number
  onEdit: () => void
  onDelete: () => void
  onToggle: () => void
}

function CategoryRow({ category, childCount, onEdit, onDelete, onToggle }: CategoryRowProps) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <div className="min-w-0">
        <span className="font-medium text-sm">{category.name}</span>
        {childCount ? (
          <span className="ml-2 text-xs text-muted-foreground">
            {childCount} subcategoria{childCount > 1 ? 's' : ''}
          </span>
        ) : null}
        {!category.active && (
          <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
            inativa
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="sm" onClick={onToggle}>
          {category.active ? 'Desativar' : 'Ativar'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          Editar
        </Button>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={onDelete}>
          Excluir
        </Button>
      </div>
    </div>
  )
}
