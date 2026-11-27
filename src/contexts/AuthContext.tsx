import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { User } from '@supabase/supabase-js'
import {
  supabase,
  setSupabaseLoginPersistence,
  assertSupabaseConfigured,
  isSupabaseConfigured,
} from '@/lib/supabase/client'
import type { Address, UserProfile } from '@/lib/types'

interface RegisterInput {
  name: string
  phone: string
  email: string
  password: string
  passwordConfirm: string
}

interface AuthContextValue {
  user: UserProfile | null
  isAuthenticated: boolean
  isAdmin: boolean
  loading: boolean
  login: (email: string, password: string, staySignedIn?: boolean) => Promise<UserProfile>
  register: (data: RegisterInput) => Promise<UserProfile>
  logout: () => void
  updateProfile: (data: {
    name?: string
    phone?: string
    address?: Address
    password?: string
    passwordConfirm?: string
    oldPassword?: string
  }) => Promise<UserProfile>
  changePassword: (oldPassword: string, newPassword: string, passwordConfirm: string) => Promise<void>
  changeEmail: (newEmail: string, newEmailConfirm: string, currentPassword: string) => Promise<UserProfile>
  requestPasswordReset: (email: string) => Promise<void>
  confirmPasswordReset: (token: string, password: string, passwordConfirm: string) => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function mapProfile(row: Record<string, unknown>, authUser: User): UserProfile {
  return {
    id: String(row.id ?? authUser.id),
    email: authUser.email ?? '',
    name: String(row.name ?? authUser.user_metadata?.name ?? authUser.user_metadata?.full_name ?? ''),
    phone: String(row.phone ?? authUser.user_metadata?.phone ?? ''),
    role: row.role === 'admin' ? 'admin' : 'cliente',
    cashback_balance: Number(row.cashback_balance ?? 0),
    address: (row.address as Address | undefined) ?? undefined,
    avatar: (row.avatar as string | undefined) ?? undefined,
    created: String(row.created_at ?? authUser.created_at ?? ''),
    updated: String(row.updated_at ?? row.created_at ?? authUser.created_at ?? ''),
  }
}

async function loadProfile(authUser: User): Promise<UserProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, name, avatar, role, phone, cashback_balance, address, created_at, updated_at')
    .eq('id', authUser.id)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Sua conta foi autenticada, mas o perfil não foi encontrado. Entre em contato com o suporte.')
  }
  return mapProfile(data as Record<string, unknown>, authUser)
}

function friendlyAuthError(error: unknown): Error {
  const message = error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  if (/invalid login credentials/i.test(message)) return new Error('E-mail ou senha incorretos.')
  if (/email not confirmed/i.test(message)) return new Error('Confirme seu e-mail antes de entrar. Verifique também a caixa de spam.')
  if (/user already registered/i.test(message)) return new Error('Este e-mail já está cadastrado. Tente entrar na sua conta.')
  if (/password should be at least/i.test(message)) return new Error('A senha deve ter pelo menos 8 caracteres.')
  return new Error(message)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setUser(null)
      return
    }
    const { data: { user: authUser }, error } = await supabase.auth.getUser()
    if (error || !authUser) {
      setUser(null)
      return
    }
    try {
      setUser(await loadProfile(authUser))
    } catch (profileError) {
      console.error('Falha ao carregar perfil do Supabase:', profileError)
      setUser(null)
      throw profileError
    }
  }, [])

  useEffect(() => {
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (!session?.user) {
        setUser(null)
        return
      }
      // A consulta deve ocorrer fora do callback síncrono do listener do Supabase.
      queueMicrotask(() => {
        if (active) void loadProfile(session.user).then(setUser).catch((error) => {
          console.error('Falha ao carregar perfil:', error)
          if (active) setUser(null)
        })
      })
    })
    void refreshUser().catch((error) => console.error(error)).finally(() => {
      if (active) setLoading(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [refreshUser])

  const login = useCallback(async (email: string, password: string, staySignedIn = true) => {
    assertSupabaseConfigured()
    setSupabaseLoginPersistence(staySignedIn)
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) throw friendlyAuthError(error)
    if (!data.user) throw new Error('Não foi possível identificar a conta autenticada.')
    const profile = await loadProfile(data.user)
    setUser(profile)
    return profile
  }, [])

  const register = useCallback(async (data: RegisterInput) => {
    assertSupabaseConfigured()
    if (data.password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')
    if (data.password !== data.passwordConfirm) throw new Error('A confirmação de senha não confere.')
    const email = data.email.trim().toLowerCase()
    const { data: result, error } = await supabase.auth.signUp({
      email,
      password: data.password,
      options: {
        data: { name: data.name.trim(), phone: data.phone.trim() },
        emailRedirectTo: `${window.location.origin}/entrar`,
      },
    })
    if (error) throw friendlyAuthError(error)
    if (!result.user) throw new Error('O Supabase não retornou os dados da nova conta.')
    if (!result.session) {
      const confirmationError = new Error('CADASTRO_AGUARDANDO_CONFIRMACAO: Cadastro criado! Confirme seu e-mail pelo link enviado para concluir o acesso.')
      throw confirmationError
    }
    const profile = await loadProfile(result.user)
    setUser(profile)
    return profile
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    void supabase.auth.signOut()
  }, [])

  const updateProfile = useCallback(async (data: {
    name?: string
    phone?: string
    address?: Address
    password?: string
    passwordConfirm?: string
    oldPassword?: string
  }) => {
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser()
    if (authError || !authUser) throw new Error('Entre na sua conta para continuar.')

    const updates: Record<string, unknown> = {}
    if (data.name !== undefined) updates.name = data.name.trim()
    if (data.phone !== undefined) updates.phone = data.phone.trim()
    if (data.address !== undefined) updates.address = data.address

    if (data.password) {
      if (data.password.length < 8) throw new Error('A nova senha deve ter pelo menos 8 caracteres.')
      if (data.password !== data.passwordConfirm) throw new Error('A confirmação não confere com a nova senha.')
      if (!data.oldPassword) throw new Error('Informe sua senha atual para alterar a senha.')
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email: authUser.email ?? '', password: data.oldPassword })
      if (verifyError) throw new Error('Senha atual incorreta. Verifique e tente novamente.')
      const { error: passwordError } = await supabase.auth.updateUser({ password: data.password })
      if (passwordError) throw friendlyAuthError(passwordError)
    }

    if (Object.keys(updates).length) {
      const { error } = await supabase.from('profiles').update(updates).eq('id', authUser.id)
      if (error) throw error
    }
    const profile = await loadProfile(authUser)
    setUser(profile)
    return profile
  }, [])

  const changePassword = useCallback(async (oldPassword: string, newPassword: string, passwordConfirm: string) => {
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser()
    if (authError || !authUser?.email) throw new Error('Entre na sua conta para continuar.')
    if (newPassword.length < 8) throw new Error('A nova senha deve ter pelo menos 8 caracteres.')
    if (newPassword !== passwordConfirm) throw new Error('A confirmação não confere com a nova senha.')
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: authUser.email, password: oldPassword })
    if (verifyError) throw new Error('Senha atual incorreta. Verifique e tente novamente.')
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw friendlyAuthError(error)
    await refreshUser()
  }, [refreshUser])

  const changeEmail = useCallback(async (newEmail: string, newEmailConfirm: string, currentPassword: string) => {
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser()
    if (authError || !authUser?.email) throw new Error('Entre na sua conta para continuar.')
    const normalized = newEmail.trim().toLowerCase()
    const confirm = newEmailConfirm.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Informe um endereço de e-mail válido.')
    if (normalized !== confirm) throw new Error('A confirmação de e-mail não confere com o novo e-mail.')
    if (normalized === authUser.email.toLowerCase()) throw new Error('O novo e-mail deve ser diferente do e-mail atual.')
    if (!currentPassword) throw new Error('Informe sua senha atual para confirmar a alteração.')
    const { error: verifyError } = await supabase.auth.signInWithPassword({ email: authUser.email, password: currentPassword })
    if (verifyError) throw new Error('Senha atual incorreta. Verifique e tente novamente.')
    const { error } = await supabase.auth.updateUser({ email: normalized })
    if (error) throw friendlyAuthError(error)
    const profile = await loadProfile(authUser)
    setUser(profile)
    return profile
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    assertSupabaseConfigured()
    const trimmed = email.trim().toLowerCase()
    if (!trimmed) throw new Error('Informe o seu e-mail cadastrado.')
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    if (error) throw friendlyAuthError(error)
  }, [])

  const confirmPasswordReset = useCallback(async (_token: string, password: string, passwordConfirm: string) => {
    assertSupabaseConfigured()
    if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')
    if (password !== passwordConfirm) throw new Error('A confirmação de senha não confere.')
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !session) throw new Error('Link de recuperação inválido ou expirado. Solicite um novo link.')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw friendlyAuthError(error)
    await supabase.auth.signOut()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    loading,
    login,
    register,
    logout,
    updateProfile,
    changePassword,
    changeEmail,
    requestPasswordReset,
    confirmPasswordReset,
    refreshUser,
  }), [user, loading, login, register, logout, updateProfile, changePassword, changeEmail, requestPasswordReset, confirmPasswordReset, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
