import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function DownloadButtons({
  disabled,
  onDownload,
}: {
  disabled: boolean
  onDownload: (kind: 'png' | 'svg') => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button
        type="button"
        disabled={disabled}
        onClick={() => onDownload('png')}
        className="h-11 rounded-full bg-white font-bold text-primary hover:bg-white/90"
      >
        <Download className="mr-2 h-4 w-4" /> Baixar PNG
      </Button>
      <Button
        type="button"
        disabled={disabled}
        onClick={() => onDownload('svg')}
        variant="outline"
        className="h-11 rounded-full border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"
      >
        <Download className="mr-2 h-4 w-4" /> Baixar SVG
      </Button>
    </div>
  )
}
