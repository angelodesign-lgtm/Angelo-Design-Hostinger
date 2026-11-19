/**
 * Removedor de Fundo — processamento 100% no navegador via @imgly/background-removal
 * (WASM + modelo ONNX, sem chave de API e sem custo por uso).
 *
 * A biblioteca é carregada sob demanda (import dinâmico de CDN) apenas quando o
 * visitante remove o fundo — assim o bundle inicial do site não aumenta. O modelo
 * (~40 MB na variante small) é baixado na 1ª execução e fica em cache no navegador
 * nas próximas (o wasm/onnx vêm do CDN do IMG.LY via config.publicPath padrão).
 */

export interface BackgroundRemovalProgress {
  /** Fração de 0 a 1 do progresso da operação (download do modelo ou processamento). */
  ratio: number
  /** Texto amigável do estágio atual, para exibir ao visitante. */
  stage: string
}

type ProgressCallback = (progress: BackgroundRemovalProgress) => void

/** Etapas do download, para traduzir a chave técnica em mensagem ao usuário. */
const STAGE_LABELS: Record<string, string> = {
  fetch: 'Baixando o modelo de IA',
  compute: 'Processando a imagem',
}

/** Modelo pequeno (~40 MB): carrega mais rápido e resolve bem a maioria dos casos. */
const MODEL = 'isnet_quint8' as const

/** ESM da biblioteca servido por CDN — resolvido em runtime, não no bundle. */
const LIBRARY_URL = 'https://esm.sh/@imgly/background-removal@1.7.0'

type RemoveBackgroundFn = (image: Blob, config?: Record<string, unknown>) => Promise<Blob>

type LibraryModule = { removeBackground: RemoveBackgroundFn }

let libraryPromise: Promise<LibraryModule> | null = null

function loadLibrary(): Promise<LibraryModule> {
  libraryPromise ??= import(/* @vite-ignore */ LIBRARY_URL).then((mod: unknown) => {
    const resolved = (mod as { removeBackground?: RemoveBackgroundFn }) ?? {}
    if (typeof resolved.removeBackground !== 'function') {
      throw new Error('Biblioteca de remoção de fundo não pôde ser carregada.')
    }
    return resolved as LibraryModule
  })
  return libraryPromise
}

/**
 * Pré-carrega a biblioteca (não o modelo) — chamado quando a ferramenta é aberta,
 * para reduzir a espera no primeiro clique em "Remover fundo".
 */
export function preloadBackgroundRemovalLibrary() {
  void loadLibrary().catch(() => {
    // Erro silencioso: a remoção em si vai reportar o problema quando for usada.
  })
}

/**
 * Remove o fundo de uma imagem no navegador. Sempre devolve PNG com transparência.
 * @param file imagem enviada (JPG, PNG ou WebP)
 * @param onProgress callback de progresso (0 a 1) com o estágio atual
 */
export async function removeImageBackground(file: Blob, onProgress: ProgressCallback) {
  onProgress({ ratio: 0, stage: 'Preparando a ferramenta' })
  const { removeBackground } = await loadLibrary()

  // O download do modelo é reportado por arquivo ("fetch:<nome>"); estimamos o
  // progresso geral combinando a fração baixada de cada arquivo visto.
  const DOWNLOAD_FRACTION = 0.75

  const seenFiles = new Map<string, number>()
  const result = await removeBackground(file, {
    model: MODEL,
    output: { format: 'image/png', quality: 0.9 },
    progress: (key: string, current: number, total: number) => {
      const [phase, fileName] = key.split(':') as [string, string | undefined]
      if (phase !== 'fetch' || !fileName || !total) {
        onProgress({ ratio: DOWNLOAD_FRACTION, stage: STAGE_LABELS.compute ?? 'Processando' })
        return
      }
      seenFiles.set(fileName, Math.min(current / total, 1))
      let sum = 0
      for (const ratio of seenFiles.values()) sum += ratio
      const files = Math.max(seenFiles.size, 1)
      onProgress({
        ratio: Math.min((sum / files) * DOWNLOAD_FRACTION, DOWNLOAD_FRACTION),
        stage: STAGE_LABELS.fetch ?? 'Baixando',
      })
    },
  })

  onProgress({ ratio: 1, stage: 'Concluído' })
  return result
}

/** Baixa um blob como arquivo PNG, nomeando com base no arquivo original. */
export function downloadBlobAsPng(blob: Blob, originalName?: string) {
  const base = originalName ? originalName.replace(/\.[^.]+$/, '') : 'imagem-sem-fundo'
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${base}-sem-fundo.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
