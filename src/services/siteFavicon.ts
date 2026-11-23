// Favicon do site (campo file site_favicon da coleção store_settings), pelo
// mesmo mecanismo da logo: a rota pública server-side GET /backend/v1/angelo/
// config devolve o caminho relativo + version e este serviço monta a URL
// completa com ?v= (cache-busting — favicons são cacheados agressivamente pelo
// navegador e o ícone antigo insistia em aparecer depois de trocar a imagem).
//
// Regra de ouro (causa do bug original): NÃO declarar <link rel="icon"> no
// index.html. Tags estáticas de ícone vencem as dinâmicas no navegador — este
// serviço garante a tag no head, remove qualquer outra tag de ícone solta e
// reanexa o nó para forçar re-avaliação do ícone.
import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { getSiteLogo } from '@/services/siteLogo'

const FAVICON_LINK_ID = 'angelo-dynamic-favicon'
const APPLE_LINK_ID = 'angelo-dynamic-apple-icon'
const DEFAULT_FAVICON = '/favicon.svg'

/** type do <link rel="icon"> a partir da extensão do arquivo. */
export function faviconMime(filename: string): string {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.ico')) return 'image/x-icon'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpg'
  return 'image/png'
}

/** Acrescenta ?v= (ou troca o valor) na URL para invalidar cache do ícone. */
function withCacheBust(url: string, version: string): string {
  if (!url || !version) return url
  try {
    const parsed = new URL(url, window.location.origin)
    parsed.searchParams.set('v', version)
    return parsed.toString()
  } catch {
    return url
  }
}

/** Remove TODA tag <link> de ícone que não seja a nossa (sobreviventes do
 * index.html antigo, extensões, temas etc.) — a dinâmica precisa ser a única. */
function removeForeignIconLinks() {
  const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel]'))
  for (const link of links) {
    const rel = link.getAttribute('rel')?.toLowerCase() ?? ''
    if (link.id === FAVICON_LINK_ID || link.id === APPLE_LINK_ID) continue
    if (
      rel === 'icon' ||
      rel === 'shortcut icon' ||
      rel === 'apple-touch-icon' ||
      rel === 'mask-icon'
    ) {
      link.remove()
    }
  }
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

/** Reanexa o <link> ao fim do head: o navegador re-avalia o favicon mesmo
 * quando o href só mudou de query string. */
function reattachLink(link: HTMLLinkElement) {
  if (link.parentNode) link.parentNode.removeChild(link)
  document.head.appendChild(link)
}

/** Aplica (ou restaura) o favicon do navegador. Com url vazio, volta ao
 * ícone padrão do template (/favicon.svg). version é o cache-buster. */
export function applyFavicon(url: string, filename = '', version = '') {
  removeForeignIconLinks()
  const [icon, apple] = ensureLinks()
  const target = withCacheBust(url || DEFAULT_FAVICON, version || String(Date.now()))
  const nextHref = target
  const nextType = url ? faviconMime(filename || url) : 'image/svg+xml'
  if (icon.getAttribute('href') !== nextHref || icon.getAttribute('type') !== nextType) {
    icon.type = nextType
    icon.href = nextHref
    reattachLink(icon)
  }
  if (apple.getAttribute('href') !== nextHref) {
    apple.href = nextHref
    reattachLink(apple)
  }
}

/** Busca a URL do favicon salva e aplica no <head>. Erros são silenciosos:
 * sem config/favicon, o ícone padrão do template é aplicado. */
export async function bootstrapFavicon(): Promise<void> {
  let url = ''
  let filename = ''
  let version = ''
  try {
    const res = await fetch(pb.buildURL('/backend/v1/angelo/config'))
    if (res.ok) {
      const data = (await res.json()) as { siteFavicon?: string; version?: string }
      version = data.version ?? ''
      if (data.siteFavicon) {
        url = pb.buildURL(data.siteFavicon)
        filename = data.siteFavicon.split('/').pop() ?? ''
      }
    }
  } catch {
    // silencioso: fallback = ícone padrão
  }
  applyFavicon(url, filename, version)
}

function faviconLinkHref(): string {
  const link = document.getElementById(FAVICON_LINK_ID) as HTMLLinkElement | null
  return link?.href ?? ''
}

/** Hook opcional: mantém o favicon em sincronia quando salvo/removido no
 * painel (mesmo evento global usado pela logo). */
export function useSiteFavicon() {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let alive = true
    const sync = () =>
      void bootstrapFavicon().then(() => {
        if (alive) setUrl(faviconLinkHref())
      })
    sync()
    window.addEventListener('angelo:site-logo-changed', sync)
    return () => {
      alive = false
      window.removeEventListener('angelo:site-logo-changed', sync)
    }
  }, [])
  return url
}

export { getSiteLogo }
