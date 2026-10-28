import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { errorMessage } from '@/lib/format'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'

export default function AuthPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  const { login, register, isAuthenticated, isAdmin } = useAuth()
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loginData, setLoginData] = useState({ email: '', password: '' })
  const [registerData, setRegisterData] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    passwordConfirm: '',
  })

  if (isAuthenticated) return <Navigate to={isAdmin ? '/painel' : '/minha-conta'} replace />
  const destination = (location.state as { from?: string } | null)?.from || '/minha-conta'

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      const user = await login(loginData.email, loginData.password)
      toast({
        title: `Olá, ${user.name || 'bem-vindo'}!`,
        description: 'Você entrou na sua conta.',
      })
      navigate(user.role === 'admin' ? '/painel' : destination, { replace: true })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível entrar',
        description: errorMessage(error, 'E-mail ou senha incorretos.'),
      })
    } finally {
      setLoading(false)
    }
  }

  const submitRegister = async (event: React.FormEvent) => {
    event.preventDefault()
    if (registerData.password.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Senha muito curta',
        description: 'Use pelo menos 8 caracteres.',
      })
      return
    }
    if (registerData.password !== registerData.passwordConfirm) {
      toast({
        variant: 'destructive',
        title: 'Senhas diferentes',
        description: 'Confirme a mesma senha nos dois campos.',
      })
      return
    }
    setLoading(true)
    try {
      await register(registerData)
      toast({
        title: 'Conta criada!',
        description: 'Seu cadastro está pronto para receber cashback e acompanhar pedidos.',
      })
      navigate(destination, { replace: true })
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível criar a conta',
        description: errorMessage(error),
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#150b2e] lg:grid lg:grid-cols-[.85fr_1.15fr]">
      <aside className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-90 [background:radial-gradient(circle_at_18%_18%,rgba(240,14,157,.45),transparent_32%),radial-gradient(circle_at_80%_68%,rgba(52,72,209,.45),transparent_38%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.04)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="relative inline-flex self-start rounded-2xl bg-white p-2">
          <Logo />
        </div>
        <div className="relative max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#ff6ab9]">
            Tudo em um só lugar
          </p>
          <h1 className="mt-4 font-display text-5xl font-black leading-tight">
            Sua conta, seus pedidos e suas vantagens.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-white/65">
            Acompanhe cada etapa da produção e use seu cashback nas próximas compras.
          </p>
          <ul className="mt-8 space-y-4 text-sm text-white/80">
            {[
              'Histórico e status dos pedidos',
              'Saldo de cashback sempre visível',
              'Checkout mais rápido e seguro',
            ].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-[#ff4dac]" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/35">Angelo Design — Serviços Gráficos</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center bg-soft-gradient px-4 py-10 sm:px-8">
        <div className="w-full max-w-lg">
          <div className="mb-8 flex justify-center lg:hidden">
            <span className="rounded-2xl bg-white p-2 shadow">
              <Logo />
            </span>
          </div>
          <div className="rounded-[2rem] border border-white/80 bg-white/95 p-6 shadow-2xl shadow-primary/10 backdrop-blur sm:p-9">
            <div className="mb-7">
              <p className="eyebrow">Bem-vindo</p>
              <h2 className="mt-2 font-display text-3xl font-black">Acesse a Angelo Design</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Entre ou crie sua conta para continuar.
              </p>
            </div>
            <Tabs defaultValue="login">
              <TabsList className="grid h-12 w-full grid-cols-2 rounded-xl bg-muted">
                <TabsTrigger value="login" className="rounded-lg">
                  Entrar
                </TabsTrigger>
                <TabsTrigger value="register" className="rounded-lg">
                  Criar conta
                </TabsTrigger>
              </TabsList>
              <TabsContent value="login" className="mt-6">
                <form onSubmit={submitLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">E-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={loginData.email}
                        onChange={(event) =>
                          setLoginData({ ...loginData, email: event.target.value })
                        }
                        placeholder="voce@email.com"
                        className="h-12 pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Senha</Label>
                    <div className="relative">
                      <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginData.password}
                        onChange={(event) =>
                          setLoginData({ ...loginData, password: event.target.value })
                        }
                        placeholder="Sua senha"
                        className="h-12 px-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                        aria-label="Mostrar ou ocultar senha"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <Button className="h-12 w-full rounded-full font-bold" disabled={loading}>
                    {loading ? 'Entrando...' : 'Entrar na conta'}
                  </Button>
                </form>
              </TabsContent>
              <TabsContent value="register" className="mt-6">
                <form onSubmit={submitRegister} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="register-name">Nome completo</Label>
                    <div className="relative">
                      <UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="register-name"
                        required
                        value={registerData.name}
                        onChange={(event) =>
                          setRegisterData({ ...registerData, name: event.target.value })
                        }
                        className="h-11 pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-phone">WhatsApp</Label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="register-phone"
                        required
                        value={registerData.phone}
                        onChange={(event) =>
                          setRegisterData({ ...registerData, phone: event.target.value })
                        }
                        placeholder="(64) 9 9999-9999"
                        className="h-11 pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-email">E-mail</Label>
                    <Input
                      id="register-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={registerData.email}
                      onChange={(event) =>
                        setRegisterData({ ...registerData, email: event.target.value })
                      }
                      className="h-11"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="register-password">Senha</Label>
                      <Input
                        id="register-password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={registerData.password}
                        onChange={(event) =>
                          setRegisterData({ ...registerData, password: event.target.value })
                        }
                        className="h-11"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="register-confirm">Confirmar senha</Label>
                      <Input
                        id="register-confirm"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={registerData.passwordConfirm}
                        onChange={(event) =>
                          setRegisterData({ ...registerData, passwordConfirm: event.target.value })
                        }
                        className="h-11"
                      />
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Ao criar a conta, você concorda em usar seus dados para processar pedidos e
                    atendimento.
                  </p>
                  <Button className="h-12 w-full rounded-full font-bold" disabled={loading}>
                    {loading ? 'Criando conta...' : 'Criar minha conta'}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>
          <button
            onClick={() => navigate('/')}
            className="mx-auto mt-6 block text-sm font-semibold text-muted-foreground hover:text-primary"
          >
            ← Voltar para o site
          </button>
        </div>
      </main>
    </div>
  )
}
