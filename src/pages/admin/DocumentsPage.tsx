import { useEffect, useMemo, useState } from 'react'
import { MessageCircle, Printer, Receipt, ScrollText, Trash2, Wrench } from 'lucide-react'
import type { Order } from '@/lib/types'
import { money, errorMessage } from '@/lib/format'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { LoadingState } from '@/components/LoadingState'
import type { DocPayloadData } from '@/components/admin/DocumentPrintView'
import '@/components/admin/documentPreview.css'
import { DocumentPrintPages } from '@/components/admin/DocumentPrintPages'
import { openPrintWindow } from '@/components/admin/printWindow'
import { buildDocumentPdf, shareDocumentPdf, STORE_WHATSAPP } from '@/components/admin/documentPdf'
import { useDocumentAssets } from '@/components/admin/useDocumentAssets'
import {
  documentsService,
  documentFromOrder,
  type StoreDocument,
  type DocType,
} from '@/services/documents'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

const DOC_OPTIONS: Array<{
  value: DocType
  label: string
  icon: typeof ScrollText
}> = [
  { value: 'ordem_servico', label: 'Ordem de Serviço', icon: ScrollText },
  { value: 'recibo', label: 'Recibo', icon: Receipt },
  { value: 'orcamento', label: 'Orçamento', icon: ScrollText },
]

const PREFIX: Record<DocType, string> = { ordem_servico: 'OS', recibo: 'REC', orcamento: 'ORC' }

interface FormState {
  doc_type: DocType
  customer_name: string
  customer_phone: string
  customer_email: string
  customer_address: string
  items: Array<{ description: string; quantity: number; unit_price: number }>
  discount_amount: number
  notes: string
}

const EMPTY_FORM: FormState = {
  doc_type: 'ordem_servico',
  customer_name: '',
  customer_phone: '',
  customer_email: '',
  customer_address: '',
  items: [{ description: '', quantity: 1, unit_price: 0 }],
  discount_amount: 0,
  notes: '',
}

export default function DocumentsPage() {
  const { toast } = useToast()
  const [docs, setDocs] = useState<StoreDocument[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [orderId, setOrderId] = useState<string>('none')
  const [manual, setManual] = useState(false)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [viewing, setViewing] = useState<DocPayloadData | null>(null)
  const [deleting, setDeleting] = useState<StoreDocument | null>(null)
  // Geração/envio do PDF por WhatsApp (botão do modal de visualização).
  const [sendingWhats, setSendingWhats] = useState(false)
  // Assets do documento (empresa, logo/marca d'água, QR Pix) — mesmas fontes do
  // preview; o total acompanha o documento em visualização.
  const printAssets = useDocumentAssets({ total: viewing?.total ?? 0 })

  useEffect(() => {
    Promise.all([documentsService.list(), ordersServiceList()])
      .then(([docList, orderList]) => {
        setDocs(docList)
        setOrders(orderList)
      })
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar',
          description: errorMessage(error),
        }),
      )
      .finally(() => setLoading(false))
  }, [toast])

  // Importe preguiçoso para evitar ciclo: ordersService vive em services/store.
  async function ordersServiceList(): Promise<Order[]> {
    const { ordersService } = await import('@/services/store')
    return ordersService.listAll()
  }

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === orderId) ?? null,
    [orders, orderId],
  )

  // Quando um pedido é selecionado, preenche o formulário com os dados dele.
  useEffect(() => {
    if (!selectedOrder) return
    const data = documentFromOrder(selectedOrder)
    setForm({
      doc_type: form.doc_type,
      customer_name: data.customer_name,
      customer_phone: data.customer_phone,
      customer_email: data.customer_email,
      customer_address: data.customer_address,
      items: data.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
      discount_amount: data.discount_amount,
      notes: '',
    })
    setManual(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId])

  const field = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((item) => ({ ...item, [key]: value }))

  const setItem = (index: number, patch: Partial<FormState['items'][number]>) =>
    setForm((item) => ({
      ...item,
      items: item.items.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    }))

  const addItem = () =>
    setForm((item) => ({
      ...item,
      items: [...item.items, { description: '', quantity: 1, unit_price: 0 }],
    }))

  const removeItem = (index: number) =>
    setForm((item) => ({
      ...item,
      items: item.items.filter((_, i) => i !== index),
    }))

  const subtotal = form.items.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_price) || 0),
    0,
  )
  const discount = Math.min(Number(form.discount_amount) || 0, subtotal)
  const total = Math.max(0, subtotal - discount)

  const openPreview = (doc: StoreDocument) => {
    setViewing({
      docType: doc.doc_type,
      docNumber: doc.doc_number,
      customerName: doc.customer_name,
      customerPhone: doc.customer_phone,
      customerEmail: doc.customer_email,
      customerAddress: doc.customer_address,
      items: doc.items,
      subtotal: doc.subtotal,
      discountAmount: doc.discount_amount,
      total: doc.total,
      notes: doc.notes,
      issueDate: doc.created,
    })
  }

  /** Nome de arquivo ASCII e seguro para o PDF (sem acentos/espaços). */
  const pdfFileName = (data: DocPayloadData) => {
    const prefix = PREFIX[data.docType]
    const slug = data.customerName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
    return `${prefix}-${String(data.docNumber).padStart(4, '0')}${slug ? `-${slug}` : ''}.pdf`
  }

  /** Envia o documento em PDF pelo WhatsApp: Web Share com arquivo (celular)
   * ou download + wa.me com mensagem pronta (desktop). */
  const sendByWhatsApp = async () => {
    if (!viewing || sendingWhats) return
    setSendingWhats(true)
    try {
      // A MESMA peça da janela de impressão (DocumentPrintPages): o PDF sai
      // idêntico ao que sai na impressora, com paginação medida e rodapé Pix.
      const blob = await buildDocumentPdf(
        <DocumentPrintPages data={viewing} assets={printAssets} />,
      )
      const result = await shareDocumentPdf({
        blob,
        fileName: pdfFileName(viewing),
        customerPhone: viewing.customerPhone,
        fallbackPhone: STORE_WHATSAPP,
        docLabel:
          DOC_OPTIONS.find((option) => option.value === viewing.docType)?.label ?? 'Documento',
        docNumberLabel: `${PREFIX[viewing.docType]}-${String(viewing.docNumber).padStart(4, '0')}`,
        totalLabel: money(viewing.total),
      })
      toast(
        result === 'shared'
          ? {
              title: 'PDF pronto para enviar',
              description: 'Escolha o WhatsApp na janela de compartilhamento.',
            }
          : {
              title: 'PDF baixado',
              description: 'Anexe o arquivo baixado na conversa do WhatsApp que acabou de abrir.',
            },
      )
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao gerar o PDF',
        description: errorMessage(error),
      })
    } finally {
      setSendingWhats(false)
    }
  }

  const generate = async () => {
    const validItems = form.items.filter((line) => line.description.trim())
    if (!form.customer_name.trim()) {
      return toast({
        variant: 'destructive',
        title: 'Informe o nome do cliente',
        description: 'O documento precisa dos dados de quem contrata o serviço.',
      })
    }
    if (validItems.length === 0) {
      return toast({
        variant: 'destructive',
        title: 'Adicione ao menos um item',
        description: 'Descreva o serviço ou produto com quantidade e valor.',
      })
    }
    setSaving(true)
    try {
      const items = validItems.map((line) => ({
        description: line.description.trim(),
        quantity: Number(line.quantity) || 0,
        unit_price: Number(line.unit_price) || 0,
        line_total: Number(
          ((Number(line.quantity) || 0) * (Number(line.unit_price) || 0)).toFixed(2),
        ),
      }))
      const created = await documentsService.create({
        doc_type: form.doc_type,
        order: selectedOrder?.id,
        customer_name: form.customer_name.trim(),
        customer_phone: form.customer_phone.trim(),
        customer_email: form.customer_email.trim(),
        customer_address: form.customer_address.trim(),
        items,
        subtotal: Number(subtotal.toFixed(2)),
        discount_amount: Number(discount.toFixed(2)),
        total: Number(total.toFixed(2)),
        notes: form.notes.trim(),
      })
      setDocs((list) => [created, ...list])
      setCreating(false)
      setOrderId('none')
      setForm(EMPTY_FORM)
      openPreview(created)
      toast({ title: 'Documento gerado', description: 'Confira e imprima na janela aberta.' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao gerar documento',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      await documentsService.remove(deleting.id)
      setDocs((list) => list.filter((doc) => doc.id !== deleting.id))
      setDeleting(null)
      toast({ title: 'Documento removido' })
    } catch (error) {
      toast({ variant: 'destructive', title: 'Erro ao remover', description: errorMessage(error) })
    }
  }

  if (loading) return <LoadingState label="Carregando documentos..." />

  return (
    <>
      <AdminPageHeader
        title="Documentos"
        description="Gere Ordem de Serviço, Recibo e Orçamento — manualmente ou a partir de um pedido."
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button onClick={() => setCreating(true)}>
          <Wrench className="mr-2 h-4 w-4" />
          Gerar documento
        </Button>
        <p className="text-sm text-muted-foreground">
          Numeração automática por tipo (OS, REC, ORC) e QR Code Pix do valor no documento.
        </p>
      </div>

      {/* Lista de documentos gerados */}
      <div className="overflow-hidden rounded-2xl border border-border/70 bg-white">
        {docs.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Nenhum documento gerado ainda. Clique em <strong>Gerar documento</strong> para criar o
            primeiro.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {docs.map((doc) => {
              const Icon =
                DOC_OPTIONS.find((option) => option.value === doc.doc_type)?.icon ?? ScrollText
              return (
                <li
                  key={doc.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">
                        {PREFIX[doc.doc_type]}-{String(doc.doc_number).padStart(4, '0')} ·{' '}
                        {doc.customer_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {DOC_OPTIONS.find((option) => option.value === doc.doc_type)?.label} ·{' '}
                        {new Date(doc.created).toLocaleDateString('pt-BR')} · {money(doc.total)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => openPreview(doc)}>
                      <Printer className="mr-1 h-4 w-4" />
                      Visualizar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleting(doc)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Modal de geração: a partir de um pedido OU manual */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Gerar documento</DialogTitle>
            <DialogDescription>
              Escolha um pedido existente para preencher automaticamente ou preencha manualmente.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Tipo do documento */}
            <div>
              <Label>Tipo de documento</Label>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {DOC_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => field('doc_type', option.value)}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition',
                      form.doc_type === option.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-white hover:border-primary/40',
                    )}
                  >
                    <option.icon className="h-4 w-4" />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Origem: pedido existente ou manual */}
            <div>
              <Label>Pedido da loja</Label>
              <Select
                value={orderId}
                onValueChange={(value) => {
                  setOrderId(value)
                  setManual(value === 'none')
                }}
              >
                <SelectTrigger className="mt-1.5 w-full bg-white">
                  <SelectValue placeholder="Selecione um pedido (opcional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Preenchimento manual</SelectItem>
                  {orders.map((order) => (
                    <SelectItem key={order.id} value={order.id}>
                      {order.order_number} · {order.customer_name} · {money(order.total)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <label className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={manual}
                  onCheckedChange={(checked) => {
                    setManual(Boolean(checked))
                    if (checked) setOrderId('none')
                  }}
                />
                Editar manualmente (ignora os dados do pedido)
              </label>
            </div>

            {/* Campos do cliente */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Nome do cliente *</Label>
                <Input
                  value={form.customer_name}
                  onChange={(event) => field('customer_name', event.target.value)}
                  disabled={!manual && Boolean(selectedOrder)}
                  className="bg-white"
                />
              </div>
              <div>
                <Label>Telefone</Label>
                <Input
                  value={form.customer_phone}
                  onChange={(event) => field('customer_phone', event.target.value)}
                  disabled={!manual && Boolean(selectedOrder)}
                  className="bg-white"
                />
              </div>
              <div>
                <Label>E-mail</Label>
                <Input
                  type="email"
                  value={form.customer_email}
                  onChange={(event) => field('customer_email', event.target.value)}
                  disabled={!manual && Boolean(selectedOrder)}
                  className="bg-white"
                />
              </div>
              <div>
                <Label>Endereço</Label>
                <Input
                  value={form.customer_address}
                  onChange={(event) => field('customer_address', event.target.value)}
                  disabled={!manual && Boolean(selectedOrder)}
                  className="bg-white"
                />
              </div>
            </div>

            {/* Itens */}
            <div>
              <Label>Itens</Label>
              <div className="space-y-1">
                {form.items.length > 0 ? (
                  <div className="hidden gap-2 px-0.5 sm:grid sm:grid-cols-[1fr_72px_104px_32px]">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Descrição
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Quantidade
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Valor (R$)
                    </span>
                    <span />
                  </div>
                ) : null}
                {form.items.map((line, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_72px_104px_32px]"
                  >
                    <Input
                      value={line.description}
                      onChange={(event) => setItem(index, { description: event.target.value })}
                      placeholder={`Item ${index + 1} — descrição`}
                      aria-label={`Descrição do item ${index + 1}`}
                      className="col-span-2 bg-white sm:col-span-1"
                    />
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={line.quantity}
                      onChange={(event) => setItem(index, { quantity: Number(event.target.value) })}
                      aria-label={`Quantidade do item ${index + 1}`}
                      className="bg-white"
                    />
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={line.unit_price}
                      onChange={(event) =>
                        setItem(index, { unit_price: Number(event.target.value) })
                      }
                      aria-label={`Valor unitário do item ${index + 1}`}
                      className="bg-white"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => removeItem(index)}
                      aria-label={`Remover item ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button type="button" size="sm" variant="outline" className="mt-2" onClick={addItem}>
                Adicionar item
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Desconto (R$)</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.discount_amount}
                  onChange={(event) => field('discount_amount', Number(event.target.value))}
                  className="bg-white"
                />
              </div>
              <div className="rounded-xl bg-muted/60 p-3 text-sm">
                <p className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold">{money(subtotal)}</span>
                </p>
                <p className="flex justify-between font-bold">
                  <span>Total</span>
                  <span>{money(total)}</span>
                </p>
              </div>
            </div>

            <div>
              <Label>Observações</Label>
              <Textarea
                value={form.notes}
                onChange={(event) => field('notes', event.target.value)}
                rows={2}
                className="bg-white"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button onClick={generate} disabled={saving}>
              {saving ? 'Gerando...' : 'Gerar documento'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de visualização / impressão */}
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="w-[95vw] max-w-[1100px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Visualizar documento</DialogTitle>
            <DialogDescription>
              Esta é a versão que será utilizada na impressão e no PDF enviado pelo WhatsApp.
            </DialogDescription>
          </DialogHeader>
          {viewing ? (
            <div className="document-preview-root overflow-x-hidden rounded-md bg-neutral-100 p-3">
              <DocumentPrintPages data={viewing} assets={printAssets} />
            </div>
          ) : null}
          <DialogFooter className="sm:justify-end">
            <Button variant="outline" onClick={() => setViewing(null)}>
              Fechar
            </Button>
            <Button
              variant="outline"
              onClick={sendByWhatsApp}
              disabled={sendingWhats}
              className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            >
              <MessageCircle className="mr-2 h-4 w-4" />
              {sendingWhats ? 'Gerando PDF...' : 'Enviar por WhatsApp'}
            </Button>
            <Button
              className="w-full sm:w-auto"
              onClick={() => {
                if (viewing) openPrintWindow(viewing, printAssets)
              }}
            >
              <Printer className="mr-2 h-4 w-4" />
              Imprimir / Salvar PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de remoção */}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remover documento?</DialogTitle>
            <DialogDescription>
              {deleting
                ? `${PREFIX[deleting.doc_type]}-${String(deleting.doc_number).padStart(4, '0')} será removido permanentemente. O próximo documento continua a sequência.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={remove}>
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
