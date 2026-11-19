import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { getSiteLogo, setSiteLogoCache } from '@/services/siteLogo'

interface LogoProps {
  className?: string
  /** Compacto: mostra apenas a marca "A", sem o texto (menus/barra admin). */
  compact?: boolean
}

// Assina o evento global disparado quando a logo é salva/removida no painel,
// para que todas as telas abertas atualizem juntas.
function useSiteLogoUrl() {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let alive = true
    getSiteLogo().then((state) => {
      if (alive) setUrl(state.url)
    })
    const onChange = () => {
      getSiteLogo().then((state) => {
        if (alive) setUrl(state.url)
      })
    }
    window.addEventListener('angelo:site-logo-changed', onChange)
    return () => {
      alive = false
      window.removeEventListener('angelo:site-logo-changed', onChange)
    }
  }, [])
  return url
}

/** Logo do site: usa a logomarca salva no painel quando existir; enquanto
 * carrega (ou se não houver) mantém a logo embutida como fallback. */
export function Logo({ className, compact }: LogoProps) {
  const customUrl = useSiteLogoUrl()

  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt="Angelo Design"
        className={cn('h-9 w-auto object-contain', className)}
        onError={() => setSiteLogoCache('')}
      />
    )
  }

  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary font-display text-lg font-black text-white shadow-sm">
        A
      </span>
      {!compact && (
        <span className="font-display text-lg font-black tracking-tight text-foreground">
          Angelo<span className="text-primary">Design</span>
        </span>
      )}
    </span>
  )
}

export default Logo
