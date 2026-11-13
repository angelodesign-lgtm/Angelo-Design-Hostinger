import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy } from 'lucide-react'
import { buildPixPayload } from '@/lib/pixPayload'
import { Button } from '@/components/ui/button'

/**
 * Painel do Pix direto do sistema (chave particular cadastrada pelo dono):
 * gera o QR Code EMV BR Code com o valor do pedido e mostra o código
 * "Pix copia e cola" para o cliente pagar no app do banco. Sem gateway — o
 * pedido fica aguardando a confirmação manual do pagamento.
 */
export function PixPaymentPanel({ total }: { total: number }) {
  const [pix, setPix] = useState<{
    key: string
    receiverName: string
    city: string
  } | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    import('@/services/store').then(({ paymentMethodsService }) => {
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
          if (active) setLoadError(true)
        })
    })
    return () => {
      active = false
    }
  }, [])

  const payload = useMemo(() => {
    if (!pix?.key) return ''
    return buildPixPayload({
      key: pix.key,
      name: pix.receiverName,
      city: pix.city,
      amount: total > 0 ? total.toFixed(2) : undefined,
      txid: '***',
    })
  }, [pix, total])

  const copy = async () => {
    if (!payload) return
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Sem permissão de clipboard (ex.: iframe): fallback com seleção manual.
      const area = document.createElement('textarea')
      area.value = payload
      document.body.appendChild(area)
      area.select()
      try {
        document.execCommand('copy')
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      } finally {
        document.body.removeChild(area)
      }
    }
  }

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

  if (loadError) {
    return (
      <div className="mt-1 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Não foi possível carregar os dados do Pix. Tente novamente em instantes.
      </div>
    )
  }

  if (!pix) {
    return <div className="mt-1 h-24 animate-pulse rounded-2xl bg-muted" />
  }

  if (!payload) {
    return (
      <div className="mt-1 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        O Pix está ativo, mas a chave Pix ainda não foi cadastrada pelo administrador.
      </div>
    )
  }

  return (
    <div className="mt-1 space-y-4 rounded-2xl border border-primary/25 bg-primary/[.035] p-5">
      <div className="flex flex-col items-center gap-3 text-center">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt="QR Code Pix do pedido"
            className="h-56 w-56 rounded-xl border border-border bg-white p-2"
          />
        ) : (
          <div className="h-56 w-56 animate-pulse rounded-xl bg-muted" />
        )}
        <p className="text-sm leading-relaxed text-muted-foreground">
          Abra o app do seu banco, escolha <strong>Pix &gt; Pagar com QR Code</strong> (ou Pix copia
          e cola) e confirme o valor de <strong>{total.toFixed(2)}</strong>.
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Pix copia e cola
        </p>
        <div className="flex items-start gap-2">
          <code className="min-h-10 flex-1 break-all rounded-xl border border-border bg-white p-3 text-left text-xs leading-relaxed">
            {payload}
          </code>
          <Button type="button" size="sm" onClick={copy} className="shrink-0">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Após pagar, seu pedido fica <strong>aguardando confirmação</strong> — conferimos o
        recebimento e confirmamos seu pedido pelo WhatsApp.
      </p>
    </div>
  )
}
