import { useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { errorMessage } from '@/lib/format'
import { renderFacePng } from '@/lib/letterExport'
import {
  createLetterDesign,
  createLetterElement,
  getLetterSize,
  LETTER_FACES,
  LETTER_LINE_COLORS,
  LETTER_PAPER_COLORS,
  LETTER_SIZES,
  LETTER_TEMPLATES,
  type LetterDesign,
  type LetterElement,
  type LetterFace,
} from '@/lib/letterPaper'
import { letterSubmissionsService } from '@/services/letterSubmissions'
import { LetterArtPicker } from './LetterArtPicker'
import { LetterCanvas } from './LetterCanvas'
import { LetterElementControls } from './LetterElementControls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{title}</p>
      {children}
    </div>
  )
}

/** Editor do papel de carta: modelo, tamanho, frente e verso, artes e envio ao admin. */
export function LetterDesigner() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [design, setDesign] = useState<LetterDesign>(createLetterDesign)
  const [face, setFace] = useState<LetterFace>('front')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [customerName, setCustomerName] = useState('')
  const [sending, setSending] = useState(false)

  const elements = design.faces[face]
  const selected = elements.find((el) => el.id === selectedId) ?? null
  const { width, height } = getLetterSize(design.size)

  const updateFaceElements = (fn: (list: LetterElement[]) => LetterElement[]) =>
    setDesign((d) => ({ ...d, faces: { ...d.faces, [face]: fn(d.faces[face]) } }))

  const addArt = (artId: string) => {
    const el = createLetterElement(artId, width / 2, height / 2)
    updateFaceElements((list) => [...list, el])
    setSelectedId(el.id)
  }

  const moveElement = (id: string, x: number, y: number) =>
    updateFaceElements((list) => list.map((el) => (el.id === id ? { ...el, x, y } : el)))

  const patchSelected = (patch: Partial<LetterElement>) => {
    if (!selectedId) return
    updateFaceElements((list) =>
      list.map((el) => (el.id === selectedId ? { ...el, ...patch } : el)),
    )
  }

  const removeSelected = () => {
    if (!selectedId) return
    updateFaceElements((list) => list.filter((el) => el.id !== selectedId))
    setSelectedId(null)
  }

  const changeFace = (next: LetterFace) => {
    setFace(next)
    setSelectedId(null)
  }

  const handleSend = async () => {
    if (!customerName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Informe seu nome',
        description: 'O nome ajuda a Angelo Design a identificar o seu modelo.',
      })
      return
    }
    setSending(true)
    try {
      const [front, back] = await Promise.all([
        renderFacePng(design, 'front'),
        renderFacePng(design, 'back'),
      ])
      const form = new FormData()
      form.append('customer', user?.id ?? '')
      form.append('customer_name', customerName.trim())
      form.append('template', design.template)
      form.append('size', design.size)
      form.append('paper_color', design.paper)
      form.append('faces_data', JSON.stringify(design))
      form.append('front_image', new File([front], 'frente.png', { type: 'image/png' }))
      form.append('back_image', new File([back], 'verso.png', { type: 'image/png' }))
      form.append('status', 'novo')
      await letterSubmissionsService.submit(form)
      toast({
        title: 'Modelo enviado!',
        description: 'A Angelo Design recebeu o seu papel de carta e entrará em contato.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível enviar',
        description: errorMessage(error),
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="container-page py-10">
      <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
        <div className="space-y-6">
          <Section title="Modelo">
            <div className="grid grid-cols-2 gap-2">
              {LETTER_TEMPLATES.map((t) => (
                <Button
                  key={t.id}
                  type="button"
                  size="sm"
                  variant={design.template === t.id ? 'default' : 'outline'}
                  onClick={() => setDesign((d) => ({ ...d, template: t.id }))}
                >
                  {t.label}
                </Button>
              ))}
            </div>
          </Section>

          <Section title="Tamanho">
            <div className="grid gap-2">
              {LETTER_SIZES.map((s) => (
                <Button
                  key={s.id}
                  type="button"
                  size="sm"
                  variant={design.size === s.id ? 'default' : 'outline'}
                  className="justify-start"
                  onClick={() => setDesign((d) => ({ ...d, size: s.id }))}
                >
                  {s.label}
                </Button>
              ))}
            </div>
          </Section>

          <Section title="Cor do papel">
            <div className="flex flex-wrap gap-2">
              {LETTER_PAPER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Papel ${c.label}`}
                  title={c.label}
                  onClick={() => setDesign((d) => ({ ...d, paper: c.id }))}
                  className={cn(
                    'h-8 w-8 rounded-full border border-black/10 transition',
                    design.paper === c.id && 'ring-2 ring-primary ring-offset-2',
                  )}
                  style={{ backgroundColor: c.id }}
                />
              ))}
            </div>
          </Section>

          <Section title="Cor das linhas">
            <div className="flex flex-wrap items-center gap-2">
              {LETTER_LINE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Linhas ${c.label}`}
                  title={c.label}
                  onClick={() => setDesign((d) => ({ ...d, lineColor: c.id }))}
                  className={cn(
                    'h-8 w-8 rounded-full border border-black/10 transition',
                    design.lineColor === c.id && 'ring-2 ring-primary ring-offset-2',
                  )}
                  style={{ backgroundColor: c.id }}
                />
              ))}
              <label
                className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full border border-black/10"
                title="Cor personalizada"
                aria-label="Cor personalizada para as linhas"
              >
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
                  }}
                />
                <input
                  type="color"
                  value={design.lineColor}
                  onChange={(e) => setDesign((d) => ({ ...d, lineColor: e.target.value }))}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>
          </Section>

          <Section title="Adicionar desenhos, flores e vetores">
            <LetterArtPicker onPick={addArt} />
          </Section>

          {selected && (
            <LetterElementControls
              element={selected}
              onChange={patchSelected}
              onRemove={removeSelected}
            />
          )}

          <div className="space-y-2 rounded-xl border border-border p-4">
            <Label htmlFor="letter-customer">Seu nome</Label>
            <Input
              id="letter-customer"
              value={customerName}
              maxLength={180}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nome para identificar o pedido"
            />
            <Button
              type="button"
              className="mt-2 w-full rounded-full"
              onClick={handleSend}
              disabled={sending}
            >
              {sending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Enviar para a Angelo Design
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex gap-2">
            {LETTER_FACES.map((f) => (
              <Button
                key={f.id}
                type="button"
                variant={face === f.id ? 'default' : 'outline'}
                className="rounded-full"
                onClick={() => changeFace(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <LetterCanvas
            design={design}
            face={face}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={moveElement}
          />
          <p className="text-center text-xs text-muted-foreground">
            Clique em um elemento para selecionar e arraste para mover. Use os controles ao lado
            para cor, opacidade, tamanho e rotação. A pré-visualização é a mesma imagem enviada para
            impressão.
          </p>
        </div>
      </div>
    </section>
  )
}
