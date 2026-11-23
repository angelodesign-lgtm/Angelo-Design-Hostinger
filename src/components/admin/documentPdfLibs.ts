/**
 * Carregamento das bibliotecas de PDF (html2canvas-pro e jsPDF) por CDN.
 *
 * O package.json é protegido contra escrita pela IA, então as libs entram por
 * import dinâmico no clique de "Enviar por WhatsApp". A v0.0.93 usava esm.sh e
 * quebrava com "ī is not a constructor": a nova versão do html2canvas-pro
 * também exporta named exports, e o `mod.default` do esm.sh pode ser qualquer
 * coisa (o próprio módulo reexportado, um objeto de interop, etc.) — o código
 * antigo assumia que `default` era sempre a função e passava um objeto não
 * chamável como construtor.
 *
 * Estratégia atual:
 *  - jsDelivr `/npm/<pkg>@<ver>/+esm`: bundle oficial do npm reempacotado pelo
 *    jsDelivr (mesma distribuição que `npm install` baixaria, sem recompilação
 *    de terceiros);
 *  - esm.sh com `?mode=imports&bundle-experimental` como fallback;
 *  - em ambos, o export é NORMALIZADO aceitando default E named, e validado
 *    com `typeof x === 'function'` antes de virar construtor — se nada servir,
 *    erro claro (que cai no aviso da página com a alternativa "Imprimir /
 *    Salvar PDF"), nunca mais "X is not a constructor".
 */

export const CDN_HTML2CANVAS = 'https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/+esm'
export const CDN_JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm'

const FALLBACK_HTML2CANVAS = 'https://esm.sh/html2canvas-pro@1.5.8?mode=imports&bundle-experimental'
const FALLBACK_JSPDF = 'https://esm.sh/jspdf@2.5.2?mode=imports&bundle-experimental'

/** O export "certo" de um módulo de CDN: named conhecido, senão default,
 * senão o próprio namespace (quando ele É a função, caso do UMD). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pickExport(mod: any, names: string[]): unknown {
  for (const name of names) {
    if (typeof mod?.[name] === 'function') return mod[name]
  }
  if (typeof mod?.default?.default === 'function') return mod.default.default
  if (typeof mod?.default === 'function') return mod.default
  if (typeof mod === 'function') return mod
  return undefined
}

function asConstructor(value: unknown, label: string): (...args: unknown[]) => unknown {
  if (typeof value !== 'function') {
    throw new Error(
      `Biblioteca ${label} não pôde ser carregada do CDN (export inválido). ` +
        `Use o botão "Imprimir / Salvar PDF" para gerar o documento.`,
    )
  }
  return value as (...args: unknown[]) => unknown
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModule = any

async function importAny(url: string): Promise<AnyModule> {
  try {
    return await import(/* @vite-ignore */ url)
  } catch (error) {
    // Falha de rede/CDN: propaga com contexto (o chamador tem o fallback).
    throw error instanceof Error ? error : new Error(String(error))
  }
}

/** html2canvas-pro: default E named `html2canvas` existem nas duas formas. */
export async function loadHtml2Canvas(): Promise<
  (element: HTMLElement, options?: Record<string, unknown>) => Promise<HTMLCanvasElement>
> {
  const attempts = [CDN_HTML2CANVAS, FALLBACK_HTML2CANVAS]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lastError: any = null
  for (const url of attempts) {
    try {
      const mod = await importAny(url)
      const fn = pickExport(mod, ['html2canvas'])
      return asConstructor(fn, 'html2canvas-pro') as never
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('Não foi possível carregar o html2canvas-pro.')
}

/** jsPDF: construtor vem como named `jsPDF` (UMD/ESM) ou default (ESM). */
export async function loadJsPDF(): Promise<
  new (options?: Record<string, unknown>) => {
    internal: { pageSize: { getWidth(): number; getHeight(): number } }
    addPage(format?: string, orientation?: string): unknown
    addImage(
      data: string,
      format: string,
      x: number,
      y: number,
      width: number,
      height: number,
    ): unknown
    output(type: 'blob'): Blob
  }
> {
  const attempts = [CDN_JSPDF, FALLBACK_JSPDF]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let lastError: any = null
  for (const url of attempts) {
    try {
      const mod = await importAny(url)
      const fn = pickExport(mod, ['jsPDF'])
      return asConstructor(fn, 'jsPDF') as never
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new Error('Não foi possível carregar o jsPDF.')
}
