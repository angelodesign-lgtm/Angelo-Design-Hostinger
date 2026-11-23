// Favicon do site (campo file site_favicon da coleção store_settings), pelo
// mesmo mecanismo da logo: a rota pública server-side GET /backend/v1/angelo/
// config devolve o caminho relativo e este serviço monta a URL completa.
// Atualiza a tag <link rel="icon"> (e apple-touch-icon) no bootstrap do app,
// mantendo o ícone padrão do template (index.html) quando não há favicon.
import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { getSiteLogo } from '@/services/siteLogo'

const FAVICON_LINK_ID = 'angelo-dynamic-favicon'
const APPLE_LINK_ID = 'angelo-dynamic-apple-icon'

/** type do <link rel="icon"> a partir da extensão do arquivo. */
export function faviconMime(filename: string): string {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.ico')) return 'image/x-icon'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpg'
  return 'image/png'
}

/** Garante as tags <link> no <head> e devolve o par [favicon, appleTouch]. */
function ensureLinks(): [HTMLLinkElement, HTMLLinkElement] {
  let icon = document.getElementById(FAVICON_LINK_ID) as HTMLLinkElement | null
  if (!icon) {
    icon = document.createElement('link')
    icon.id = FAVICON_LINK_ID
    icon.rel = 'icon'
    document.head.appendChild(icon)
  }
  let apple = document.getElementById(APPLE_LINK_ID) as HTMLLinkElement | null
  if (!apple) {
    apple = document.createElement('link')
    apple.id = APPLE_LINK_ID
    apple.rel = 'apple-touch-icon'
    document.head.appendChild(apple)
  }
  return [icon, apple]
}

/** Aplica (ou restaura) o favicon do navegador. Com url vazio, volta ao
 * ícone padrão do template (/favicon.svg do index.html). */
export function applyFavicon(url: string, filename = '') {
  const [icon, apple] = ensureLinks()
  if (url) {
    icon.type = faviconMime(filename || url)
    icon.href = url
    apple.href = url
  } else {
    icon.removeAttribute('type')
    icon.href = '/favicon.svg'
    apple.href = '/favicon.svg'
  }
}

/** Busca a URL do favicon salva e aplica no <head>. Erros são silenciosos:
 * sem config/favicon, o ícone padrão do template permanece. */
export async function bootstrapFavicon(): Promise<void> {
  let url = ''
  let filename = ''
  try {
    const res = await fetch(pb.buildURL('/backend/v1/angelo/config'))
    if (res.ok) {
      const data = (await res.json()) as { siteFavicon?: string }
      if (data.siteFavicon) {
        url = pb.buildURL(data.siteFavicon)
        filename = data.siteFavicon.split('/').pop() ?? ''
      }
    }
  } catch {
    // silencioso: fallback = ícone padrão
  }
  applyFavicon(url, filename)
}

/** Hook opcional: mantém o favicon em sincronia quando salvo/removido no
 * painel (mesmo evento global usado pela logo). */
export function useSiteFavicon() {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let alive = true
    void bootstrapFavicon().then(() => {
      const link = document.getElementById(FAVICON_LINK_ID) as HTMLLinkElement | null
      if (alive && link) setUrl(link.href)
    })
    const onChange = () => {
      void bootstrapFavicon().then(() => {
        const link = document.getElementById(FAVICON_LINK_ID) as HTMLLinkElement | null
        if (alive && link) setUrl(link.href)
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

export { getSiteLogo }
