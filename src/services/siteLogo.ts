import pb from '@/lib/pocketbase/client'

// Logomarca do site (campo file site_logo da coleção store_settings).
// A coleção é admin-only, então a leitura pública vai pela rota server-side
// GET /backend/v1/angelo/config (hook angelo_checkout.pb.js), que devolve o
// caminho relativo do arquivo; a URL completa é montada com o base do cliente.
export interface SiteLogoState {
  url: string
  updatedAt: number
}

const CONFIG_ENDPOINT = '/backend/v1/angelo/config'
let cached: SiteLogoState | null = null
let inflight: Promise<SiteLogoState> | null = null

async function fetchLogo(): Promise<SiteLogoState> {
  let url = ''
  try {
    const res = await fetch(pb.buildURL(CONFIG_ENDPOINT))
    if (res.ok) {
      const data = (await res.json()) as { siteLogo?: string }
      if (data.siteLogo) url = pb.buildURL(data.siteLogo)
    }
  } catch {
    // Sem config/logomarca: mantém a logo embutida (fallback).
  }
  return { url, updatedAt: Date.now() }
}

/** Busca a URL da logomarca salva (cache em memória por sessão de página). */
export async function getSiteLogo(): Promise<SiteLogoState> {
  if (cached) return cached
  if (!inflight) {
    inflight = fetchLogo().then((state) => {
      cached = state
      inflight = null
      return state
    })
  }
  return inflight
}

/** Atualiza/limpa o cache depois de salvar ou remover a logo no painel. */
export function setSiteLogoCache(url: string) {
  cached = { url, updatedAt: Date.now() }
  window.dispatchEvent(new CustomEvent('angelo:site-logo-changed'))
}

/** Invalida o cache (nova sessão de página pega o valor fresco do servidor). */
export function invalidateSiteLogoCache() {
  cached = null
}

/** URL completa de um arquivo da coleção store_settings (padrão PocketBase).
 * A PocketBase aceita o id OU o nome da coleção na URL do arquivo — quando o
 * SDK não devolve collectionId (chega undefined), usamos o nome. */
export function storeSettingsFileUrl(collectionId: string, recordId: string, filename: string) {
  const collection = collectionId || 'store_settings'
  return pb.buildURL('/api/files/' + collection + '/' + recordId + '/' + filename)
}
