import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { errorMessage } from '@/lib/format'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const hasRecoveryHash =
    typeof window !== 'undefined' && /access_token=|type=recovery/.test(window.location.hash)
  const token =
    searchParams.get('token') ||
    (searchParams.get('code') || hasRecoveryHash ? 'supabase-recovery' : '')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { confirmPasswordReset } = useAuth()

  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!token) {
      toast({
        variant: 'destructive',
        title: 'Token não encontrado',
        description: 'O link de recuperação está incompleto. Solicite um novo link.',
      })
      return
    }

    if (password.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Senha muito curta',
        description: 'A nova senha deve ter no mínimo 8 caracteres.',
      })
      return
    }

    if (password !== passwordConfirm) {
      toast({
        variant: 'destructive',
        title: 'Senhas não coincidem',
        description: 'A confirmação de senha precisa ser igual à nova senha.',
      })
      return
    }

    setLoading(true)
    try {
      await confirmPasswordReset(token, password, passwordConfirm)
      setSuccess(true)
      toast({
        title: 'Senha redefinida com sucesso!',
        description: 'Agora você pode acessar sua conta com a nova senha.',
      })
      setTimeout(() => {
        navigate('/entrar', { replace: true })
      }, 2500)
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível redefinir a senha',
        description: errorMessage(
          error,
          'O link de recuperação pode ter expirado ou já ter sido utilizado. Solicite um novo.',
        ),
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#150b2e] flex flex-col justify-center items-center px-4 py-12">
      <div className="mb-8">
        <span className="rounded-2xl bg-white p-2 shadow inline-block">
          <Logo to="/" />
        </span>
      </div>

      <div className="w-full max-w-md rounded-[2rem] border border-white/80 bg-white/95 p-6 shadow-2xl shadow-primary/10 backdrop-blur sm:p-9">
        {success ? (
          <div className="text-center py-4 space-y-4">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-black">Senha atualizada!</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Sua senha foi redefinida com sucesso. Redirecionando para a tela de login em alguns
              segundos...
            </p>
            <div className="pt-2">
              <Button asChild className="rounded-full w-full font-bold">
                <Link to="/entrar">Ir para o login agora</Link>
              </Button>
            </div>
          </div>
        ) : !token ? (
          <div className="text-center py-4 space-y-4">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-100 text-amber-700">
              <KeyRound className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl font-black">Link inválido</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Não identificamos o código de recuperação no endereço acessado. Verifique o link
              enviado para o seu e-mail ou solicite novamente.
            </p>
            <div className="pt-2">
              <Button asChild className="rounded-full w-full font-bold">
                <Link to="/entrar">Voltar para o login</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <KeyRound className="h-3.5 w-3.5" />
                Recuperação de conta
              </div>
              <h1 className="mt-3 font-display text-2xl font-black">Definir nova senha</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Crie uma nova senha segura para acessar sua conta na Angelo Design.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Nova senha</Label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="h-12 px-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Mostrar ou ocultar senha"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirmar nova senha</Label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="h-12 px-10"
                  />
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Recomendamos combinar letras maiúsculas, minúsculas, números e símbolos.
              </p>

              <Button
                type="submit"
                disabled={loading}
                className="h-12 w-full rounded-full font-bold mt-2"
              >
                {loading ? 'Salvando nova senha...' : 'Salvar nova senha'}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <Link
                to="/entrar"
                className="text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
              >
                ← Lembra da senha? Entrar na conta
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
