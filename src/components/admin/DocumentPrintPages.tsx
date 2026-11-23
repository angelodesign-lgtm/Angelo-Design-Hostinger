import { money } from '@/lib/format'
import type { DocumentAssets } from './useDocumentAssets'
import type { DocPayloadData } from './DocumentPrintView'
import { DocHeader, PixBlock } from './docShared'

/**
 * Documento de impressão PAGINADO: o mesmo visual do DocumentPrintView, mas
 * quebrando a lista de itens em páginas fixas de 210mm de altura (A4). Cada
 * página repete logo + dados da empresa + título/nº do documento + marca
 * d'água, e traz a numeração "Página X de N" no rodapé.
 *
 * É renderizado dentro da janela dedicada de impressão (printWindow.ts), que
 * abre uma aba limpa só com o documento — sem modal, sem transform, sem
 * rolagem herdada — e dispara window.print() de lá. Assim a folha sai
 * idêntica ao que é visualizado.
 */

/** Itens por página: com o cabeçalho, dados do cliente e bloco de Pix/totais,
 * 24 linhas cabem folgadamente numa folha A4 com margens padrão. */
const ITEMS_PER_PAGE = 20

export function DocumentPrintPages({
  data,
  assets,
}: {
  data: DocPayloadData
  assets: DocumentAssets
}) {
  const pages = splitItems(data.items, ITEMS_PER_PAGE)
  const totalPages = pages.length

  return (
    <div className="text-[13px] leading-relaxed text-neutral-900">
      {pages.map((pageItems, pageIndex) => (
        <PrintPage
          key={pageIndex}
          data={data}
          assets={assets}
          items={pageItems}
          pageNumber={pageIndex + 1}
          totalPages={totalPages}
          isLast={pageIndex === totalPages - 1}
        />
      ))}
    </div>
  )
}

/** Divide os itens em grupos de ITEMS_PER_PAGE (sempre ao menos 1 página). */
function splitItems(items: DocPayloadData['items'], perPage: number) {
  if (items.length === 0) return [[]]
  const pages: Array<DocPayloadData['items']> = []
  for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage))
  return pages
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
  items: DocPayloadData['items']
  pageNumber: 1 | number
  totalPages: number
  isLast: boolean
}) {
  return (
    <div
      className={/*folha A4*/ 'doc-sheet relative mx-auto w-[210mm] bg-white px-[15mm] py-[12mm]'}
      style={{ minHeight: '296mm' }}
    >
      {/* Marca d'água repetida em cada página */}
      {assets.watermarkUrl ? (
        <img src={assets.watermarkUrl} alt="" aria-hidden="true" className="doc-watermark" />
      ) : null}

      <div className="relative z-10">
        {/* Cabeçalho repetido: logo + dados da empresa + tipo/nº do documento */}
        <DocHeader
          docType={data.docType}
          docNumber={data.docNumber}
          issueDate={data.issueDate}
          orderNumber={data.orderNumber}
          assets={assets}
        />

        {/* Dados do cliente (só na primeira página) */}
        {pageNumber === 1 ? (
          <div className="mt-4">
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
          </div>
        ) : null}

        {/* Itens da página */}
        <table className="mt-5 w-full border-collapse text-left">
          <thead>
            <tr className="border-y border-neutral-300 text-[11px] uppercase tracking-wider text-neutral-600">
              <th className="py-2 pr-3 font-bold">Descrição</th>
              <th className="py-2 px-3 text-right font-bold">Qtd.</th>
              <th className="py-2 px-3 text-right font-bold">Valor unit.</th>
              <th className="py-2 pl-3 text-right font-bold">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index} className="border-b border-neutral-100 align-top">
                <td className="py-2 pr-3">{item.description}</td>
                <td className="py-2 px-3 text-right">{item.quantity}</td>
                <td className="py-2 px-3 text-right">{money(item.unit_price)}</td>
                <td className="py-2 pl-3 text-right font-semibold">{money(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Continuação do documento */}
        {!isLast ? (
          <p className="mt-3 text-right text-[11px] italic text-neutral-400">
            Continua na página {pageNumber + 1}...
          </p>
        ) : (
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

            {/* Observações + QR Code Pix */}
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex-1">
                {data.notes ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      Observações
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{data.notes}</p>
                  </>
                ) : null}
                {data.docType === 'recibo' ? (
                  <p className="mt-3">
                    Recebi(emos) de <strong>{data.customerName || '—'}</strong> a quantia de{' '}
                    <strong>{money(data.total)}</strong>, referente aos serviços/produtos descritos
                    acima, dando plena e geral quitação.
                  </p>
                ) : null}
              </div>
              <PixBlock total={data.total} assets={assets} />
            </div>

            <div className="mt-6 border-t border-neutral-200 pt-2 text-center text-[10px] text-neutral-400">
              Angelo Design — Serviços Gráficos e Personalizados · Documento gerado eletronicamente
            </div>
          </>
        )}

        {/* Numeração de páginas, grudada no rodapé da folha (printDoc.css) */}
        <div className="doc-page-number">
          Página {pageNumber} de {totalPages}
        </div>
      </div>
    </div>
  )
}
