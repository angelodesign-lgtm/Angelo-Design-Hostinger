import { useEffect, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { DocumentPrintPages } from './DocumentPrintPages'
import type { DocPayloadData } from './DocumentPrintView'
import type { DocumentAssets } from './useDocumentAssets'
import printCss from './printDoc.css?raw'

/**
 * Janela DEDICADA de impressão: abre uma aba/janela limpa contendo somente o
 * documento (sem modal, sem transform, sem rolagem herdada do painel) e dispara
 * window.print() de lá. O HTML/CSS das peças é o MESMO do preview — as classes
 * Tailwind são embutidas na janela e a logo/QR entram como URLs absolutas
 * (mesma origem do backend), de modo que o PDF sai idêntico à visualização.
 *
 * A paginação é assíncrona (DocumentPrintPages mede as linhas antes de montar
 * as folhas) e sinaliza via atributo data-doc-ready; esta janela só dispara
 * window.print() depois que o atributo aparece (ou num timeout de segurança).
 */

let root: Root | null = null
let win: Window | null = null

export function closePrintWindow() {
  win?.close()
  win = null
  root?.unmount()
  root = null
}

export async function openPrintWindow(data: DocPayloadData, assets: DocumentAssets) {
  // Reaproveita a janela já aberta; senão abre uma nova (popup bloqueada →
  // cai para um iframe oculto, que imprime sem exigir permissão de popup).
  let target = win && !win.closed ? win : null
  if (!target) {
    target = window.open('', 'angelo-doc-print', 'width=980,height=1000')
    if (target) win = target
  }

  const html = buildShellHtml(assets)
  const mount = target ? writeWindow(target, html) : mountInIframe(html)
  const owner = target ?? mount.ownerDocument.defaultView!

  // Nova escrita derruba a árvore anterior: sempre um root novo.
  const nextRoot = createRoot(mount)
  if (root) root.unmount()
  root = nextRoot
  root.render(<DocumentPrintPages data={data} assets={assets} />)

  // A paginação é medida (assíncrona) e as folhas finais só existem depois dela:
  // espera data-doc-ready primeiro, e só então as imagens de TODAS as folhas
  // (logo, marca d'água, QR de cada página) antes de imprimir.
  const doc = mount.ownerDocument ?? owner.document
  await waitForPagination(mount)
  await waitForImages(doc)
  owner.focus()
  owner.print()
}

function writeWindow(target: Window, html: string): HTMLElement {
  target.document.open()
  target.document.write(html)
  target.document.close()
  return target.document.getElementById('doc-root')!
}

/** Fallback sem popup: iframe oculto na própria página, imprimindo seu conteúdo. */
function mountInIframe(html: string): HTMLElement {
  let frame = document.getElementById('angelo-print-frame') as HTMLIFrameElement | null
  if (!frame) {
    frame = document.createElement('iframe')
    frame.id = 'angelo-print-frame'
    frame.setAttribute('aria-hidden', 'true')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'
    document.body.appendChild(frame)
  }
  // srcdoc navega de forma assíncrona e APAGARIA o conteúdo montado — escreve
  // direto no contentDocument (doc.write), como na janela dedicada.
  const doc = frame.contentDocument!
  doc.open()
  doc.write(html)
  doc.close()
  return doc.getElementById('doc-root')!
}

/** Cabeçalho da janela de impressão: Tailwind (CDN do site, mesmo build) +
 * estilos de folha/marca d'água/numeração. */
function buildShellHtml(assets: DocumentAssets): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Documento — Angelo Design</title>
    <link rel="stylesheet" href="${tailwindUrl()}" />
    <style>${printCss}</style>
  </head>
  <body>
    <div id="doc-root"></div>
  </body>
</html>`
}

/** URL do CSS compilado do site (mesmo bundle): garante as mesmas classes do
 * preview. Em dev cai no CDN do Tailwind para não depender do HMR. */
function tailwindUrl(): string {
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
  const built = links.map((l) => l.href).find((href) => href && !href.includes('dev'))
  return built ?? 'https://cdn.tailwindcss.com'
}

function waitForImages(doc: Document): Promise<void> {
  const imgs = Array.from(doc.images ?? [])
  return Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true })
            img.addEventListener('error', () => resolve(), { once: true })
          }),
    ),
  ).then(() => undefined)
}

/** Espera o DocumentPrintPages terminar a paginação medida (data-doc-ready). */
function waitForPagination(mount: HTMLElement): Promise<void> {
  const doc = mount.ownerDocument ?? document
  return new Promise((resolve) => {
    const done = () => {
      clearInterval(poll)
      resolve()
    }
    // Timeout de segurança: imprime mesmo assim (evita travar o fluxo se a
    // medição falhar por algum motivo excepcional).
    const timeout = setTimeout(done, 5000)
    const poll = setInterval(() => {
      if (mount.hasAttribute('data-doc-ready')) {
        clearTimeout(timeout)
        done()
      }
    }, 100)
  })
}
