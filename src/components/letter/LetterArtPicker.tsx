import { LETTER_ARTS, type LetterArtGroup } from '@/lib/letterArt'
import { Button } from '@/components/ui/button'

const GROUPS: LetterArtGroup[] = ['Flores', 'Desenhos', 'Vetores']

interface LetterArtPickerProps {
  onPick: (artId: string) => void
}

/** Seletor de artes vetoriais (flores, desenhos e vetores) para adicionar à face. */
export function LetterArtPicker({ onPick }: LetterArtPickerProps) {
  return (
    <div className="space-y-4">
      {GROUPS.map((group) => (
        <div key={group}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {LETTER_ARTS.filter((art) => art.group === group).map((art) => (
              <Button
                key={art.id}
                type="button"
                variant="outline"
                title={`Adicionar: ${art.label}`}
                aria-label={`Adicionar ${art.label}`}
                className="h-auto flex-col gap-1 p-2"
                onClick={() => onPick(art.id)}
              >
                <svg viewBox="-10 -10 20 20" className="h-9 w-9" aria-hidden="true">
                  <g dangerouslySetInnerHTML={{ __html: art.render('#ee0d98') }} />
                </svg>
                <span className="text-[10px] leading-tight">{art.label}</span>
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
