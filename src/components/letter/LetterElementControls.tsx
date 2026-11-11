import { Trash2 } from 'lucide-react'
import { getLetterArt } from '@/lib/letterArt'
import { LETTER_ART_COLORS, type LetterElement } from '@/lib/letterPaper'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface LetterElementControlsProps {
  element: LetterElement
  onChange: (patch: Partial<LetterElement>) => void
  onRemove: () => void
}

/** Ajustes do elemento selecionado: cor, opacidade, tamanho e rotação. */
export function LetterElementControls({ element, onChange, onRemove }: LetterElementControlsProps) {
  const label = getLetterArt(element.art)?.label ?? 'Elemento'

  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{label}</p>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          <Trash2 className="mr-1 h-4 w-4" /> Remover
        </Button>
      </div>

      <div className="space-y-2">
        <Label>Cor</Label>
        <div className="flex flex-wrap gap-2">
          {LETTER_ART_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Cor ${color}`}
              onClick={() => onChange({ color })}
              className={cn(
                'h-7 w-7 rounded-full border border-black/10 transition',
                element.color === color && 'ring-2 ring-primary ring-offset-2',
              )}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="letter-opacity">Opacidade: {Math.round(element.opacity * 100)}%</Label>
        <input
          id="letter-opacity"
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.round(element.opacity * 100)}
          onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
          className="w-full accent-primary"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="letter-size">Tamanho: {element.size} mm</Label>
        <input
          id="letter-size"
          type="range"
          min={8}
          max={120}
          step={1}
          value={element.size}
          onChange={(e) => onChange({ size: Number(e.target.value) })}
          className="w-full accent-primary"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="letter-rotation">Rotação: {element.rotation}°</Label>
        <input
          id="letter-rotation"
          type="range"
          min={-180}
          max={180}
          step={1}
          value={element.rotation}
          onChange={(e) => onChange({ rotation: Number(e.target.value) })}
          className="w-full accent-primary"
        />
      </div>
    </div>
  )
}
