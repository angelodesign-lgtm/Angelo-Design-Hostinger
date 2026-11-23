import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Copy } from 'lucide-react'
import { buildPixPayload, normalizePixKey } from '@/lib/pixPayload'
import { money } from '@/lib/format'
import { paymentMethodsService, settingsService } from '@/services/store'
import { getSiteLogo } from '@/services/siteLogo'
import { Logo } from '@/components/Logo'

/**
 * Corpo do documento do painel (Ordem de Serviço, Recibo, Orçamento): logo do
 * site, dados do cliente, tabela de itens (subtotal, desconto, total) e QR Code
 * Pix com o valor total — chave/recebedor/cidade vêm das Configurações da loja.
 * A visualização vive no modal de /painel/documentos; a impressão acontece numa
 * JANELA DEDICADA (printWindow.tsx) que renderiza estas mesmas peças — assim o
 * PDF sai idêntico ao preview, sem depender de truque de CSS @media print.
 * A logo do site também aparece como marca d'água ao fundo (classe .doc-watermark,
 * centralizada e com opacidade baixa); sem logo cadastrada o documento sai limpo.
 */

interface CompanyInfo {
  address: string
  site: string
  email: string
  cnpj: string
  instagram: string
}

export interface DocPayloadData {
  docType: 'ordem_servico' | 'recibo' | 'orcamento'
  docNumber: number
  orderNumber?: string
  customerName: string
  customerPhone: string
  customerEmail: string
  customerAddress: string
  items: Array<{ description: string; quantity: number; unit_price: number; line_total: number }>
  subtotal: number
  discountAmount: number
  total: number
  notes: string
  issueDate: string
}

const DOC_LABEL: Record<DocPayloadData['docType'], string> = {
  ordem_servico: 'Ordem de Serviço',
  recibo: 'Recibo',
  orcamento: 'Orçamento',
}
const DOC_PREFIX: Record<DocPayloadData['docType'], string> = {
  ordem_servico: 'OS',
  recibo: 'REC',
  orcamento: 'ORC',
}

function padNumber(value: number) {
  return String(value).padStart(4, '0')
}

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

export function DocumentPrintView({ data }: { data: DocPayloadData }) {
  const [pix, setPix] = useState<{ key: string; receiverName: string; city: string } | null>(null)
  // Dados da empresa (Configurações → Dados da empresa) para o cabeçalho.
  const [company, setCompany] = useState<CompanyInfo | null>(null)
  useEffect(() => {
    let active = true
    settingsService
      .get()
      .then((settings) => {
        if (active && settings)
          setCompany({
            address: settings.company_address ?? '',
            site: settings.company_site ?? '',
            email: settings.company_email ?? '',
            cnpj: settings.company_cnpj ?? '',
            instagram: settings.company_instagram ?? '',
          })
      })
      .catch(() => {
        if (active) setCompany(null)
      })
    return () => {
      active = false
    }
  }, [])
  // Só as linhas preenchidas entram no cabeçalho (sem placeholders vazios).
  const companyLines = company
    ? [
        company.address && { label: 'Endereço', value: company.address },
        company.site && { label: 'Site', value: company.site },
        company.email && { label: 'E-mail', value: company.email },
        company.cnpj && { label: 'CNPJ', value: company.cnpj },
        company.instagram && { label: 'Instagram', value: company.instagram },
      ].filter((line): line is { label: string; value: string } => Boolean(line))
    : []

  // Marca d'água: reutiliza a logo resolvida pelo siteLogo (com cache de
  // sessão). Se não houver logo salva ou a imagem falhar ao carregar, o
  // documento é renderizado sem marca d'água, sem erro.
  const [watermarkUrl, setWatermarkUrl] = useState('')
  useEffect(() => {
    let alive = true
    getSiteLogo()
      .then((state) => {
        if (alive) setWatermarkUrl(state.url)
      })
      .catch(() => {
        if (alive) setWatermarkUrl('')
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let active = true
    paymentMethodsService
      .get()
      .then((config) => {
        if (active)
          setPix({
            key: config.pix.key,
            receiverName: config.pix.receiverName,
            city: config.pix.city,
          })
      })
      .catch(() => {
        if (active) setPix(null)
      })
    return () => {
      active = false
    }
  }, [])

  const payload = useMemo(() => {
    if (!pix?.key || !(data.total > 0)) return ''
    return buildPixPayload({
      key: pix.key,
      name: pix.receiverName,
      city: pix.city,
      amount: data.total.toFixed(2),
      txid: '***',
    })
  }, [pix, data.total])

  const [qrUrl, setQrUrl] = useState('')
  useEffect(() => {
    if (!payload) {
      setQrUrl('')
      return
    }
    let active = true
    QRCode.toDataURL(payload, { width: 320, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrUrl(url)
      })
      .catch(() => {
        if (active) setQrUrl('')
      })
    return () => {
      active = false
    }
  }, [payload])

  const numberLabel = `${DOC_PREFIX[data.docType]}-${padNumber(data.docNumber)}`

  return (
    <div
      id="documento-imprimivel"
      className="relative isolate mx-auto w-full max-w-[820px] overflow-hidden bg-white px-8 py-7 text-[13px] leading-relaxed text-neutral-900 shadow-sm"
    >
      {/* Marca d'água: logo ao fundo, atrás de todo o conteúdo (ver main.css). */}
      {watermarkUrl ? (
        <img
          src={watermarkUrl}
          alt=""
          aria-hidden="true"
          onError={() => setWatermarkUrl('')}
          className="doc-watermark"
        />
      ) : null}

      <div className="relative z-10">
        {/* Cabeçalho: logo + identificação do documento */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
          <div className="space-y-1.5">
            <Logo className="pointer-events-auto" />
            {companyLines.length > 0 ? (
              <div className="space-y-0.5 text-[11px] text-neutral-600">
                {companyLines.map((line) => (
                  <p key={line.label} className="break-all">
                    <span className="font-semibold text-neutral-800">{line.label}:</span>{' '}
                    {line.value}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
          <div className="text-right">
            <p className="font-display text-lg font-bold uppercase tracking-wide">
              {DOC_LABEL[data.docType]}
            </p>
            <p className="text-sm font-semibold text-neutral-700">Nº {numberLabel}</p>
            <p className="text-xs text-neutral-500">
              Emissão: {new Date(data.issueDate).toLocaleDateString('pt-BR')}
              {data.orderNumber ? ` · Pedido ${data.orderNumber}` : ''}
            </p>
          </div>
        </div>

        {/* Dados do cliente */}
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

        {/* Itens do documento */}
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
            {data.items.map((item, index) => (
              <tr key={index} className="border-b border-neutral-100 align-top">
                <td className="py-2 pr-3">{item.description}</td>
                <td className="py-2 px-3 text-right">{item.quantity}</td>
                <td className="py-2 px-3 text-right">{money(item.unit_price)}</td>
                <td className="py-2 pl-3 text-right font-semibold">{money(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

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
          <div className="shrink-0 space-y-2 text-center">
            {qrUrl ? (
              <img src={qrUrl} alt="QR Code Pix do documento" className="mx-auto h-32 w-32" />
            ) : (
              <div className="mx-auto grid h-32 w-32 place-items-center rounded border border-dashed border-neutral-300 text-[10px] text-neutral-400">
                Pix não configurado
              </div>
            )}
            <p className="text-[10px] text-neutral-500">
              Escaneie para pagar {money(data.total)} via Pix
            </p>
            {pix?.key ? (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-left text-[11px]">
                <p>
                  <span className="font-bold uppercase tracking-wide text-neutral-500">
                    Tipo de Chave Pix:
                  </span>{' '}
                  <span className="font-semibold">{pixKeyType(pix.key)}</span>
                </p>
                <p className="mt-0.5">
                  <span className="font-bold uppercase tracking-wide text-neutral-500">Chave:</span>{' '}
                  <span className="break-all font-semibold">{formatPixKey(pix.key)}</span>
                </p>
              </div>
            ) : null}
            {payload ? (
              <button
                type="button"
                aria-label="Copiar código Pix copia e cola"
                onClick={() => navigator.clipboard?.writeText(payload)}
                className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-900"
              >
                <Copy className="h-3 w-3" />
                Copiar código Pix copia e cola
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-6 border-t border-neutral-200 pt-2 text-center text-[10px] text-neutral-400">
          Angelo Design — Serviços Gráficos e Personalizados · Documento gerado eletronicamente
        </div>
      </div>
    </div>
  )
}
