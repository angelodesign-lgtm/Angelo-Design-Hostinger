import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizePixKey } from '@/lib/pixPayload'

interface PixFormFieldsProps {
  values: Record<string, string>
  setField: (key: string, value: string) => void
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-xs text-destructive">{message}</p>
}

/** Formulário do QR Code Pix estático (chave, recebedor, cidade, valor e TXID). */
export function PixFormFields({ values, setField }: PixFormFieldsProps) {
  const rawKey = values.pixKey.trim()
  const keyError =
    rawKey && !normalizePixKey(rawKey)
      ? 'Verifique a chave: CPF (11 dígitos), CNPJ (14), e-mail, telefone com DDD ou aleatória.'
      : undefined

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="qr-pix-key">Chave Pix *</Label>
        <Input
          id="qr-pix-key"
          placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"
          value={values.pixKey}
          onChange={(e) => setField('pixKey', e.target.value)}
        />
        <FieldError message={keyError} />
        <p className="text-xs text-muted-foreground">Cole a chave Pix para receber pagamentos.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="qr-pix-name">Nome do recebedor *</Label>
          <Input
            id="qr-pix-name"
            maxLength={25}
            placeholder="Angelo Design"
            value={values.pixName}
            onChange={(e) => setField('pixName', e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="qr-pix-city">Cidade *</Label>
          <Input
            id="qr-pix-city"
            maxLength={15}
            placeholder="Cuiabá"
            value={values.pixCity}
            onChange={(e) => setField('pixCity', e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="qr-pix-amount">Valor (R$, opcional)</Label>
          <Input
            id="qr-pix-amount"
            inputMode="decimal"
            placeholder="0,00 — vazio, o banco pergunta o valor"
            value={values.pixAmount}
            onChange={(e) => setField('pixAmount', e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="qr-pix-txid">Identificador (opcional)</Label>
          <Input
            id="qr-pix-txid"
            maxLength={25}
            placeholder="até 25 letras e números"
            value={values.pixTxid}
            onChange={(e) => setField('pixTxid', e.target.value)}
          />
        </div>
      </div>
    </>
  )
}
