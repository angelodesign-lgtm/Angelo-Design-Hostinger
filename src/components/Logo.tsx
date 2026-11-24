import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { getSiteLogo, invalidateSiteLogoCache } from '@/services/siteLogo'

interface LogoProps {
  className?: string
  /** Compacto: mostra apenas a marca "A", sem o texto (menus/barra admin). */
  compact?: boolean
  /** Quando definido, a logo inteira vira um link para a rota (ex.: "/"). */
  to?: string
  /** Sobre fundo escuro: o texto da marca embutida fica branco para leitura. */
  onDark?: boolean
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
      // Revalida: força nova busca ao servidor em vez de ler o cache de sessão.
      invalidateSiteLogoCache()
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

// Se a imagem customizada falhar ao carregar (404, rede, formato), volta à
// logo embutida em vez de deixar o <img> quebrado na tela.
function useLogoWithFallback() {
  const customUrl = useSiteLogoUrl()
  const [failed, setFailed] = useState(false)
  const effective = customUrl && !failed ? customUrl : ''
  return { effective, onError: () => setFailed(true) }
}

/** Logo do site: usa a logomarca salva no painel quando existir; enquanto
 * carrega (ou se não houver) mantém a logo embutida como fallback. */
export function Logo({ className, compact, to, onDark }: LogoProps) {
  const { effective, onError } = useLogoWithFallback()

  const mark = effective ? (
    <img
      src={effective}
      alt="Angelo Design"
      className={cn('h-9 w-auto object-contain', className)}
      onError={onError}
    />
  ) : (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary font-display text-lg font-black text-white shadow-sm">
        A
      </span>
      {!compact && (
        <span
          className={cn(
            'font-display text-lg font-black tracking-tight',
            onDark ? 'text-white' : 'text-foreground',
          )}
        >
          Angelo<span className="text-primary">Design</span>
        </span>
      )}
    </span>
  )

  if (!to) return mark

  return (
    <Link
      to={to}
      className="inline-flex items-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      aria-label="Ir para a página inicial"
    >
      {mark}
    </Link>
  )
}

export default Logo
