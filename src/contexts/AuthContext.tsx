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
  login: (email: string, password: string) => Promise<UserProfile>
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
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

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

  const login = useCallback(async (email: string, password: string) => {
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
      refreshUser,
    }),
    [user, loading, login, register, logout, updateProfile, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
