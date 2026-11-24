import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  MessageCircle,
  PackageCheck,
  Pencil,
  Save,
  ShoppingBag,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'
import { ordersService } from '@/services/store'
import type { Address, Order } from '@/lib/types'
import {
  date,
  errorMessage,
  money,
  orderStatusLabel,
  paymentStatusClass,
  paymentStatusLabel,
  normalizeWhatsApp,
  qty,
} from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { LoadingState } from '@/components/LoadingState'
import { EmptyState } from '@/components/EmptyState'
import { PageIntro } from '@/components/PageIntro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'

export default function AccountPage() {
  const location = useLocation()
  const { user, logout, updateProfile, changePassword, changeEmail } = useAuth()
  const { toast } = useToast()
  const { clearCart } = useCart()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [profile, setProfile] = useState({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    address: user?.address ?? ({} as Address),
  })

  // Alteração de senha
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)

  // Alteração de e-mail
  const [emailData, setEmailData] = useState({
    newEmail: '',
    confirmEmail: '',
    currentPassword: '',
  })
  const [showEmailCurrentPassword, setShowEmailCurrentPassword] = useState(false)
  const [changingEmail, setChangingEmail] = useState(false)

  useEffect(() => {
    ordersService
      .list()
      .then(setOrders)
      .catch((error) =>
        toast({
          variant: 'destructive',
          title: 'Erro ao carregar pedidos',
          description: errorMessage(error),
        }),
      )
      .finally(() => setLoading(false))
  }, [toast])

  // Retorno do Mercado Pago (/minha-conta?pagamento=aprovado ou =pendente):
  // no aprovado o carrinho é esvaziado aqui — a confirmação real do pagamento
  // acontece no webhook do servidor, que remove o carrinho no banco; esta
  // chamada só sincroniza o estado local. Pendente mantém os itens.
  const searchParams = new URLSearchParams(location.search)
  const paymentReturn = searchParams.get('pagamento')
  useEffect(() => {
    if (paymentReturn === 'aprovado') {
      clearCart()
        .then(() =>
          toast({
            title: 'Pagamento aprovado',
            description: 'Seu carrinho foi esvaziado. Acompanhe o pedido aqui em Minha conta.',
          }),
        )
        .catch((error) =>
          console.error('Falha ao limpar o carrinho após a confirmação do pagamento', error),
        )
    } else if (paymentReturn === 'pendente') {
      toast({
        title: 'Pagamento pendente',
        description:
          'O pagamento ainda não foi confirmado. Os itens continuam no seu carrinho para você tentar pagar novamente.',
      })
    }
  }, [paymentReturn, clearCart, toast])

  const saveProfile = async () => {
    setSaving(true)
    try {
      await updateProfile(profile)
      setEditing(false)
      toast({ title: 'Perfil atualizado', description: 'Seus dados foram salvos.' })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar',
        description: errorMessage(error),
      })
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!passwordData.currentPassword) {
      toast({
        variant: 'destructive',
        title: 'Informe a senha atual',
        description: 'Digite sua senha atual para autorizar a mudança.',
      })
      return
    }
    if (passwordData.newPassword.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Nova senha muito curta',
        description: 'A nova senha precisa ter pelo menos 8 caracteres.',
      })
      return
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Senhas não coincidem',
        description: 'A confirmação precisa ser idêntica à nova senha.',
      })
      return
    }
    if (passwordData.currentPassword === passwordData.newPassword) {
      toast({
        variant: 'destructive',
        title: 'Senha idêntica',
        description: 'A nova senha deve ser diferente da senha atual.',
      })
      return
    }

    setChangingPassword(true)
    try {
      await changePassword(
        passwordData.currentPassword,
        passwordData.newPassword,
        passwordData.confirmPassword,
      )
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' })
      toast({
        title: 'Senha alterada com sucesso!',
        description: 'Sua conta já está protegida com a nova credencial.',
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao trocar senha',
        description: errorMessage(
          error,
          'Verifique se a sua senha atual foi digitada corretamente.',
        ),
      })
    } finally {
      setChangingPassword(false)
    }
  }

  const handleChangeEmail = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedNew = emailData.newEmail.trim().toLowerCase()
    const trimmedConfirm = emailData.confirmEmail.trim().toLowerCase()

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!trimmedNew || !emailRegex.test(trimmedNew)) {
      toast({
        variant: 'destructive',
        title: 'E-mail inválido',
        description: 'Por favor, digite um endereço de e-mail válido.',
      })
      return
    }

    if (trimmedNew !== trimmedConfirm) {
      toast({
        variant: 'destructive',
        title: 'E-mails não coincidem',
        description: 'A confirmação do e-mail precisa ser idêntica ao novo e-mail digitado.',
      })
      return
    }

    if (user?.email && trimmedNew === user.email.toLowerCase()) {
      toast({
        variant: 'destructive',
        title: 'E-mail idêntico',
        description: 'O novo e-mail deve ser diferente do seu e-mail atual.',
      })
      return
    }

    if (!emailData.currentPassword) {
      toast({
        variant: 'destructive',
        title: 'Informe sua senha atual',
        description: 'Para sua segurança, digite a senha atual para confirmar a alteração.',
      })
      return
    }

    setChangingEmail(true)
    try {
      await changeEmail(trimmedNew, trimmedConfirm, emailData.currentPassword)
      setEmailData({ newEmail: '', confirmEmail: '', currentPassword: '' })
      toast({
        title: 'E-mail alterado com sucesso!',
        description: `Seu novo e-mail de login agora é ${trimmedNew}.`,
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro ao alterar e-mail',
        description: errorMessage(
          error,
          'Verifique se a senha atual está correta e tente novamente.',
        ),
      })
    } finally {
      setChangingEmail(false)
    }
  }

  const handleDeleteOrder = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      // Exclusão real do registro no banco (a regra da coleção orders só
      // permite isso para o dono do pedido e quando status = cancelado).
      await ordersService.remove(deleteTarget.id)
      setOrders((current) => current.filter((order) => order.id !== deleteTarget.id))
      toast({
        title: 'Pedido excluído',
        description: `O pedido ${deleteTarget.order_number} foi removido da sua conta.`,
      })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível excluir o pedido',
        description: errorMessage(error),
      })
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const whatsappOrder = (order: Order) => {
    const lines = [
      `Olá, Angelo Design! Gostaria de falar sobre o pedido ${order.order_number}.`,
      `Total: ${money(order.total)}`,
      `Status: ${orderStatusLabel[order.status]}`,
    ]
    return `https://wa.me/${normalizeWhatsApp('(64) 9 9264-2950')}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  return (
    <>
      <PageIntro
        eyebrow="Área do cliente"
        title={`Olá, ${user?.name?.split(' ')[0] || 'cliente'}!`}
        description="Acompanhe seus pedidos, saldo de cashback e dados pessoais."
        actions={
          <Button variant="outline" className="rounded-full" onClick={logout}>
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </Button>
        }
      />
      <section className="container-page py-10 sm:py-14">
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-border/70 bg-white p-5 shadow-sm">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Gift className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm text-muted-foreground">Saldo de cashback</p>
            <strong className="font-display text-2xl text-primary">
              {money(user?.cashback_balance)}
            </strong>
          </div>
          <div className="rounded-3xl border border-border/70 bg-white p-5 shadow-sm">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-secondary/10 text-secondary">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm text-muted-foreground">Total de pedidos</p>
            <strong className="font-display text-2xl">{orders.length}</strong>
          </div>
          <div className="rounded-3xl border border-border/70 bg-white p-5 shadow-sm">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-orange-100 text-orange-600">
              <PackageCheck className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm text-muted-foreground">Em andamento</p>
            <strong className="font-display text-2xl">
              {orders.filter((order) => !['concluido', 'cancelado'].includes(order.status)).length}
            </strong>
          </div>
        </div>

        <Tabs defaultValue="orders">
          <TabsList className="h-12 w-full rounded-xl sm:w-auto">
            <TabsTrigger
              value="orders"
              className="rounded-lg px-2 text-xs whitespace-nowrap sm:px-5 sm:text-sm"
            >
              Meus pedidos
            </TabsTrigger>
            <TabsTrigger
              value="profile"
              className="rounded-lg px-2 text-xs whitespace-nowrap sm:px-5 sm:text-sm"
            >
              Meus dados
            </TabsTrigger>
            <TabsTrigger
              value="security"
              className="rounded-lg px-2 text-xs whitespace-nowrap sm:px-5 sm:text-sm"
            >
              Segurança e acesso
            </TabsTrigger>
          </TabsList>
          <TabsContent value="orders" className="mt-6">
            {loading ? (
              <LoadingState label="Buscando seus pedidos..." />
            ) : orders.length === 0 ? (
              <EmptyState
                icon={Box}
                title="Você ainda não fez nenhum pedido"
                description="Quando fizer sua primeira compra, poderá acompanhar cada etapa aqui."
                actionLabel="Explorar a loja"
                onAction={() => window.location.assign('/loja')}
              />
            ) : (
              <Accordion type="single" collapsible className="space-y-4">
                {orders.map((order) => (
                  <AccordionItem
                    key={order.id}
                    value={order.id}
                    className="overflow-hidden rounded-3xl border border-border/70 bg-white px-5 shadow-sm"
                  >
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex flex-1 flex-col gap-3 text-left sm:flex-row sm:items-center sm:justify-between sm:pr-5">
                        <div>
                          <p className="font-display font-bold">{order.order_number}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {date(order.created, true)} •{' '}
                            {order.items.reduce((sum, item) => sum + item.quantity, 0)} itens
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Destaque colorido do status de PAGAMENTO (cor por
                              tipo); o status do pedido vira só um texto simples. */}
                          <Badge
                            className={cn(
                              'border-0 font-semibold',
                              paymentStatusClass(order.payment_status),
                            )}
                          >
                            {paymentStatusLabel[order.payment_status]}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            Pedido: {orderStatusLabel[order.status]}
                          </span>
                          <strong className="ml-2">{money(order.total)}</strong>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="border-t border-border py-5">
                        <div className="space-y-3">
                          {order.items.map((item) => (
                            <div
                              key={`${item.product_id}:${item.options?.map((option) => option.value).join('-') ?? ''}`}
                              className="flex items-center gap-3"
                            >
                              <img
                                src={item.image_url}
                                alt=""
                                className="h-14 w-14 rounded-xl object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">
                                  {qty(item.quantity)}x {item.name}
                                  {item.unit_type === 'metro' && item.measurement && (
                                    <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold text-primary">
                                      {item.measurement} {item.unit_label || 'm'}
                                    </span>
                                  )}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {(item.options ?? [])
                                    .filter((option) => option.label && option.value)
                                    .map((option) =>
                                      option.price
                                        ? `${option.label}: ${option.value} (+${money(option.price)})`
                                        : `${option.label}: ${option.value}`,
                                    )
                                    .join(' • ')}
                                </p>
                              </div>
                              <span className="text-sm">{money(item.line_total)}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="text-xs text-muted-foreground">
                            Cashback desta compra:{' '}
                            <strong className="text-primary">{money(order.cashback_earned)}</strong>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button asChild size="sm" variant="outline" className="rounded-full">
                              <a href={whatsappOrder(order)} target="_blank" rel="noreferrer">
                                <MessageCircle className="mr-2 h-4 w-4" />
                                Falar sobre o pedido
                              </a>
                            </Button>
                            {order.status === 'cancelado' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => setDeleteTarget(order)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Excluir pedido
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </TabsContent>
          <TabsContent value="profile" className="mt-6">
            <div className="max-w-3xl rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold">Dados pessoais</h2>
                  <p className="text-sm text-muted-foreground">Mantenha seus dados atualizados.</p>
                </div>
                {!editing && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setEditing(true)}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Editar
                  </Button>
                )}
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input
                    value={profile.name}
                    disabled={!editing}
                    onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>WhatsApp</Label>
                  <Input
                    value={profile.phone}
                    disabled={!editing}
                    onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <Label>E-mail de login</Label>
                    <span className="text-xs text-muted-foreground">
                      Para alterar, acesse a aba &ldquo;Segurança e acesso&rdquo;
                    </span>
                  </div>
                  <Input value={user?.email ?? ''} disabled className="bg-muted/50" />
                </div>
                <div className="space-y-2">
                  <Label>CEP</Label>
                  <Input
                    value={profile.address.zip ?? ''}
                    disabled={!editing}
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        address: { ...profile.address, zip: event.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cidade</Label>
                  <Input
                    value={profile.address.city ?? ''}
                    disabled={!editing}
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        address: { ...profile.address, city: event.target.value },
                      })
                    }
                  />
                </div>
              </div>
              {editing && (
                <div className="mt-6 flex gap-3">
                  <Button onClick={saveProfile} disabled={saving}>
                    <Save className="mr-2 h-4 w-4" />
                    {saving ? 'Salvando...' : 'Salvar alterações'}
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(false)}>
                    Cancelar
                  </Button>
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value="security" className="mt-6 space-y-6">
            {/* Bloco 1: Alteração de e-mail de login */}
            <div className="max-w-2xl rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <Mail className="h-3.5 w-3.5" />
                  E-mail de acesso
                </div>
                <h2 className="mt-3 font-display text-xl font-bold">Alterar e-mail de login</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Seu e-mail atual é{' '}
                  <strong className="text-foreground">{user?.email || 'não informado'}</strong>.
                  Informe o novo endereço e sua senha atual para confirmar.
                </p>
              </div>

              <form onSubmit={handleChangeEmail} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="account-new-email">Novo e-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="account-new-email"
                        type="email"
                        required
                        value={emailData.newEmail}
                        onChange={(e) => setEmailData({ ...emailData, newEmail: e.target.value })}
                        placeholder="novo@email.com"
                        className="h-11 pl-10"
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="account-confirm-email">Confirmar novo e-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="account-confirm-email"
                        type="email"
                        required
                        value={emailData.confirmEmail}
                        onChange={(e) =>
                          setEmailData({ ...emailData, confirmEmail: e.target.value })
                        }
                        placeholder="Repita o novo e-mail"
                        className="h-11 pl-10"
                        autoComplete="email"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="account-email-current-password">Senha atual para confirmar</Label>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="account-email-current-password"
                      type={showEmailCurrentPassword ? 'text' : 'password'}
                      required
                      value={emailData.currentPassword}
                      onChange={(e) =>
                        setEmailData({ ...emailData, currentPassword: e.target.value })
                      }
                      placeholder="Sua senha atual"
                      className="h-11 px-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmailCurrentPassword(!showEmailCurrentPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                      aria-label="Mostrar ou ocultar senha"
                    >
                      {showEmailCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/80 bg-muted/40 p-4 text-xs text-muted-foreground flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  <span>
                    Após a troca, sua sessão continua ativa imediatamente e seus próximos logins
                    serão feitos com o novo e-mail.
                  </span>
                </div>

                <Button type="submit" disabled={changingEmail} className="rounded-full font-bold">
                  <Mail className="mr-2 h-4 w-4" />
                  {changingEmail ? 'Atualizando e-mail...' : 'Salvar novo e-mail'}
                </Button>
              </form>
            </div>

            {/* Bloco 2: Alteração de senha */}
            <div className="max-w-2xl rounded-3xl border border-border/70 bg-white p-6 shadow-sm sm:p-8">
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <KeyRound className="h-3.5 w-3.5" />
                  Segurança da conta
                </div>
                <h2 className="mt-3 font-display text-xl font-bold">Alterar senha de acesso</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Para sua segurança, informe sua senha atual para definir uma nova senha.
                </p>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="account-current-password">Senha atual</Label>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="account-current-password"
                      type={showCurrentPassword ? 'text' : 'password'}
                      required
                      value={passwordData.currentPassword}
                      onChange={(e) =>
                        setPasswordData({ ...passwordData, currentPassword: e.target.value })
                      }
                      placeholder="Sua senha atual"
                      className="h-11 px-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                      aria-label="Mostrar ou ocultar senha"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="account-new-password">Nova senha</Label>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="account-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={passwordData.newPassword}
                        onChange={(e) =>
                          setPasswordData({ ...passwordData, newPassword: e.target.value })
                        }
                        placeholder="Mínimo 8 dígitos"
                        className="h-11 px-10"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-1 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                        aria-label="Mostrar ou ocultar senha"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="account-confirm-password">Confirmar nova senha</Label>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="account-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={passwordData.confirmPassword}
                        onChange={(e) =>
                          setPasswordData({ ...passwordData, confirmPassword: e.target.value })
                        }
                        placeholder="Repita a nova senha"
                        className="h-11 px-10"
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-border/80 bg-muted/40 p-4 text-xs text-muted-foreground flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 text-primary shrink-0" />
                  <span>
                    Após alterar a senha, sua sessão continuará ativa e novas tentativas de login
                    exigirão a credencial atualizada.
                  </span>
                </div>

                <Button
                  type="submit"
                  disabled={changingPassword}
                  className="rounded-full font-bold"
                >
                  <LockKeyhole className="mr-2 h-4 w-4" />
                  {changingPassword ? 'Atualizando senha...' : 'Atualizar minha senha'}
                </Button>
              </form>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent className="max-w-md rounded-3xl">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Excluir pedido {deleteTarget?.order_number}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação é definitiva: o pedido será apagado da sua conta e não poderá ser
              recuperado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3 sm:gap-2">
            <AlertDialogCancel disabled={deleting} className="rounded-full">
              Manter pedido
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="rounded-full bg-red-600 text-white hover:bg-red-700"
              onClick={(event) => {
                event.preventDefault()
                handleDeleteOrder()
              }}
            >
              {deleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Excluindo...
                </>
              ) : (
                <>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Excluir definitivamente
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
