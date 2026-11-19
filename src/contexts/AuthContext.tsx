import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import pb from '@/lib/pocketbase/client'
import { applyLoginPersistence, createHybridAuthStore } from '@/lib/authStorage'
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
  changePassword: (
    oldPassword: string,
    newPassword: string,
    passwordConfirm: string,
  ) => Promise<void>
  changeEmail: (
    newEmail: string,
    newEmailConfirm: string,
    currentPassword: string,
  ) => Promise<UserProfile>
  requestPasswordReset: (email: string) => Promise<void>
  confirmPasswordReset: (token: string, password: string, passwordConfirm: string) => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

// Instala o authStore híbrido (localStorage/sessionStorage) antes de qualquer
// leitura de sessão: restaura do sessionStorage da aba ou do localStorage.
pb.authStore = createHybridAuthStore()

const currentUser = () => pb.authStore.record as unknown as UserProfile | null

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(currentUser())
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    if (!pb.authStore.isValid) {
      setUser(null)
      return
    }
    try {
      const auth = await pb.collection('users').authRefresh()
      setUser(auth.record as unknown as UserProfile)
    } catch {
      pb.authStore.clear()
      setUser(null)
    }
  }, [])

  useEffect(() => {
    const unsubscribe = pb.authStore.onChange((_token, record) => {
      setUser(record as unknown as UserProfile | null)
    })
    void refreshUser().finally(() => setLoading(false))
    return unsubscribe
  }, [refreshUser])

  const login = useCallback(async (email: string, password: string, staySignedIn = true) => {
    // Define ANTES do authWithPassword: o login grava no storage escolhido.
    applyLoginPersistence(pb, staySignedIn)
    const auth = await pb.collection('users').authWithPassword(email.trim().toLowerCase(), password)
    const profile = auth.record as unknown as UserProfile
    setUser(profile)
    return profile
  }, [])

  const register = useCallback(
    async (data: RegisterInput) => {
      await pb.collection('users').create({
        ...data,
        email: data.email.trim().toLowerCase(),
        name: data.name.trim(),
        phone: data.phone.trim(),
        role: 'cliente',
        cashback_balance: 0,
        emailVisibility: false,
      })
      return login(data.email, data.password)
    },
    [login],
  )

  const logout = useCallback(() => {
    pb.authStore.clear()
    // Próximo login volta ao padrão: permanecer conectado.
    applyLoginPersistence(pb, true)
    setUser(null)
  }, [])

  const updateProfile = useCallback(
    async (data: {
      name?: string
      phone?: string
      address?: Address
      password?: string
      passwordConfirm?: string
      oldPassword?: string
    }) => {
      if (!user) throw new Error('Entre na sua conta para continuar.')
      const updated = await pb.collection('users').update(user.id, data)
      pb.authStore.save(pb.authStore.token, updated)
      const profile = updated as unknown as UserProfile
      setUser(profile)
      return profile
    },
    [user],
  )

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string, passwordConfirm: string) => {
      if (!user || !user.email) throw new Error('Entre na sua conta para continuar.')
      if (newPassword.length < 8) throw new Error('A nova senha deve ter pelo menos 8 caracteres.')
      if (newPassword !== passwordConfirm)
        throw new Error('A confirmação não confere com a nova senha.')

      // 1. Validar senha atual reautenticando
      await pb.collection('users').authWithPassword(user.email, oldPassword)

      // 2. Atualizar com a nova senha
      const updated = await pb.collection('users').update(user.id, {
        oldPassword,
        password: newPassword,
        passwordConfirm,
      })

      // 3. Re-autenticar com a nova senha para garantir token atualizado
      const freshAuth = await pb.collection('users').authWithPassword(user.email, newPassword)
      setUser(freshAuth.record as unknown as UserProfile)
    },
    [user],
  )

  const changeEmail = useCallback(
    async (newEmail: string, newEmailConfirm: string, currentPassword: string) => {
      if (!user || !user.email) throw new Error('Entre na sua conta para continuar.')
      const normalizedNewEmail = newEmail.trim().toLowerCase()
      const normalizedConfirm = newEmailConfirm.trim().toLowerCase()

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!normalizedNewEmail || !emailRegex.test(normalizedNewEmail)) {
        throw new Error('Informe um endereço de e-mail válido.')
      }
      if (normalizedNewEmail !== normalizedConfirm) {
        throw new Error('A confirmação de e-mail não confere com o novo e-mail.')
      }
      if (normalizedNewEmail === user.email.toLowerCase()) {
        throw new Error('O novo e-mail deve ser diferente do e-mail atual.')
      }
      if (!currentPassword) {
        throw new Error('Informe sua senha atual para confirmar a alteração.')
      }

      // 1. Reautenticar para validar a senha atual e garantir token válido
      try {
        await pb.collection('users').authWithPassword(user.email, currentPassword)
      } catch {
        throw new Error('Senha atual incorreta. Verifique e tente novamente.')
      }

      // 2. Verificar se o e-mail já está em uso por outro usuário
      try {
        const existing = await pb
          .collection('users')
          .getFirstListItem(`email = "${normalizedNewEmail}" && id != "${user.id}"`)
        if (existing) {
          throw new Error('Este e-mail já está em uso por outra conta.')
        }
      } catch (err: unknown) {
        // Se o erro foi nossa validação de e-mail em uso, repassa
        if (err instanceof Error && err.message === 'Este e-mail já está em uso por outra conta.') {
          throw err
        }
        // Se foi 404 (não encontrou nenhum registro com esse email), continua normalmente
      }

      // 3. Atualizar o e-mail no PocketBase
      let updatedRecord
      try {
        updatedRecord = await pb.collection('users').update(user.id, {
          email: normalizedNewEmail,
        })
      } catch (err: unknown) {
        // Tratar erro do PocketBase caso colida no índice único
        const errObj = err as { response?: { data?: Record<string, { message?: string }> } }
        const emailErr = errObj?.response?.data?.email?.message?.toLowerCase() || ''
        if (
          emailErr.includes('unique') ||
          emailErr.includes('already exists') ||
          emailErr.includes('exist')
        ) {
          throw new Error('Este e-mail já está em uso por outra conta.')
        }
        throw err
      }

      // 4. Se a senha foi informada, reautenticar com o novo e-mail para atualizar a authStore
      try {
        const freshAuth = await pb
          .collection('users')
          .authWithPassword(normalizedNewEmail, currentPassword)
        const freshProfile = freshAuth.record as unknown as UserProfile
        setUser(freshProfile)
        return freshProfile
      } catch {
        // Se a reautenticação imediata não funcionar (ex: se o PB exigir confirmação prévia),
        // salva o registro atualizado na authStore
        pb.authStore.save(pb.authStore.token, updatedRecord)
        const fallbackProfile = updatedRecord as unknown as UserProfile
        setUser(fallbackProfile)
        return fallbackProfile
      }
    },
    [user],
  )

  const requestPasswordReset = useCallback(async (email: string) => {
    const trimmed = email.trim().toLowerCase()
    if (!trimmed) throw new Error('Informe o seu e-mail cadastrado.')
    await pb.collection('users').requestPasswordReset(trimmed)
  }, [])

  const confirmPasswordReset = useCallback(
    async (token: string, password: string, passwordConfirm: string) => {
      if (!token) throw new Error('Token de recuperação inválido ou expirado.')
      if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')
      if (password !== passwordConfirm) throw new Error('A confirmação de senha não confere.')
      await pb.collection('users').confirmPasswordReset(token, password, passwordConfirm)
    },
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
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
    }),
    [
      user,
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
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
