import type { ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import printCss from './printDoc.css?raw'
import { normalizeWhatsApp } from '@/lib/format'

/**
 * Geração do PDF do documento do painel client-side e envio pelo WhatsApp.
 *
 * As bibliotecas (html2canvas-pro — variante com suporte a oklch/color-mix do
 * Tailwind v4 — e jsPDF) entram por CDN em import dinâmico: o package.json é
 * protegido contra escrita pela IA e as libs só são necessárias quando o
 * usuário clica em "Enviar por WhatsApp".
 *
 * Fluxo:
 *  1. Monta a peça de impressão REAL do documento (DocumentPrintPages — a mesma
 *     da janela de impressão) num contêiner fora da tela, com o printDoc.css
 *     escopado ao contêiner (os seletores globais `*` e `html, body` viram o
 *     contêiner, para não afetar o painel);
 *  2. Espera a paginação medida terminar (data-doc-ready) e captura cada folha
 *     A4 com html2canvas, montando o PDF com jsPDF;
 *  3. Web Share API com arquivos (navigator.canShare({ files }) — celulares):
 *     abre o seletor nativo e o usuário escolhe o WhatsApp;
 *  4. Sem suporte: baixa o PDF e abre o WhatsApp (wa.me) com mensagem pronta
 *     instruindo a anexar o arquivo baixado.
 */

// URLs versionadas das libs via CDN (esm.sh resolve as dependências entre si).
const CDN_HTML2CANVAS = 'https://esm.sh/html2canvas-pro@1.5.8'
const CDN_JSPDF = 'https://esm.sh/jspdf@2.5.2'

const ROOT_ID = 'angelo-doc-pdf-root'

/** Número da loja, usado quando o documento não tem telefone do cliente. */
export const STORE_WHATSAPP = '(64) 9 9264-2950'

/**
 * Gera o Blob do PDF a partir da peça React do documento (DocumentPrintPages).
 * O contêiner de captura é montado fora da tela e destruído ao final.
 */
export async function buildDocumentPdf(content: ReactElement): Promise<Blob> {
  const [html2canvasMod, jspdfMod] = await Promise.all([
    import(/* @vite-ignore */ CDN_HTML2CANVAS),
    import(/* @vite-ignore */ CDN_JSPDF),
  ])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const html2canvas: any = html2canvasMod.default ?? html2canvasMod
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { jsPDF }: any = jspdfMod.default ?? jspdfMod

  const host = document.createElement('div')
  host.id = ROOT_ID
  host.setAttribute('aria-hidden', 'true')
  host.style.position = 'fixed'
  host.style.left = '-10000px'
  host.style.top = '0'
  host.style.width = '210mm'
  host.style.background = '#ffffff'
  host.style.zIndex = '-1'
  host.style.pointerEvents = 'none'

  const style = document.createElement('style')
  style.textContent = scopedPrintCss()
  document.head.appendChild(style)
  document.body.appendChild(host)

  let root: Root | null = null
  try {
    root = createRoot(host)
    root.render(content)

    const sheets = await waitForSheets(host)
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
    const pageW = pdf.internal.pageSize.getWidth()
    const pageH = pdf.internal.pageSize.getHeight()

    for (let i = 0; i < sheets.length; i++) {
      const canvas = await html2canvas(sheets[i], {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      })
      if (i > 0) pdf.addPage('a4', 'portrait')
      // A folha já é A4 (210mm de largura): ocupa a página inteira do PDF.
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, pageH)
    }
    return pdf.output('blob')
  } finally {
    root?.unmount()
    host.remove()
    style.remove()
  }
}

/**
 * printDoc.css foi escrito para a janela dedicada de impressão: o seletor `*`
 * (reset) e `html, body` afetariam o painel inteiro. Aqui os dois viram o
 * contêiner de captura; as classes da folha (.doc-sheet, .doc-watermark,
 * .doc-page-number, .doc-footer-bar) são exclusivas e não precisam de escopo.
 */
function scopedPrintCss(): string {
  return printCss
    .replace('* {', `#${ROOT_ID}, #${ROOT_ID} * {`)
    .replace('html,\nbody {', `#${ROOT_ID} {`)
}

/** Espera a paginação medida (data-doc-ready) e devolve as folhas montadas. */
async function waitForSheets(host: HTMLElement): Promise<HTMLElement[]> {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const ready = host.querySelector('[data-doc-ready]')
    const sheets = Array.from(host.querySelectorAll<HTMLElement>('.doc-sheet'))
    if (ready && sheets.length > 0) return sheets
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Tempo esgotado ao renderizar o documento para PDF.')
}

/**
 * Envia o PDF: Web Share com arquivo quando o navegador suporta (celulares —
 * compartilha direto no WhatsApp); senão baixa o PDF e abre o WhatsApp com
 * mensagem pronta instruindo a anexar o arquivo. Retorna o que aconteceu,
 * para o toast da página.
 */
export async function shareDocumentPdf(options: {
  blob: Blob
  fileName: string
  /** Telefone do cliente do documento, se houver. */
  customerPhone?: string
  /** Telefone da loja, usado quando o documento não tem telefone do cliente. */
  fallbackPhone: string
  docLabel: string
  docNumberLabel: string
  totalLabel: string
}): Promise<'shared' | 'downloaded'> {
  const { blob, fileName, customerPhone, fallbackPhone, docLabel, docNumberLabel, totalLabel } =
    options
  const file = new File([blob], fileName, { type: 'application/pdf' })

  // 1) Web Share API com arquivos (Android/iOS): compartilha direto no WhatsApp.
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean
  }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `${docLabel} ${docNumberLabel}`,
        text: `${docLabel} ${docNumberLabel} da Angelo Design — total ${totalLabel}.`,
      })
      return 'shared'
    } catch (error) {
      // Usuário cancelou o compartilhamento: não é erro e não cai no fallback.
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared'
      // Outras falhas caem no fallback abaixo.
    }
  }

  // 2) Fallback: baixa o PDF e abre o WhatsApp com mensagem pronta.
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)

  const number = normalizeWhatsApp(
    customerPhone && customerPhone.trim() ? customerPhone : fallbackPhone,
  )
  const message = [
    `Segue o ${docLabel} ${docNumberLabel} da Angelo Design — total ${totalLabel}.`,
    `O PDF "${fileName}" acabou de ser baixado neste dispositivo: anexe o arquivo nesta conversa para enviar.`,
  ].join('\n')
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
  return 'downloaded'
}
