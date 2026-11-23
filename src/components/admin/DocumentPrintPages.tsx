import { useEffect, useRef, useState } from 'react'
import { money } from '@/lib/format'
import type { DocumentAssets } from './useDocumentAssets'
import type { DocPayloadData } from './DocumentPrintView'
import { DocHeader, DocFooterBar } from './docShared'

/**
 * Documento de impressão PAGINADO POR MEDIDA: renderiza primeiro uma árvore de
 * medição invisível com TODOS os itens, mede a altura real de cada linha (as
 * fontes e o CSS já aplicados), e só então distribui as linhas em folhas A4
 * fixas (272mm úteis) — nenhuma linha é cortada na quebra de página. Os itens
 * ficam TODOS na mesma página enquanto couberem; somente as linhas que não
 * couberem mais passam para a folha seguinte. Cada página repete logo + dados
 * da empresa + título/nº + marca d'água e traz a numeração "Página X de N" no
 * rodapé.
 *
 * A única exceção à regra "tudo na mesma página" é o bloco final (totais +
 * observações/recibo), que precisa caber inteiro: se os itens já preencheram a
 * página, o bloco vai para a folha seguinte — sem nunca cortar o texto.
 *
 * É renderizado dentro da janela dedicada de impressão (printWindow.tsx), que
 * abre uma aba limpa só com o documento e dispara window.print() de lá. O
 * atributo data-doc-ready avisa à janela quando a paginação terminou.
 */

const MM_TO_PX = 96 / 25.4
/** Altura útil da folha: 296mm menos o padding de 12mm em cima e embaixo. */
const SHEET_INNER_PX = (296 - 2 * 12) * MM_TO_PX
/** Folga de segurança para absorver diferenças de fonte/reflow. */
const BUFFER_PX = 12
/** Reserva para o rodapé fixo (QR + infos do site, ancorado a 10mm da base):
 * faixa livre até a base da folha + altura da peça medida (docFooterRef). */
const DOC_FOOTER_RESERVE = (h: number) => h + 24 * MM_TO_PX

type Items = DocPayloadData['items']

export function DocumentPrintPages({
  data,
  assets,
}: {
  data: DocPayloadData
  assets: DocumentAssets
}) {
  const [pages, setPages] = useState<Array<number[]> | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const clientRef = useRef<HTMLDivElement>(null)
  const theadRef = useRef<HTMLTableSectionElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const docFooterRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([])

  // Medição: espera as fontes do documento de impressão carregarem, mede cada
  // linha e distribui os itens nas folhas. Com tentativas, caso o CSS/fontes
  // ainda não estejam aplicados.
  useEffect(() => {
    let active = true
    let attempts = 0
    const doc = (rootRef.current?.ownerDocument ?? document) as Document
    const measure = () => {
      if (!active) return
      const rows = rowRefs.current.map((el) => el?.offsetHeight ?? 0)
      const headerH = headerRef.current?.offsetHeight ?? 0
      const clientH = clientRef.current?.offsetHeight ?? 0
      const theadH = theadRef.current?.offsetHeight ?? 0
      const footerH = footerRef.current?.offsetHeight ?? 0
      const docFooterH = docFooterRef.current?.offsetHeight ?? 0
      const valid =
        data.items.length === 0 ||
        (rows.every((h) => h > 0) && headerH > 0 && theadH > 0 && footerH > 0 && docFooterH > 0)
      if (!valid && attempts++ < 40) {
        setTimeout(measure, 50)
        return
      }
      if (!active) return
      setPages(
        computePages({
          rows,
          headerH,
          clientH,
          theadH,
          footerH,
          docFooterH,
        }),
      )
    }
    const fonts = doc.fonts
    if (fonts?.ready) {
      const timeout = new Promise((resolve) => setTimeout(resolve, 3000))
      Promise.race([fonts.ready, timeout]).then(measure, measure)
    } else {
      measure()
    }
    return () => {
      active = false
    }
  }, [data, assets])

  const totalPages = pages?.length ?? 0

  if (pages === null) {
    // Passo 1: árvore de medição invisível (mesmas classes/laturas do real).
    return (
      <div ref={rootRef}>
        <MeasuringTree
          data={data}
          assets={assets}
          headerRef={headerRef}
          clientRef={clientRef}
          theadRef={theadRef}
          footerRef={footerRef}
          docFooterRef={docFooterRef}
          rowRefs={rowRefs}
        />
      </div>
    )
  }

  // Passo 2: folhas finais, com os grupos já medidos.
  return (
    <div
      ref={rootRef}
      className="text-[13px] leading-relaxed text-neutral-900"
      data-doc-ready={String(totalPages)}
    >
      {pages.map((pageRows, pageIndex) => (
        <PrintPage
          key={pageIndex}
          data={data}
          assets={assets}
          items={pageRows.map((i) => data.items[i])}
          pageNumber={pageIndex + 1}
          totalPages={totalPages}
          isLast={pageIndex === totalPages - 1}
        />
      ))}
    </div>
  )
}

/**
 * Distribui as linhas medidas em páginas. O usuário pediu FLUXO NATURAL: os
 * itens ficam TODOS na mesma página enquanto couberem — a quebra acontece
 * somente quando a próxima linha não cabe mais, e ela inteira passa para a
 * folha seguinte (nenhuma linha é cortada ao meio). A capacidade da 1ª página
 * é menor (leva também os dados do cliente); as demais repetem cabeçalho +
 * thead e reservam a nota "Continua na página X..." e o rodapé fixo (QR Pix).
 *
 * O bloco final (totais + observações/recibo) precisa caber INTEIRO: se os
 * itens já consumiram a página, o bloco vai para a folha seguinte — é a única
 * exceção à regra do fluxo contínuo (um texto jamais é cortado no fim).
 */
function computePages({
  rows,
  headerH,
  clientH,
  theadH,
  footerH,
  docFooterH,
}: {
  rows: number[]
  headerH: number
  clientH: number
  theadH: number
  footerH: number
  docFooterH: number
}): Array<number[]> {
  // Nota "Continua na página X..." nas páginas intermediárias (~20px + margem).
  const continueNote = 32
  // Rodapé fixo (QR + infos do site) fica ancorado à base de TODAS as páginas:
  // toda página reserva a altura dele (faixa livre até a base + peça medida).
  const docFooterReserve = DOC_FOOTER_RESERVE(docFooterH)
  const capFirst = SHEET_INNER_PX - BUFFER_PX - headerH - theadH - (clientH + 16) - docFooterReserve
  const capOther = SHEET_INNER_PX - BUFFER_PX - headerH - theadH - continueNote - docFooterReserve

  // Passo 1 — fluxo contínuo: enche cada página até a próxima linha não caber.
  const groups: Array<number[]> = []
  let current: number[] = []
  let used = 0
  let cap = capFirst
  rows.forEach((h, i) => {
    if (current.length > 0 && used + h > cap) {
      groups.push(current)
      current = []
      used = 0
      cap = capOther
    }
    current.push(i)
    used += h
  })
  if (current.length > 0) groups.push(current)

  // Passo 2 — o bloco final (totais + observações/recibo) precisa caber INTEIRO
  // na última página: enquanto não couber, move a última linha de itens para uma
  // "cauda" que vira a folha seguinte (acumulando as linhas movidas — footerH
  // pode valer mais de uma linha). Quando todas as linhas acabam na cauda, o
  // documento inteiro vive numa única folha (regra do fluxo contínuo).
  const tail: number[] = []
  for (let guard = 0; guard < rows.length + 2; guard++) {
    if (groups.length === 0) break
    const lastIdx = groups.length - 1
    const lastCap = lastIdx === 0 ? capFirst : capOther
    const usedLast = groups[lastIdx].reduce((sum, i) => sum + rows[i], 0)
    if (usedLast + footerH <= lastCap) break
    const moved = groups[lastIdx].pop()!
    tail.unshift(moved)
    if (groups[lastIdx].length === 0) groups.pop()
  }
  if (tail.length > 0) groups.push(tail)

  return groups.length > 0 ? groups : [[]]
}

/** Árvore invisível usada APENAS para medir alturas reais (fontes aplicadas). */
function MeasuringTree({
  data,
  assets,
  headerRef,
  clientRef,
  theadRef,
  footerRef,
  docFooterRef,
  rowRefs,
}: {
  data: DocPayloadData
  assets: DocumentAssets
  headerRef: React.RefObject<HTMLDivElement>
  clientRef: React.RefObject<HTMLDivElement>
  theadRef: React.RefObject<HTMLTableSectionElement>
  footerRef: React.RefObject<HTMLDivElement>
  docFooterRef: React.RefObject<HTMLDivElement>
  rowRefs: React.MutableRefObject<Array<HTMLTableRowElement | null>>
}) {
  return (
    <div aria-hidden className="invisible absolute -left-[9999px] top-0 w-[210mm]">
      <div className="doc-sheet">
        <div ref={headerRef} className="flow-root">
          <DocHeader
            docType={data.docType}
            docNumber={data.docNumber}
            issueDate={data.issueDate}
            orderNumber={data.orderNumber}
            assets={assets}
          />
        </div>
        <div ref={clientRef} className="mt-4 flow-root">
          <ClientBlock data={data} />
        </div>
        {/* Rodapé fixo também medido (reserva de altura por página). */}
        <div ref={docFooterRef} className="flow-root">
          <DocFooterBar lines={assets.companyLines} total={data.total} assets={assets} />
        </div>
        <table className="mt-5 w-full border-collapse text-left">
          <thead ref={theadRef}>
            <ItemsHead />
          </thead>
          <tbody>
            {data.items.map((item, index) => (
              <tr
                key={index}
                ref={(el) => {
                  rowRefs.current[index] = el
                }}
                className="border-b border-neutral-100 align-top"
              >
                <td className="py-2 pr-3">{item.description}</td>
                <td className="py-2 px-3 text-right">{item.quantity}</td>
                <td className="py-2 px-3 text-right">{money(item.unit_price)}</td>
                <td className="py-2 pl-3 text-right font-semibold">{money(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div ref={footerRef} className="flow-root">
          <FooterBlock data={data} />
        </div>
      </div>
    </div>
  )
}

function ItemsHead() {
  return (
    <tr className="border-y border-neutral-300 text-[11px] uppercase tracking-wider text-neutral-600">
      <th className="py-2 pr-3 font-bold">Descrição</th>
      <th className="py-2 px-3 text-right font-bold">Qtd.</th>
      <th className="py-2 px-3 text-right font-bold">Valor unit.</th>
      <th className="py-2 pl-3 text-right font-bold">Total</th>
    </tr>
  )
}

function ItemsRows({ items }: { items: Items }) {
  return (
    <>
      {items.map((item, index) => (
        <tr key={index} className="border-b border-neutral-100 align-top">
          <td className="py-2 pr-3">{item.description}</td>
          <td className="py-2 px-3 text-right">{item.quantity}</td>
          <td className="py-2 px-3 text-right">{money(item.unit_price)}</td>
          <td className="py-2 pl-3 text-right font-semibold">{money(item.line_total)}</td>
        </tr>
      ))}
    </>
  )
}

function ClientBlock({ data }: { data: DocPayloadData }) {
  return (
    <>
      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
        Dados do cliente
      </p>
      <div className="mt-2 grid gap-x-8 gap-y-1 sm:grid-cols-2">
        <p>
          <span className="font-semibold">Nome:</span> {data.customerName || '—'}
        </p>
        <p>
          <span className="font-semibold">Telefone:</span> {data.customerPhone || '—'}
        </p>
        <p className="break-all">
          <span className="font-semibold">E-mail:</span> {data.customerEmail || '—'}
        </p>
        <p>
          <span className="font-semibold">Endereço:</span> {data.customerAddress || '—'}
        </p>
      </div>
    </>
  )
}

/** Fim do documento (só na última página): totais + observações/recibo. O QR
 * Code Pix e as informações do site vivem no rodapé fixo (.doc-footer-bar).
 * As margens internas (mt-4/mt-6) fazem parte da altura reservada no cálculo
 * de páginas (footerH). */
function FooterBlock({ data }: { data: DocPayloadData }) {
  return (
    <>
      {/* Totais */}
      <div className="mt-4 ml-auto w-full max-w-[280px] space-y-1 text-right">
        <p className="flex justify-between gap-4">
          <span className="text-neutral-600">Subtotal</span>
          <span className="font-semibold">{money(data.subtotal)}</span>
        </p>
        <p className="flex justify-between gap-4">
          <span className="text-neutral-600">Desconto</span>
          <span className="font-semibold">− {money(data.discountAmount)}</span>
        </p>
        <p className="flex justify-between gap-4 border-t border-neutral-300 pt-1 text-base font-bold">
          <span>Total</span>
          <span>{money(data.total)}</span>
        </p>
      </div>

      {/* Observações / texto do recibo */}
      <div className="mt-6">
        {data.notes ? (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              Observações
            </p>
            <p className="mt-1 whitespace-pre-wrap">{data.notes}</p>
          </>
        ) : null}
        {data.docType === 'recibo' ? (
          // O texto do recibo cita sempre o CLIENTE (quem pagou) — nunca o nome
          // da loja/empresa emitente.
          <p className="mt-3">
            Recebi(emos) de <strong>{data.customerName || '—'}</strong> a quantia de{' '}
            <strong>{money(data.total)}</strong>, referente aos serviços/produtos descritos acima,
            dando plena e geral quitação.
          </p>
        ) : null}
      </div>
    </>
  )
}

function PrintPage({
  data,
  assets,
  items,
  pageNumber,
  totalPages,
  isLast,
}: {
  data: DocPayloadData
  assets: DocumentAssets
  items: Items
  pageNumber: number
  totalPages: number
  isLast: boolean
}) {
  return (
    <div className="doc-sheet relative mx-auto bg-white">
      {/* Marca d'água repetida em cada página (printDoc.css posiciona ao fundo) */}
      {assets.watermarkUrl ? (
        <img src={assets.watermarkUrl} alt="" aria-hidden="true" className="doc-watermark" />
      ) : null}

      {/* Rodapé fixo ("assinatura" da página): QR Code Pix + informações do
          site, presos à base da folha em TODAS as páginas, fora do fluxo de
          conteúdo (não entra na paginação, que reserva a sua altura). */}
      <div className="doc-footer-bar">
        <DocFooterBar lines={assets.companyLines} total={data.total} assets={assets} />
      </div>
      {/* Nada além do rodapé fixo — a numeração também é absolute, sem fluxo. */}

      {/* O padding da folha (12mm 15mm) já vem do .doc-sheet em printDoc.css —
          igual à árvore de medição, para que as alturas medidas sejam as reais. */}
      <div className="relative z-10">
        {/* Cabeçalho repetido: logo + dados da empresa + tipo/nº do documento */}
        <div className="flow-root">
          <DocHeader
            docType={data.docType}
            docNumber={data.docNumber}
            issueDate={data.issueDate}
            orderNumber={data.orderNumber}
            assets={assets}
          />
        </div>

        {/* Dados do cliente (só na primeira página) */}
        {pageNumber === 1 ? (
          <div className="mt-4 flow-root">
            <ClientBlock data={data} />
          </div>
        ) : null}

        {/* Itens da página */}
        <table className="mt-5 w-full border-collapse text-left">
          <thead>
            <ItemsHead />
          </thead>
          <tbody>
            <ItemsRows items={items} />
          </tbody>
        </table>

        {/* Continuação do documento / totais + observações na última página */}
        {isLast ? (
          <div className="flow-root">
            <FooterBlock data={data} />
          </div>
        ) : (
          <p className="mt-3 text-right text-[11px] italic text-neutral-400">
            Continua na página {pageNumber + 1}...
          </p>
        )}
      </div>

      {/* Numeração de páginas: filho direto da .doc-sheet para grudar no rodapé
          da folha (position:absolute em relação à .doc-sheet, printDoc.css). */}
      <div className="doc-page-number">
        Página {pageNumber} de {totalPages}
      </div>
    </div>
  )
}
