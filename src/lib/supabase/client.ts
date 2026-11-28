import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '')
  .trim()
  .replace(/\/rest\/v1\/?$/, '')
  .replace(/\/+$/, '')
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
console.log('[DIAGNÓSTICO] URL Supabase carregada:', supabaseUrl)

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente.',
  )
}

// Mantém a opção "Permanecer conectado" que já existe na tela de login:
// sessão marcada = localStorage; desmarcada = sessionStorage.
const persistFlagKey = 'angelo_auth_persist'
const hybridStorage = {
  getItem(key: string) {
    try {
      return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key: string, value: string) {
    try {
      const persist = window.sessionStorage.getItem(persistFlagKey) !== '0'
      const target = persist ? window.localStorage : window.sessionStorage
      const other = persist ? window.sessionStorage : window.localStorage
      target.setItem(key, value)
      other.removeItem(key)
    } catch {
      // Se o navegador bloquear o armazenamento, o cliente ainda funciona em memória.
    }
  },
  removeItem(key: string) {
    try {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    } catch {
      // noop
    }
  },
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = createClient(
  supabaseUrl || 'https://supabase-nao-configurado.invalid',
  supabaseAnonKey || 'chave-nao-configurada',
  {
    auth: {
      storage: hybridStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  },
)

export function assertSupabaseConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY antes de usar a autenticação.',
    )
  }
}

export function setSupabaseLoginPersistence(persist: boolean) {
  try {
    window.sessionStorage.setItem(persistFlagKey, persist ? '1' : '0')
  } catch {
    // noop
  }
}
