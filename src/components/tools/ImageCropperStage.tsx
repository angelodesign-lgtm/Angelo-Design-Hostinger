import { useEffect, useRef } from 'react'
import { Move } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CornerId, CropRect, DragKind } from '@/lib/imageCrop'

const CORNER_CLASS: Record<CornerId, string> = {
  nw: '-left-2.5 -top-2.5 cursor-nwse-resize',
  ne: '-right-2.5 -top-2.5 cursor-nesw-resize',
  sw: '-bottom-2.5 -left-2.5 cursor-nesw-resize',
  se: '-bottom-2.5 -right-2.5 cursor-nwse-resize',
}

const CORNERS: CornerId[] = ['nw', 'ne', 'sw', 'se']

interface ImageCropperStageProps {
  imageUrl: string
  naturalWidth: number
  naturalHeight: number
  crop: CropRect
  cropWidth: string
  cropHeight: string
  dragging: DragKind | null
  onStartDrag: (kind: DragKind) => (e: React.PointerEvent) => void
}

/**
 * Área interativa de recorte: a imagem com o retângulo por cima,
 * alças nos 4 cantos (área de toque de 24px, ok no celular) e arraste do todo.
 */
export function ImageCropperStage({
  imageUrl,
  naturalWidth,
  naturalHeight,
  crop,
  cropWidth,
  cropHeight,
  dragging,
  onStartDrag,
}: ImageCropperStageProps) {
  const imgRef = useRef<HTMLImageElement>(null)

  // Os listeners globais acompanham o ponteiro mesmo fora da imagem (mouse e toque).
  useEffect(() => {
    if (!dragging) return
    const onMove = (e: PointerEvent) => {
      // A conversão px de tela → px da imagem fica no pai, via onStartDrag.
      window.dispatchEvent(
        new CustomEvent('imagecropper:pointermove', {
          detail: { clientX: e.clientX, clientY: e.clientY },
        }),
      )
    }
    const onUp = () => window.dispatchEvent(new CustomEvent('imagecropper:pointerup'))
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragging])

  return (
    <div>
      <div className="relative select-none overflow-hidden rounded-2xl border border-border">
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Imagem em edição"
          className="block w-full"
          draggable={false}
        />
        <div className="absolute inset-0" style={{ pointerEvents: dragging ? 'none' : undefined }}>
          {/* Retângulo de recorte (arrastável) */}
          <div
            role="application"
            aria-label="Área de recorte"
            onPointerDown={onStartDrag('move')}
            className="absolute cursor-move touch-none border-2 border-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
            style={{
              left: `${(crop.x / naturalWidth) * 100}%`,
              top: `${(crop.y / naturalHeight) * 100}%`,
              width: `${(crop.w / naturalWidth) * 100}%`,
              height: `${(crop.h / naturalHeight) * 100}%`,
            }}
          >
            <span className="pointer-events-none absolute -top-7 left-0 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">
              {cropWidth} × {cropHeight} px
            </span>
            {CORNERS.map((corner) => (
              <button
                key={corner}
                type="button"
                aria-label={`Alça ${corner}`}
                onPointerDown={onStartDrag(corner)}
                className={cn(
                  'absolute h-6 w-6 touch-none rounded-full border-[3px] border-primary bg-white shadow-md transition hover:scale-110',
                  CORNER_CLASS[corner],
                )}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Move className="h-3.5 w-3.5" />
        Arraste dentro do retângulo para mover e puxe as alças dos cantos para redimensionar.
      </p>
    </div>
  )
}
