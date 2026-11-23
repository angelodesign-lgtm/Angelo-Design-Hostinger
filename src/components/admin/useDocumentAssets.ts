import { useEffect, useMemo, useState } from 'react'
import { settingsService, paymentMethodsService } from '@/services/store'
import { getSiteLogo } from '@/services/siteLogo'
import { buildPixPayload } from '@/lib/pixPayload'
import QRCode from 'qrcode'

/**
 * Hook compartilhado que carrega, no painel, os dados usados pelos documentos
 * (Ordem de Serviço, Recibo, Orçamento): dados da empresa (Configurações),
 * logomarca do site (cabeçalho e marca d'água), configuração Pix e o QR Code
 * gerado do payload Pix com o valor total. Usado pela visualização em modal e
 * pela janela dedicada de impressão — mesmas fontes de dados, para que a folha
 * saia idêntica ao preview.
 */

export interface CompanyInfo {
  address: string
  site: string
  email: string
  cnpj: string
  instagram: string
}

export interface DocumentAssets {
  companyLines: Array<{ label: string; value: string }>
  watermarkUrl: string
  pix: { key: string; receiverName: string; city: string } | null
  payload: string
  qrUrl: string
}

export function useDocumentAssets(data: { total: number }): DocumentAssets {
  const [pix, setPix] = useState<DocumentAssets['pix']>(null)
  const [company, setCompany] = useState<CompanyInfo | null>(null)
  const [watermarkUrl, setWatermarkUrl] = useState('')
  const [qrUrl, setQrUrl] = useState('')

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

  // Só as linhas preenchidas entram no cabeçalho (sem placeholders vazios).
  const companyLines = company
    ? (
        [
          company.address && { label: 'Endereço', value: company.address },
          company.site && { label: 'Site', value: company.site },
          company.email && { label: 'E-mail', value: company.email },
          company.cnpj && { label: 'CNPJ', value: company.cnpj },
          company.instagram && { label: 'Instagram', value: company.instagram },
        ] as Array<{ label: string; value: string } | false | undefined | '' | null>
      ).filter((line): line is { label: string; value: string } => Boolean(line))
    : []

  return { companyLines, watermarkUrl, pix, payload, qrUrl }
}
