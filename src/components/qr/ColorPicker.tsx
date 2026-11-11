import type { ChangeEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function ColorPicker({
  label,
  value,
  onChange,
  swatches,
}: {
  label: string
  value: string
  onChange: (color: string) => void
  swatches: string[]
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {swatches.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Selecionar cor ${color}`}
              aria-pressed={value.toLowerCase() === color.toLowerCase()}
              onClick={() => onChange(color)}
              style={{ backgroundColor: color }}
              className={cn(
                'h-7 w-7 rounded-full border-2 transition',
                value.toLowerCase() === color.toLowerCase()
                  ? 'border-primary ring-2 ring-primary/30'
                  : 'border-border hover:scale-110',
              )}
            />
          ))}
        </div>
        <input
          type="color"
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
          className="h-9 w-10 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
          aria-label={label}
        />
      </div>
    </div>
  )
}
