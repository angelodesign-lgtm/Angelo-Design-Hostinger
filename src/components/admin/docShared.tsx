import { Copy } from 'lucide-react'
import { money } from '@/lib/format'
import type { DocumentAssets } from './useDocumentAssets'
import { pixKeyType, formatPixKey } from './DocumentPrintView'

/**
 * Peças visuais compartilhadas entre a visualização em modal e a janela
 * dedicada de impressão de documentos do painel. Todas recebem os dados já
 * resolvidos (DocPayloadData + DocumentAssets) — sem hooks — para que o modal
 * e a folha impressa usem exatamente as mesmas marcações e classes.
 */

export const DOC_LABEL = {
  ordem_servico: 'Ordem de Serviço',
  recibo: 'Recibo',
  orcamento: 'Orçamento',
} as const

export const DOC_PREFIX = {
  ordem_servico: 'OS',
  recibo: 'REC',
  orcamento: 'ORC',
} as const

export function padNumber(value: number) {
  return String(value).padStart(4, '0')
}

export type DocType = keyof typeof DOC_LABEL

/** Cabeçalho repetido em cada página: logo + dados da empresa + nº do doc. */
export function DocHeader({
  docType,
  docNumber,
  issueDate,
  orderNumber,
  assets,
}: {
  docType: DocType
  docNumber: number
  issueDate: string
  orderNumber?: string
  assets: DocumentAssets
}) {
  const numberLabel = `${DOC_PREFIX[docType]}-${padNumber(docNumber)}`
  return (
    <div className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
      <div className="space-y-1.5">
        <LogoStatic assets={assets} />
        {assets.companyLines.length > 0 ? (
          <div className="space-y-0.5 text-[11px] text-neutral-600">
            {assets.companyLines.map((line) => (
              <p key={line.label} className="break-all">
                <span className="font-semibold text-neutral-800">{line.label}:</span> {line.value}
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <div className="text-right">
        <p className="font-display text-lg font-bold uppercase tracking-wide">
          {DOC_LABEL[docType]}
        </p>
        <p className="text-sm font-semibold text-neutral-700">Nº {numberLabel}</p>
        <p className="text-xs text-neutral-500">
          Emissão: {new Date(issueDate).toLocaleDateString('pt-BR')}
          {orderNumber ? ` · Pedido ${orderNumber}` : ''}
        </p>
      </div>
    </div>
  )
}

/** Logo estática (sem hooks): usa a URL já resolvida pelo useDocumentAssets. */
export function LogoStatic({ assets }: { assets: DocumentAssets }) {
  if (assets.watermarkUrl) {
    return (
      <img src={assets.watermarkUrl} alt="Angelo Design" className="h-9 w-auto object-contain" />
    )
  }
  return (
    <span className="flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary font-display text-lg font-black text-white shadow-sm">
        A
      </span>
      <span className="font-display text-lg font-black tracking-tight text-foreground">
        Angelo<span className="text-primary">Design</span>
      </span>
    </span>
  )
}

/** Bloco de Pix: QR Code + tipo de chave + chave. O botão "copiar" leva a
 * classe no-print: visível na tela, nunca sai na folha. */
export function PixBlock({
  total,
  assets,
  onCopy,
}: {
  total: number
  assets: DocumentAssets
  onCopy?: () => void
}) {
  return (
    <div className="shrink-0 space-y-2 text-center">
      {assets.qrUrl ? (
        <img src={assets.qrUrl} alt="QR Code Pix do documento" className="mx-auto h-32 w-32" />
      ) : (
        <div className="mx-auto grid h-32 w-32 place-items-center rounded border border-dashed border-neutral-300 text-[10px] text-neutral-400">
          Pix não configurado
        </div>
      )}
      <p className="text-[10px] text-neutral-500">Escaneie para pagar {money(total)} via Pix</p>
      {assets.pix?.key ? (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-left text-[11px]">
          <p>
            <span className="font-bold uppercase tracking-wide text-neutral-500">
              Tipo de Chave Pix:
            </span>{' '}
            <span className="font-semibold">{pixKeyType(assets.pix.key)}</span>
          </p>
          <p className="mt-0.5">
            <span className="font-bold uppercase tracking-wide text-neutral-500">Chave:</span>{' '}
            <span className="break-all font-semibold">{formatPixKey(assets.pix.key)}</span>
          </p>
        </div>
      ) : null}
      {assets.payload ? (
        <button
          type="button"
          aria-label="Copiar código Pix copia e cola"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-900 no-print"
        >
          <Copy className="h-3 w-3" />
          Copiar código Pix copia e cola
        </button>
      ) : null}
    </div>
  )
}
