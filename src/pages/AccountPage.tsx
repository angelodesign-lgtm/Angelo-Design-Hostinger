import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Box,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  LockKeyhole,
  LogOut,
  MessageCircle,
  PackageCheck,
  Pencil,
  Save,
  ShoppingBag,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { ordersService } from '@/services/store'
import type { Address, Order } from '@/lib/types'
import {
  date,
  errorMessage,
  money,
  orderStatusLabel,
  paymentStatusLabel,
  normalizeWhatsApp,
} from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'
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
import { useToast } from '@/hooks/use-toast'

export default function AccountPage() {
  const { user, logout, updateProfile, changePassword } = useAuth()
  const { toast } = useToast()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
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
          <TabsList className="h-12 rounded-xl">
            <TabsTrigger value="orders" className="rounded-lg px-5">
              Meus pedidos
            </TabsTrigger>
            <TabsTrigger value="profile" className="rounded-lg px-5">
              Meus dados
            </TabsTrigger>
            <TabsTrigger value="security" className="rounded-lg px-5">
              Segurança e senha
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
                          <StatusBadge
                            status={order.status}
                            label={orderStatusLabel[order.status]}
                          />
                          <StatusBadge
                            status={order.payment_status}
                            label={paymentStatusLabel[order.payment_status]}
                          />
                          <strong className="ml-2">{money(order.total)}</strong>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="border-t border-border py-5">
                        <div className="space-y-3">
                          {order.items.map((item) => (
                            <div
                              key={`${item.product_id}:${item.variant_id}`}
                              className="flex items-center gap-3"
                            >
                              <img
                                src={item.image_url}
                                alt=""
                                className="h-14 w-14 rounded-xl object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">
                                  {item.quantity}x {item.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {item.size} • {item.material}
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
                          <Button asChild size="sm" variant="outline" className="rounded-full">
                            <a href={whatsappOrder(order)} target="_blank" rel="noreferrer">
                              <MessageCircle className="mr-2 h-4 w-4" />
                              Falar sobre o pedido
                            </a>
                          </Button>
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
                  <Label>E-mail</Label>
                  <Input value={user?.email ?? ''} disabled />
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
          <TabsContent value="security" className="mt-6">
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
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
    </>
  )
}
