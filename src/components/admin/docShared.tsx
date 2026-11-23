import { Copy } from 'lucide-react'
import { money } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DocumentAssets } from './useDocumentAssets'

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

/** Detecta o tipo de uma chave Pix a partir do seu formato (CPF, CNPJ, e-mail,
 * telefone, aleatória). Espelha as regras de normalizePixKey (pixPayload.ts). */
export function pixKeyType(raw: string): string {
  const value = raw.trim()
  if (/^[\d.\-\s]+$/.test(value)) {
    const digits = value.replace(/\D/g, '')
    if (digits.length === 11) return 'CPF'
    if (digits.length === 14) return 'CNPJ'
  }
  if (value.includes('@')) return 'E-mail'
  if (/\+?\d[\d\s().-]{7,}$/.test(value)) return 'Telefone'
  if (/^[0-9a-fA-F-]{36}$/.test(value)) return 'Chave aleatória'
  return 'Outro'
}

/** Formata uma chave Pix para leitura humana (CPF/CNPJ/telefone pontuados). */
export function formatPixKey(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (/^[\d.\-\s]+$/.test(raw.trim())) {
    if (digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    if (digits.length === 14)
      return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
    return raw.trim()
  }
  if (digits.length === 13 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`
  }
  return raw.trim()
}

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

/** Rodapé do documento ("assinatura de rodapé"): informações do site (dados da
 * empresa/contato) de um lado, QR Code Pix do outro, tudo alinhado à base. Na
 * folha impressa é empurrado para o rodapé da página (PrintPage usa mt-auto);
 * no modal de preview entra em fluxo, no fim do documento. O botão "copiar"
 * leva a classe no-print: visível na tela, nunca sai na folha. */
export function DocFooterBar({
  lines,
  total,
  assets,
  onCopy,
  className,
}: {
  lines: Array<{ label: string; value: string }>
  total: number
  assets: Pick<DocumentAssets, 'qrUrl' | 'pix' | 'payload'>
  onCopy?: () => void
  className?: string
}) {
  return (
    <div className={cn('border-t border-neutral-300 pt-3', className)}>
      <div className="flex items-end justify-between gap-6">
        {/* Informações do site (lado esquerdo) */}
        <div className="min-w-0 space-y-0.5 text-[10px] leading-snug text-neutral-600">
          {lines.length > 0 ? (
            lines.map((line) => (
              <p key={line.label} className="break-all">
                <span className="font-semibold text-neutral-800">{line.label}:</span> {line.value}
              </p>
            ))
          ) : (
            <p>Angelo Design — Serviços Gráficos e Personalizados</p>
          )}
        </div>
        {/* QR Code Pix (lado direito), alinhado à base */}
        <div className="flex shrink-0 items-end gap-3">
          <div className="space-y-1 text-right text-[10px] leading-snug text-neutral-600">
            {assets.pix?.key ? (
              <>
                <p className="font-bold uppercase tracking-wide text-neutral-500">Chave Pix</p>
                <p className="max-w-[170px] break-all">{formatPixKey(assets.pix.key)}</p>
              </>
            ) : (
              <p className="text-neutral-400">Pix não configurado</p>
            )}
            {assets.payload && onCopy ? (
              <button
                type="button"
                aria-label="Copiar código Pix copia e cola"
                onClick={onCopy}
                className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-900 no-print"
              >
                <Copy className="h-2.5 w-2.5" />
                Copiar código Pix
              </button>
            ) : null}
          </div>
          <div className="text-center">
            {assets.qrUrl ? (
              <img src={assets.qrUrl} alt="QR Code Pix do documento" className="h-24 w-24" />
            ) : (
              <div className="grid h-24 w-24 place-items-center rounded border border-dashed border-neutral-300 text-[9px] text-neutral-400">
                Sem QR
              </div>
            )}
            <p className="mt-1 text-[9px] text-neutral-500">
              Escaneie para pagar {money(total)} via Pix
            </p>
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[9px] text-neutral-400">
        Documento gerado eletronicamente
      </p>
    </div>
  )
}
