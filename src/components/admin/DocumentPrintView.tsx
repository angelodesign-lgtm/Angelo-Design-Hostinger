import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { buildPixPayload, normalizePixKey } from '@/lib/pixPayload'
import { money } from '@/lib/format'
import { paymentMethodsService, settingsService } from '@/services/store'
import { getSiteLogo } from '@/services/siteLogo'
import { Logo } from '@/components/Logo'
import { DocFooterBar } from './docShared'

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
      className="relative isolate mx-auto flex min-h-[1118px] w-full max-w-[820px] flex-col overflow-hidden bg-white px-8 py-7 text-[13px] leading-relaxed text-neutral-900 shadow-sm"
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

      <div className="relative z-10 flex flex-1 flex-col">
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

        {/* Rodapé: QR Code Pix + informações do site, empurrados para a base
            da folha (mt-auto num contêiner flex com altura de A4). */}
        <div className="mt-6 mt-auto pt-6">
          <DocFooterBar
            lines={companyLines}
            total={data.total}
            assets={{ qrUrl, pix, payload }}
            onCopy={() => navigator.clipboard?.writeText(payload)}
          />
        </div>
      </div>
    </div>
  )
}
